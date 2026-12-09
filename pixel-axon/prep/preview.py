"""Quick matplotlib checks of every grid that exists, side by side.

    SITE=center-city python prep/preview.py     # all panels -> data/<site>/grid/preview.png
    python prep/preview.py --zoom 700 400 300   # a 300 px window at row 700, col 400

Look for: the same roofs in the photo, HAG and class panels (alignment), a north-up map
(river at the top), and no seams between NAIP quarter-quads or lidar tiles.
"""

from __future__ import annotations

import argparse
import json

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
from matplotlib.colors import ListedColormap  # noqa: E402

from common import GRID, has_grid, read_grid  # noqa: E402
from config import CLASSES, NODATA, PALETTE  # noqa: E402

CLASS_CMAP = ListedColormap([PALETTE[c][2] for c in CLASSES])


def hillshade(z: np.ndarray, az: float = 315, alt: float = 45, res: float = 0.6) -> np.ndarray:
    gy, gx = np.gradient(z, res)
    slope = np.arctan(np.hypot(gx, gy))
    aspect = np.arctan2(-gx, gy)
    a, e = np.radians(az), np.radians(alt)
    return np.clip(np.sin(e) * np.cos(slope) + np.cos(e) * np.sin(slope) * np.cos(a - aspect), 0, 1)


def panels() -> list[tuple[str, np.ndarray, dict]]:
    out = []
    if has_grid("naip"):
        n = read_grid("naip").astype("float32")
        out.append(("NAIP 2022 true colour", np.moveaxis(n[:3], 0, -1) / 255, {}))
        out.append(("False colour (NIR, R, G)", np.moveaxis(n[[3, 0, 1]], 0, -1) / 255, {}))
        ndvi = (n[3] - n[0]) / (n[3] + n[0] + 1e-6)
        out.append(("NDVI", ndvi, {"cmap": "RdYlGn", "vmin": -0.3, "vmax": 0.6}))
    if has_grid("dtm"):
        d = read_grid("dtm")
        out.append((f"DTM {d.min():.0f}-{d.max():.0f} m, hillshade", hillshade(d), {"cmap": "gray"}))
    if has_grid("hag"):
        out.append(("Height above ground, m", read_grid("hag"), {"cmap": "magma", "vmin": 0, "vmax": 30}))
    if has_grid("lidar_class"):
        lc = read_grid("lidar_class").astype(float)
        out.append(("Lidar class of top point (1 unclass, 2 ground, 9 water, 17 bridge)", lc,
                    {"cmap": "tab20", "vmin": 0, "vmax": 20, "interpolation": "nearest"}))
    src = json.loads((GRID / "sources.json").read_text()) if (GRID / "sources.json").exists() else {}
    for name, title in [("model_class", f"Model class: {src.get('model', {}).get('label', '?')}"),
                        ("uvm_class", f"City map class: {src.get('city', {}).get('label', '?')}"),
                        ("class", "Final class (shown)")]:
        if has_grid(name):
            a = read_grid(name).astype(float)
            a[a == NODATA] = np.nan
            out.append((title, a, {"cmap": CLASS_CMAP, "vmin": -0.5, "vmax": 4.5, "interpolation": "nearest"}))
    if has_grid("disagree"):
        d = read_grid("disagree").astype(float)
        out.append(("Disagreement (1 core, 2 edge)", d, {"cmap": ListedColormap(["#0E0E12", "#FF3CAC", "#7A2E5C"]),
                                                          "vmin": -0.5, "vmax": 2.5, "interpolation": "nearest"}))
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--zoom", nargs=3, type=int, metavar=("ROW", "COL", "SIZE"))
    ap.add_argument("--out")
    a = ap.parse_args()
    ps = panels()
    cols = 3
    rows = -(-len(ps) // cols)
    fig, axs = plt.subplots(rows, cols, figsize=(cols * 6, rows * 6))
    for ax, (title, img, kw) in zip(np.atleast_1d(axs).ravel(), ps):
        if a.zoom:
            r, c, s = a.zoom
            img = img[r : r + s, c : c + s]
        ax.imshow(img, **kw)
        ax.set_title(title, fontsize=10)
        ax.set_xticks([])
        ax.set_yticks([])
    for ax in np.atleast_1d(axs).ravel()[len(ps) :]:
        ax.axis("off")
    fig.tight_layout()
    out = a.out or GRID / ("preview_zoom.png" if a.zoom else "preview.png")
    fig.savefig(out, dpi=70)
    print(out)


if __name__ == "__main__":
    main()
