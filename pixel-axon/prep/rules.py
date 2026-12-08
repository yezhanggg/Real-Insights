"""A transparent rule classifier: NAIP bands + lidar height -> the 5 classes.

This is a STAND-IN. It fills the model and city-map slots when the U-Net weights or the
UVM raster are not on this machine, so every later step (fuse, bake, Blender, web) runs
on real NAIP and lidar. It is not a land cover product: thresholds were set by eye on
the Mount Washington box. sources.json records which slot holds a stand-in, and the
viewer says so.

Rules, in order (later rules do not overwrite earlier ones):
  water     lidar water point or no lidar return (water swallows the pulse), low, not green
  building  high (HAG > 2.5 m), not green, not a bridge deck
  tree      green (NDVI > T) and high (HAG > 2 m)
  open      green and low, or bare soil (reddish, a little green)
  hard      everything else: roads, paving, rail, bridge decks
"""

from __future__ import annotations

import numpy as np
from scipy import ndimage

import common  # noqa: F401  (puts the repo root on sys.path)
from config import CLASSES

W, H, O, T, B = (CLASSES.index(c) for c in ("water", "hard", "open", "tree", "building"))
BRIDGE, WATER_PT = 17, 9


def ndvi(naip: np.ndarray) -> np.ndarray:
    r, nir = naip[0].astype("float32"), naip[3].astype("float32")
    return (nir - r) / (nir + r + 1e-6)


def otsu(x: np.ndarray, lo: float = -0.6, hi: float = 1.0) -> float:
    """Threshold that best splits x in two (Otsu). NAIP flights differ in radiometry, so the
    green threshold is found per photo: 0.18 for May 2022 and -0.05 for September 2019 here."""
    hist, edges = np.histogram(x, 256, (lo, hi))
    c = (edges[:-1] + edges[1:]) / 2
    w, m = np.cumsum(hist), np.cumsum(hist * c)
    between = (m[-1] * w / w[-1] - m) ** 2 / (w * (w[-1] - w) + 1e-9)
    return float(c[np.argmax(between)])


def classify(naip: np.ndarray, hag: np.ndarray, lidar_class: np.ndarray, green: float | None = None) -> np.ndarray:
    """naip (4, N, N) uint8, hag (N, N) m, lidar_class (N, N) ASPRS -> (N, N) uint8 in CLASSES order."""
    r, g, b = (naip[i].astype("float32") for i in range(3))
    v = ndvi(naip)
    if green is None:
        green = otsu(v[~np.isin(lidar_class, (0, WATER_PT))])
    veg = v > green
    out = np.full(hag.shape, H, "uint8")
    soil = (v > green - 0.15) & (r - b > 18) & (hag < 1.0)
    out[soil] = O
    out[veg & (hag <= 2.0)] = O
    out[veg & (hag > 2.0)] = T
    deck = ndimage.binary_dilation(lidar_class == BRIDGE, iterations=4)  # cars and the arch sit on the deck
    building = (hag > 2.5) & ~veg & ~deck
    out[building] = B
    lowsky = ndimage.binary_opening(np.isin(lidar_class, (0, WATER_PT)), iterations=2)
    water = lowsky & (hag < 1.5) & (v < green)
    water = ndimage.binary_opening(water, iterations=2)  # no single dark pixels on roads
    holes = ndimage.binary_fill_holes(water) & ~water  # whitecaps and wakes inside the river
    lab, n = ndimage.label(holes)
    small = np.isin(lab, np.flatnonzero(ndimage.sum(holes, lab, range(1, n + 1)) < 400) + 1)
    water |= small
    out[water] = W
    return majority3(out)


def majority3(cls: np.ndarray, k: int = 5) -> np.ndarray:
    """3 x 3 mode filter: takes the salt and pepper out of a per-pixel map."""
    counts = np.stack([ndimage.uniform_filter((cls == i).astype("float32"), 3) for i in range(k)])
    best = counts.argmax(0).astype("uint8")
    keep = counts.max(0) < 4.5 / 9  # no clear majority: keep the pixel's own class
    return np.where(keep, cls, best)
