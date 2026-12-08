"""One place for the site, the grid, the classes and the look.

Every prep script reads this. Change the box here and rerun from 01.
"""

from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA = Path(os.environ.get("PIXEL_AXON_DATA", ROOT / "data"))
RAW, GRID, OUT = DATA / "raw", DATA / "grid", DATA / "out"

# ---------------------------------------------------------------- site
# Centre of the box, lon/lat. Near the Duquesne Incline, on the Mount Washington slope.
# Checked against the NAIP 2022 preview (data/grid/preview_naip.png): the box holds the
# Incline, the wooded slope, the Ohio/Monongahela confluence and Point State Park.
CENTER_LONLAT = (-80.0165, 40.4385)
RES = 0.6  # m, NAIP 2022 in Pennsylvania
N_PIX = 1665  # 1665 x 0.6 m = 999 m. Divisible by 3 for the 1.8 m web grid
CRS = "EPSG:26917"  # UTM 17N, NAD83: the CRS of the PA 2022 NAIP items
WEB_BLOCK = 3  # 3 x 3 pixels -> one 1.8 m web voxel

# ---------------------------------------------------------------- sources
NAIP_YEAR = "2022"
# 3DEP lidar: the same survey is on Planetary Computer as 2 m rasters (dtm, hag, classification)
# and on the USGS public bucket as an Entwine point cloud. 03_lidar.py reads either.
LIDAR_PROJECT = "PA_WesternPA_2_2019"
LIDAR_EPT = f"https://s3-us-west-2.amazonaws.com/usgs-lidar-public/{LIDAR_PROJECT}/ept.json"
# UVM 2019 city land cover (7 classes, 2 ft), from the MUSA data drive.
UVM_PATH = Path(
    os.environ.get(
        "UVM_PATH",
        Path(os.environ.get("ADU_DATA_DIR", "~/musa-drive")) / "raw/landcover/pittsburgh/uvm2019/landcover_2019_allegheny3rivers.tif",
    )
).expanduser()
# The MUSA repo (for pipeline.vision) and the lot model checkpoints.
MUSA_REPO = Path(os.environ.get("MUSA_REPO", "~/YZ-MUSA-FINAL")).expanduser()
ADU_MODELS = Path(os.environ.get("ADU_DATA_DIR", "~/musa-drive")).expanduser() / "models"

# ---------------------------------------------------------------- classes
CLASSES = ["water", "hard", "open", "tree", "building"]  # index 0..4, also bottom-to-top layer order
LABELS = {"water": "Water", "hard": "Hard surface", "open": "Open ground", "tree": "Trees", "building": "Buildings"}
NODATA = 255
# UVM 2019 codes -> CLASSES index. Check against the raster's legend.
UVM_TO_MINE = {1: 3, 2: 2, 3: 2, 4: 0, 5: 4, 6: 1, 7: 1}  # tree, grass/shrub, bare, water, buildings, roads, other paved
# Lot model output order (other/water, building, tree, open, hard) -> CLASSES index
MODEL_TO_MINE = [0, 4, 3, 2, 1]

# ---------------------------------------------------------------- heights
FLAT_HEIGHT = 0.3  # m, column height of water, hard and open voxels
HAG_CLIP = (0.0, 60.0)
BUILDING_HAG_CAP = 40.0  # retaining walls and cliff edges read as tall "buildings" on steep slopes

# ---------------------------------------------------------------- look
N_SHADES = 4
PALETTE = {  # dark -> light
    "water": ["#0B2545", "#13315C", "#1D4E89", "#3E7CB1"],
    "hard": ["#2B2D42", "#4A4E69", "#8D99AE", "#C9CED6"],
    "open": ["#606C38", "#8A9A5B", "#B5C99A", "#E9EDC9"],
    "tree": ["#0B3D2E", "#14593D", "#1F7A4D", "#4CAF6E"],
    "building": ["#9A3B3B", "#C0504D", "#E07A5F", "#F2CC8F"],
}
DISAGREE = {"core": "#FF3CAC", "edge": "#7A2E5C", "ground": "#0E0E12"}
JITTER = {"seed": 7, "freq": 0.08, "height_m": 0.35, "brightness": 0.04}

# ---------------------------------------------------------------- explode
GAP = 45.0  # m between layers when fully exploded
TERRAIN_EXPLODED = 0.15  # terrain relief kept at explode = 1

# Landmarks drawn as thin lines: (row, col) on the 0.6 m grid, traced on the NAIP 2022 photo
# (prep/preview.py --zoom). Retrace them if the box moves.
LANDMARKS: dict[str, list[tuple[float, float]]] = {
    "Duquesne Incline": [(578, 673), (856, 518)],  # lower station on W Carson St -> upper station
    "Grandview Avenue": [(605, 0), (695, 150), (777, 300), (866, 450), (968, 630), (1017, 750),
                         (1115, 900), (1205, 1050), (1310, 1200), (1377, 1350)],
}
