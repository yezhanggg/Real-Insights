"""Write the web manifest (model.json) and copy buildings.json next to the packed layers.

    SITE=center-city .venv/bin/python model3d/manifest.py [--out web/public/data/<site>/model]

model.json follows the contract the viewer is built against: site, crs, origin_xy (the box centre, the
local origin), ground_min_m, size_m, max_height_m, layers bottom to top (id, label, file, color, count,
source), renders and credits. A few extra keys (axes, explode, detail per layer, poster) are additive.

real: the live viewer's real look: the aerial photo (overview, close-up tiles, lift mask; model3d/real_assets.py) with where it lies and its sun, facades.json, and the CC0 sky and textures
(model3d/facade.py, run it first). Absent when the photo has not been made (model3d/ortho.py).

renders: the real look's renders (make model3d-render-real) when all of them are in <out>/renders, with the
drawing look's exploded view as "drawing"; otherwise the drawing look's. poster (shown while the model loads,
which is drawn in the drawing look) is always the drawing look's assembled view.
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import CX, CY, SIZE, WEB, WORK  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402


REAL_RENDERS = [("aerial", "real-aerial.jpg"), ("assembled", "real-assembled.jpg"), ("exploded", "real-exploded.jpg"),
                ("section", "real-section.jpg"), ("cityhall", "real-cityhall.jpg")]
DRAWING_RENDERS = [("assembled", "assembled.jpg"), ("exploded", "exploded.jpg"), ("section", "section.jpg"),
                   ("cityhall", "cityhall.jpg")]


def renders_in(out: Path) -> dict:
    rd = out / "renders"
    if all((rd / f).exists() for _, f in REAL_RENDERS):
        r = {k: f"renders/{f}" for k, f in REAL_RENDERS}
        r["drawing"] = "renders/exploded.jpg"
        return r
    return {k: f"renders/{f}" for k, f in DRAWING_RENDERS}


def large_in(out: Path) -> dict:
    """3600 px copies of the real renders (renders/large/, for the stage viewer, which zooms in), where present."""
    return {k: f"renders/large/{f}" for k, f in REAL_RENDERS if (out / "renders" / "large" / f).exists()}


def ids_in(out: Path) -> dict:
    """The real renders' ID passes (renders/ids/, make model3d-ids): which building is at each pixel, where present."""
    return {k: f"renders/ids/{Path(f).stem}.bin" for k, f in REAL_RENDERS
            if (out / "renders" / "ids" / f"{Path(f).stem}.bin").exists()}


def web_photo(out: Path, ortho: dict) -> dict | None:
    """The real look in the live viewer (model3d/real_assets.py makes the files): the City's aerial photo as flown (its
    own shadows, the April sun) at 4096 px, its full 8000 px as tiles for close-ups and its shadow-lift mask (for a sun
    you can move), where it lies (bounds in the local frame, metres east and north of the box centre), how the viewer
    makes its sky (sky: a physical model, no file) and the CC0 close-up textures."""
    if not ortho:
        return None
    from real_assets import build  # noqa: PLC0415

    keys = build(out, WORK, ortho)
    if not keys.get("photo"):
        return None
    return {"photo": keys["photo"], "px": keys["px"], "tiles": keys.get("tiles"), "lift": keys.get("lift"),
            "bounds_local": ortho["bounds_local"], "as_flown": "file_raw" in ortho,
            "flown": ortho.get("flown"), "sun": {k: ortho["sun"][k] for k in ("azimuth_deg", "elevation_deg")},
            "source": ortho.get("source"), "licence": ortho.get("licence"),
            "facades": "facades.json" if (WORK / "facades.json").exists() else None,
            "sky": keys.get("sky"), "textures": keys.get("textures")}


def load(name: str) -> dict:
    p = WORK / name
    return json.loads(p.read_text()) if p.exists() else {}


def lidar_dates() -> str:
    """Acquisition dates from the LAS GPS times (adjusted standard GPS time)."""
    try:
        import laspy
        import numpy as np

        lo, hi = None, None
        for f in sorted((config.DATA / "model-raw" / "lidar2024").glob("*.laz")):
            with laspy.open(f) as rd:
                for pts in rd.chunk_iterator(2_000_000):
                    t = np.asarray(pts.gps_time)
                    lo = t.min() if lo is None else min(lo, t.min())
                    hi = t.max() if hi is None else max(hi, t.max())
                    break
        gps0 = datetime(1980, 1, 6, tzinfo=timezone.utc)
        a = gps0 + timedelta(seconds=float(lo) + 1e9)
        b = gps0 + timedelta(seconds=float(hi) + 1e9)
        return f"{a:%Y-%m-%d}..{b:%Y-%m-%d}"
    except Exception:  # noqa: BLE001
        return "2024"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=WEB)
    a = ap.parse_args()
    out: Path = a.out
    out.mkdir(parents=True, exist_ok=True)
    frame = load("frame.json")
    bst, gst, tst, pst = load("buildings_stats.json"), load("ground_stats.json"), load("trees_stats.json"), load("parcels_stats.json")
    tr = load("transit.json")
    dates = frame.get("lidar_dates") or lidar_dates()
    frame["lidar_dates"] = dates
    (WORK / "frame.json").write_text(json.dumps(frame, indent=1))
    lines = sorted({m["line"] for m in tr.get("lines", [])})
    layers = [
        {"id": "transit", "label": "Underground transit", "file": "transit.glb", "color": "#7c3aed",
         "count": len(lines),
         "source": "OpenStreetMap (ODbL): SEPTA Broad Street and Market-Frankford Lines, subway-surface trolley tunnel, "
                   "Regional Rail Commuter Connection, PATCO; platforms, concourses, entrances. Depths approximate",
         "detail": {"lines": lines, "stations": [s["name"] for s in tr.get("stations", [])], "entrances": tr.get("entrances"),
                    "depth_rule": tr.get("depth_rule")}},
        {"id": "ground", "label": "Ground", "file": "ground.glb", "color": "#d6d3d1",
         "count": 3,
         "source": f"USGS 3DEP lidar 2024 ground ({dates}), NAIP 2022 photo, City of Philadelphia curbs and DOR parcels",
         "detail": {"nodes": ["terrain (NAIP photo)", "roadway (City curbs: drivable pavement)",
                              "sidewalk (blocks inside the curbs minus parcels, +0.15 m)"],
                    "roadway_m2": gst.get("roadway_m2"), "sidewalk_m2": gst.get("sidewalk_m2")}},
        {"id": "landcover", "label": "Land cover (CNN 2022)", "file": "landcover.glb", "color": "#8D99AE",
         "count": len(gst.get("landcover", {}).get("palette", {})),
         "source": "Pixel Axon CNN 2022 land cover on NAIP 2022 (the voxel model's classes and palette)",
         "detail": gst.get("landcover")},
        {"id": "parcels", "label": "Parcels", "file": "parcels.glb", "color": "#a78bfa",
         "count": pst.get("lots"), "source": "City of Philadelphia, Department of Records parcels (lot lines)",
         "detail": {"length_km": pst.get("length_km")}},
        {"id": "trees", "label": "Trees", "file": "trees.glb", "color": "#8fbf9a",
         "count": tst.get("count"),
         "source": "Philadelphia Parks & Recreation tree inventory 2026 (species, trunk size) with heights from the "
                   "2024 lidar, plus lidar crowns the inventory does not hold",
         "detail": {"inventory": tst.get("inventory"), "lidar": tst.get("lidar"), "max_height_m": tst.get("max_height_m")}},
        {"id": "buildings", "label": "Buildings", "file": "buildings.glb", "color": "#f4f2ee",
         "count": bst.get("count"),
         "source": "City of Philadelphia building footprints (plus the buildings they miss, outlined by Overture/OSM or the "
                   "lidar), roofs from the 2024 lidar (setbacks, spires, sloped roofs), attributes from OPA and OpenStreetMap",
         "detail": {"sources": bst.get("sources"), "added_footprints": bst.get("added_footprints"), "levels": bst.get("levels"), "triangles": bst.get("triangles"),
                    "feature_attribute": "_FEATURE_ID (uint16) = index into buildings.json"}},
    ]
    model = {
        "site": config.SITE,
        "crs": config.CRS,
        "origin_xy": [round(CX, 2), round(CY, 2)],
        "ground_min_m": round(float(frame.get("ground_min_m", bst.get("ground_min_m", 0.0))), 2),
        "size_m": int(round(SIZE)),
        "max_height_m": bst.get("max_height_m"),
        "layers": layers,
        "renders": renders_in(out),
        "renders_large": large_in(out),
        "renders_ids": ids_in(out),
        "poster": "renders/assembled.jpg",
        "real": web_photo(out, load("ortho.json")),
        "axes": "glTF Y-up, +X east, -Z north, metres; origin = box centre (origin_xy in crs); "
                "y = 0 at ground_min_m (NAVD88 metres)",
        "explode": {"order": [ly["id"] for ly in layers], "gap_m": 75},
        "vector_shift_m": frame.get("vector_shift_m"),
        "credits": [
            f"Roofs, terrain and tree heights: USGS 3D Elevation Program lidar, project PA_17County_D24 (flown {dates}), public domain",
            "Building footprints, names and addresses: City of Philadelphia, L&I building footprints (OpenDataPhilly), City of Philadelphia open data terms",
            "Year built, stories, use and market value: City of Philadelphia, Office of Property Assessment (OPA properties), City of Philadelphia open data terms",
            "Footprints of buildings the City data misses: Overture Maps Foundation buildings (2026-11-18 release; outlines from OpenStreetMap, ODbL 1.0, and Microsoft ML Buildings, ODbL 1.0), else vectorised from the 2024 lidar (model3d/footprints.py)",
            "Streets: City of Philadelphia Streets Department, curbs (drivable pavement); parcels: City of Philadelphia Department of Records, City of Philadelphia open data terms",
            "Trees: Philadelphia Parks & Recreation tree inventory (2026 snapshot), City of Philadelphia open data terms",
            "Underground transit, some building names and levels: © OpenStreetMap contributors, ODbL 1.0 (transit.glb and the OSM-derived fields are available under the ODbL)",
            "Photo: USDA NAIP 2022 (2022-05-10), public domain, via Microsoft Planetary Computer",
            "Roofs and ground in the real-look renders: City of Philadelphia aerial imagery 2025 (3 in, true ortho), via PASDA "
            "(tiles mirrored on Source Cooperative), City of Philadelphia open data terms",
            "Land cover: Pixel Axon CNN 2022 (Ye Zhang's MUSA lot model ensemble on NAIP 2022)",
            "Model, Blender renders and Vision REAL look: Ye Zhang, 2026. Render fonts: Space Grotesk and DM Sans (SIL Open Font License)",
        ],
    }
    (out / "model.json").write_text(json.dumps(model, indent=1, ensure_ascii=False))
    shutil.copy(WORK / "buildings.json", out / "buildings.json")
    if (WORK / "facades.json").exists():
        shutil.copy(WORK / "facades.json", out / "facades.json")
    if (WORK / "trees.json").exists():
        shutil.copy(WORK / "trees.json", out / "trees.json")
    print(f"wrote {out / 'model.json'}: {[(ly['id'], ly['count']) for ly in layers]}, lidar {dates}")


if __name__ == "__main__":
    main()
