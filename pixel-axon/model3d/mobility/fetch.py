"""Fetch the open transport sources for the mobility model into data/<site>/model-raw/mobility/.

    SITE=center-city /opt/anaconda3/envs/geospatial/bin/python model3d/mobility/fetch.py [--only a,b] [--force]

Every source is keyless. Each file is saved as the source served it (GeoJSON, JSON, ZIP, TIFF) and
model-raw/mobility/sources.json records its URL, query, fetch date, record count and licence. Requests go
one at a time with a pause (PAUSE in _lib.py) under a generic client name.

Steps (--only names):
  dvrpc       DVRPC count locations, Philadelphia County, every year: traffic (all types), bicycle,
              pedestrian layers (arcgis.dvrpc.org). The training set of train_volume.py.
  hourly      DVRPC count detail (cloud.dvrpc.org traffic-counts API v2, /volume/hourly/{num}): every
              count since 2010 inside the graph extent (box + margin + 100 m), plus a random county sample
              (since 2012) of up to HOURLY_PER_BUCKET counts per (mode, functional class), for the hour
              profiles and the hourly held-out check.
  city        City of Philadelphia (ArcGIS): street centreline (county; oneway, class, seg_id), bike network
              (county), intersection controls and curbs (box + margin).
  penndot     PennDOT RMS traffic segments in Philadelphia (CTY_CODE 67): AADT on state roads, used only as
              an independent check of the daily model.
  osm         OpenStreetMap (Overpass) for the box + margin: highways with lanes, turn:lanes, oneway,
              maxspeed, cycleway*, sidewalk; footways and crossings; traffic signals; turn restriction
              relations; bus stops; parking; subway entrances.
  opa         OPA floor area (Carto SQL on the City's public OPA table), summed on a 50 m grid by use,
              county-wide: a training feature (no parcel-level rows are saved).
  indego      Indego GBFS 1.1 station information and status (snapshot), and the latest quarterly trip file.
  septa       SEPTA GTFS static (latest GitHub release) and one snapshot of the real-time vehicle feeds
              (TransitView JSON, GTFS-RT vehicle positions) for reference.
  dem         USGS 3DEP 1/3 arc-second DEM (5 m export) over the box + margin, for heights outside the
              lidar pad.
"""

from __future__ import annotations

import argparse
import io
import json
import random
import sys
import time
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _lib import MARGIN, MRAW, UA, box_lonlat, box_xy, config, http_get, http_post, record_source, save_json, today  # noqa: E402

DVRPC = "https://arcgis.dvrpc.org/portal/rest/services/Transportation"
DVRPC_API = "https://cloud.dvrpc.org/api/traffic-counts/v2"
CITY = "https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services"
PENNDOT = "https://gis.penndot.pa.gov/gis/rest/services/opendata/roadwaytraffic/MapServer/0"
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter",
            "https://overpass.kumi.systems/api/interpreter"]
CARTO = "https://phl.carto.com/api/v2/sql"
GBFS = "https://gbfs.bcycle.com/bcycle_indego"
INDEGO_DATA = "https://www.rideindego.com/about/data/"
SEPTA_GTFS = "https://api.github.com/repos/septadev/GTFS/releases/latest"
SEPTA_RT = {"transitview": "https://www3.septa.org/api/TransitViewAll/index.php",
            "vehicle_positions": "https://www3.septa.org/gtfsrt/septa-pa-us/Vehicle/rtVehiclePosition.pb"}
DEM = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer/exportImage"

CITY_LIC = "City of Philadelphia open data (OpenDataPhilly; public use, provided as is)"
DVRPC_LIC = "DVRPC Travel Monitoring counts, public (dvrpc.org/traffic)"
HOURLY_PER_BUCKET = {"traffic": 60, "bicycle": 220, "pedestrian": 220}  # county sample per (mode, class)


def arcgis_all(layer: str, where: str = "1=1", envelope=None, fields: str = "*", page: int = 2000,
               order: str = "objectid") -> list:
    feats, offset = [], 0
    while True:
        q = {"where": where, "outFields": fields, "outSR": 4326, "f": "geojson", "resultOffset": offset,
             "resultRecordCount": page, "orderByFields": order}
        if envelope:
            x0, y0, x1, y1 = envelope
            q.update(geometry=f"{x0},{y0},{x1},{y1}", geometryType="esriGeometryEnvelope",
                     inSR=config.CRS.split(":")[1], spatialRel="esriSpatialRelIntersects")
        d = http_get(f"{layer}/query", q)
        batch = d.get("features", [])
        feats += batch
        more = d.get("exceededTransferLimit") or d.get("properties", {}).get("exceededTransferLimit")
        if not batch or not more:
            break
        offset += len(batch)
    return feats


def save_fc(path: Path, feats: list, meta: dict) -> None:
    save_json(path, {"type": "FeatureCollection", "fetched": today(), "source": meta, "features": feats})


# ---------------------------------------------------------------- DVRPC
def fetch_dvrpc(force: bool) -> None:
    for name, layer in (("traffic", "trafficcounts"), ("bicycle", "bicyclecounts"), ("pedestrian", "pedestriancounts")):
        path = MRAW / f"dvrpc_{name}_counts.geojson"
        url = f"{DVRPC}/{layer}/FeatureServer/0"
        where = "co_name LIKE 'Philadelphia%'"
        if not path.exists() or force:
            feats = arcgis_all(url, where=where)
            save_fc(path, feats, {"url": url, "where": where})
            print(f"dvrpc {name}: {len(feats)} count locations")
        n = len(json.loads(path.read_text())["features"])
        record_source(f"dvrpc_{name}", {"url": url, "query": where, "file": path.name, "fetched": today(),
                                        "records": n, "licence": DVRPC_LIC,
                                        "credit": "Delaware Valley Regional Planning Commission"})


def fetch_hourly(force: bool) -> None:
    """The DVRPC hourly detail for the counts the model needs (see the module doc)."""
    import numpy as np
    from pyproj import Transformer

    t = Transformer.from_crs(4326, config.CRS, always_xy=True)
    ex0, ey0, ex1, ey1 = box_xy(MARGIN + 100)
    want: dict[int, str] = {}
    buckets: dict[tuple, list] = {}
    for name in ("traffic", "bicycle", "pedestrian"):
        for f in json.loads((MRAW / f"dvrpc_{name}_counts.geojson").read_text())["features"]:
            p = f["properties"]
            typ = (p.get("type") or "").strip()
            if name == "traffic" and typ not in ("Volume", "15 min Volume", "Class"):
                continue  # Turning Movement, Manual Class and Crosswalk have no data in the API
            yr = p.get("setyear") or 0
            if not f.get("geometry") or yr < 2010:
                continue
            lon, lat = f["geometry"]["coordinates"][:2]
            x, y = t.transform(lon, lat)
            num = int(p["recordnum"])
            if ex0 <= x <= ex1 and ey0 <= y <= ey1:
                want[num] = "near"
            elif yr >= 2012:
                buckets.setdefault((name, p.get("fc") or 0), []).append(num)
    rng = random.Random(20261215)
    for k, nums in sorted(buckets.items(), key=lambda kv: str(kv[0])):
        rng.shuffle(nums)
        for n in nums[:HOURLY_PER_BUCKET[k[0]]]:
            want.setdefault(n, "sample")
    out = MRAW / "dvrpc_hourly"
    out.mkdir(parents=True, exist_ok=True)
    got = missing = 0
    # the near ones first: they are the measured links
    todo = [n for n in sorted(want, key=lambda n: (want[n] != "near", n)) if force or not (out / f"{n}.json").exists()]
    print(f"dvrpc hourly: {len(want)} records wanted ({sum(v == 'near' for v in want.values())} near), "
          f"{len(todo)} to fetch", flush=True)
    for i, n in enumerate(todo):
        d = http_get(f"{DVRPC_API}/volume/hourly/{n}")
        if d is None:
            missing += 1
            (out / f"{n}.json").write_text(json.dumps({"record_num": n, "missing": True, "fetched": today()}))
            continue
        d["fetched"] = today()
        d["selected_as"] = want[n]
        (out / f"{n}.json").write_text(json.dumps(d))
        got += 1
        if i % 100 == 0:
            print(f"  {i}/{len(todo)}", flush=True)
    files = list(out.glob("*.json"))
    record_source("dvrpc_hourly", {"url": f"{DVRPC_API}/volume/hourly/{{record_num}}", "dir": out.name,
                                   "fetched": today(), "records": len(files), "selection":
                                   "all counts since 2010 inside the graph extent (+100 m); a random county sample "
                                   f"since 2012 of up to {HOURLY_PER_BUCKET} per (mode, functional class)",
                                   "licence": DVRPC_LIC, "credit": "Delaware Valley Regional Planning Commission"})
    print(f"dvrpc hourly: fetched {got}, not in the API {missing}, on disk {len(files)}")


# ---------------------------------------------------------------- City of Philadelphia
def fetch_city(force: bool) -> None:
    env = box_xy()
    layers = {
        "city_street_centerline": ("Street_Centerline", None, "Street centreline, county (oneway, class, seg_id)"),
        "city_bike_network": ("Bike_Network", None, "Bike network, county (facility type, flow, side)"),
        "city_intersection_controls": ("Intersection_Controls", env, "Intersection controls (stoptype), box + margin"),
        "city_curbs": ("Curbs", env, "Curbs: polygons of drivable pavement (cartways), box + margin"),
    }
    for stem, (svc, envelope, what) in layers.items():
        path = MRAW / f"{stem}.geojson"
        url = f"{CITY}/{svc}/FeatureServer/0"
        if not path.exists() or force:
            feats = arcgis_all(url, envelope=envelope)
            save_fc(path, feats, {"url": url, "envelope_utm": envelope})
            print(f"{stem}: {len(feats)}")
        n = len(json.loads(path.read_text())["features"])
        record_source(stem, {"url": url, "what": what, "file": path.name, "fetched": today(), "records": n,
                             "envelope_utm": envelope, "licence": CITY_LIC, "credit": "City of Philadelphia"})


def fetch_penndot(force: bool) -> None:
    path = MRAW / "penndot_traffic.geojson"
    where = "CTY_CODE = '67'"
    if not path.exists() or force:
        feats = arcgis_all(PENNDOT, where=where, page=1000, order="OBJECTID",
                           fields="OBJECTID,ST_RT_NO,SEG_BGN,SEG_END,CUR_AADT,BASE_ADT_YR,VOL_CNT_DATE,DIR_IND,"
                                  "SIDE_IND,TYPE_OF_CNT,TRK_PCT,K_FACTOR,D_FACTOR")
        save_fc(path, feats, {"url": PENNDOT, "where": where})
        print(f"penndot: {len(feats)} segments")
    n = len(json.loads(path.read_text())["features"])
    record_source("penndot_traffic", {"url": PENNDOT, "query": where, "file": path.name, "fetched": today(),
                                      "records": n, "licence": "PennDOT open data (public)", "credit": "PennDOT"})


# ---------------------------------------------------------------- OSM
OSM_QUERY = """
[out:json][timeout:240];
(
  way["highway"]({s},{w},{n},{e});
  node["highway"~"traffic_signals|crossing|stop|give_way|bus_stop|turning_circle|mini_roundabout"]({s},{w},{n},{e});
  node["crossing"]({s},{w},{n},{e});
  node["public_transport"~"platform|stop_position"]({s},{w},{n},{e});
  node["railway"="subway_entrance"]({s},{w},{n},{e});
  node["entrance"]({s},{w},{n},{e});
  nwr["amenity"~"parking|bicycle_rental|bus_station|parking_entrance"]({s},{w},{n},{e});
  relation["type"="restriction"]({s},{w},{n},{e});
  relation["route"="bus"]({s},{w},{n},{e});
);
out body geom;
"""


def fetch_osm(force: bool) -> None:
    path = MRAW / "osm_mobility.json"
    w, s, e, n = box_lonlat()
    q = OSM_QUERY.format(s=s, w=w, n=n, e=e)
    if not path.exists() or force:
        last = None
        for i in range(8):
            url = OVERPASS[i % len(OVERPASS)]
            try:
                d = http_post(url, {"data": q}, tries=1)
                if "elements" not in d:
                    raise RuntimeError("no elements")
                break
            except Exception as ex:  # noqa: BLE001
                last = ex
                time.sleep(15 + 15 * i)
        else:
            raise RuntimeError(f"Overpass failed: {last}")
        d["fetched"] = today()
        d["query"] = q
        d["endpoint"] = url
        save_json(path, d)
    d = json.loads(path.read_text())
    print(f"osm: {len(d['elements'])} elements, base {d.get('osm3s', {}).get('timestamp_osm_base')}")
    record_source("osm_mobility", {"url": d.get("endpoint"), "query": d.get("query"), "file": path.name,
                                   "fetched": d.get("fetched"), "records": len(d["elements"]),
                                   "osm_base": d.get("osm3s", {}).get("timestamp_osm_base"),
                                   "licence": "ODbL 1.0", "credit": "© OpenStreetMap contributors (ODbL)"})


# ---------------------------------------------------------------- OPA floor area (aggregated)
OPA_SQL = """
SELECT floor(ST_X(ST_Transform(the_geom, 26918)) / 50)::int AS gx,
       floor(ST_Y(ST_Transform(the_geom, 26918)) / 50)::int AS gy,
       CASE
         WHEN category_code_description IN ('SINGLE FAMILY','MULTI FAMILY','APARTMENTS  > 4 UNITS','GARAGE - RESIDENTIAL') THEN 'res'
         WHEN category_code_description IN ('OFFICES') THEN 'office'
         WHEN category_code_description IN ('COMMERCIAL','RETAIL','HOTEL','MIXED USE','GARAGE - COMMERCIAL') THEN 'com'
         WHEN category_code_description IN ('INDUSTRIAL') THEN 'ind'
         ELSE 'other' END AS use,
       count(*) AS n,
       sum(CASE WHEN total_livable_area > 0 THEN total_livable_area
                ELSE coalesce(total_area, 0) * greatest(coalesce(number_stories, 1), 1) END) AS sqft
FROM opa_properties_public
WHERE the_geom IS NOT NULL
GROUP BY 1, 2, 3
"""


def fetch_opa(force: bool) -> None:
    path = MRAW / "opa_floor_area_grid50.json"
    if not path.exists() or force:
        d = http_get(CARTO, {"q": " ".join(OPA_SQL.split())}, timeout=300)
        d["fetched"] = today()
        d["sql"] = OPA_SQL
        save_json(path, d)
    d = json.loads(path.read_text())
    print(f"opa grid: {len(d['rows'])} (cell, use) rows")
    record_source("opa_floor_area", {"url": CARTO, "query": OPA_SQL, "file": path.name, "fetched": d["fetched"],
                                     "records": len(d["rows"]), "what": "OPA floor area (livable area, else lot area x "
                                     "stories) summed on a 50 m UTM grid by use; no parcel rows kept",
                                     "licence": CITY_LIC, "credit": "City of Philadelphia, Office of Property Assessment"})


# ---------------------------------------------------------------- Indego
def fetch_indego(force: bool) -> None:
    import re

    for feed in ("gbfs", "system_information", "station_information", "station_status"):
        path = MRAW / f"indego_{feed}.json"
        url = f"{GBFS}/gbfs.json" if feed == "gbfs" else f"https://gbfs.bcycle.com/1/bcycle_indego/{feed}.json"
        if not path.exists() or force:
            d = http_get(url)
            save_json(path, {"fetched": today(), "url": url, "body": d})
    st = json.loads((MRAW / "indego_station_information.json").read_text())["body"]["data"]["stations"]
    record_source("indego_gbfs", {"url": f"{GBFS}/gbfs.json", "fetched": today(), "records": len(st),
                                  "what": "Indego GBFS 1.1 stations (snapshot)", "licence": "Indego open data",
                                  "credit": "Indego (City of Philadelphia bike share)"})
    html = http_get(INDEGO_DATA, raw=True).decode("utf8", "replace")
    links = re.findall(r'href="([^"]+indego-trips-[^"]+\.zip)"', html)
    if not links:
        print("indego: no trip files on the data page", file=sys.stderr)
        return
    url = links[0]
    path = MRAW / ("indego_" + url.rsplit("/", 1)[1].lower())
    if not path.exists() or force:
        path.write_bytes(http_get(url, raw=True, timeout=600))
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
    record_source("indego_trips", {"url": url, "page": INDEGO_DATA, "file": path.name, "fetched": today(),
                                   "members": names, "licence": "Indego open data", "credit": "Indego"})
    print(f"indego: {len(st)} stations; trips {path.name}")


# ---------------------------------------------------------------- SEPTA
def fetch_septa(force: bool) -> None:
    rel = http_get(SEPTA_GTFS)
    asset = next(a for a in rel["assets"] if a["name"].endswith(".zip"))
    path = MRAW / f"septa_{rel['tag_name']}_{asset['name']}"
    if not path.exists() or force:
        path.write_bytes(http_get(asset["browser_download_url"], raw=True, timeout=900))
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
    record_source("septa_gtfs", {"url": asset["browser_download_url"], "release": rel["tag_name"],
                                 "published": rel.get("published_at"), "file": path.name, "fetched": today(),
                                 "members": names, "licence": "SEPTA open data (GTFS, public)", "credit": "SEPTA"})
    print(f"septa gtfs: {rel['tag_name']} {path.stat().st_size / 1e6:.1f} MB {names}")
    stamp = time.strftime("%Y%m%dT%H%M")
    for k, url in SEPTA_RT.items():
        try:
            b = http_get(url, raw=True, tries=2)
        except Exception as e:  # noqa: BLE001
            print(f"septa {k}: {e}", file=sys.stderr)
            continue
        p = MRAW / f"septa_rt_{k}_{stamp}{'.pb' if url.endswith('.pb') else '.json'}"
        p.write_bytes(b)
        record_source(f"septa_rt_{k}", {"url": url, "file": p.name, "fetched": today(), "bytes": len(b),
                                        "what": "one real-time snapshot, kept for reference (not used offline)",
                                        "licence": "SEPTA open data", "credit": "SEPTA"})


# ---------------------------------------------------------------- DEM for the margin
def fetch_dem(force: bool) -> None:
    path = MRAW / "dem_3dep_5m.tif"
    x0, y0, x1, y1 = box_xy(400)
    size = int(round((x1 - x0) / 5))
    params = {"bbox": f"{x0},{y0},{x1},{y1}", "bboxSR": config.CRS.split(":")[1], "imageSR": config.CRS.split(":")[1],
              "size": f"{size},{size}", "format": "tiff", "pixelType": "F32", "interpolation": "RSP_BilinearInterpolation",
              "f": "image"}
    if not path.exists() or force:
        path.write_bytes(http_get(DEM, params, raw=True, timeout=300))
    record_source("dem_3dep", {"url": DEM, "query": params, "file": path.name, "fetched": today(),
                               "what": "USGS 3DEP DEM exported at 5 m over the box + 400 m (heights outside the lidar pad)",
                               "licence": "Public domain (USGS)", "credit": "USGS 3D Elevation Program"})
    print(f"dem: {path.stat().st_size / 1e6:.1f} MB")


STEPS = {"dvrpc": fetch_dvrpc, "city": fetch_city, "penndot": fetch_penndot, "osm": fetch_osm, "opa": fetch_opa,
         "indego": fetch_indego, "septa": fetch_septa, "dem": fetch_dem, "hourly": fetch_hourly}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default=",".join(STEPS))
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    MRAW.mkdir(parents=True, exist_ok=True)
    for k in a.only.split(","):
        print(f"== {k}")
        STEPS[k](a.force)


if __name__ == "__main__":
    main()
