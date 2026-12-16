"""Lots for knock down and rebuild (web/src/edit/): per building, its footprint, the DOR parcel(s) it stands on (the
lot), the lot's area and the base zoning district; and the streets as polygons, for street edits.

    SITE=center-city .venv/bin/python model3d/lots.py        # writes web/public/data/<site>/model/lots.json

Inputs: <work>/enrich/_index.geojson (one footprint per building, buildings.json order; enrich_index.py),
model-raw/city_parcels.geojson (City Department of Records parcels; status 1 and 3 are the active lots, as
parcels.py and ground.py read them), <work>/enrich/zoning.json (base district per footprint; enrich/zoning.py),
model-raw/city_curbs.geojson and model-raw/mobility/city_street_centerline.geojson (the streets), the 2024 lidar
ground (frame.dtm_at) for heights.

The lot of a building: every active parcel that shares at least LOT_SHARE of the smaller of the two (footprint or
parcel) with the footprint and at least LOT_MIN_M2, merged. A footprint that touches no parcel that way keeps no lot
(lot: null; the viewer then builds on the footprint and says so). Buildings whose footprint lies mostly (over half)
inside a lot are listed with it (on_lot), so the viewer can clear the whole lot.

Streets (a stand-in until the mobility step's link polygons, MODEL/mobility.json, are in): the City's drivable
pavement (curbs, fcode != 9999) split among the City street centreline segments by nearest segment (a Voronoi
partition of points every VORONOI_STEP m along each segment), one polygon per segment with its seg_id, name, class
and one-way flag.

Geometry is in the model's frame (web contract): metres, x east of the box centre, z = -north, y above the box's
lowest ground; areas are measured in UTM 18N (EPSG:26918), whose scale factor here is within 0.04% of 1, so areas
are good to about 0.1%.
"""

from __future__ import annotations

import datetime as dt
import json
import sys
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import MultiPoint, shape
from shapely.strtree import STRtree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BOX_LOCAL, RAW, WEB, WORK, geom_to_local, polygons_of, read_geojson_local, save_json  # noqa: E402
from frame import dtm_at, ground_min  # noqa: E402

LOT_SHARE = 0.25  # a parcel joins a building's lot when they share this much of the smaller of the two
LOT_MIN_M2 = 4.0  # ... and at least this many square metres
ON_LOT = 0.5  # a building is on a lot when this share of its footprint is inside it
SIMPLIFY = 0.03  # m, ring simplification (keeps every corner; drops collinear points)
VORONOI_STEP = 3.0  # m between the centreline points that split the pavement among streets
STREET_REACH = 25.0  # m: a street's polygon stays within this of its centreline
STREET_MIN_M2 = 8.0
SQFT = 10.763910417  # ft² per m²


def ring_xz(poly, gmin: float, lift: float = 0.0) -> dict:
    """A polygon -> {outer: [[x, y, z], ...], holes: [...]}: model frame, ground height per vertex."""
    def one(coords):
        c = np.asarray(coords)[:-1]
        e, n = c[:, 0], c[:, 1]
        y = dtm_at(e, n) - gmin + lift
        return [[round(float(a), 2), round(float(h), 2), round(float(-b), 2)] for a, h, b in zip(e, y, n)]

    poly = shapely.geometry.polygon.orient(poly, 1.0)  # counter-clockwise outer (east/north), as the viewer expects
    return {"outer": one(poly.exterior.coords), "holes": [one(r.coords) for r in poly.interiors]}


def parts(g, gmin: float) -> list[dict]:
    return [ring_xz(p.simplify(SIMPLIFY), gmin) for p in polygons_of(g) if p.area > 0.5]


def main() -> None:
    gmin = ground_min()
    idx = json.loads((WORK / "enrich" / "_index.geojson").read_text())
    feats = sorted(idx["features"], key=lambda f: f["properties"]["index"])
    zoning = json.loads((WORK / "enrich" / "zoning.json").read_text())
    zb = zoning.get("buildings", {})

    fps = []
    for f in feats:
        g = geom_to_local(shape(f["geometry"]))
        if not g.is_valid:
            g = g.buffer(0)
        fps.append(g)

    parcels = [(g, p) for g, p in read_geojson_local(RAW / "city_parcels.geojson", buffer=60) if p.get("status") in (1, 3)]
    ptree = STRtree([g for g, _ in parcels])
    ftree = STRtree(fps)

    out = []
    no_lot = 0
    for i, (fp, f) in enumerate(zip(fps, feats)):
        props = f["properties"]
        chosen = []
        for pi in ptree.query(fp, predicate="intersects"):
            pg, pp = parcels[pi]
            inter = fp.intersection(pg).area
            if inter >= LOT_MIN_M2 and inter >= LOT_SHARE * min(fp.area, pg.area):
                chosen.append((pg, pp))
        lot = shapely.union_all([g for g, _ in chosen]).buffer(0) if chosen else None
        if lot is not None:
            lot = shapely.union_all([p for p in polygons_of(lot.buffer(0.02, join_style="mitre").buffer(-0.02, join_style="mitre")) if p.area > 1.0])
        if lot is None or lot.is_empty:
            lot = None
            no_lot += 1
        on_lot = []
        if lot is not None:
            for j in ftree.query(lot, predicate="intersects"):
                if j != i and fps[j].area > 0 and fps[j].intersection(lot).area > ON_LOT * fps[j].area:
                    on_lot.append(int(j))
        z = zb.get(str(i)) or {}
        out.append({
            "i": i,
            "id": props.get("id"),
            "address": props.get("address"),
            "footprint": parts(fp, gmin),
            "footprint_m2": round(float(fp.area), 2),
            "lot": parts(lot, gmin) if lot is not None else None,
            "lot_m2": round(float(lot.area), 2) if lot is not None else None,
            "lot_sqft": round(float(lot.area) * SQFT, 0) if lot is not None else None,
            "lot_in_box": round(float(lot.intersection(BOX_LOCAL).area / lot.area), 3) if lot is not None else None,
            "parcels": [{"mapreg": pp.get("mapreg"), "address": pp.get("addr_std"), "m2": round(float(pg.area), 1)} for pg, pp in chosen],
            "on_lot": sorted(on_lot),
            "zoning": z.get("zoning"),
            "zoning_share": z.get("zoning_share"),
            "zoning_2": z.get("zoning_2"),
            "overlays": z.get("overlays") or [],
        })

    streets = build_streets(gmin)

    doc = {
        "about": "Lots for knock down and rebuild: footprint, DOR parcel lot, lot area, base zoning district; streets "
                 "as polygons. Model frame: metres, x east, z = -north, y above the box's lowest ground. model3d/lots.py",
        "generated": dt.date.today().isoformat(),
        "sources": {
            "footprints": "model3d/enrich/_index.geojson (City of Philadelphia L&I footprints, with the model's additions)",
            "parcels": "City of Philadelphia Department of Records parcels (DOR_Parcel), active (status 1, 3)",
            "zoning": "City of Philadelphia Zoning_BaseDistricts and Zoning_Overlays (enrich/zoning.py)",
            "streets": "City of Philadelphia Curbs (cartways) split by Street_Centerline segment (nearest segment)",
            "heights": "USGS 3DEP lidar 2024 ground",
        },
        "rules": {"lot_share": LOT_SHARE, "lot_min_m2": LOT_MIN_M2, "on_lot": ON_LOT, "area_crs": "EPSG:26918"},
        "buildings": out,
        "streets": streets,
        "streets_source": "city-curbs-by-centreline",
    }
    path = WEB / "lots.json"
    path.write_text(json.dumps(doc, separators=(",", ":"), ensure_ascii=False))
    save_json(WORK / "lots_stats.json", {"buildings": len(out), "no_lot": no_lot, "streets": len(streets), "bytes": path.stat().st_size})
    print(f"lots: {len(out)} buildings, {len(out) - no_lot} with a lot, {no_lot} without; {len(streets)} street polygons; "
          f"{path.stat().st_size / 1e6:.2f} MB -> {path}")


def build_streets(gmin: float) -> list[dict]:
    mraw = RAW / "mobility"
    cl_path = mraw / "city_street_centerline.geojson"
    curb_path = mraw / "city_curbs.geojson" if (mraw / "city_curbs.geojson").exists() else RAW / "city_curbs.geojson"
    if not cl_path.exists() or not curb_path.exists():
        return []
    curbs = read_geojson_local(curb_path, buffer=5)
    road = shapely.union_all([g for g, p in curbs if p.get("fcode") != 9999]).intersection(BOX_LOCAL)
    road = shapely.make_valid(shapely.union_all([q for q in polygons_of(road) if q.area > 2.0]))
    segs = []
    for g, p in read_geojson_local(cl_path, buffer=20):
        g = g.intersection(BOX_LOCAL.buffer(20))
        if g.is_empty or g.length < 2:
            continue
        segs.append((g, p))
    if not segs:
        return []
    pts, lab = [], []
    for k, (g, _) in enumerate(segs):
        for ln in getattr(g, "geoms", [g]):
            d = np.arange(0, ln.length + 1e-6, VORONOI_STEP)
            for t in d:
                q = ln.interpolate(t)
                pts.append((q.x, q.y))
                lab.append(k)
    pts = np.asarray(pts)
    # one cell per point (duplicates dropped first: a shared node belongs to its first segment)
    _, keep = np.unique(np.round(pts, 2), axis=0, return_index=True)
    keep = np.sort(keep)
    cells = shapely.voronoi_polygons(MultiPoint(pts[keep]), extend_to=BOX_LOCAL.buffer(200), ordered=True)
    by_seg: dict[int, list] = {}
    for c, k in zip(cells.geoms, np.asarray(lab)[keep]):
        by_seg.setdefault(int(k), []).append(c)
    out = []
    for k, cs in by_seg.items():
        g, p = segs[k]
        cell = shapely.make_valid(shapely.union_all([shapely.make_valid(c) for c in cs]).buffer(0.01))
        poly = cell.intersection(road).intersection(g.buffer(STREET_REACH))
        poly = shapely.union_all([q for q in polygons_of(poly) if q.area > STREET_MIN_M2])
        if poly.is_empty:
            continue
        c = shapely.get_coordinates(g)
        out.append({
            "id": int(p.get("seg_id") or k),
            "name": " ".join(w.capitalize() for w in (p.get("stname") or p.get("streetlabe") or "").split()) or None,
            "class": p.get("class"),
            "oneway": p.get("oneway"),
            "length_m": round(float(g.length), 1),
            "line": [[round(float(a), 1), round(float(-b), 1)] for a, b in c],
            "poly": parts(poly, gmin),
            "m2": round(float(poly.area), 1),
        })
    return out


if __name__ == "__main__":
    main()
