"""Step 1: the box and the target grid. Writes data/grid/site.json and prints the box."""

from common import BBOX_LONLAT, BOUNDS, GRID, MAXY, MINX, update_json
from config import CENTER_LONLAT, CRS, N_PIX, RES, WEB_BLOCK

assert N_PIX % WEB_BLOCK == 0, "N_PIX must divide by WEB_BLOCK"
site = update_json(
    GRID / "site.json",
    center_lonlat=CENTER_LONLAT,
    crs=CRS,
    res_m=RES,
    n_pix=N_PIX,
    size_m=N_PIX * RES,
    origin_xy=[MINX, MAXY],
    bounds_xy=BOUNDS,
    bbox_lonlat=BBOX_LONLAT,
)
print(f"box {N_PIX * RES:.0f} m, {N_PIX} x {N_PIX} px at {RES} m, {CRS}")
print(f"bounds {BOUNDS}")
print(f"lon/lat {tuple(round(v, 5) for v in BBOX_LONLAT)}")
print(f"open https://www.openstreetmap.org/?minlon={BBOX_LONLAT[0]:.5f}&minlat={BBOX_LONLAT[1]:.5f}"
      f"&maxlon={BBOX_LONLAT[2]:.5f}&maxlat={BBOX_LONLAT[3]:.5f} to check it")
