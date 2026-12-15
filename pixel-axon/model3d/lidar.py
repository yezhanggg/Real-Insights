"""Lidar rasters for the 3D model: DSM and per-class surfaces at 0.5 m, DTM at 1 m, on the local frame.

    SITE=center-city .venv/bin/python model3d/lidar.py [--source 2024|2015]

2024 (default): USGS 3DEP PA_17County_D24 LAZ tiles in model-raw/lidar2024/ (about 50 points/m²).
2015: the Entwine nodes already cached by prep/03_lidar.py (DelawareValley 2015, 11.7 points/m²); a fallback.

Writes data/<site>/model3d/lidar_<source>.npz:
  dsm   0.5 m, third-highest non-noise return of each cell (m, NAVD88): stray returns do not lift it
  dsmax 0.5 m, highest non-noise return (trees)
  bld   0.5 m, highest return classed building (6), NaN where none
  veg   0.5 m, highest return classed vegetation (3, 4, 5), NaN where none
  top2  0.5 m, swath-confirmed top: each flight line's highest return in the cell, then the second highest of
        those (NaN where one flight line or none saw the cell). A bird, a helicopter or a passing crane hook
        is seen by one flight line; a spire, mast or roof by every line that passes over it (accuracy.py)
  dtm   1.0 m, ground (2) and water (9), interpolated and lightly smoothed
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import laspy
import numpy as np
from scipy import ndimage
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import CX, CY, RAW, WORK, Grid  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402

PAD = 20.0
FINE = Grid(0.5, PAD)
COARSE = Grid(1.0, PAD)
NOISE = (7, 18)
RANKS = 8  # top returns per cell looked at for floating returns
FLOAT_GAP = 8.0  # m


def files_for(source: str) -> tuple[list[Path], str | None]:
    if source == "2024":
        fs = sorted(f for f in (RAW / "lidar2024").glob("*.laz") if " " not in f.name)  # not "x 2.laz" sync copies
        return fs, None  # UTM 18N (NAD83(2011)); treated as the grid CRS, see README
    fs = sorted((config.RAW / "ept" / config.LIDAR_PROJECT).glob("*.laz"))
    return fs, "EPSG:3857"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", choices=["2024", "2015"], default="2024")
    a = ap.parse_args()
    files, src_crs = files_for(a.source)
    if not files:
        raise SystemExit(f"no LAZ for {a.source}: run model3d/fetch.py --only lidar")
    tr = None
    if src_crs:
        from pyproj import Transformer

        tr = Transformer.from_crs(src_crs, config.CRS, always_xy=True)
    n = FINE.n
    dsm = np.full(n * n, -np.inf, np.float32)
    bld = np.full(n * n, -np.inf, np.float32)
    veg = np.full(n * n, -np.inf, np.float32)
    cnt = np.zeros(n * n, np.int32)
    gsum = np.zeros(COARSE.n ** 2, np.float64)
    gcnt = np.zeros(COARSE.n ** 2, np.int32)
    classes: dict[int, int] = {}
    t = time.time()
    total = 0
    all_cell, all_z, all_src = [], [], []  # for the robust surface (third-highest return per cell) and top2
    for f in files:
        with laspy.open(f) as rd:
            for pts in rd.chunk_iterator(4_000_000):
                x, y = np.asarray(pts.x), np.asarray(pts.y)
                if tr is not None:
                    x, y = tr.transform(x, y)
                e, nn = x - CX, y - CY
                z = np.asarray(pts.z, np.float32)
                cls = np.asarray(pts.classification, np.uint8)
                r, c = np.floor((FINE.n0 - nn) / FINE.res).astype(np.int64), np.floor((e - FINE.e0) / FINE.res).astype(np.int64)
                ok = (r >= 0) & (r < n) & (c >= 0) & (c < n) & ~np.isin(cls, NOISE)
                if not ok.any():
                    continue
                src = np.asarray(pts.point_source_id, np.int32)[ok]  # the flight line
                r, c, z, cls, e, nn = r[ok], c[ok], z[ok], cls[ok], e[ok], nn[ok]
                inbox = (np.abs(e) <= 499.5) & (np.abs(nn) <= 499.5)
                for k, v in zip(*np.unique(cls[inbox], return_counts=True)):
                    classes[int(k)] = classes.get(int(k), 0) + int(v)
                total += int(inbox.sum())
                cell = r * n + c
                all_cell.append(cell.astype(np.int32))
                all_z.append(z)
                all_src.append(src)
                np.maximum.at(dsm, cell, z)
                np.add.at(cnt, cell, 1)
                b = cls == 6
                np.maximum.at(bld, cell[b], z[b])
                v = np.isin(cls, (3, 4, 5))
                np.maximum.at(veg, cell[v], z[v])
                g = np.isin(cls, (2, 9))
                gr = np.floor((COARSE.n0 - nn[g]) / COARSE.res).astype(np.int64)
                gc = np.floor((e[g] - COARSE.e0) / COARSE.res).astype(np.int64)
                gok = (gr >= 0) & (gr < COARSE.n) & (gc >= 0) & (gc < COARSE.n)
                gcell = gr[gok] * COARSE.n + gc[gok]
                np.add.at(gsum, gcell, z[g][gok])
                np.add.at(gcnt, gcell, 1)
        print(f"  {f.name}: {time.time() - t:.0f} s")
    print(f"{total:,} points in the box ({total / 999 ** 2:.1f}/m²); classes {classes}")

    # DTM: mean ground per 1 m cell, linear between, nearest at the rim, light blur
    m = COARSE.n
    have = gcnt > 0
    idx = np.flatnonzero(have)
    gz = gsum[idx] / gcnt[idx]
    pr, pc = np.divmod(idx, m)
    rr, cc = np.divmod(np.arange(m * m), m)
    dtm = np.full(m * m, np.nan)
    dtm[idx] = gz
    miss = ~have
    dtm[miss] = LinearNDInterpolator(np.c_[pr, pc], gz)(rr[miss], cc[miss])
    hole = np.isnan(dtm)
    if hole.any():
        dtm[hole] = NearestNDInterpolator(np.c_[pr, pc], gz)(rr[hole], cc[hole])
    dtm = ndimage.gaussian_filter(dtm.reshape(m, m), 1.0).astype(np.float32)
    print(f"DTM: {have.mean():.0%} of 1 m cells hold ground; {dtm.min():.1f}..{dtm.max():.1f} m")

    def fill(a: np.ndarray) -> np.ndarray:
        a = a.reshape(n, n)
        return np.where(np.isfinite(a), a, np.nan).astype(np.float32)

    # robust surface: the third-highest return of each cell (two stray returns, birds or multipath
    # ghosts, cannot lift it); cells with fewer than three returns keep their highest
    cell_a, z_a = np.concatenate(all_cell), np.concatenate(all_z)
    src_a = np.concatenate(all_src)
    del all_cell, all_z, all_src
    # top2: each flight line's highest return per cell, then the second highest of those
    order = np.lexsort((z_a, src_a, cell_a))
    cs2, ss2, zs2 = cell_a[order], src_a[order], z_a[order]
    del order, src_a
    last = np.r_[np.flatnonzero((np.diff(cs2) != 0) | (np.diff(ss2) != 0)), len(cs2) - 1]
    cg, zg = cs2[last], zs2[last]  # one per (cell, flight line): its highest return
    del cs2, ss2, zs2
    o2 = np.lexsort((-zg, cg))
    cg, zg = cg[o2], zg[o2]
    first_g = np.r_[0, np.flatnonzero(np.diff(cg)) + 1]
    n_g = np.diff(np.r_[first_g, len(cg)])
    two = n_g >= 2
    top2 = np.full(n * n, np.nan, np.float32)
    top2[cg[first_g[two]]] = zg[first_g[two] + 1]
    print(f"top2: {two.mean():.1%} of the cells with returns were seen by two or more flight lines")
    del cg, zg, o2
    order = np.lexsort((-z_a, cell_a))
    cs, zs = cell_a[order], z_a[order]
    del order, cell_a, z_a
    first = np.r_[0, np.flatnonzero(np.diff(cs)) + 1]
    cnt_c = np.diff(np.r_[first, len(cs)])
    # the top RANKS returns of each cell, highest first (NaN where the cell has fewer)
    Z = np.full((len(first), RANKS), np.nan, np.float32)
    for r in range(RANKS):
        has = cnt_c > r
        Z[has, r] = zs[first[has] + r]
    # returns that float more than FLOAT_GAP above the next one down (haze, birds, multipath) are dropped:
    # the surface starts below the lowest such gap among the top returns
    start = np.zeros(len(first), np.int64)
    for r in range(RANKS - 1):
        start = np.where(Z[:, r] - Z[:, r + 1] > FLOAT_GAP, r + 1, start)
    pick = np.minimum(start + 2, cnt_c - 1)  # then the third-highest of what is left
    pick = np.where(pick < start, start, pick)
    surf = np.where(pick < RANKS, Z[np.arange(len(first)), np.minimum(pick, RANKS - 1)], np.nan)
    surf = np.where(np.isnan(surf), zs[first + np.minimum(cnt_c - 1, 2)], surf)
    print(f"surface: {int((start > 0).sum()):,} cells had floating returns above them")
    dsm3 = np.full(n * n, -np.inf, np.float32)
    dsm3[cs[first]] = surf
    del cs, zs
    dsmax = fill(dsm)  # plain highest return: trees keep their sparse crowns
    dsm = dsm3  # the robust surface: roofs
    dsm_f = fill(dsm)
    # empty 0.5 m cells (glass, dark roofs): the max of the 3 x 3 neighbours, then the DTM
    for _ in range(3):
        empty = np.isnan(dsm_f)
        if not empty.any():
            break
        nb = ndimage.maximum_filter(np.where(empty, -np.inf, dsm_f), 3)
        dsm_f = np.where(empty & np.isfinite(nb), nb, dsm_f)
    print(f"DSM: {np.isnan(dsm_f).mean():.2%} of 0.5 m cells still empty after filling")
    WORK.mkdir(parents=True, exist_ok=True)
    out = WORK / f"lidar_{a.source}.npz"
    np.savez_compressed(out, dsm=dsm_f, dsmax=dsmax, bld=fill(bld), veg=fill(veg), cnt=cnt.reshape(n, n).astype(np.int32),
                        top2=top2.reshape(n, n),
                        dtm=dtm, fine_res=FINE.res, coarse_res=COARSE.res, pad=PAD)
    meta = {"source": a.source, "files": [f.name for f in files], "points_in_box": total,
            "points_per_m2": round(total / 999 ** 2, 1), "classes": classes}
    (WORK / f"lidar_{a.source}.json").write_text(json.dumps(meta, indent=1))
    print(f"wrote {out} ({out.stat().st_size / 1e6:.0f} MB)")


if __name__ == "__main__":
    main()
