"""Step 2: NAIP 2022, 4 bands (R, G, B, NIR), from Planetary Computer, onto the grid.

Writes data/<site>/grid/naip.tif (uint8 x 4) and notes the flight dates in sources.json.
--year 2019 writes naip_2019.tif instead (used only by the rules stand-in for the city map).
"""

import argparse

import numpy as np
import planetary_computer
import pystac_client
from rasterio.enums import Resampling

from common import BBOX_LONLAT, GRID, N_PIX, read_to_grid, update_json, write_grid
from config import NAIP_YEAR

cat = pystac_client.Client.open(
    "https://planetarycomputer.microsoft.com/api/stac/v1", modifier=planetary_computer.sign_inplace
)
ap = argparse.ArgumentParser()
ap.add_argument("--year", default=NAIP_YEAR)
year = ap.parse_args().year
name = "naip" if year == NAIP_YEAR else f"naip_{year}"
items = [i for i in cat.search(collections=["naip"], bbox=BBOX_LONLAT, datetime=year).items()
         if i.properties.get("naip:state", "pa") == "pa"]  # both sites are in Pennsylvania
items.sort(key=lambda i: i.id)
for i in items:
    print(i.id, i.properties.get("datetime"), i.properties.get("proj:epsg") or i.properties.get("proj:code"))
assert items, "no NAIP item covers the box"

naip = np.zeros((4, N_PIX, N_PIX), "float32")
for it in items:  # the box can cross two quarter-quads
    arr = read_to_grid(it.assets["image"].href, Resampling.bilinear, nodata=0)
    fill = (naip.sum(0) == 0) & (arr.sum(0) > 0)
    naip[:, fill] = arr[:, fill]
    print(f"  {it.id}: filled {fill.mean():.1%} of the box")
assert (naip.sum(0) > 0).all(), "gap in NAIP coverage"

dates = sorted({i.properties["datetime"][:10] for i in items})
write_grid(name, np.clip(np.rint(naip), 0, 255).astype("uint8"), bands="R,G,B,NIR", date=",".join(dates))
update_json(GRID / "sources.json", **{name: {"items": [i.id for i in items], "dates": dates, "collection": "naip",
                                          "host": "Microsoft Planetary Computer", "licence": "Public domain (USDA)"}})
print(f"{name}.tif written, flown", dates)
