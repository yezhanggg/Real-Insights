"""One place for the sites, the grid, the classes and the look.

Every prep script reads this. The site comes from the SITE environment variable
(default: the first entry of SITES), so `SITE=center-city make real` runs the whole
pipeline for Center City. Each site has its own working folder, data/<site>/, and
bakes to web/public/data/<site>/. Change a box here and rerun from 01.
"""

from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parent

# The MUSA data drive (the model checkpoints and the Philadelphia land cover raster) and the MUSA repo
# (pipeline.vision: the model code that loads the checkpoints). Only the real steps 4 and 5 need them.
MUSA_DRIVE = Path(os.environ.get("ADU_DATA_DIR", "~/musa-drive")).expanduser()
MUSA_REPO = Path(os.environ.get("MUSA_REPO", "~/Documents/YZ-MUSA-FINAL")).expanduser()
ADU_MODELS = Path(os.environ.get("ADU_MODELS", MUSA_DRIVE / "models")).expanduser()

# ---------------------------------------------------------------- the land cover models (05_model.py)
# Checkpoints of the MUSA lot model (ADU_MODELS/<run>/best.pt), picked per site on held-out scores
# (see README, "The model"). Classes out: other (mostly water), building, tree, open, hard surface.
# 4-class members have no hard surface: their "other" is split into water and hard surface in the
# ratio the 5-class splitter gives. tree_offset: log-odds added to tree, picked on that city's
# validation boxes (never its test boxes).
ENSEMBLE_NOV18 = {
    # The Nov 18 ensemble (MUSA drive, ops/scratch/model-1112/night/test_div7.json and city_div7.json):
    # trained on Chesapeake Bay Program land cover with NAIP, so independent of both city maps.
    # Held-out mIoU: Chesapeake test 0.709 (4 classes), Pittsburgh test 0.734 (5 classes),
    # Philadelphia test 0.487 (4 classes without other; tree and open are weak there, see README).
    "members": ["dlv3lov_c4_s1", "effb2lov_c4_s1", "r34c512lov_c4_s1"],
    "splitter": "r34_c5_s0",
    "label": "CNN 2022",  # short: the viewer's source switch is narrow
    "what": "Mean of three CNNs (DeepLabV3+ ResNet-34, U-Net EfficientNet-B2, U-Net ResNet-34 at 512 px), "
    "8 flips and turns each, on NAIP 2022; trained on Chesapeake Bay land cover, not on this city",
}
# The runner-up for Philadelphia: 0.510 on the Philadelphia test boxes, but fine-tuned on labels from the
# same 2018 city map it would be compared with, and less in step with it in Center City (62 % vs 67 %).
UNET_PHILADELPHIA = {
    "members": ["ft_c5_philadelphia"],
    "splitter": None,
    "label": "U-Net 2022",
    "what": "U-Net ResNet-34, 8 flips and turns, on NAIP 2022; pretrained on Chesapeake Bay land cover and "
    "fine-tuned on 22 other Philadelphia boxes labelled from the 2018 city map",
}

# The UVM land cover legend, shared by the Pittsburgh 2010 and Philadelphia 2018 rasters (and UVM 2019).
UVM_NAMES = {1: "tree canopy", 2: "grass/shrub", 3: "bare soil", 4: "water", 5: "buildings", 6: "roads", 7: "other paved"}
UVM_TO_MINE = {1: 3, 2: 2, 3: 2, 4: 0, 5: 4, 6: 1, 7: 1}  # -> CLASSES index: tree, open, open, water, building, hard, hard
UVM_NODATA = (0, 15)

# ---------------------------------------------------------------- sites
# center_lonlat: centre of the box. crs: the UTM zone of the state's NAIP items (NAIP's own grid lines up).
# lidar_project: the USGS 3DEP survey in the public Entwine catalogue (usgs-lidar-public).
# city_map: an independent land cover raster for the "city" slot (04_uvm.py), UVM legend.
# hag_max: lidar heights are clipped here. building_hag_cap: column height cap for buildings
#   (on the Mount Washington slope, retaining walls and cliff edges read as tall "buildings").
# gap_m: metres between layers when fully exploded.
# landmarks: lines drawn on the base plate, labelled at their middle point. ("rc", [(row, col), ...]) on the
#   0.6 m grid, or ("lonlat", [(lon, lat), ...]). Retrace them if the box moves (prep/preview.py --zoom).
SITES: dict[str, dict] = {
    "mt-washington": {
        "name": "Mount Washington",
        "city": "Pittsburgh",
        # Near the Duquesne Incline, on the Mount Washington slope: the box holds the Incline, the wooded
        # slope, the Ohio/Monongahela confluence and Point State Park.
        "center_lonlat": (-80.0165, 40.4385),
        "crs": "EPSG:26917",  # UTM 17N, NAD83
        "lidar_project": "PA_WesternPA_2_2019",
        "lidar_year": 2019,
        "standin_naip_year": "2019",
        # The UVM 2019 raster on the MUSA drive (landcover_2019_allegheny3rivers) covers only outer boroughs, none
        # of this box. UVM's 2010 map of the city covers all of it, so that one is the comparison here.
        "city_map": {
            # a relative path is inside data/<site>/
            "path": os.environ.get("CITY_MAP_PATH") or "raw/landcover/landcover_2010_pittsburgh.img",
            "url": "https://gis.w3.uvm.edu/utc/Landcover/Pittsburgh.zip",  # 04_uvm.py fetches it when missing
            "label": "UVM 2010",
            "date": "2010",
            "what": "Pittsburgh Land Cover 2010, University of Vermont Spatial Analysis Lab: about 2 ft, 7 classes, "
            "from 2010 NAIP, 2006 lidar and county GIS layers. Twelve years older than the photo",
            "credit": "University of Vermont Spatial Analysis Laboratory, Pittsburgh Land Cover 2010 (UTC program)",
        },
        "model": ENSEMBLE_NOV18,
        # Picked on the Pittsburgh validation boxes for this ensemble (city_div7.json); also the Chesapeake pick.
        "tree_offset": 0.25,
        "hag_max": 60.0,
        "building_hag_cap": 40.0,
        "gap_m": 45.0,
        "landmarks": {
            "Duquesne Incline": ("rc", [(578, 673), (856, 518)]),  # lower station on W Carson St -> upper station
            "Grandview Avenue": ("rc", [(605, 0), (695, 150), (777, 300), (866, 450), (968, 630), (1017, 750),
                                        (1115, 900), (1205, 1050), (1310, 1200), (1377, 1350)]),
        },
    },
    "center-city": {
        "name": "Center City",
        "city": "Philadelphia",
        # 380 m west of City Hall, so the box holds City Hall, the Comcast towers, Liberty Place and the
        # whole of Rittenhouse Square: about 20th to 13th Street, Race to Spruce.
        "center_lonlat": (-75.1680, 39.9517),
        "crs": "EPSG:26918",  # UTM 18N, NAD83
        # The only 3DEP survey over Center City in the Entwine catalogue: flown in 2015, so towers finished
        # later (the Comcast Technology Center, 2018) have photo but no height.
        "lidar_project": "USGS_LPC_DE_DelawareValley_HD_2015_LAS_2017",
        "lidar_year": 2015,
        "standin_naip_year": "2019",
        "city_map": {
            "path": os.environ.get("CITY_MAP_PATH") or MUSA_DRIVE / "raw/landcover/philadelphia/landcover_2018.tif",
            "label": "UVM 2018",
            "date": "2018",
            "what": "Philadelphia Land Cover 2018, University of Vermont Spatial Analysis Lab with the City of "
            "Philadelphia (2018 Tree Canopy Assessment): 2 ft, 7 classes, from 2017 NAIP and 2018 lidar",
            "credit": "City of Philadelphia and UVM Spatial Analysis Lab, via OpenDataPhilly and PASDA",
        },
        "model": ENSEMBLE_NOV18,
        "tree_offset": 0.0,  # picked on the 6 Philadelphia validation boxes: 0 beats 0.25, 0.5 and 0.75
        "hag_max": 360.0,
        "building_hag_cap": 360.0,
        "gap_m": 45.0,
        # Traced on the NAIP 2022 photo; the towers at their highest lidar return.
        "landmarks": {
            "City Hall": ("lonlat", [(-75.16434, 39.95258), (-75.16352, 39.95258), (-75.16270, 39.95258)]),
            "Rittenhouse Square": ("lonlat", [(-75.17286, 39.95019), (-75.17181, 39.94941), (-75.17079, 39.94866)]),
            "Comcast Center": ("lonlat", [(-75.16876, 39.95479), (-75.16851, 39.95479), (-75.16826, 39.95479)]),
            "One Liberty Place": ("lonlat", [(-75.16838, 39.95257), (-75.16813, 39.95257), (-75.16788, 39.95257)]),
        },
    },
}
SITE = os.environ.get("SITE") or next(iter(SITES))
if SITE not in SITES:
    raise SystemExit(f"SITE={SITE!r} is not in config.SITES: {', '.join(SITES)}")
S = SITES[SITE]

DATA = Path(os.environ.get("PIXEL_AXON_DATA", ROOT / "data")) / SITE
RAW, GRID, OUT = DATA / "raw", DATA / "grid", DATA / "out"
WEB_DATA = ROOT / "web" / "public" / "data"  # the viewer's data: sites.json and one folder per site

CENTER_LONLAT = S["center_lonlat"]
CRS = S["crs"]
RES = 0.6  # m, NAIP 2022 in Pennsylvania
N_PIX = 1665  # 1665 x 0.6 m = 999 m. Divisible by 3 for the 1.8 m web grid
WEB_BLOCK = 3  # 3 x 3 pixels -> one 1.8 m web voxel

# ---------------------------------------------------------------- sources
NAIP_YEAR = "2022"
# 3DEP lidar: the same surveys are on Planetary Computer as 2 m rasters (dtm, hag, classification)
# and on the USGS public bucket as Entwine point clouds. 03_lidar.py reads either.
LIDAR_PROJECT = S["lidar_project"]
LIDAR_EPT = f"https://s3-us-west-2.amazonaws.com/usgs-lidar-public/{LIDAR_PROJECT}/ept.json"
_city_path = Path(S["city_map"]["path"]).expanduser()
CITY_MAP = {**S["city_map"], "path": _city_path if _city_path.is_absolute() else DATA / _city_path}
MODEL = {**S["model"], "tree_offset": S["tree_offset"]}

# ---------------------------------------------------------------- classes
CLASSES = ["water", "hard", "open", "tree", "building"]  # index 0..4, also bottom-to-top layer order
LABELS = {"water": "Water", "hard": "Hard surface", "open": "Open ground", "tree": "Trees", "building": "Buildings"}
NODATA = 255
# Lot model output order (other/water, building, tree, open, hard) -> CLASSES index
MODEL_TO_MINE = [0, 4, 3, 2, 1]

# ---------------------------------------------------------------- heights
FLAT_HEIGHT = 0.3  # m, column height of water, hard and open voxels
HAG_CLIP = (0.0, S["hag_max"])
BUILDING_HAG_CAP = S["building_hag_cap"]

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
GAP = S["gap_m"]
TERRAIN_EXPLODED = 0.15  # terrain relief kept at explode = 1

LANDMARKS: dict[str, tuple[str, list[tuple[float, float]]]] = S["landmarks"]
