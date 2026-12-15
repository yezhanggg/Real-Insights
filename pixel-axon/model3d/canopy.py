"""Measured tree canopy for the sun tool's shadows (method: content/methods/sunlight-hours.md).

    SITE=center-city .venv/bin/python model3d/canopy.py

The viewer used to shade with the tree layer's crowns (inventory points with crowns sized from trunk size, plus
lidar peaks), which are drawn shapes, not measured ones. This writes a 1 m canopy grid over the box, every cell
measured:

- Where the canopy is (leaf-on): the UVM / City of Philadelphia 2018 land cover, class "tree canopy" (2 ft, from
  2017 NAIP and 2018 lidar; site grid copy data/<site>/grid/uvm_class.tif), or green in NAIP 2022 (2022-05-10)
  near-infrared (NDVI over trees.py's NDVI_MIN), so trees that grew since 2018 count; and
- where the 2024 lidar finds something at least MIN_H above the ground within a metre (USGS 3DEP
  PA_17County_D24, flown 2024-12-17..2025-04-02, leaf-off): trees cut down since 2018 drop out, and so do lawns;
- outside the City building footprints (grown 2 m, as trees.py: facade returns spill past them), and
- over ground the lidar reaches (a ground return within a metre): leaf-off pulses get through a crown to the ground,
  not through a roof, so roof gardens and buildings missing from the footprints drop out.

Each canopy cell gets, from the 2024 lidar returns in it (height above the lidar ground):
- top: the 95th percentile of its returns over MIN_H (the branch tips, leaf-off; leaves sit at about the same
  height; a stray return, a bird or a facade echo, cannot lift it), and
- base: the 10th percentile of the returns over MIN_H (the bottom of the branches: under it the sun gets through
  between trunks). Cells with too few returns take the mean of their canopy neighbours (5 x 5).

For comparison only (not used), the Meta / WRI High Resolution Canopy Height Map (Tolan et al. 2024, 1 m, from
Maxar imagery; s3://dataforgood-fb-data/forests/v1/alsgedi_global_v6_float) is read over the box, with its imagery
dates, and its agreement is written to canopy.json.

Writes data/<site>/model3d/canopy.png + canopy.json and the web copies (web/public/data/<site>/model/):
canopy.png is RGB, 999 x 999 (1 m, row 0 at the north edge, column 0 at the west edge of the box):
  R = top above the ground in 0.2 m (0: no canopy), G = base above the ground in 0.2 m,
  B = the ground above the model's y = 0 (ground_min) in 0.1 m.
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import laspy
import numpy as np
import rasterio
import requests
from PIL import Image
from rasterio.transform import Affine
from rasterio.warp import Resampling, reproject
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import CX, CY, RAW, SIZE, WEB, WORK, Grid, read_geojson_local, rasterize  # noqa: E402
from frame import ground_min, lidar  # noqa: E402
from trees import NDVI_MIN  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402

MIN_H = 2.5  # m above ground: lower is shrubs, cars, people (trees.py's lidar tree threshold)
BASE_PCT = 10  # percentile of the returns over MIN_H that marks the bottom of the crown
MAX_H = 45.0  # m: trees.py's cap on the lidar canopy; taller cells are structures (towers missing from the footprints,
# facade echoes): the tops fall away past about 30 m, then a separate cluster sits at 48 m and up
MIN_RETURNS = 4  # returns over MIN_H a cell needs for its own base
NOISE = (7, 18)
TOP_PCT = 95  # percentile of the returns over MIN_H that marks the top of the crown
BLD_GROW_M = 2.0  # m the footprints are grown by (facade returns)
TOP_UNIT, GROUND_UNIT = 0.2, 0.1  # m per PNG step
META = "https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float"
SRC = RAW / "canopy_src"


def quadkey(lon: float, lat: float, z: int = 9) -> str:
    n = 2 ** z
    x = int((lon + 180) / 360 * n)
    y = int((1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n)
    return "".join(str(((x >> (i - 1)) & 1) + 2 * ((y >> (i - 1)) & 1)) for i in range(z, 0, -1))


def meta_chm(g: Grid) -> tuple[np.ndarray | None, dict]:
    """Meta / WRI canopy height over the box on the 1 m grid (m), read from the cloud GeoTIFF by range requests."""
    from pyproj import Transformer

    lon, lat = Transformer.from_crs(config.CRS, 4326, always_xy=True).transform(CX, CY)
    qk = quadkey(lon, lat)
    info = {"what": "Meta / WRI High Resolution Canopy Height Map v1 (Tolan et al. 2024, Remote Sensing of Environment "
                    "300:113888), 1 m, from Maxar imagery", "url": f"{META}/chm/{qk}.tif", "licence": "CC BY 4.0"}
    dst = np.zeros((g.n, g.n), np.float32)
    try:
        with rasterio.open(f"/vsicurl/{META}/chm/{qk}.tif") as s:
            reproject(rasterio.band(s, 1), dst, dst_transform=Affine(g.res, 0, CX + g.e0, 0, -g.res, CY + g.n0),
                      dst_crs=config.CRS, resampling=Resampling.bilinear)
    except Exception as e:  # noqa: BLE001
        info["error"] = f"{type(e).__name__}: {e}"
        return None, info
    # imagery dates over the box (the tile's metadata polygons)
    SRC.mkdir(parents=True, exist_ok=True)
    p = SRC / f"meta_{qk}.geojson"
    if not p.exists():
        r = requests.get(f"{META}/metadata/{qk}.geojson", timeout=300)
        if r.ok:
            p.write_bytes(r.content)
    if p.exists():
        from shapely.geometry import box as sbox, shape

        ll = Transformer.from_crs(config.CRS, 4326, always_xy=True)
        xs, ys = ll.transform([CX - SIZE / 2, CX + SIZE / 2], [CY - SIZE / 2, CY + SIZE / 2])
        b = sbox(min(xs), min(ys), max(xs), max(ys))
        share: dict[str, float] = {}
        for f in json.loads(p.read_text())["features"]:
            gm = shape(f["geometry"])
            if gm.intersects(b):
                a = gm.intersection(b).area / b.area
                share[f["properties"]["acq_date"]] = share.get(f["properties"]["acq_date"], 0) + a
        info["imagery_dates"] = {k: round(v, 3) for k, v in sorted(share.items(), key=lambda kv: -kv[1]) if v > 0.001}
    return dst, info


def to_grid(path: Path, g: Grid, fn, resampling=Resampling.average) -> np.ndarray:
    """A site-grid raster (0.6 m) through fn, averaged onto the 1 m grid."""
    with rasterio.open(path) as s:
        src = fn(s).astype(np.float32)
        dst = np.zeros((g.n, g.n), np.float32)
        reproject(src, dst, src_transform=s.transform, src_crs=s.crs,
                  dst_transform=Affine(g.res, 0, CX + g.e0, 0, -g.res, CY + g.n0), dst_crs=s.crs, resampling=resampling)
    return dst


def main() -> None:
    t0 = time.time()
    g = Grid(1.0, 0.0)  # 999 x 999 over the box
    n = g.n
    L = lidar()
    gmin = ground_min()
    dtm = L["dtm"]
    k = int(round(L["coarse"].pad / L["coarse"].res))
    dtm = dtm[k:k + n, k:k + n].astype(np.float32)  # the coarse grid is 1 m too: the same cells, less the pad

    # buildings (City footprints, grown a metre)
    fps = read_geojson_local(RAW / "city_buildings.geojson", buffer=5)
    bld = ndimage.binary_dilation(rasterize([gm for gm, _ in fps], g, values=[1] * len(fps), dtype="uint8") > 0, iterations=int(BLD_GROW_M / g.res))

    # leaf-on evidence: UVM 2018 tree canopy (site grid class 3 = tree), NAIP 2022 NDVI
    uvm = to_grid(config.GRID / "uvm_class.tif", g, lambda s: s.read(1) == 3) >= 0.5

    def ndvi(s):
        r, nir = s.read(1).astype(np.float32), s.read(4).astype(np.float32)
        return (nir - r) / np.maximum(nir + r, 1)

    green = to_grid(config.GRID / "naip.tif", g, ndvi) > NDVI_MIN
    leafon = uvm | green

    # the 2024 lidar: highest return and the returns over MIN_H, per 1 m cell, above the lidar ground
    files = sorted((RAW / "lidar2024").glob("USGS_LPC_*.laz"))
    files = [f for f in files if " " not in f.name]  # not Finder's "... 2.laz" duplicates
    top = np.zeros(n * n, np.float32)
    gcount = np.zeros(n * n, np.int32)
    cells, hags = [], []
    for f in files:
        with laspy.open(f) as rd:
            for pts in rd.chunk_iterator(4_000_000):
                e, nn = np.asarray(pts.x) - CX, np.asarray(pts.y) - CY
                r = np.floor((g.n0 - nn) / g.res).astype(np.int64)
                c = np.floor((e - g.e0) / g.res).astype(np.int64)
                ok = (r >= 0) & (r < n) & (c >= 0) & (c < n) & ~np.isin(np.asarray(pts.classification), NOISE)
                r, c = r[ok], c[ok]
                h = np.asarray(pts.z, np.float32)[ok] - dtm[r, c]
                gnd = np.asarray(pts.classification)[ok] == 2
                np.add.at(gcount, (r * n + c)[gnd], 1)
                keep = ~bld[r, c]
                r, c, h = r[keep], c[keep], h[keep]
                cell = r * n + c
                np.maximum.at(top, cell, h)
                hi = h >= MIN_H
                cells.append(cell[hi].astype(np.int32))
                hags.append(h[hi])
        print(f"  {f.name}: {time.time() - t0:.0f} s")
    lid = top.reshape(n, n) >= MIN_H
    reach = ndimage.binary_dilation(gcount.reshape(n, n) > 0, iterations=1)
    canopy = leafon & ndimage.binary_dilation(lid, iterations=1) & ~bld & reach
    canopy = ndimage.binary_opening(canopy, structure=np.ones((2, 2)))  # single-cell specks: poles, wires, signs

    # base: the BASE_PCT percentile of each cell's returns over MIN_H
    cs, hs = np.concatenate(cells), np.concatenate(hags)
    order = np.lexsort((hs, cs))
    cs, hs = cs[order], hs[order]
    first = np.r_[0, np.flatnonzero(np.diff(cs)) + 1]
    cnt = np.diff(np.r_[first, len(cs)])
    base = np.full(n * n, np.nan, np.float32)
    own = cnt >= MIN_RETURNS
    base[cs[first[own]]] = hs[first[own] + (cnt[own] * BASE_PCT // 100)]
    base = base.reshape(n, n)
    # top: the TOP_PCT percentile of the same returns (cells with one return keep it)
    top = np.zeros(n * n, np.float32)
    top[cs[first]] = hs[first + np.minimum(cnt - 1, (cnt * TOP_PCT) // 100)]
    top = top.reshape(n, n)

    # cells of the canopy without a top or base of their own: the mean of their canopy neighbours (5 x 5)
    def fill(a: np.ndarray, have: np.ndarray) -> np.ndarray:
        num = ndimage.uniform_filter(np.where(have, a, 0).astype(np.float64), 5)
        den = ndimage.uniform_filter(have.astype(np.float64), 5)
        return np.where(have, a, np.where(den > 0, num / np.maximum(den, 1e-9), np.nan)).astype(np.float32)

    top_c = fill(top, canopy & lid)
    base_c = fill(base, canopy & np.isfinite(base))
    tall = canopy & np.isfinite(top_c) & (top_c > MAX_H)
    tall = ndimage.binary_dilation(tall, iterations=2) & canopy  # with the cells around them (their edges)
    canopy &= np.isfinite(top_c) & (top_c >= MIN_H) & ~tall
    base_c = np.where(np.isfinite(base_c), base_c, MIN_H)
    base_c = np.clip(np.minimum(base_c, top_c - 1.0), MIN_H * 0.8, None)  # at least a metre of crown
    base_c = np.where(canopy, ndimage.median_filter(np.where(canopy, base_c, 0), 3), 0)
    base_c = np.minimum(np.maximum(base_c, MIN_H * 0.8), top_c - 1.0)
    top_c = np.where(canopy, top_c, 0)
    base_c = np.where(canopy, base_c, 0)

    ground = dtm - gmin
    img = np.zeros((n, n, 3), np.uint8)
    img[..., 0] = np.where(canopy, np.clip(np.round(top_c / TOP_UNIT), 1, 255), 0)
    img[..., 1] = np.where(canopy, np.clip(np.round(base_c / TOP_UNIT), 0, 254), 0)
    img[..., 2] = np.clip(np.round(ground / GROUND_UNIT), 0, 255)

    # the Meta / WRI map, for comparison
    meta, meta_info = meta_chm(g)
    cmp = {}
    if meta is not None:
        mcan = (meta >= MIN_H) & ~bld
        both = canopy & mcan
        cmp = {
            "meta_canopy_m2": int(mcan.sum()),
            "overlap_m2": int(both.sum()),
            "iou": round(float(both.sum() / max(1, (canopy | mcan).sum())), 3),
            "median_top_ours_m": round(float(np.median(top_c[both])), 1) if both.any() else None,
            "median_top_meta_m": round(float(np.median(meta[both])), 1) if both.any() else None,
            "mean_abs_diff_m": round(float(np.mean(np.abs(top_c[both] - meta[both]))), 1) if both.any() else None,
        }

    stats = {
        "canopy_m2": int(canopy.sum()),
        "canopy_share": round(float(canopy.mean()), 4),
        "uvm_2018_tree_m2": int((uvm & ~bld).sum()),
        "naip_2022_green_m2": int((green & ~bld).sum()),
        "dropped_no_ground_return_m2": int((leafon & ndimage.binary_dilation(lid, iterations=1) & ~bld & ~reach).sum()),
        "dropped_taller_than_max_m2": int(tall.sum()),
        "dropped_no_2024_return_m2": int((leafon & ~bld & ~ndimage.binary_dilation(lid, iterations=1)).sum()),
        "cells_own_base_share": round(float((canopy & np.isfinite(base)).sum() / max(1, canopy.sum())), 3),
        "top_m": {q: round(float(np.percentile(top_c[canopy], p)), 1) for q, p in (("p10", 10), ("median", 50), ("p90", 90), ("max", 100))},
        "base_m": {q: round(float(np.percentile(base_c[canopy], p)), 1) for q, p in (("p10", 10), ("median", 50), ("p90", 90))},
        "ground_max_m": round(float(ground.max()), 2),
    }
    out = {
        "file": "canopy.png",
        "grid": {"cells": n, "res_m": g.res, "origin": "north-west corner of the box; row 0 north, column 0 west"},
        "encoding": {"R": f"top above ground, {TOP_UNIT} m steps (0 = no canopy)", "G": f"crown base above ground, {TOP_UNIT} m steps",
                     "B": f"ground above the model's y = 0, {GROUND_UNIT} m steps", "top_unit": TOP_UNIT, "ground_unit": GROUND_UNIT},
        "ground_min_m": gmin,
        "rules": {"min_h_m": MIN_H, "max_h_m": MAX_H, "base_percentile": BASE_PCT, "top_percentile": TOP_PCT, "min_returns": MIN_RETURNS,
                  "ndvi_min": NDVI_MIN, "building_grow_m": BLD_GROW_M},
        "sources": {
            "extent_2018": {"what": "Philadelphia Land Cover 2018, class tree canopy (University of Vermont Spatial Analysis Lab "
                                    "with the City of Philadelphia, 2018 Tree Canopy Assessment): 2 ft, from 2017 NAIP and 2018 lidar",
                            "credit": "City of Philadelphia and UVM Spatial Analysis Lab, via OpenDataPhilly and PASDA", "vintage": "2018"},
            "extent_2022": {"what": "USDA NAIP 2022 near-infrared (NDVI)", "vintage": "2022-05-10", "licence": "Public domain (USDA)"},
            "height": {"what": "USGS 3DEP lidar PA_17County_D24 (first and all returns minus the lidar ground), leaf-off",
                       "vintage": "2024-12-17..2025-04-02", "licence": "Public domain (USGS)"},
            "buildings": {"what": "City of Philadelphia building footprints (LI_BUILDING_FOOTPRINTS)", "vintage": "fetched 2026-12-08"},
            "comparison": meta_info,
        },
        "stats": stats,
        "meta_comparison": cmp,
        "built": time.strftime("%Y-%m-%d"),
    }
    for d in (WORK, WEB):
        d.mkdir(parents=True, exist_ok=True)
        Image.fromarray(img, "RGB").save(d / "canopy.png", optimize=True)
        (d / "canopy.json").write_text(json.dumps(out, indent=1))
    print(json.dumps({"stats": stats, "meta": cmp, "meta_dates": meta_info.get("imagery_dates")}, indent=1))
    print(f"wrote canopy.png ({(WEB / 'canopy.png').stat().st_size / 1e3:.0f} kB) and canopy.json, {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
