"""The City's 3-inch aerial photo for the real look: fetched, registered to the lidar, its sun found, shadows lifted.

    SITE=center-city .venv/bin/python model3d/ortho.py [--year 2025] [--px 8000]

Source: City of Philadelphia aerial imagery, 3 in (0.0762 m), true ortho, RGB, EPSG:2272, flown in April.
Half-mile tiles as Cloud-Optimized GeoTIFFs on Source Cooperative (nlebovits/phl-aerial-imagery, a mirror of
PASDA's Imagery<year> tiles). Only the blocks over the box are read (HTTP ranges).

1. Mosaic: the tiles over the box, warped (average) onto the box's local grid, --px pixels a side
   (8000: 12.5 cm). Cached as model-raw/ortho_<year>_<px>.jpg.
2. Register: the shift that lines the photo's edges up with the lidar surface's edges (FFT correlation of
   gradient magnitudes at 0.5 m, within 4 m).
3. Sun: the direction whose lidar shadows best match the photo's dark pixels (correlation, coarse to fine
   grid search over azimuth and elevation). The real-look renders light the scene from it, so the
   shadows the render casts fall where the photo had them.
4. Shadows lifted: in linear light, a shadowed pixel is (I - h) * r + h lit, with h the haze floor and r the
   sun-plus-sky over sky ratio per channel, measured on pairs of pixels across shadow edges on the same
   surface. The shadow mask (lidar shadows) is snapped to the photo's own edges with a guided filter.
   Roofs and ground then take the render's light like any other surface.

Writes data/<site>/model3d/ortho_<year>.jpg (lifted), ortho_<year>_raw.jpg (registered, as flown),
ortho_<year>_shadow.png (the mask, 0.5 m) and ortho.json (source, shift, sun, lift).
"""

from __future__ import annotations

import argparse
import math
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import RAW, SITE, SIZE, WORK, save_json  # noqa: E402
from frame import lidar  # noqa: E402

Image.MAX_IMAGE_PIXELS = None
MIRROR = "https://data.source.coop/nlebovits/phl-aerial-imagery"
TILE_FT = 2640.0  # half-mile tiles, named by their lower-left corner in EPSG:2272 feet / 10
MAX_SHIFT = 4.0  # m, registration search
SHADOW_REACH = 420.0  # m, longest shadow looked for


# ---------------------------------------------------------------- 1. mosaic
def tiles_over(bounds_2272: tuple[float, float, float, float]) -> list[str]:
    """Tile ids (e.g. 26902e233974n) whose half-mile square meets the bounds. Tile corners sit on a 2640 ft grid
    offset like the published ones (x = 2690228 + k * 2640, y = 233974 + k * 2640)."""
    x0, y0, x1, y1 = bounds_2272
    ox, oy = 2690228.0, 233974.0
    out = []
    for i in range(math.floor((x0 - ox) / TILE_FT), math.floor((x1 - ox) / TILE_FT) + 1):
        for j in range(math.floor((y0 - oy) / TILE_FT), math.floor((y1 - oy) / TILE_FT) + 1):
            tx, ty = ox + i * TILE_FT, oy + j * TILE_FT
            out.append(f"{int(tx // 100):05d}e{int(round(ty)):06d}n")
    return out


def mosaic(year: str, px: int) -> np.ndarray:
    import rasterio
    from pyproj import Transformer
    from rasterio.enums import Resampling
    from rasterio.transform import from_origin
    from rasterio.vrt import WarpedVRT

    x0, y0, x1, y1 = SITE["bounds_xy"]
    t = Transformer.from_crs(SITE["crs"], "EPSG:2272", always_xy=True)
    xs, ys = t.transform([x0, x1, x0, x1], [y0, y0, y1, y1])
    ids = tiles_over((min(xs), min(ys), max(xs), max(ys)))
    res = SIZE / px
    dst = from_origin(x0, y1, res, res)
    out = np.zeros((3, px, px), np.uint8)
    have = np.zeros((px, px), bool)
    t0 = time.time()
    env = dict(GDAL_DISABLE_READDIR_ON_OPEN="EMPTY_DIR", GDAL_HTTP_MULTIRANGE="YES", GDAL_HTTP_MERGE_CONSECUTIVE_RANGES="YES",
               VSI_CACHE="TRUE", GDAL_CACHEMAX=2048, GDAL_HTTP_MAX_RETRY=5, GDAL_HTTP_RETRY_DELAY=2)
    with rasterio.Env(**env):
        for tid in ids:
            url = f"/vsicurl/{MIRROR}/{year}/{tid}/{tid.upper()}.tif"
            with rasterio.open(url) as src, WarpedVRT(src, crs=SITE["crs"], transform=dst, width=px, height=px,
                                                     resampling=Resampling.average, add_alpha=True) as v:
                a = v.read()
            m = a[3] > 0
            out[:, m] = a[:3, m]
            have |= m
            print(f"  {tid}: {m.mean():.0%} of the box, {time.time() - t0:.0f} s", flush=True)
    if not have.all():
        print(f"  warning: {1 - have.mean():.2%} of the box has no photo")
    return np.moveaxis(out, 0, -1)


# ---------------------------------------------------------------- helpers
def srgb_to_lin(a: np.ndarray) -> np.ndarray:
    a = a.astype(np.float32) / 255.0
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def lin_to_srgb(a: np.ndarray) -> np.ndarray:
    a = np.clip(a, 0.0, 1.0)
    s = np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(a, 1 / 2.4) - 0.055)
    return np.clip(np.round(s * 255.0), 0, 255).astype(np.uint8)


def luma(rgb: np.ndarray) -> np.ndarray:
    return (0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]).astype(np.float32)


def block_mean(a: np.ndarray, k: int) -> np.ndarray:
    n = (a.shape[0] // k) * k
    return a[:n, :n].reshape(n // k, k, n // k, k).mean(axis=(1, 3))


def to_grid(a: np.ndarray, n: int) -> np.ndarray:
    """A square 2-D array area-averaged (or bilinearly enlarged) to n x n over the same extent."""
    return np.asarray(Image.fromarray(a.astype(np.float32), mode="F").resize((n, n), Image.BOX if n < a.shape[0] else Image.BILINEAR))


_CASTERS: dict = {}


def box_dsm(res: float, casters: bool = False) -> np.ndarray:
    """The lidar surface (third-highest return) over the box only, at res (block max of the 0.5 m cells).
    casters: the surface of the buildings only (lidar inside the City's footprints, the lidar ground elsewhere):
    in an April photo the bare trees cast next to no shadow, so they must not cast one here."""
    L = lidar()
    g = L["fine"]
    k = int(round(g.pad / g.res))
    n = int(round(SIZE / g.res))
    d = L["dsm"][k:k + n, k:k + n]
    d = np.where(np.isfinite(d), d, np.nanmin(d))
    if casters:
        if "d" not in _CASTERS:
            from common import Grid, rasterize, read_geojson_local

            gb = Grid(g.res)
            fp = rasterize([geom for geom, _ in read_geojson_local(RAW / "city_buildings.geojson")], gb, values=None,
                           all_touched=True, dtype="int32") > 0
            fp = ndimage.binary_dilation(fp, iterations=1)
            cx, cy = gb.centers()
            ee, nn = np.meshgrid(cx, cy)
            ground = L["coarse"].sample(L["dtm"], ee.ravel(), nn.ravel()).reshape(ee.shape)
            _CASTERS["d"] = np.where(fp[:n, :n], d, np.minimum(ground, d)).astype(np.float32)
        d = _CASTERS["d"]
    f = int(round(res / g.res))
    if f <= 1:
        return d.astype(np.float32)
    m = (n // f) * f
    return d[:m, :m].reshape(m // f, f, m // f, f).max(axis=(1, 3)).astype(np.float32)


# ---------------------------------------------------------------- 2. register
def register(photo_l: np.ndarray, dsm: np.ndarray, res: float) -> tuple[float, float]:
    """(de, dn) in metres to add to the photo's coordinates so it lies on the lidar."""
    a = np.hypot(ndimage.sobel(photo_l, 0), ndimage.sobel(photo_l, 1))
    b = np.hypot(ndimage.sobel(dsm, 0), ndimage.sobel(dsm, 1))
    a = np.minimum(a, np.percentile(a, 99))
    b = np.minimum(b, np.percentile(b, 99))
    a = (a - a.mean()) / a.std()
    b = (b - b.mean()) / b.std()
    xc = np.real(np.fft.ifft2(np.fft.fft2(b) * np.conj(np.fft.fft2(a))))
    xc = np.fft.fftshift(xc)
    c = np.array(xc.shape) // 2
    r = int(round(MAX_SHIFT / res))
    win = xc[c[0] - r:c[0] + r + 1, c[1] - r:c[1] + r + 1]
    i, j = np.unravel_index(np.argmax(win), win.shape)

    def sub(v, k):  # parabola through the peak and its neighbours
        if 0 < k < len(v) - 1:
            d = v[k - 1] - 2 * v[k] + v[k + 1]
            return k + (0.5 * (v[k - 1] - v[k + 1]) / d if d else 0.0)
        return float(k)

    di, dj = sub(win[:, j], i) - r, sub(win[i, :], j) - r  # rows, columns the photo moves to match the lidar
    return float(dj * res), float(-di * res)


# ---------------------------------------------------------------- 3. sun
def shadow_mask(dsm: np.ndarray, res: float, az: float, el: float, reach: float = SHADOW_REACH) -> np.ndarray:
    """Cells of dsm that the surface itself shades from a sun at azimuth az (deg, clockwise from north) and
    elevation el (deg): somewhere toward the sun the surface rises above the ray to the sun."""
    dr, dc = -math.cos(math.radians(az)), math.sin(math.radians(az))  # one cell toward the sun (row, col)
    rise = res * math.tan(math.radians(el))
    rows, cols = np.mgrid[0:dsm.shape[0], 0:dsm.shape[1]].astype(np.float32)
    best = np.full(dsm.shape, -np.inf, np.float32)
    top = float(dsm.max())
    for k in range(1, int(reach / res) + 1):
        if k * rise > top - float(dsm.min()):
            break
        s = ndimage.map_coordinates(dsm, [rows + k * dr, cols + k * dc], order=1, mode="nearest")
        np.maximum(best, s - k * rise, out=best)
    return best > dsm + 0.4


def find_sun(photo_l: np.ndarray, dsm: np.ndarray, res: float, azs, els) -> tuple[float, float, float]:
    """The (azimuth, elevation, score) whose shadows correlate best with the photo's darkness."""
    dark = -(photo_l - photo_l.mean()) / photo_l.std()
    best = (0.0, 0.0, -1.0)
    for az in azs:
        for el in els:
            m = shadow_mask(dsm, res, az, el).astype(np.float32)
            if m.std() == 0:
                continue
            s = float(((m - m.mean()) * dark).mean() / m.std())
            if s > best[2]:
                best = (float(az), float(el), s)
    return best


# ---------------------------------------------------------------- 4. lift
def guided(guide: np.ndarray, src: np.ndarray, r: int, eps: float) -> np.ndarray:
    """He et al.'s guided filter (grey guide): src smoothed, its edges snapped to the guide's."""
    def box(x):
        return ndimage.uniform_filter(x, 2 * r + 1, mode="reflect")

    mi, ms = box(guide), box(src)
    a = (box(guide * src) - mi * ms) / (box(guide * guide) - mi * mi + eps)
    b = ms - a * mi
    return box(a) * guide + box(b)


def lift(photo: np.ndarray, mask05: np.ndarray, dsm05: np.ndarray, az: float) -> tuple[np.ndarray, dict, np.ndarray]:
    px = photo.shape[0]
    lin = srgb_to_lin(photo)
    # pairs across the far edges of shadows: a pixel 1.5-3 m inside a shadow, and the first pixel at least 1.5 m
    # past its edge, walking away from the sun, on a surface at the same height (the same roof or the same street).
    # Both clear of the soft, slightly misregistered edge itself.
    n = mask05.shape[0]
    away = np.array([math.cos(math.radians(az)), -math.sin(math.radians(az))])  # (row, col) per cell, away from the sun
    din = ndimage.distance_transform_edt(mask05)
    dout = ndimage.distance_transform_edt(~mask05)
    ri, ci = np.nonzero(mask05 & (din >= 3) & (din <= 6))
    ro, co = np.full(len(ri), -1), np.full(len(ri), -1)
    for k in range(4, 30):
        r2, c2 = np.round(ri + k * away[0]).astype(int), np.round(ci + k * away[1]).astype(int)
        free = (ro < 0) & (r2 >= 0) & (r2 < n) & (c2 >= 0) & (c2 < n)
        hit = np.zeros(len(ri), bool)
        hit[free] = ~mask05[r2[free], c2[free]] & (dout[r2[free], c2[free]] >= 3)
        ro[hit], co[hit] = r2[hit], c2[hit]
    ok = ro >= 0
    ri, ci, ro, co = ri[ok], ci[ok], ro[ok], co[ok]
    ok = np.abs(dsm05[ri, ci] - dsm05[ro, co]) < 0.3
    ri, ci, ro, co = ri[ok], ci[ok], ro[ok], co[ok]
    small = np.stack([to_grid(lin[..., k], n) for k in range(3)], -1)  # 0.5 m, linear
    s_in, s_out = small[ri, ci], small[ro, co]
    h = np.percentile(small.reshape(-1, 3), 0.5, axis=0)  # haze floor: the darkest shadows
    ratio = (s_out - h) / np.maximum(s_in - h, 1e-4)
    keep = np.all((ratio > 1.2) & (ratio < 15), axis=1)  # pairs that crossed a material edge are outliers
    r = np.median(ratio[keep], axis=0)
    print(f"  {keep.sum():,} edge pairs; lift ratio r = {np.round(r, 2).tolist()}, haze h = {np.round(h, 4).tolist()}")
    # where the lidar says shadow but the photo is about as bright as the sunlit ground around it, the shadow is
    # not there (a parapet the lidar sees and the sun did not, a misfit at an edge): lift less
    lum = luma(small)
    lit = (~mask05).astype(np.float32)
    w = 21  # 10 m
    ref = ndimage.uniform_filter(lum * lit, w) / np.maximum(ndimage.uniform_filter(lit, w), 1e-3)
    rl = float(0.2126 * r[0] + 0.7152 * r[1] + 0.0722 * r[2])
    hl = float(0.2126 * h[0] + 0.7152 * h[1] + 0.0722 * h[2])
    expect = (ref - hl) / rl + hl  # what that ground would look like in shadow
    evidence = np.clip((ref - lum) / np.maximum(ref - expect, 1e-4) * 1.4, 0, 1)
    m05 = mask05 * evidence
    # the mask at photo resolution, snapped to the photo's shadow edges
    m = to_grid(m05.astype(np.float32), px)
    g = luma(lin)
    g = g / max(float(g.max()), 1e-6)
    gs = block_mean(g, 2)
    ms = block_mean(m, 2)
    ms = np.clip(guided(gs, ms, r=6, eps=2e-4), 0, 1)
    m = np.clip(to_grid(ms, px), 0, 1)
    # lift; a light blur first in the shadows, where the gain lifts the noise too
    soft = np.stack([ndimage.gaussian_filter(lin[..., k], 0.7) for k in range(3)], -1)
    src = lin * (1 - m[..., None]) + soft * m[..., None]
    gain = 1 + (r[None, None, :] - 1) * m[..., None]
    out = (src - h) * gain + h
    out = np.where(m[..., None] > 0.01, out, lin)
    return lin_to_srgb(out), {"ratio": [round(float(x), 3) for x in r], "haze": [round(float(x), 5) for x in h],
                               "pairs": int(keep.sum())}, m


# ---------------------------------------------------------------- main
def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--year", default="2025", choices=["2024", "2025"])
    ap.add_argument("--px", type=int, default=8000)
    ap.add_argument("--sun", type=float, nargs=2, default=None, metavar=("AZ", "EL"), help="start the fine search here")
    a = ap.parse_args()
    t0 = time.time()
    cache = RAW / f"ortho_{a.year}_{a.px}.jpg"
    if cache.exists():
        photo = np.asarray(Image.open(cache).convert("RGB"))
    else:
        print(f"fetching the City's {a.year} 3-inch photo over the box ({a.px} px)")
        photo = mosaic(a.year, a.px)
        cache.parent.mkdir(parents=True, exist_ok=True)
        Image.fromarray(photo).save(cache, quality=95, subsampling=0)
    res = SIZE / a.px

    # 2. register at 0.5 m
    dsm05 = box_dsm(0.5)
    n = dsm05.shape[0]
    pl = to_grid(luma(srgb_to_lin(photo)), n)  # the photo's luminance on the lidar's 0.5 m cells
    de, dn = register(pl, dsm05, 0.5)
    print(f"registration: photo moves {de:+.2f} m east, {dn:+.2f} m north onto the lidar")
    if abs(de) > 0.02 or abs(dn) > 0.02:
        photo = np.stack([ndimage.shift(photo[..., k], (-dn / res, de / res), order=1, mode="nearest") for k in range(3)], -1)
        pl = to_grid(luma(srgb_to_lin(photo)), n)

    # 3. sun: coarse (4 m) then fine (2 m); only the buildings cast
    d4, p4 = box_dsm(4.0, casters=True), block_mean(pl, 8)
    k = min(d4.shape[0], p4.shape[0])
    if a.sun:
        az, el, s = a.sun[0], a.sun[1], float("nan")
    else:
        az, el, s = find_sun(p4[:k, :k], d4[:k, :k], 4.0, range(0, 360, 10), range(15, 80, 10))
    print(f"sun, coarse: azimuth {az:.0f}, elevation {el:.0f} (score {s:.3f}), {time.time() - t0:.0f} s")
    d2, p2 = box_dsm(2.0, casters=True), block_mean(pl, 4)
    k = min(d2.shape[0], p2.shape[0])
    az, el, s = find_sun(p2[:k, :k], d2[:k, :k], 2.0, np.arange(az - 8, az + 8.1, 2), np.arange(max(el - 8, 8), el + 8.1, 2))
    az, el, s = find_sun(p2[:k, :k], d2[:k, :k], 2.0, np.arange(az - 1.5, az + 1.6, 0.5), np.arange(el - 1.5, el + 1.6, 0.5))
    az %= 360
    print(f"sun, fine: azimuth {az:.1f}, elevation {el:.1f} (score {s:.3f}), {time.time() - t0:.0f} s")

    # 4. lift the shadows
    dsm05 = box_dsm(0.5, casters=True)
    mask05 = shadow_mask(dsm05, 0.5, az, el)
    mask05 = ndimage.binary_opening(mask05, iterations=1)
    lifted, lift_info, m = lift(photo, mask05, dsm05, az)
    print(f"lifted {m.mean():.1%} of the photo, {time.time() - t0:.0f} s")

    WORK.mkdir(parents=True, exist_ok=True)
    Image.fromarray(lifted).save(WORK / f"ortho_{a.year}.jpg", quality=93, subsampling=0)
    Image.fromarray(photo).save(WORK / f"ortho_{a.year}_raw.jpg", quality=93, subsampling=0)
    Image.fromarray((mask05 * 255).astype(np.uint8)).save(WORK / f"ortho_{a.year}_shadow.png")
    save_json(WORK / "ortho.json", {
        "year": int(a.year),
        "file": f"ortho_{a.year}.jpg",
        "file_raw": f"ortho_{a.year}_raw.jpg",
        "source": f"City of Philadelphia aerial imagery {a.year} (3 in, true ortho, RGB), via PASDA; "
                  f"Cloud-Optimized GeoTIFF tiles from {MIRROR}/{a.year}",
        "licence": "City of Philadelphia open data terms (LicenseRef-CityOfPhiladelphia)",
        "flown": f"April {a.year}",
        "px": a.px, "res_m": round(res, 5), "bounds_local": [-SIZE / 2, -SIZE / 2, SIZE / 2, SIZE / 2],
        "shift_m": [round(de, 2), round(dn, 2)],
        "sun": {"azimuth_deg": round(az, 1), "elevation_deg": round(el, 1), "score": round(s, 4),
                "how": "lidar shadows matched to the photo's dark pixels"},
        "lift": lift_info,
    })
    print(f"wrote {WORK / f'ortho_{a.year}.jpg'} ({time.time() - t0:.0f} s)")


if __name__ == "__main__":
    main()
