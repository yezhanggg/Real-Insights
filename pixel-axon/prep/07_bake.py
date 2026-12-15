"""Step 7: bake the voxel table.

  web      1.8 m voxels (3 x 3 blocks): data/<site>/out/voxels.bin + meta.json + terrain.bin + naip.jpg,
           copied to web/public/data/<site>/, and web/public/data/sites.json (every baked site, in
           config.SITES order: the first one not "hidden" is the viewer's default)
  blender  0.6 m voxels (native): data/<site>/out/voxels_06.npz

Downsampling: mode of the class, mean of the colours, max of HAG, mean of the DTM.
Water gets one flat level per water body. Bridge decks float at deck height instead of
standing on the river. Shades are dithered with an 8 x 8 Bayer matrix within each class.
Jitter (smooth simplex noise) is stored, not applied: the shader and Blender add it, so it
can be switched off.

Each voxel (web binary, every field its own typed array, 4-byte aligned, back to back):
  cell     uint16 x 2  col, row on the voxel grid (row 0 = north edge)
  ground   uint16      cm above the box's lowest ground (base of the column)
  height   uint16      cm, column height: HAG for tree and building, 0.3 m for flat classes
  hag      uint16      cm, max HAG of the block (the column height if the other source calls it tall)
  cls      uint8       shown class 0..4 (CLASSES)
  cls_model, cls_city  uint8, 255 = no data
  shade    uint8       dithered palette index within the class, 0..3
  rgb      uint8 x 3   NAIP true colour, mean of the block
  nir      uint8       NAIP near infrared
  flags    uint8       bit 0 disagree core, 1 disagree edge, 2 both sources have data, 3 bridge deck
  seed     uint8       random, drives the per-voxel noise
  jit      int8        smooth noise -127..127 for height and brightness jitter
  prob     uint8       model's max probability x 255 (hook for an uncertainty shimmer)
"""

from __future__ import annotations

import argparse
import json
import shutil

import numpy as np
import opensimplex
from PIL import Image
from scipy import ndimage

from common import BBOX_LONLAT, GRID, MAXY, MINX, OUT, has_grid, landmark_rc, read_grid
from config import (BUILDING_HAG_CAP, CLASSES, CRS, DISAGREE, FLAT_HEIGHT, GAP, JITTER, LABELS, LANDMARKS, N_PIX,
                    N_SHADES, NODATA, PALETTE, RES, SITE, SITES, TERRAIN_EXPLODED, WEB_BLOCK, WEB_DATA, S)

W_, H_, O_, T_, B_ = range(5)
BRIDGE = 17
DECK_M = 1.5


def bayer(n: int) -> np.ndarray:
    if n == 1:
        return np.array([[0]])
    b = bayer(n // 2)
    return np.block([[4 * b, 4 * b + 2], [4 * b + 3, 4 * b + 1]])


B8 = (bayer(8) + 0.5) / 64.0  # thresholds in (0, 1)


def blocks(a: np.ndarray, b: int) -> np.ndarray:
    """(N, N) -> (N/b, N/b, b*b) view of each block's pixels."""
    n = a.shape[0] // b
    return a[: n * b, : n * b].reshape(n, b, n, b).swapaxes(1, 2).reshape(n, n, b * b)


def bmode(a: np.ndarray, b: int, k: int = 5) -> np.ndarray:
    """Mode of 0..k-1 per block; 255 (no data) wins only if it is the majority."""
    if b == 1:
        return a.copy()
    bl = blocks(a, b)
    counts = np.stack([(bl == i).sum(-1) for i in range(k)])
    out = counts.argmax(0).astype("uint8")
    out[(bl == NODATA).sum(-1) * 2 > b * b] = NODATA
    return out


def flatten_water(dtm: np.ndarray, water: np.ndarray) -> tuple[np.ndarray, list[float]]:
    """One level per water body (median of the lidar terrain over it): no ripples on the river."""
    lab, n = ndimage.label(water, np.ones((3, 3)))
    out = dtm.copy()
    levels = []
    sizes = ndimage.sum(water, lab, range(1, n + 1))
    big = np.isin(lab, np.flatnonzero(sizes > 50_000) + 1)  # the rivers: one pool level
    pool = float(np.median(dtm[big])) if big.any() else None
    for i, sl in enumerate(ndimage.find_objects(lab), start=1):
        m = lab[sl] == i
        lvl = pool if (pool is not None and sizes[i - 1] > 50_000) else float(np.median(dtm[sl][m]))
        out[sl][m] = lvl
        if m.sum() > 1000 and round(lvl, 2) not in levels:
            levels.append(round(lvl, 2))
    return out, levels


def bake(b: int, px: dict[str, np.ndarray], rng: np.random.Generator) -> dict[str, np.ndarray]:
    n = N_PIX // b
    rows, cols = np.mgrid[0:n, 0:n]
    cls = bmode(px["cls"], b)
    out = {
        "col": cols.ravel().astype("uint16"),
        "row": rows.ravel().astype("uint16"),
        "cls": cls.ravel(),
        "cls_model": bmode(px["model"], b).ravel(),
        "cls_city": bmode(px["city"], b).ravel(),
    }
    mean = (lambda a: blocks(a, b).mean(-1)) if b > 1 else (lambda a: a.astype("float64"))
    mx = (lambda a: blocks(a, b).max(-1)) if b > 1 else (lambda a: a)
    cnt = (lambda m: blocks(m, b).sum(-1)) if b > 1 else (lambda m: m.astype(int))

    ground = mean(px["dtm"])
    hag_tree, hag_bldg = mx(px["hag"]), mx(px["hag_bldg"])
    height = np.full(cls.shape, FLAT_HEIGHT, "float64")
    height = np.where(cls == T_, np.maximum(hag_tree, FLAT_HEIGHT), height)
    height = np.where(cls == B_, np.maximum(hag_bldg, FLAT_HEIGHT), height)
    # bridge decks: lift the voxel to the deck instead of a wall from the river up
    deck = (cnt(px["bridge"]) * 3 >= b * b) & (hag_tree > 3)
    ground = np.where(deck, ground + hag_tree - DECK_M, ground)
    height = np.where(deck, DECK_M, height)
    out["ground_m"] = ground.ravel()
    out["height_m"] = height.ravel()
    out["hag_m"] = np.minimum(np.where(deck, DECK_M, hag_tree), BUILDING_HAG_CAP).ravel()  # for the other source

    rgb = np.stack([mean(px["naip"][i]) for i in range(3)], -1)
    out["rgb"] = np.clip(np.rint(rgb), 0, 255).astype("uint8").reshape(-1, 3)
    out["nir"] = np.clip(np.rint(mean(px["naip"][3])), 0, 255).astype("uint8").ravel()
    out["prob"] = np.clip(np.rint(mean(px["prob"])), 0, 255).astype("uint8").ravel()

    # dither: photo brightness -> 4 shades within each class, Bayer thresholds by voxel position
    lum = (0.299 * rgb[..., 0] + 0.587 * rgb[..., 1] + 0.114 * rgb[..., 2]) / 255.0
    shade = np.zeros(cls.shape, "uint8")
    thr = B8[rows % 8, cols % 8] - 0.5
    for k in range(5):
        m = cls == k
        if not m.any():
            continue
        lo, hi = np.percentile(lum[m], [2, 98])
        s = (lum[m] - lo) / max(hi - lo, 1e-6)
        shade[m] = np.clip(np.floor((s + thr[m] / N_SHADES) * N_SHADES), 0, N_SHADES - 1)
    out["shade"] = shade.ravel()

    # jitter field, in metres so 0.6 m and 1.8 m voxels share it
    f = JITTER["freq"] / (WEB_BLOCK * RES)
    axis = (np.arange(n) + 0.5) * b * RES * f
    opensimplex.seed(JITTER["seed"])
    nx = opensimplex.noise2array(axis, axis)  # (rows, cols)
    out["jit"] = np.clip(np.rint(nx * 127), -127, 127).astype("int8").ravel()

    core = cnt(px["dis"] == 1) >= (2 if b > 1 else 1)
    edge = (cnt(px["dis"] == 2) >= (2 if b > 1 else 1)) & ~core
    both = cnt(px["city"] != NODATA) * 2 > b * b
    flags = core * 1 | edge * 2 | both * 4 | deck * 8
    out["flags"] = flags.astype("uint8").ravel()
    out["seed"] = rng.integers(0, 256, n * n, dtype=np.uint8)
    return out


def write_web(v: dict[str, np.ndarray], gmin: float, extra: dict, b: int) -> dict:
    """voxels.bin + meta.json. Voxels sorted by class, so each layer is a contiguous range."""
    order = np.lexsort((v["col"], v["row"], v["cls"]))
    fields = [
        ("cell", "uint16", 2, np.stack([v["col"], v["row"]], 1)),
        ("ground", "uint16", 1, np.clip(np.rint((v["ground_m"] - gmin) * 100), 0, 65535).astype("uint16")),
        ("height", "uint16", 1, np.clip(np.rint(v["height_m"] * 100), 0, 65535).astype("uint16")),
        ("hag", "uint16", 1, np.clip(np.rint(v["hag_m"] * 100), 0, 65535).astype("uint16")),
        ("cls", "uint8", 1, v["cls"]),
        ("cls_model", "uint8", 1, v["cls_model"]),
        ("cls_city", "uint8", 1, v["cls_city"]),
        ("shade", "uint8", 1, v["shade"]),
        ("rgb", "uint8", 3, v["rgb"]),
        ("nir", "uint8", 1, v["nir"]),
        ("flags", "uint8", 1, v["flags"]),
        ("seed", "uint8", 1, v["seed"]),
        ("jit", "int8", 1, v["jit"]),
        ("prob", "uint8", 1, v["prob"]),
    ]
    buf, table, off = bytearray(), [], 0
    for name, dt, comp, arr in fields:
        a = np.ascontiguousarray(np.asarray(arr)[order], dtype=dt)
        raw = a.tobytes()
        table.append({"name": name, "type": dt, "components": comp, "offset": off, "bytes": len(raw)})
        buf += raw
        pad = (-len(raw)) % 4
        buf += b"\0" * pad
        off += len(raw) + pad
    (OUT / "voxels.bin").write_bytes(bytes(buf))
    cls_sorted = v["cls"][order]
    layers = []
    for k, c in enumerate(CLASSES):
        idx = np.flatnonzero(cls_sorted == k)
        layers.append({"index": k, "key": c, "label": LABELS[c], "layer": k + 1, "start": int(idx[0]) if len(idx) else 0,
                       "count": int(len(idx)), "palette": PALETTE[c]})
    meta = {
        "format": "pixel-axon voxels v1",
        "site": {"id": SITE, "name": S["name"], "city": S["city"]},
        "count": int(len(order)),
        "grid": {"cols": N_PIX // b, "rows": N_PIX // b, "voxel_m": b * RES, "pixel_m": RES, "block": b,
                 "origin_xy": [MINX, MAXY], "crs": CRS, "bbox_lonlat": BBOX_LONLAT,
                 "axes": "x = col * voxel_m (east), y = up, z = row * voxel_m (south). North is -z."},
        "ground_min_m": round(gmin, 2),
        "fields": table,
        "layers": layers,
        "classes": CLASSES,
        "disagree": DISAGREE,
        "explode": {"gap_m": GAP, "terrain_exploded": TERRAIN_EXPLODED, "flat_height_m": FLAT_HEIGHT},
        "jitter": JITTER,
        **extra,
    }
    (OUT / "meta.json").write_text(json.dumps(meta, indent=1, default=float))
    return meta


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--skip-blender", action="store_true", help="web grid only (faster)")
    a = ap.parse_args()
    rng = np.random.default_rng(7)

    cls = read_grid("class")
    hag = read_grid("hag").astype("float64")
    hag_med = ndimage.median_filter(hag, 3)  # steep-slope HAG is noisy at the base of walls
    lidar_cls = read_grid("lidar_class")
    water = cls == W_
    dtm, levels = flatten_water(read_grid("dtm").astype("float64"), water)
    px = {
        "cls": cls,
        "model": read_grid("model_class"),
        "city": read_grid("uvm_class"),
        "dis": read_grid("disagree"),
        "naip": read_grid("naip").astype("float64"),
        "dtm": dtm,
        "hag": hag,
        "hag_bldg": np.minimum(np.where(cls == B_, hag_med, hag), BUILDING_HAG_CAP),
        "bridge": ndimage.binary_dilation(lidar_cls == BRIDGE, iterations=2),
        "prob": read_grid("model_prob").astype("float64") if has_grid("model_prob") else np.full(cls.shape, 255.0),
    }
    gmin = float(np.floor(dtm.min()))

    sources = json.loads((GRID / "sources.json").read_text())
    stats = json.loads((GRID / "stats.json").read_text())
    lm = {}
    for name, (kind, raw_pts) in LANDMARKS.items():  # (row, col) at 0.6 m -> metres, with ground height along the line
        pts = landmark_rc(kind, raw_pts)
        line = []
        for (r0, c0), (r1, c1) in zip(pts[:-1], pts[1:]):
            steps = max(2, int(np.hypot(r1 - r0, c1 - c0) / 5))
            for t in np.linspace(0, 1, steps, endpoint=False):
                r, c = r0 + (r1 - r0) * t, c0 + (c1 - c0) * t
                g = dtm[int(min(r, N_PIX - 1)), int(min(c, N_PIX - 1))] - gmin
                line.append([round(c * RES, 2), round(g, 2), round(r * RES, 2)])
        r, c = pts[-1]
        line.append([round(c * RES, 2), round(dtm[int(min(r, N_PIX - 1)), int(min(c, N_PIX - 1))] - gmin, 2),
                     round(r * RES, 2)])
        lm[name] = line

    # web grid
    b = WEB_BLOCK
    v = bake(b, px, rng)
    n = N_PIX // b
    terrain = blocks(px["dtm"], b).mean(-1) - gmin
    (OUT / "terrain.bin").write_bytes(np.clip(np.rint(terrain * 100), 0, 65535).astype("<u2").tobytes())
    naip = read_grid("naip")
    Image.fromarray(np.moveaxis(naip[:3], 0, -1)).save(OUT / "naip.jpg", quality=84, optimize=True)
    extra = {
        "terrain": {"file": "terrain.bin", "type": "uint16", "unit": "cm", "cols": n, "rows": n, "cell_m": b * RES},
        "photo": {"file": "naip.jpg", "px": N_PIX, "pixel_m": RES},
        "water_levels_m": [round(x - gmin, 2) for x in levels],
        "landmarks": lm,
        "sources": sources,
        "stats": stats,
    }
    meta = write_web(v, gmin, extra, b)
    flags = v["flags"]
    print(f"web: {meta['count']:,} voxels of {b * RES:.1f} m, "
          f"{(flags & 1).astype(bool).sum():,} core and {(flags & 2).astype(bool).sum():,} edge disagreement voxels, "
          f"{(flags & 8).astype(bool).sum():,} bridge deck voxels; voxels.bin {(OUT / 'voxels.bin').stat().st_size / 1e6:.1f} MB")
    print("layers:", {l["key"]: l["count"] for l in meta["layers"]}, "water levels (m above box min):",
          extra["water_levels_m"])
    web = WEB_DATA / SITE
    web.mkdir(parents=True, exist_ok=True)
    files = ("voxels.bin", "meta.json", "terrain.bin", "naip.jpg")
    for f in files:
        shutil.copy(OUT / f, web / f)
        old = WEB_DATA / f  # the single-site layout before sites.json
        if old.exists():
            old.unlink()
            print("removed the old single-site file", old)
    # "hidden": true keeps a site off the viewer's place switch (and never its default) while ?site=<id> still
    # opens it. Set it in config.SITES, or by hand in sites.json: a re-bake keeps the flag it finds there.
    try:
        was = {s["id"]: s for s in json.loads((WEB_DATA / "sites.json").read_text())}
    except (OSError, ValueError, KeyError, TypeError):
        was = {}
    sites = []
    for k, v in SITES.items():
        if not (WEB_DATA / k / "meta.json").exists():
            continue
        site = {"id": k, "name": v["name"], "city": v["city"]}
        if v.get("hidden", was.get(k, {}).get("hidden")):
            site["hidden"] = True
        sites.append(site)
    (WEB_DATA / "sites.json").write_text(json.dumps(sites, indent=1) + "\n")
    print("copied to", web, "| sites.json:", [s["id"] for s in sites])

    if a.skip_blender:
        return
    v6 = bake(1, px, rng)
    np.savez_compressed(
        OUT / "voxels_06.npz",
        voxel_m=np.float32(RES),
        col=v6["col"], row=v6["row"],
        ground=(v6["ground_m"] - gmin).astype("float32"), height=v6["height_m"].astype("float32"),
        cls=v6["cls"], cls_model=v6["cls_model"], cls_city=v6["cls_city"], shade=v6["shade"],
        rgb=v6["rgb"], nir=v6["nir"], flags=v6["flags"], seed=v6["seed"], jit=v6["jit"],
        palette=np.array([[int(h[1:], 16) for h in PALETTE[c]] for c in CLASSES], dtype="int64"),
        gap=np.float32(GAP), terrain_exploded=np.float32(TERRAIN_EXPLODED),
        landmarks=json.dumps(lm),
    )
    print(f"blender: {len(v6['cls']):,} voxels of {RES} m -> voxels_06.npz "
          f"{(OUT / 'voxels_06.npz').stat().st_size / 1e6:.0f} MB")


if __name__ == "__main__":
    main()
