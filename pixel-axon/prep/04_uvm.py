"""Step 4: the city land cover map, onto the grid, regrouped to the 5 classes.

  python prep/04_uvm.py                 the site's city map (config.SITES[site]["city_map"]): UVM 2010 for
                                        Pittsburgh (downloaded from UVM when missing), UVM 2018 for Philadelphia
                                        (from the MUSA drive). Both about 2 ft, 7 classes, the same UVM legend.
  python prep/04_uvm.py --standin       no raster here: rules.py on an older NAIP + the lidar
                                        (run 02_naip.py --year <standin year> first). Marked as a stand-in.

Writes data/<site>/grid/uvm_class.tif (uint8, CLASSES order, 255 = no data).
"""

import argparse
import io
import urllib.request
import zipfile
from pathlib import Path

import numpy as np
from rasterio.enums import Resampling

import rules
from common import GRID, has_grid, read_grid, read_to_grid, update_json, write_grid
from config import CITY_MAP, CLASSES, NODATA, UVM_NAMES, UVM_NODATA, UVM_TO_MINE, S

ap = argparse.ArgumentParser()
ap.add_argument("--standin", action="store_true", help="rules on an older NAIP + lidar instead of the city raster")
ap.add_argument("--path", default=str(CITY_MAP["path"]))
a = ap.parse_args()


def fetch(path: Path, url: str) -> None:
    """Download the zip and keep the raster (and its sidecar files) next to path."""
    print("fetching", url, flush=True)
    req = urllib.request.Request(url, headers={"User-Agent": "pixel-axon/0.1"})
    with urllib.request.urlopen(req, timeout=600) as r:
        z = zipfile.ZipFile(io.BytesIO(r.read()))
    path.parent.mkdir(parents=True, exist_ok=True)
    for m in z.namelist():
        if Path(m).name.startswith(path.name):
            (path.parent / Path(m).name).write_bytes(z.read(m))
    assert path.exists(), f"{path.name} is not in {url}"


if a.standin:
    year = S["standin_naip_year"]
    assert has_grid(f"naip_{year}"), f"run: python prep/02_naip.py --year {year}"
    cls = rules.classify(read_grid(f"naip_{year}"), read_grid("hag"), read_grid("lidar_class"))
    note = {"kind": "standin", "label": f"Rules {year}", "date": year,
            "what": f"Stand-in for the {CITY_MAP['label']} city map: prep/rules.py on NAIP {year} and "
                    f"3DEP lidar {S['lidar_year']}"}
else:
    if not Path(a.path).exists():
        assert CITY_MAP.get("url"), f"no city map at {a.path}: set CITY_MAP_PATH, ADU_DATA_DIR, or use --standin"
        fetch(Path(a.path), CITY_MAP["url"])
    raw = read_to_grid(a.path, Resampling.nearest, bands=1, dtype="uint8", nodata=0)  # 2 ft -> 0.6 m
    codes = {int(k): int(v) for k, v in zip(*np.unique(raw, return_counts=True))}
    print("city map codes in the box:", {UVM_NAMES.get(k, k): v for k, v in codes.items()})
    unknown = set(codes) - set(UVM_TO_MINE) - set(UVM_NODATA)
    assert not unknown, f"codes not in the legend: {unknown}. Check the raster's own legend"
    lut = np.full(256, NODATA, "uint8")
    for k, v in UVM_TO_MINE.items():
        lut[k] = v
    cls = lut[raw]
    note = {"kind": "uvm", **{k: CITY_MAP[k] for k in ("label", "date", "what", "credit")},
            "file": CITY_MAP["path"].name, "classes_in_box": {UVM_NAMES.get(k, str(k)): v for k, v in codes.items()}}

gap = float((cls == NODATA).mean())
if gap:
    print(f"no city class on {gap:.1%} of the box: masked, so no disagreement there either")
write_grid("uvm_class", cls, nodata=NODATA)
update_json(GRID / "sources.json", city=dict(note, gap_share=round(gap, 4)))
print({c: round(float((cls == i).mean()), 3) for i, c in enumerate(CLASSES)})
