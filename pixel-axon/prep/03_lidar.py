"""Step 3: lidar terrain (DTM), height above ground (HAG) and lidar classes, on the grid.

Two sources for the site's 3DEP survey (config.SITES[site]["lidar_project"]):

  --source ept  (default) the USGS Entwine point cloud on the public AWS bucket. Only the octree
                nodes that touch the box are downloaded (cached in data/<site>/raw/ept/). DTM, HAG and
                classes are made from the points at the native 0.6 m grid.
  --source pc   the 2 m rasters on Planetary Computer (3dep-lidar-dtm, -hag, -classification),
                as in PROCESS.md 3.2. Needs usgslidareuwest.blob.core.windows.net.

Writes data/<site>/grid/dtm.tif (float32, m), hag.tif (float32, m, clipped to the site's hag_max),
lidar_class.tif (uint8, ASPRS class of the highest point in the pixel; 0 = no point),
lidar_density.tif (uint8, points per pixel, capped at 255).
"""

from __future__ import annotations

import argparse
import io
import json
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import laspy
import numpy as np
from pyproj import Transformer
from scipy import ndimage
from scipy.interpolate import LinearNDInterpolator, NearestNDInterpolator

from common import BOUNDS, GRID, MAXY, MINX, N_PIX, RAW, update_json, write_grid
from config import CRS, HAG_CLIP, LIDAR_EPT, LIDAR_PROJECT, RES, S

# ASPRS classes used below
GROUND, LOW_VEG, MED_VEG, HIGH_VEG, BUILDING, LOW_NOISE, WATER, BRIDGE, HIGH_NOISE = 2, 3, 4, 5, 6, 7, 9, 17, 18
NOISE = (LOW_NOISE, HIGH_NOISE)
PAD = 25  # pixels of margin (15 m) so the terrain has no edge effects


def get(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "pixel-axon/0.1"})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                return r.read()
        except Exception:  # noqa: BLE001
            if attempt == 3:
                raise
    raise RuntimeError("unreachable")


# ---------------------------------------------------------------- EPT reading
def ept_points(ept_url: str, cache: Path) -> dict[str, np.ndarray]:
    """All points of the EPT whose x/y fall in the box (plus PAD), in the grid CRS."""
    base = ept_url.rsplit("/", 1)[0]
    meta = json.loads(get(ept_url))
    srs = f"EPSG:{meta['srs']['horizontal']}"
    to_ept = Transformer.from_crs(CRS, srs, always_xy=True)
    to_grid = Transformer.from_crs(srs, CRS, always_xy=True)
    m = PAD * RES
    xs, ys = np.meshgrid([BOUNDS[0] - m, BOUNDS[2] + m], [BOUNDS[1] - m, BOUNDS[3] + m])
    ex, ey = to_ept.transform(xs.ravel(), ys.ravel())
    q = (min(ex), min(ey), max(ex), max(ey))
    b = meta["bounds"]

    def node_xy(key: str) -> tuple[float, float, float, float]:
        d, x, y, _ = map(int, key.split("-"))
        size = (b[3] - b[0]) / 2**d
        return b[0] + x * size, b[1] + y * size, b[0] + (x + 1) * size, b[1] + (y + 1) * size

    def hits(key: str) -> bool:
        x0, y0, x1, y1 = node_xy(key)
        return x0 < q[2] and x1 > q[0] and y0 < q[3] and y1 > q[1]

    counts: dict[str, int] = json.loads(get(f"{base}/ept-hierarchy/0-0-0-0.json"))
    todo, keys = ["0-0-0-0"], []
    while todo:
        key = todo.pop()
        if key not in counts or not hits(key):
            continue
        if counts[key] == -1:  # this subtree lives in its own hierarchy file
            counts.update(json.loads(get(f"{base}/ept-hierarchy/{key}.json")))
        if counts[key] > 0:
            keys.append(key)
        d, x, y, z = map(int, key.split("-"))
        todo += [f"{d + 1}-{2 * x + i}-{2 * y + j}-{2 * z + k}" for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    print(f"EPT: {len(keys)} nodes touch the box, {sum(counts[k] for k in keys):,} points in them")

    cache.mkdir(parents=True, exist_ok=True)

    def fetch(key: str) -> dict[str, np.ndarray]:
        f = cache / f"{key}.laz"
        if not f.exists():
            tmp = f.with_suffix(".part")
            tmp.write_bytes(get(f"{base}/ept-data/{key}.laz"))
            tmp.replace(f)
        las = laspy.read(io.BytesIO(f.read_bytes()))
        x, y = np.asarray(las.x), np.asarray(las.y)
        keep = (x >= q[0]) & (x <= q[2]) & (y >= q[1]) & (y <= q[3])
        return {
            "x": x[keep], "y": y[keep], "z": np.asarray(las.z)[keep].astype("float32"),
            "cls": np.asarray(las.classification)[keep].astype("uint8"),
            "ret": np.asarray(las.return_number)[keep].astype("uint8"),
            "nret": np.asarray(las.number_of_returns)[keep].astype("uint8"),
        }

    with ThreadPoolExecutor(8) as ex:
        parts = list(ex.map(fetch, keys))
    pts = {k: np.concatenate([p[k] for p in parts]) for k in parts[0]}
    pts["x"], pts["y"] = to_grid.transform(pts["x"], pts["y"])
    return pts


def rasterize(pts: dict[str, np.ndarray]) -> dict[str, np.ndarray]:
    """Points -> DTM, HAG, top class and density on the padded grid, then cropped to the box."""
    n = N_PIX + 2 * PAD
    c = np.floor((pts["x"] - (MINX - PAD * RES)) / RES).astype(np.int64)
    r = np.floor(((MAXY + PAD * RES) - pts["y"]) / RES).astype(np.int64)
    ok = (r >= 0) & (r < n) & (c >= 0) & (c < n) & ~np.isin(pts["cls"], NOISE)
    r, c, z, cls = r[ok], c[ok], pts["z"][ok], pts["cls"][ok]
    cell = r * n + c

    # terrain: mean of ground and water points per pixel, then linear interpolation between them
    g = np.isin(cls, (GROUND, WATER))
    gsum = np.bincount(cell[g], z[g], n * n)
    gcnt = np.bincount(cell[g], minlength=n * n)
    have = gcnt > 0
    idx = np.flatnonzero(have)
    gz = gsum[idx] / gcnt[idx]
    pr, pc = np.divmod(idx, n)
    print(f"terrain: {have.mean():.0%} of pixels hold a ground or water point; interpolating the rest")
    lin = LinearNDInterpolator(np.c_[pr, pc], gz)
    rr, cc = np.divmod(np.arange(n * n), n)
    dtm = np.full(n * n, np.nan, "float64")
    dtm[idx] = gz
    miss = ~have
    dtm[miss] = lin(rr[miss], cc[miss])
    hole = np.isnan(dtm)
    if hole.any():
        dtm[hole] = NearestNDInterpolator(np.c_[pr, pc], gz)(rr[hole], cc[hole])
    dtm = ndimage.gaussian_filter(dtm.reshape(n, n), 0.7)  # take the point noise out, keep the walls

    # surface: highest point per pixel (all classes but noise)
    order = np.lexsort((z, cell))  # by cell, then z
    last = np.r_[cell[order][1:] != cell[order][:-1], True]
    top_cell, top_z, top_cls = cell[order][last], z[order][last], cls[order][last]
    dsm = np.full(n * n, np.nan, "float32")
    dsm[top_cell] = top_z
    tcls = np.zeros(n * n, "uint8")
    tcls[top_cell] = top_cls
    dens = np.bincount(cell, minlength=n * n)
    dsm, tcls, dens = dsm.reshape(n, n), tcls.reshape(n, n), dens.reshape(n, n)

    hag = dsm - dtm
    # pixels with no point: the max of the 3 x 3 neighbours (keeps thin roofs and crowns), twice
    for _ in range(2):
        empty = np.isnan(hag)
        if not empty.any():
            break
        nb = ndimage.maximum_filter(np.where(empty, -np.inf, hag), 3)
        hag = np.where(empty & np.isfinite(nb), nb, hag)
        nbc = ndimage.maximum_filter(tcls, 3)
        tcls = np.where(empty & (tcls == 0), nbc, tcls)
    hag = np.nan_to_num(hag, nan=0.0)
    # single-pixel spikes (birds, stray returns left as class 1): more than 20 m above every neighbour
    ring = np.ones((3, 3), bool)
    ring[1, 1] = False
    nb = ndimage.maximum_filter(hag, footprint=ring)
    spike = hag > nb + 20.0
    hag = np.where(spike, nb, hag)
    print(f"lidar: {int(spike.sum())} single-pixel spikes lowered to their neighbours")
    s = slice(PAD, PAD + N_PIX)
    return {
        "dtm": dtm[s, s].astype("float32"),
        "hag": np.clip(hag[s, s], *HAG_CLIP).astype("float32"),
        "lidar_class": tcls[s, s],
        "lidar_density": np.minimum(dens[s, s], 255).astype("uint8"),
    }


# ---------------------------------------------------------------- Planetary Computer rasters
def from_planetary_computer() -> dict[str, np.ndarray]:
    import planetary_computer
    import pystac_client
    from rasterio.enums import Resampling

    from common import BBOX_LONLAT, read_to_grid

    cat = pystac_client.Client.open(
        "https://planetarycomputer.microsoft.com/api/stac/v1", modifier=planetary_computer.sign_inplace
    )
    out = {}
    for name, col, rs in [
        ("dtm", "3dep-lidar-dtm", Resampling.bilinear),
        ("hag", "3dep-lidar-hag", Resampling.max),  # thin roofs and crowns keep their peak
        ("lidar_class", "3dep-lidar-classification", Resampling.nearest),
    ]:
        items = [i for i in cat.search(collections=[col], bbox=BBOX_LONLAT).items() if LIDAR_PROJECT in i.id]
        print(col, [i.id for i in items])
        acc = None
        for it in items:  # several tiles: fill the gaps in turn, like NAIP
            a = read_to_grid(it.assets["data"].href, rs, nodata=-9999)[0]
            acc = a if acc is None else np.where(acc == -9999, a, acc)
        out[name] = acc
    out["hag"] = np.clip(np.where(out["hag"] == -9999, 0, out["hag"]), *HAG_CLIP).astype("float32")
    out["lidar_class"] = np.where(out["lidar_class"] < 0, 0, out["lidar_class"]).astype("uint8")
    out["dtm"] = out["dtm"].astype("float32")
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", choices=["ept", "pc"], default="ept")
    a = ap.parse_args()
    if a.source == "ept":
        pts = ept_points(LIDAR_EPT, RAW / "ept" / LIDAR_PROJECT)
        inside = (pts["x"] >= BOUNDS[0]) & (pts["x"] < BOUNDS[2]) & (pts["y"] >= BOUNDS[1]) & (pts["y"] < BOUNDS[3])
        cls_counts = {int(k): int(v) for k, v in zip(*np.unique(pts["cls"][inside], return_counts=True))}
        print("points in the box by ASPRS class:", cls_counts)
        out = rasterize(pts)
        note = {
            "source": f"USGS 3DEP {LIDAR_PROJECT}, Entwine point cloud (usgs-lidar-public)",
            "points_in_box": int(inside.sum()),
            "points_per_m2": round(float(inside.sum()) / (N_PIX * RES) ** 2, 2),
            "class_counts": cls_counts,
        }
    else:
        out = from_planetary_computer()
        note = {"source": f"USGS 3DEP {LIDAR_PROJECT}, Planetary Computer 2 m rasters"}
    for name, arr in out.items():
        write_grid(name, arr)
    note.update(project=LIDAR_PROJECT, year=S["lidar_year"], licence="Public domain (USGS)")
    update_json(GRID / "sources.json", lidar=note)
    d, h = out["dtm"], out["hag"]
    print(f"DTM {d.min():.1f}..{d.max():.1f} m (relief {d.max() - d.min():.0f} m); HAG p99 {np.percentile(h, 99):.1f} m")


if __name__ == "__main__":
    main()
