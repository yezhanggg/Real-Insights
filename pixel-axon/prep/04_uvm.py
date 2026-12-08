"""Step 4: the city land cover map, onto the grid, regrouped to the 5 classes.

  python prep/04_uvm.py                 UVM 2019 (7 classes, 2 ft) from UVM_PATH (see config.py)
  python prep/04_uvm.py --standin       no UVM raster here: rules.py on NAIP 2019 + lidar 2019
                                        (run 02_naip.py --year 2019 first). Marked as a stand-in.

Writes data/grid/uvm_class.tif (uint8, CLASSES order, 255 = no data).
"""

import argparse

import numpy as np
from rasterio.enums import Resampling

import rules
from common import GRID, has_grid, read_grid, read_to_grid, update_json, write_grid
from config import CLASSES, NODATA, UVM_PATH, UVM_TO_MINE

UVM_NODATA = (0, 15)  # as in YZ-MUSA-FINAL pipeline/vision/city.py
UVM_NAMES = {1: "tree canopy", 2: "grass/shrub", 3: "bare soil", 4: "water", 5: "buildings", 6: "roads", 7: "other paved"}

ap = argparse.ArgumentParser()
ap.add_argument("--standin", action="store_true", help="rules on NAIP 2019 + lidar 2019 instead of the UVM raster")
ap.add_argument("--path", default=str(UVM_PATH))
a = ap.parse_args()

if a.standin:
    assert has_grid("naip_2019"), "run: python prep/02_naip.py --year 2019"
    cls = rules.classify(read_grid("naip_2019"), read_grid("hag"), read_grid("lidar_class"))
    note = {"kind": "standin", "label": "Rules 2019", "date": "2019",
            "what": "Stand-in for the UVM 2019 city map: prep/rules.py on NAIP 2019-09-18 and 3DEP lidar 2019"}
else:
    raw = read_to_grid(a.path, Resampling.nearest, bands=1, dtype="uint8", nodata=0)  # 2 ft -> 0.6 m
    codes = {int(k): int(v) for k, v in zip(*np.unique(raw, return_counts=True))}
    print("UVM codes in the box:", {UVM_NAMES.get(k, k): v for k, v in codes.items()})
    unknown = set(codes) - set(UVM_TO_MINE) - set(UVM_NODATA)
    assert not unknown, f"codes not in the legend: {unknown}. Check the raster's own legend"
    lut = np.full(256, NODATA, "uint8")
    for k, v in UVM_TO_MINE.items():
        lut[k] = v
    cls = lut[raw]
    note = {"kind": "uvm", "label": "City map 2019", "date": "2019", "path": a.path,
            "what": "UVM Spatial Analysis Lab, high resolution land cover for Pittsburgh watersheds 2019, 2 ft, 7 classes",
            "credit": "UVM Spatial Analysis Lab 2020, USDA Forest Service Research Data Archive UTC-ext-2021-0009"}

gap = float((cls == NODATA).mean())
if gap:
    print(f"no city class on {gap:.1%} of the box: masked, so no disagreement there either")
write_grid("uvm_class", cls, nodata=NODATA)
update_json(GRID / "sources.json", city=dict(note, gap_share=round(gap, 4)))
print({c: round(float((cls == i).mean()), 3) for i, c in enumerate(CLASSES)})
