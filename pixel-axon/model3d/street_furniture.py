"""Street furniture at real positions: traffic signals, Indego bike-share docks, SEPTA bus stops and street-light
poles, for the viewer's realism layer (web/src/realism/StreetLayer.tsx).

    SITE=center-city .venv/bin/python model3d/street_furniture.py [--force]

Every position is from a public, keyless dataset; every model is generic (the viewer says "real position, generic
model"). Raw answers are kept in data/<site>/model-raw/street_furniture/ with their URL and fetch date
(sources.json there).

- Traffic signals: City of Philadelphia Streets Department Intersection_Controls, stoptype "Signalized" (a point
  per signalised intersection, on the street centreline node). Cross-checked with OpenStreetMap
  highway=traffic_signals nodes: an OSM signal more than SIGNAL_MATCH_M from every City one is kept as its own
  signal (source "osm"). The viewer hangs a generic four-way head over the node: the real heads stand on corner
  poles or mast arms whose positions no dataset here gives.
- Indego docks: Indego GBFS station_information (BCycle): position and name; the dock count is bikes + free
  docks (+ disabled) in station_status at fetch time (this GBFS 1.1 feed gives no capacity). The dock row's direction is
  inferred: parallel to the nearest street centreline (City Street_Centerline).
- Bus stops: SEPTA GTFS static (github.com/septadev/GTFS, latest release), google_bus.zip stops.txt, with the
  routes that call there (stop_times + trips + routes). Sign faces the nearest street (inferred).
- Street lights: City Streets Department Street_Poles with at least one luminaire (nlumin > 0): position, pole
  type, height when recorded. The arm points to the nearest street centreline (inferred).

Positions are lon/lat -> the model's local frame (common.lonlat_to_local, with the lidar alignment shift), then
glTF axes as the viewer uses them: x east, z = -north, y = lidar ground (2024 DTM) - ground_min.

Writes web/public/data/<site>/model/street_furniture.json.
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import sys
import time
import zipfile
from collections import defaultdict
from pathlib import Path

import numpy as np
import requests

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import RAW, SIZE, WEB, lonlat_to_local, save_json  # noqa: E402
from frame import dtm_at, ground_min  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402

OUT_RAW = RAW / "street_furniture"
UA = {"User-Agent": "pixel-axon-model3d/1.0 (open-data 3D model build)"}
MARGIN_M = 60.0
ARCGIS = "https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services"
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
GBFS = "https://gbfs.bcycle.com/bcycle_indego/gbfs.json"
GTFS_RELEASES = "https://api.github.com/repos/septadev/GTFS/releases/latest"
SIGNAL_MATCH_M = 30.0
SIDEWALK_M = 0.15  # ground.py: the sidewalk slab stands 0.15 m over the lidar ground
CITY = "City of Philadelphia open data (OpenDataPhilly; public use, provided as is)"
TODAY = time.strftime("%Y-%m-%d")
ENV_PROBE_LONLAT = (-75.16505, 39.95262)  # Dilworth Park
ENV_PROBE_HEIGHT_M = 30.0


# ---------------------------------------------------------------- fetch (keyless), raw kept with URL and date
def _box_utm(margin=MARGIN_M):
    site = json.loads((config.GRID / "site.json").read_text())
    x0, y0, x1, y1 = site["bounds_xy"]
    return x0 - margin, y0 - margin, x1 + margin, y1 + margin


def _box_lonlat(margin=MARGIN_M):
    from pyproj import Transformer

    x0, y0, x1, y1 = _box_utm(margin)
    t = Transformer.from_crs(config.CRS, 4326, always_xy=True)
    xs, ys = t.transform([x0, x1, x0, x1], [y0, y0, y1, y1])
    return min(xs), min(ys), max(xs), max(ys)


def _get(url, params=None, tries=5, **kw):
    for i in range(tries):
        try:
            r = requests.get(url, params=params, headers=UA, timeout=240, **kw)
            r.raise_for_status()
            return r
        except Exception as e:  # noqa: BLE001
            print(f"  retry {url}: {e}", file=sys.stderr)
            time.sleep(3 + 5 * i)
    raise RuntimeError(url)


def fetch_city(stem: str, service: str, fields: str, force: bool) -> dict:
    path = OUT_RAW / f"{stem}.geojson"
    url = f"{ARCGIS}/{service}/FeatureServer/0"
    if force or not path.exists():
        x0, y0, x1, y1 = _box_utm()
        feats, offset = [], 0
        while True:
            d = _get(f"{url}/query", {
                "where": "1=1", "geometry": f"{x0},{y0},{x1},{y1}", "geometryType": "esriGeometryEnvelope",
                "inSR": config.CRS.split(":")[1], "spatialRel": "esriSpatialRelIntersects", "outFields": fields,
                "outSR": 4326, "f": "geojson", "resultOffset": offset, "resultRecordCount": 2000, "orderByFields": "objectid",
            }).json()
            batch = d.get("features", [])
            feats += batch
            if not batch or not (d.get("exceededTransferLimit") or d.get("properties", {}).get("exceededTransferLimit")):
                break
            offset += len(batch)
        path.write_text(json.dumps({"type": "FeatureCollection", "features": feats}))
        print(f"{stem}: {len(feats)} features from {service}")
    return {"url": url, "licence": CITY, "credit": "City of Philadelphia"}


def fetch_osm_signals(force: bool) -> dict:
    path = OUT_RAW / "osm_signals.json"
    info = {"url": OVERPASS[0], "query": 'node["highway"="traffic_signals"] in the box', "licence": "ODbL 1.0",
            "credit": "© OpenStreetMap contributors (ODbL)"}
    if force or not path.exists():
        w, s, e, n = _box_lonlat()
        q = f'[out:json][timeout:120];node["highway"="traffic_signals"]({s},{w},{n},{e});out body;'
        for i in range(6):
            try:
                r = requests.post(OVERPASS[i % 2], data={"data": q}, headers=UA, timeout=180)
                r.raise_for_status()
                d = r.json()
                break
            except Exception as ex:  # noqa: BLE001
                print(f"  overpass retry: {ex}", file=sys.stderr)
                time.sleep(10 + 10 * i)
        else:
            raise RuntimeError("Overpass failed")
        d["fetched"] = TODAY
        path.write_text(json.dumps(d))
        print(f"osm signals: {len(d['elements'])} nodes, base {d.get('osm3s', {}).get('timestamp_osm_base')}")
    return info


def fetch_indego(force: bool) -> dict:
    path = OUT_RAW / "indego_station_information.json"
    if force or not path.exists():
        root = _get(GBFS).json()
        feeds = root["data"].get("en", next(iter(root["data"].values())))["feeds"]
        url = next(f["url"] for f in feeds if f["name"] == "station_information")
        body = _get(url).json()
        path.write_text(json.dumps({"url": url, "gbfs": GBFS, "fetched": TODAY, "body": body}))
        surl = next(f["url"] for f in feeds if f["name"] == "station_status")
        (OUT_RAW / "indego_station_status.json").write_text(json.dumps(
            {"url": surl, "gbfs": GBFS, "fetched": time.strftime("%Y-%m-%dT%H:%M"), "body": _get(surl).json()}))
        print(f"indego: {len(body['data']['stations'])} stations")
    d = json.loads(path.read_text())
    return {"url": d["url"], "status_url": json.loads((OUT_RAW / "indego_station_status.json").read_text())["url"], "gbfs": GBFS, "licence": "Indego data (rideindego.com/about/data, public GBFS feed)",
            "credit": "Indego (City of Philadelphia bike share), GBFS"}


def fetch_gtfs(force: bool) -> dict:
    meta = OUT_RAW / "septa_gtfs.json"
    if force or not meta.exists():
        rel = _get(GTFS_RELEASES).json()
        asset = next(a for a in rel["assets"] if a["name"].endswith(".zip"))
        url = asset["browser_download_url"]
        z = OUT_RAW / f"septa_{rel['tag_name']}_{asset['name']}"
        if not z.exists():
            z.write_bytes(_get(url).content)
        meta.write_text(json.dumps({"url": url, "tag": rel["tag_name"], "file": z.name, "fetched": TODAY}))
        print(f"septa gtfs {rel['tag_name']}: {z.stat().st_size / 1e6:.1f} MB")
    m = json.loads(meta.read_text())
    return {"url": m["url"], "release": m["tag"], "licence": "SEPTA GTFS (public developer data, github.com/septadev/GTFS)",
            "credit": "SEPTA GTFS static"}


def fetch_all(force: bool) -> dict:
    OUT_RAW.mkdir(parents=True, exist_ok=True)
    src = {
        "signals_city": fetch_city("city_intersection_controls", "Intersection_Controls", "objectid,stoptype,node_id", force),
        "signals_osm": fetch_osm_signals(force),
        "indego": fetch_indego(force),
        "bus_stops": fetch_gtfs(force),
        "street_poles": fetch_city("city_street_poles", "Street_Poles", "objectid,pole_num,type,nlumin,lum_size,height,owner", force),
        "centerline": fetch_city("city_street_centerline", "Street_Centerline", "objectid,seg_id,stname,class", force),
    }
    old = json.loads((OUT_RAW / "sources.json").read_text()) if (OUT_RAW / "sources.json").exists() else {}
    for k, v in src.items():
        v["fetched"] = old.get(k, {}).get("fetched", TODAY) if not force else TODAY
    save_json(OUT_RAW / "sources.json", src)
    return src


# ---------------------------------------------------------------- build
def _points(path: Path):
    d = json.loads(path.read_text())
    return [(f["geometry"]["coordinates"][0], f["geometry"]["coordinates"][1], f.get("properties") or {})
            for f in d["features"] if f.get("geometry") and f["geometry"].get("type") == "Point"]


class Streets:
    """Street centreline segments in local e/n, for the nearest street's direction and side."""

    def __init__(self, path: Path):
        segs = []
        for f in json.loads(path.read_text())["features"]:
            g = f.get("geometry") or {}
            lines = g.get("coordinates") or []
            if g.get("type") == "LineString":
                lines = [lines]
            elif g.get("type") != "MultiLineString":
                continue
            for ln in lines:
                a = np.asarray(ln, float)
                if len(a) < 2:
                    continue
                e, n = lonlat_to_local(a[:, 0], a[:, 1])
                p = np.c_[e, n]
                segs.append(np.c_[p[:-1], p[1:]])
        self.s = np.concatenate(segs)

    def nearest(self, e: float, n: float):
        """(tangent unit e/n, from the point to the street unit e/n, distance m)."""
        a, b = self.s[:, :2], self.s[:, 2:]
        ab = b - a
        t = np.clip(((np.array([e, n]) - a) * ab).sum(1) / np.maximum((ab * ab).sum(1), 1e-9), 0, 1)
        q = a + ab * t[:, None]
        d = np.hypot(q[:, 0] - e, q[:, 1] - n)
        i = int(np.argmin(d))
        tan = ab[i] / max(np.linalg.norm(ab[i]), 1e-9)
        to = (q[i] - [e, n]) / max(d[i], 1e-9)
        return tan, to, float(d[i])


def _inside(e, n, pad=0.0):
    h = SIZE / 2 + pad
    return -h <= e <= h and -h <= n <= h


def _yaw(dir_en) -> float:
    """Rotation about +Y (radians) that turns the model's local +X onto the e/n direction, in glTF axes (z = -n)."""
    return float(np.arctan2(dir_en[1], dir_en[0]))


def build(src: dict) -> dict:
    g0 = ground_min()
    streets = Streets(OUT_RAW / "city_street_centerline.geojson")

    def place(lon, lat, lift=0.0):
        e, n = lonlat_to_local(np.atleast_1d(lon), np.atleast_1d(lat))
        e, n = float(e[0]), float(n[0])
        y = float(dtm_at(e, n)[0]) - g0 + lift
        return e, n, y

    def xyz(e, n, y):
        return [round(e, 2), round(y, 2), round(-n, 2)]

    # signals: the City's signalised intersections, then OSM signals the City has no node near
    signals = []
    city_en = []
    for lon, lat, p in _points(OUT_RAW / "city_intersection_controls.geojson"):
        if p.get("stoptype") != "Signalized":
            continue
        e, n, y = place(lon, lat)
        if not _inside(e, n):
            continue
        tan, _, _ = streets.nearest(e, n)
        city_en.append((e, n))
        signals.append({"p": xyz(e, n, y), "yaw": round(_yaw(tan), 3), "src": "city", "node": p.get("node_id")})
    osm = json.loads((OUT_RAW / "osm_signals.json").read_text())["elements"]
    ce = np.array(city_en) if city_en else np.zeros((0, 2))
    osm_in, osm_matched, osm_en = 0, 0, []
    for el in osm:
        e, n, y = place(el["lon"], el["lat"])
        if not _inside(e, n):
            continue
        osm_in += 1
        osm_en.append((e, n))
        if len(ce) and np.hypot(ce[:, 0] - e, ce[:, 1] - n).min() <= SIGNAL_MATCH_M:
            osm_matched += 1
            continue
        tan, _, _ = streets.nearest(e, n)
        signals.append({"p": xyz(e, n, y), "yaw": round(_yaw(tan), 3), "src": "osm", "osm": el["id"]})
    oe = np.array(osm_en) if osm_en else np.zeros((0, 2))
    city_matched = sum(1 for (e, n) in city_en if len(oe) and np.hypot(oe[:, 0] - e, oe[:, 1] - n).min() <= SIGNAL_MATCH_M)

    # Indego docks
    ind = json.loads((OUT_RAW / "indego_station_information.json").read_text())
    # GBFS 1.1 here has no capacity: docks = bikes + free docks (+ disabled) in the status at fetch time
    st = json.loads((OUT_RAW / "indego_station_status.json").read_text())
    cap = {s["station_id"]: int(s.get("num_bikes_available", 0)) + int(s.get("num_docks_available", 0))
           + int(s.get("num_bikes_disabled", 0) or 0) + int(s.get("num_docks_disabled", 0) or 0)
           for s in st["body"]["data"]["stations"]}
    docks = []
    for s in ind["body"]["data"]["stations"]:
        e, n, y = place(s["lon"], s["lat"], SIDEWALK_M)
        if not _inside(e, n):
            continue
        tan, to, d = streets.nearest(e, n)
        docks.append({"p": xyz(e, n, y), "yaw": round(_yaw(tan), 3), "side": [round(float(to[0]), 3), round(float(-to[1]), 3)],
                      "id": s["station_id"], "name": s.get("name"), "cap": int(s.get("capacity") or cap.get(s["station_id"], 0)), "street_m": round(d, 1)})

    # SEPTA bus stops (and trolley stops in the bus feed), with their routes
    gmeta = json.loads((OUT_RAW / "septa_gtfs.json").read_text())
    outer = zipfile.ZipFile(OUT_RAW / gmeta["file"])
    bus = zipfile.ZipFile(io.BytesIO(outer.read("google_bus.zip")))
    rd = lambda name: csv.DictReader(io.TextIOWrapper(bus.open(name), "utf-8-sig"))  # noqa: E731
    stops = {}
    for r in rd("stops.txt"):
        if r.get("location_type") not in (None, "", "0"):
            continue
        e, n, y = place(float(r["stop_lon"]), float(r["stop_lat"]), SIDEWALK_M)
        if _inside(e, n):
            stops[r["stop_id"]] = (r, e, n, y)
    routes = {r["route_id"]: (r.get("route_short_name") or r["route_id"], r.get("route_type")) for r in rd("routes.txt")}
    trip_route = {r["trip_id"]: r["route_id"] for r in rd("trips.txt")}
    stop_routes = defaultdict(set)
    with bus.open("stop_times.txt") as f:
        rdr = csv.reader(io.TextIOWrapper(f, "utf-8-sig"))
        head = next(rdr)
        it, isd = head.index("trip_id"), head.index("stop_id")
        for row in rdr:
            if row[isd] in stops:
                rt = trip_route.get(row[it])
                if rt:
                    stop_routes[row[isd]].add(rt)
    bus_stops = []
    for sid, (r, e, n, y) in stops.items():
        rts = stop_routes.get(sid)
        if not rts:
            continue  # in stops.txt but no trip calls there this release
        tan, to, d = streets.nearest(e, n)
        names = sorted({routes[x][0] for x in rts if x in routes}, key=lambda s: (len(s), s))
        bus_stops.append({"p": xyz(e, n, y), "yaw": round(_yaw(tan), 3), "side": [round(float(to[0]), 3), round(float(-to[1]), 3)],
                          "id": sid, "name": r.get("stop_name"), "routes": names, "street_m": round(d, 1)})

    # street lights: poles with a luminaire
    lights = []
    types = defaultdict(int)
    for lon, lat, p in _points(OUT_RAW / "city_street_poles.geojson"):
        try:
            nl = int(float(p.get("nlumin") or 0))
        except ValueError:
            nl = 0
        if nl <= 0:
            continue
        e, n, y = place(lon, lat, SIDEWALK_M)
        if not _inside(e, n):
            continue
        tan, to, d = streets.nearest(e, n)
        try:
            h = float(p.get("height") or 0)
        except ValueError:
            h = 0.0
        h_m = round(h * 0.3048, 1) if 10 <= h <= 60 else None  # the field is feet; blank or odd values -> generic
        types[p.get("type") or "?"] += 1
        lights.append({"p": xyz(e, n, y), "arm": [round(float(to[0]), 3), round(float(-to[1]), 3)], "h": h_m,
                       "n": nl, "type": p.get("type"), "pole": p.get("pole_num"), "street_m": round(d, 1)})

    # where the real look's glass environment is captured (web/src/realism/glassEnv.ts): over an open plaza near the
    # box centre, at mid-tower height, so the band just over the horizon holds the neighbouring towers
    pe, pn, py = place(*ENV_PROBE_LONLAT)
    env_probe = {"p": xyz(pe, pn, py + ENV_PROBE_HEIGHT_M), "what": f"{ENV_PROBE_HEIGHT_M:.0f} m over Dilworth Park "
                 "(the plaza west of City Hall)"}

    gen = "real position, generic model"
    return {
        "site": config.SITE,
        "generated": TODAY,
        "frame": "model local metres: x east, z = -north (glTF), y = lidar ground (2024 DTM) - ground_min; "
                 "docks, stops and poles +0.15 m (sidewalk)",
        "ground_min_m": g0,
        "label": gen,
        "sources": src,
        "kinds": {
            "signal": {"label": "Traffic signal", "count": len(signals), "note": gen + ". Signalised intersection from the "
                       "City's Intersection Controls (plus OSM signals the City lacks); one generic four-way head hung over "
                       "the node: the real heads' poles and arms are not in any dataset used",
                       "check": {"city": len(city_en), "osm_in_box": osm_in, "osm_within_30m_of_city": osm_matched,
                                 "city_with_osm_within_30m": city_matched}},
            "dock": {"label": "Indego bike-share station", "count": len(docks), "note": gen + ". Station position and "
                     "capacity from Indego GBFS; the dock row's direction is inferred (parallel to the nearest street)"},
            "bus": {"label": "SEPTA bus stop", "count": len(bus_stops), "note": gen + ". Stop position and routes from "
                    "SEPTA GTFS; the sign's facing is inferred (toward the nearest street); shelters are not shown (no "
                    "public shelter dataset used)"},
            "light": {"label": "Street light", "count": len(lights), "note": gen + ". Pole position from the City's "
                      "Street Poles (poles with a luminaire); height from the record when given, else generic; the "
                      "arm's direction is inferred (toward the nearest street)", "types": dict(types)},
        },
        "env_probe": env_probe,
        "signals": signals,
        "docks": docks,
        "bus_stops": bus_stops,
        "lights": lights,
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true", help="fetch every source again")
    a = ap.parse_args()
    src = fetch_all(a.force)
    out = build(src)
    path = WEB / "street_furniture.json"
    path.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False))
    k = out["kinds"]
    print(f"{path}: {path.stat().st_size / 1e3:.0f} KB; signals {k['signal']['count']} ({k['signal']['check']}), "
          f"docks {k['dock']['count']}, bus stops {k['bus']['count']}, street lights {k['light']['count']}")


if __name__ == "__main__":
    main()
