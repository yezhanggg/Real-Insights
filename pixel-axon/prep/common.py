"""The target grid and helpers every prep script shares.

The site comes from SITE (config.py). Pixel [r, c] means the same 0.6 m patch of ground in
every file under data/<site>/grid/.
Rows run south (row 0 is the north edge), columns run east.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import rasterio
from pyproj import Transformer
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.vrt import WarpedVRT

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from config import CENTER_LONLAT, CRS, GRID, N_PIX, OUT, RAW, RES, SITE  # noqa: E402

for d in (RAW, GRID, OUT):
    d.mkdir(parents=True, exist_ok=True)
print(f"[site {SITE}]", flush=True)

_fwd = Transformer.from_crs("EPSG:4326", CRS, always_xy=True)
_inv = Transformer.from_crs(CRS, "EPSG:4326", always_xy=True)

_cx, _cy = _fwd.transform(*CENTER_LONLAT)
_half = N_PIX * RES / 2
MINX = round((_cx - _half) / RES) * RES
MAXY = round((_cy + _half) / RES) * RES
TRANSFORM = from_origin(MINX, MAXY, RES, RES)
BOUNDS = (MINX, MAXY - N_PIX * RES, MINX + N_PIX * RES, MAXY)  # minx, miny, maxx, maxy in CRS metres

_lon0, _lat0 = _inv.transform(BOUNDS[0], BOUNDS[1])
_lon1, _lat1 = _inv.transform(BOUNDS[2], BOUNDS[3])
BBOX_LONLAT = (_lon0, _lat0, _lon1, _lat1)


def landmark_rc(kind: str, pts: list[tuple[float, float]]) -> list[tuple[float, float]]:
    """A landmark line from config.LANDMARKS -> (row, col) points on the 0.6 m grid."""
    return [lonlat_to_rc(*p) for p in pts] if kind == "lonlat" else [tuple(map(float, p)) for p in pts]


def lonlat_to_rc(lon: float, lat: float) -> tuple[float, float]:
    """lon/lat -> fractional (row, col) on the grid."""
    x, y = _fwd.transform(lon, lat)
    return (MAXY - y) / RES, (x - MINX) / RES


def read_to_grid(href, resampling: Resampling, bands=None, dtype: str = "float32", nodata=None) -> np.ndarray:
    """Any raster, warped onto the target grid. Returns (bands, N, N), or (N, N) for one int band."""
    with rasterio.open(href) as src, WarpedVRT(
        src, crs=CRS, transform=TRANSFORM, width=N_PIX, height=N_PIX, resampling=resampling,
        src_nodata=nodata if nodata is not None else src.nodata,
        nodata=nodata if nodata is not None else src.nodata,
    ) as vrt:
        return vrt.read(bands).astype(dtype)


def write_grid(name: str, arr: np.ndarray, nodata=None, **tags) -> Path:
    """Save (N, N) or (B, N, N) as data/<site>/grid/<name>.tif on the target grid."""
    a = arr if arr.ndim == 3 else arr[None]
    path = GRID / f"{name}.tif"
    with rasterio.open(
        path, "w", driver="GTiff", width=N_PIX, height=N_PIX, count=a.shape[0], dtype=a.dtype,
        crs=CRS, transform=TRANSFORM, nodata=nodata, compress="deflate", tiled=True,
    ) as dst:
        dst.write(a)
        if tags:
            dst.update_tags(**{k: str(v) for k, v in tags.items()})
    return path


def read_grid(name: str) -> np.ndarray:
    """data/<site>/grid/<name>.tif -> (N, N) for one band, (B, N, N) otherwise."""
    with rasterio.open(GRID / f"{name}.tif") as src:
        a = src.read()
    return a[0] if a.shape[0] == 1 else a


def has_grid(name: str) -> bool:
    return (GRID / f"{name}.tif").exists()


def update_json(path: Path, **kv) -> dict:
    """Merge keys into a small JSON file (site.json, sources.json, stats.json)."""
    d = json.loads(path.read_text()) if path.exists() else {}
    d.update(kv)
    path.write_text(json.dumps(d, indent=1, default=float))
    return d
