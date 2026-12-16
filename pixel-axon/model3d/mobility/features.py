"""Features of every City street centreline segment in Philadelphia County, for the volume model.

    SITE=center-city /opt/anaconda3/envs/geospatial/bin/python model3d/mobility/features.py

One row per centreline segment (seg_id), in the site CRS (UTM). Used by train_volume.py both to train
(at the segments counts snap to, county-wide) and to predict (at the segments the box's links match).

Features (names as in the table):
  cls          City centreline class (1 expressway, 2 major arterial, 3 minor arterial, 4 collector, 5 local;
               other codes: ramps, alleys, private and park roads, grouped as 9)
  oneway       1 if the segment is one-way (centreline FT or TF)
  length_m     segment length
  btw          log1p of edge betweenness on the directed centreline graph (fnode/tnode, one-way respected),
               travel time weights by class, approximated from BTW_K random sources (both directions summed)
  d_cityhall   distance to City Hall, km
  bike         bike facility on the segment from the City bike network (seg_id join): 0 none, 1 sharrow or
               advisory, 2 painted or bus/bike lane, 3 separated or sidepath
  stops200     SEPTA stops (bus, trolley, rail, subway; GTFS static) within 200 m of the segment's middle
  docks200     Indego stations within 200 m
  fa_res, fa_office, fa_com, fa_ind, fa_other
               log1p of OPA floor area (sq ft) by use within 150 m (50 m grid, cell centres within 150 m)
  osm_lanes, osm_speed
               OSM lanes (total) and maxspeed (mph) on the segment where a county OSM tag file exists
               (fetch_osm_county in this file; NaN where missing: the model handles missing values)

Writes data/<site>/model3d/mobility/segment_features.parquet (and .csv.gz if pyarrow is missing).
"""

from __future__ import annotations

import io
import json
import sys
import zipfile
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _lib import MRAW, MWORK, config, http_post, record_source, save_json, sources, today  # noqa: E402

BTW_K = 500
CITY_HALL = (-75.16356, 39.95238)
SPEED = {1: 24.0, 2: 13.0, 3: 11.0, 4: 9.0, 5: 7.0, 9: 5.0}  # m/s by class, for the betweenness weights


def to_utm():
    from pyproj import Transformer

    return Transformer.from_crs(4326, config.CRS, always_xy=True)


def cls_group(c) -> int:
    return int(c) if c in (1, 2, 3, 4, 5) else 9


def load_centreline():
    """seg_id, class, oneway, fnode, tnode, name, utm line coords."""
    import shapely
    from shapely.geometry import shape

    t = to_utm()
    rows = []
    for f in json.loads((MRAW / "city_street_centerline.geojson").read_text())["features"]:
        if not f.get("geometry"):
            continue
        p = f["properties"]
        g = shape(f["geometry"])
        g = shapely.transform(g, lambda c: np.c_[t.transform(c[:, 0], c[:, 1])])
        if g.geom_type == "MultiLineString":
            g = shapely.line_merge(g)
            if g.geom_type == "MultiLineString":
                g = max(g.geoms, key=lambda q: q.length)
        rows.append({"seg_id": int(p["seg_id"]), "cls": cls_group(p["class"]), "cls_raw": p["class"],
                     "oneway": (p.get("oneway") or "B").strip() or "B", "fnode": p["fnode_"], "tnode": p["tnode_"],
                     "name": (p.get("stname") or "").strip(), "geom": g})
    return rows


def betweenness(rows) -> np.ndarray:
    import networkx as nx

    G = nx.DiGraph()
    for i, r in enumerate(rows):
        w = r["geom"].length / SPEED[r["cls"]]
        if r["oneway"] in ("B", "FT"):
            G.add_edge(r["fnode"], r["tnode"], weight=w, i=i)
        if r["oneway"] in ("B", "TF"):
            G.add_edge(r["tnode"], r["fnode"], weight=w, i=i)
    eb = nx.edge_betweenness_centrality(G, k=min(BTW_K, G.number_of_nodes()), weight="weight", normalized=True,
                                        seed=20261215)
    out = np.zeros(len(rows))
    for (u, v), b in eb.items():
        out[G[u][v]["i"]] += b
    return out


def gtfs_stops_utm() -> np.ndarray:
    src = sources().get("septa_gtfs")
    if not src:
        print("features: no SEPTA GTFS yet: stops200 = NaN", file=sys.stderr)
        return np.zeros((0, 2))
    t = to_utm()
    pts = []
    with zipfile.ZipFile(MRAW / src["file"]) as z:
        for name in z.namelist():
            if not name.endswith(".zip"):
                continue
            with zipfile.ZipFile(io.BytesIO(z.read(name))) as inner:
                if "stops.txt" not in inner.namelist():
                    continue
                import csv

                rd = csv.DictReader(io.TextIOWrapper(inner.open("stops.txt"), "utf-8-sig"))
                for r in rd:
                    if r.get("location_type") not in (None, "", "0"):
                        continue
                    pts.append(t.transform(float(r["stop_lon"]), float(r["stop_lat"])))
    return np.unique(np.round(np.array(pts), 1), axis=0)


def indego_utm() -> np.ndarray:
    p = MRAW / "indego_station_information.json"
    if not p.exists():
        return np.zeros((0, 2))
    t = to_utm()
    st = json.loads(p.read_text())["body"]["data"]["stations"]
    return np.array([t.transform(s["lon"], s["lat"]) for s in st])


def floor_area_fields(mid: np.ndarray) -> dict:
    d = json.loads((MRAW / "opa_floor_area_grid50.json").read_text())["rows"]
    uses = ["res", "office", "com", "ind", "other"]
    gx = np.array([r["gx"] for r in d])
    gy = np.array([r["gy"] for r in d])
    gx0, gy0 = gx.min() - 4, gy.min() - 4
    W, H = gx.max() - gx0 + 5, gy.max() - gy0 + 5
    grids = {u: np.zeros((W, H)) for u in uses}
    for r, x, y in zip(d, gx, gy):
        grids[r["use"]][x - gx0, y - gy0] += float(r["sqft"] or 0)
    from scipy import ndimage

    k = np.array([[1.0 if (i * 50) ** 2 + (j * 50) ** 2 <= 150 ** 2 else 0.0 for j in range(-3, 4)] for i in range(-3, 4)])
    cx = np.floor(mid[:, 0] / 50).astype(int) - gx0
    cy = np.floor(mid[:, 1] / 50).astype(int) - gy0
    ok = (cx >= 0) & (cx < W) & (cy >= 0) & (cy < H)
    out = {}
    for u in uses:
        s = ndimage.convolve(grids[u], k, mode="constant")
        v = np.zeros(len(mid))
        v[ok] = s[cx[ok], cy[ok]]
        out[f"fa_{u}"] = np.log1p(v)
    return out


def bike_by_seg() -> dict:
    rank = {"Sharrow": 1, "Advisory Bike Lane": 1, "Painted Bike Lane": 2, "Bus/Bike Lane": 2,
            "On-Street Separated Bike Lane": 3, "Raised Separated Bike Lane": 3, "Shared Use Sidepath": 3}
    out: dict[int, int] = {}
    for f in json.loads((MRAW / "city_bike_network.geojson").read_text())["features"]:
        p = f["properties"]
        if p.get("seg_id") is None:
            continue
        out[int(p["seg_id"])] = max(out.get(int(p["seg_id"]), 0), rank.get(p.get("bikewaytyp"), 1))
    return out


# ---------------------------------------------------------------- optional: OSM lanes / maxspeed county-wide
OSM_COUNTY_Q = """
[out:json][timeout:300];
way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$"]({s},{w},{n},{e});
out tags center;
"""


def fetch_osm_county(force: bool = False) -> None:
    """Lanes and maxspeed of every drivable OSM way in the county bbox (tags and way centres only)."""
    p = MRAW / "osm_county_lanes.json"
    if p.exists() and not force:
        return
    q = OSM_COUNTY_Q.format(s=39.867, w=-75.2803, n=40.1379, e=-74.9558)
    urls = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter",
            "https://overpass.kumi.systems/api/interpreter"]
    for i in range(6):
        try:
            d = http_post(urls[i % 3], {"data": q}, tries=1, timeout=400)
            if "elements" in d:
                break
        except Exception as e:  # noqa: BLE001
            print(f"osm county: {e}", file=sys.stderr)
    else:
        print("osm county: Overpass unavailable; osm_lanes/osm_speed stay NaN", file=sys.stderr)
        return
    keep = []
    for el in d["elements"]:
        tg = el.get("tags", {})
        if "center" not in el:
            continue
        keep.append({"id": el["id"], "lon": el["center"]["lon"], "lat": el["center"]["lat"],
                     "highway": tg.get("highway"), "lanes": tg.get("lanes"), "maxspeed": tg.get("maxspeed"),
                     "oneway": tg.get("oneway"), "name": tg.get("name")})
    save_json(p, {"fetched": today(), "query": q, "osm_base": d.get("osm3s", {}).get("timestamp_osm_base"),
                  "ways": keep})
    record_source("osm_county_lanes", {"url": urls[i % 3], "query": q, "file": p.name, "fetched": today(),
                                       "records": len(keep), "licence": "ODbL 1.0",
                                       "credit": "© OpenStreetMap contributors (ODbL)"})


def num(s):
    try:
        return float(str(s).split(";")[0].replace("mph", "").strip())
    except (TypeError, ValueError):
        return np.nan


def osm_lanes_speed(rows, mid) -> tuple[np.ndarray, np.ndarray]:
    p = MRAW / "osm_county_lanes.json"
    lanes = np.full(len(rows), np.nan)
    speed = np.full(len(rows), np.nan)
    if not p.exists():
        return lanes, speed
    from scipy.spatial import cKDTree
    from _lib import norm_street

    t = to_utm()
    ways = json.loads(p.read_text())["ways"]
    xy = np.array([t.transform(w["lon"], w["lat"]) for w in ways])
    tree = cKDTree(xy)
    for i, r in enumerate(rows):
        cand = tree.query_ball_point(mid[i], 60)
        best, bd = None, 1e9
        nm = norm_street(r["name"])
        for j in cand:
            d = r["geom"].distance(__import__("shapely").geometry.Point(xy[j]))
            if nm and norm_street(ways[j].get("name")) == nm:
                d -= 15
            if d < bd:
                best, bd = j, d
        if best is not None and bd < 20:
            lanes[i] = num(ways[best].get("lanes"))
            speed[i] = num(ways[best].get("maxspeed"))
    return lanes, speed


def build() -> "object":
    import pandas as pd
    from scipy.spatial import cKDTree

    rows = load_centreline()
    print(f"centreline: {len(rows)} segments")
    mid = np.array([r["geom"].interpolate(0.5, normalized=True).coords[0] for r in rows])
    ch = np.array(to_utm().transform(*CITY_HALL))
    btw = betweenness(rows)
    bk = bike_by_seg()
    stops = gtfs_stops_utm()
    docks = indego_utm()
    cnt = lambda pts, r: (np.array([len(x) for x in cKDTree(pts).query_ball_point(mid, r)]) if len(pts) else np.full(len(mid), np.nan))  # noqa: E731
    fa = floor_area_fields(mid)
    lanes, speed = osm_lanes_speed(rows, mid)
    df = pd.DataFrame({
        "seg_id": [r["seg_id"] for r in rows], "name": [r["name"] for r in rows],
        "cls": [r["cls"] for r in rows], "cls_raw": [r["cls_raw"] for r in rows],
        "oneway_code": [r["oneway"] for r in rows], "oneway": [int(r["oneway"] in ("FT", "TF")) for r in rows],
        "length_m": [r["geom"].length for r in rows], "btw": np.log1p(btw * 1e4),
        "d_cityhall": np.hypot(*(mid - ch).T) / 1000, "bike": [bk.get(r["seg_id"], 0) for r in rows],
        "stops200": cnt(stops, 200), "docks200": cnt(docks, 200), **fa, "osm_lanes": lanes, "osm_speed": speed,
        "mx": mid[:, 0], "my": mid[:, 1],
    })
    return df, rows


FEATURES = ["cls", "oneway", "length_m", "btw", "d_cityhall", "bike", "stops200", "docks200",
            "fa_res", "fa_office", "fa_com", "fa_ind", "fa_other", "osm_lanes", "osm_speed"]


def load_features():
    import pandas as pd

    p = MWORK / "segment_features.pkl"
    if not p.exists():
        raise SystemExit(f"{p} missing: run model3d/mobility/features.py")
    return pd.read_pickle(p)


def main() -> None:
    import argparse

    ap = argparse.ArgumentParser()
    ap.add_argument("--osm-county", action="store_true", help="try the county OSM lanes/maxspeed fetch first")
    a = ap.parse_args()
    if a.osm_county:
        fetch_osm_county()
    df, _ = build()
    MWORK.mkdir(parents=True, exist_ok=True)
    df.to_pickle(MWORK / "segment_features.pkl")
    print(df[FEATURES].describe().T[["count", "mean", "50%", "max"]].round(2).to_string())


if __name__ == "__main__":
    main()
