"""Demand for the browser simulation: link volumes by hour, gateway inflows, turn ratios, sources and sinks,
and the SEPTA bus trips through the extent.

    SITE=center-city /opt/anaconda3/envs/geospatial/bin/python model3d/mobility/demand.py

1. Link volumes (per link, mode, hour): the measured count where one is snapped (counts.py; measured hours,
   or the measured daily volume times the model's hour profile when the API has no hours), else the model
   (train_volume.py, median). Each value carries its flag and source.
2. Gateway inflow by hour: the volume of each link that enters the graph at a gateway (vehicles, bikes);
   pedestrians enter at the walk gateways with the modelled sidewalk volume of the nearest street.
3. Turn ratios: DVRPC's turning-movement counts are not in its count API ("count data not in database"), so
   none are measured. Ratios at each node are proportional to the downstream link's daily vehicle volume
   (U-turns weighted U_TURN_WEIGHT), over the connectors graph.py allows (OSM turn restrictions applied).
   Flag "modelled: proportional to downstream volume".
4. Sources and sinks (weights, normalised per kind):
   - parking: OSM amenity=parking (capacity where tagged, else area / 25 m²), at the nearest drivable link;
   - transit: OSM subway entrances, at the nearest walk node;
   - Indego: GBFS stations, at the nearest walk node and drivable link, weighted by trips started plus ended
     at the station in the latest quarterly trip file, by hour;
   - buildings: City footprints with the model's heights (buildings.json): floor area ≈ footprint area ×
     storeys (stories, else height / 3.8 m), at the walk node nearest the footprint (OSM entrance nodes
     inside or on the footprint where mapped).
5. SEPTA buses (GTFS static, latest release): trips of bus routes (route_type 3) that stop inside the extent,
   for a representative weekday, Saturday and Sunday of the feed; one pattern per (shape, stop list) with the
   shape clipped to the extent and matched onto the graph's links; per trip the times at its stops.

Writes data/<site>/model3d/mobility/demand.json.
"""

from __future__ import annotations

import csv
import datetime as dt
import io
import json
import math
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _lib import EXT, HALF, MRAW, MWORK, RAW, WEB, load_json, lonlat_to_local, save_json, sources  # noqa: E402

U_TURN_WEIGHT = 0.02
MODES = ("veh", "bike", "ped")


def link_volumes(g, mod, cnt, profiles):
    """Per link: {mode: {hours: [24], flag, source, year}}."""
    out = {}
    for L in g["links"]:
        k = str(L["id"])
        m = mod[k]
        rec = {}
        for mode in MODES:
            c = cnt.get(k, {}).get(mode)
            if c and c.get("hours"):
                rec[mode] = {"hours": c["hours"], "flag": "measured", "source": c["source"], "year": c["year"],
                             "num": c["num"], "days": c["days"]}
            elif c:
                prof = np.array(profiles[f"{mode}|{m['clsg']}|{m['dirgrp']}"]["share"])
                rec[mode] = {"hours": [round(float(v), 2) for v in c["daily"] * prof], "flag": "measured_daily",
                             "source": c["source"] + "; hours from the model's profile", "year": c["year"], "num": c["num"]}
            else:
                rec[mode] = {"hours": m[mode]["hourly"], "flag": "modelled", "source": "volume model (not yet approved)",
                             "q": m[mode]["daily"]}
        out[k] = rec
    return out


def turn_ratios(g, vols):
    by_pair = defaultdict(list)
    for i, t in enumerate(g["turns"]):
        by_pair[(t["from"], t["to"])].append(i)
    ratio = {}
    from_groups = defaultdict(list)
    for (a, b) in by_pair:
        from_groups[a].append(b)
    for a, bs in from_groups.items():
        w = []
        for b in bs:
            kind = g["turns"][by_pair[(a, b)][0]]["kind"]
            v = sum(vols[str(b)]["veh"]["hours"])
            w.append(max(v, 1.0) * (U_TURN_WEIGHT if kind == "U" else 1.0))
        w = np.array(w) / np.sum(w)
        for b, r in zip(bs, w):
            ratio[f"{a}>{b}"] = round(float(r), 4)
    return ratio


def nearest(tree_keys, tree, p, maxd=1e9):
    d, j = tree.query(p)
    return (tree_keys[j], float(d)) if d <= maxd else (None, float(d))


def sources_sinks(g):
    from scipy.spatial import cKDTree
    import shapely
    from shapely.geometry import shape

    osm = load_json(MRAW / "osm_mobility.json")
    wkeys = list(g["walk_nodes"])
    wxy = np.array([g["walk_nodes"][k]["xy"] for k in wkeys])
    wt = cKDTree(wxy)
    # drivable link midpoints (not parking aisles)
    lk, lxy = [], []
    for L in g["links"]:
        e = g["edges"][L["edge"]]
        xy = np.asarray(L["lane_xy"][0])
        lk.append(L["id"])
        lxy.append(xy[len(xy) // 2])
    lt = cKDTree(np.array(lxy))
    out = {"parking": [], "transit": [], "indego": [], "buildings": []}
    for el in osm["elements"]:
        tg = el.get("tags", {})
        if tg.get("amenity") == "parking":
            if el["type"] == "node":
                p = np.array(lonlat_to_local(el["lon"], el["lat"])).ravel()
                area = None
            elif "geometry" in el or "bounds" in el:
                if "geometry" in el:
                    c = np.c_[lonlat_to_local([q["lon"] for q in el["geometry"]], [q["lat"] for q in el["geometry"]])]
                    poly = shapely.geometry.Polygon(c) if len(c) >= 3 else None
                    p = c.mean(0)
                    area = poly.area if poly is not None and poly.is_valid else None
                else:
                    b = el["bounds"]
                    p = np.array(lonlat_to_local((b["minlon"] + b["maxlon"]) / 2, (b["minlat"] + b["maxlat"]) / 2)).ravel()
                    area = None
            else:
                continue
            if np.any(np.abs(p) > EXT):
                continue
            cap = None
            try:
                cap = float(tg.get("capacity"))
            except (TypeError, ValueError):
                pass
            w = cap or (area / 25.0 if area else 20.0)
            link, d = nearest(lk, lt, p, 80)
            if link is not None:
                out["parking"].append({"xy": p.round(1).tolist(), "link": link, "w": round(w, 1),
                                       "w_src": "capacity" if cap else ("area/25" if area else "default 20"),
                                       "kind": tg.get("parking"), "osm": f"{el['type']}/{el['id']}"})
        if el["type"] == "node" and tg.get("railway") == "subway_entrance":
            p = np.array(lonlat_to_local(el["lon"], el["lat"])).ravel()
            if np.any(np.abs(p) > HALF + 60):
                continue
            wn, d = nearest(wkeys, wt, p, 40)
            if wn is not None:
                out["transit"].append({"xy": p.round(1).tolist(), "walk_node": wn, "w": 1.0, "osm": el["id"],
                                       "name": tg.get("name")})
    # Indego stations and their trips by hour
    st = load_json(MRAW / "indego_station_information.json")["body"]["data"]["stations"]
    trips_by_station = defaultdict(lambda: np.zeros(24))
    trip_file = sources().get("indego_trips", {}).get("file")
    trip_info = None
    if trip_file and (MRAW / trip_file).exists():
        with zipfile.ZipFile(MRAW / trip_file) as z:
            name = next(n for n in z.namelist() if n.lower().endswith(".csv"))
            rd = csv.DictReader(io.TextIOWrapper(z.open(name), "utf-8-sig"))
            n = 0
            days = set()
            for r in rd:
                for col_s, col_t in (("start_station", "start_time"), ("end_station", "end_time")):
                    s, t = r.get(col_s), r.get(col_t)
                    if not s or not t:
                        continue
                    try:
                        when = dt.datetime.fromisoformat(t.strip())
                    except ValueError:
                        try:
                            when = dt.datetime.strptime(t.strip(), "%m/%d/%Y %H:%M")
                        except ValueError:
                            continue
                    days.add(when.date())
                    trips_by_station[str(s).strip()][when.hour] += 1
                n += 1
            trip_info = {"file": trip_file, "trips": n, "days": len(days)}
    for s in st:
        p = np.array(lonlat_to_local(s["lon"], s["lat"])).ravel()
        if np.any(np.abs(p) > EXT):
            continue
        wn, _ = nearest(wkeys, wt, p, 60)
        link, _ = nearest(lk, lt, p, 80)
        sid = str(s["station_id"]).replace("bcycle_indego_", "")
        h = trips_by_station.get(sid)
        nd = (trip_info or {}).get("days") or 1
        out["indego"].append({"xy": p.round(1).tolist(), "walk_node": wn, "link": link, "name": s.get("name"),
                              "id": sid, "docks": s.get("capacity"),
                              "trip_ends_per_day_by_hour": None if h is None else np.round(h / nd, 2).tolist()})
    # buildings: footprint area x storeys
    bj = {b["id"]: b for b in load_json(WEB / "buildings.json")}
    ent = []
    for el in osm["elements"]:
        if el["type"] == "node" and "entrance" in el.get("tags", {}):
            ent.append(np.array(lonlat_to_local(el["lon"], el["lat"])).ravel())
    ent = np.array(ent) if ent else np.zeros((0, 2))
    et = cKDTree(ent) if len(ent) else None
    from common import read_geojson_local

    for geom, p in read_geojson_local(RAW / "city_buildings.geojson"):
        b = bj.get(str(p.get("bin")))
        h = (b or {}).get("height_m") or p.get("max_hgt") or 3.8
        storeys = (b or {}).get("stories") or max(1, round(h / 3.8))
        gfa = geom.area * storeys
        if gfa < 50:
            continue
        c = np.asarray(geom.representative_point().coords[0])
        anchor, src = c, "centroid"
        if et is not None:
            for j in et.query_ball_point(c, max(15.0, math.sqrt(geom.area))):
                if geom.buffer(1.5).contains(shapely.geometry.Point(ent[j])):
                    anchor, src = ent[j], "osm entrance"
                    break
        wn, d = nearest(wkeys, wt, anchor, 120)
        if wn is None:
            continue
        out["buildings"].append({"bin": str(p.get("bin")), "walk_node": wn, "gfa_m2": round(gfa), "anchor": src})
    for k in out:
        tot = sum(x.get("w", x.get("gfa_m2", 1)) or 0 for x in out[k]) or 1
        for x in out[k]:
            x["share"] = round((x.get("w", x.get("gfa_m2", 1)) or 0) / tot, 5)
    return out, trip_info


# ---------------------------------------------------------------- SEPTA buses
def service_ids(z, day: dt.date) -> set:
    cal = list(csv.DictReader(io.TextIOWrapper(z.open("calendar.txt"), "utf-8-sig")))
    dow = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"][day.weekday()]
    ymd = day.strftime("%Y%m%d")
    on = {r["service_id"] for r in cal if r[dow] == "1" and r["start_date"] <= ymd <= r["end_date"]}
    if "calendar_dates.txt" in z.namelist():
        for r in csv.DictReader(io.TextIOWrapper(z.open("calendar_dates.txt"), "utf-8-sig")):
            if r["date"] == ymd:
                (on.add if r["exception_type"] == "1" else on.discard)(r["service_id"])
    return on


def gtfs_seconds(s: str) -> int:
    h, m, sec = (int(x) for x in s.split(":"))
    return h * 3600 + m * 60 + sec


def buses(g):
    import pandas as pd
    import shapely
    from shapely.geometry import LineString, box as sbox

    src = sources()["septa_gtfs"]
    outer = zipfile.ZipFile(MRAW / src["file"])
    z = zipfile.ZipFile(io.BytesIO(outer.read("google_bus.zip")))
    routes = pd.read_csv(z.open("routes.txt"), dtype=str)
    bus_routes = set(routes[routes.route_type == "3"].route_id)
    stops = pd.read_csv(z.open("stops.txt"), dtype={"stop_id": str})
    e, n = lonlat_to_local(stops.stop_lon.values, stops.stop_lat.values)
    stops["e"], stops["n"] = e, n
    inside = stops[(np.abs(stops.e) <= EXT) & (np.abs(stops.n) <= EXT)]
    in_ids = set(inside.stop_id)
    trips = pd.read_csv(z.open("trips.txt"), dtype=str)
    trips = trips[trips.route_id.isin(bus_routes)]
    st_times = pd.read_csv(z.open("stop_times.txt"), usecols=["trip_id", "arrival_time", "departure_time", "stop_id",
                                                               "stop_sequence"], dtype={"trip_id": str, "stop_id": str})
    st_times = st_times[st_times.stop_id.isin(in_ids) & st_times.trip_id.isin(set(trips.trip_id))]
    # representative days: the first Wednesday, Saturday and Sunday on or after the feed's start
    cal = pd.read_csv(z.open("calendar.txt"), dtype=str)
    start = dt.datetime.strptime(cal.start_date.min(), "%Y%m%d").date() + dt.timedelta(days=21)  # past the holidays
    days = {}
    for name, wd in (("weekday", 2), ("saturday", 5), ("sunday", 6)):
        d = start + dt.timedelta(days=(wd - start.weekday()) % 7)
        days[name] = (d, service_ids(z, d))
    trips = trips.set_index("trip_id")
    ext = sbox(-EXT, -EXT, EXT, EXT)
    shapes_needed = set(trips.loc[trips.index.isin(set(st_times.trip_id)), "shape_id"])
    shp = pd.read_csv(z.open("shapes.txt"), dtype={"shape_id": str})
    shp = shp[shp.shape_id.isin(shapes_needed)].sort_values(["shape_id", "shape_pt_sequence"])
    shape_xy = {}
    for sid, grp in shp.groupby("shape_id"):
        e, n = lonlat_to_local(grp.shape_pt_lon.values, grp.shape_pt_lat.values)
        ls = LineString(np.c_[e, n]).intersection(ext)
        parts = [q for q in getattr(ls, "geoms", [ls]) if q.geom_type == "LineString" and q.length > 20]
        if parts:
            shape_xy[sid] = max(parts, key=lambda q: q.length)
    # match a clipped shape onto links: points every 8 m, nearest lane-0 centreline with a matching heading
    lane_lines = [LineString(L["lane_xy"][0]) for L in g["links"]]
    lt = shapely.STRtree(lane_lines)

    def match(ls):
        path = []
        L = ls.length
        for s in np.arange(0, L, 8.0):
            p = shapely.geometry.Point(ls.interpolate(s).coords[0])
            a = np.asarray(ls.interpolate(min(L, s + 3)).coords[0]) - np.asarray(ls.interpolate(max(0, s - 3)).coords[0])
            h = math.atan2(a[1], a[0])
            best, bd = None, 14.0
            for j in lt.query(p.buffer(14)):
                q = lane_lines[int(j)]
                d = q.distance(p)
                pr = q.project(p)
                b = np.asarray(q.interpolate(min(q.length, pr + 2)).coords[0]) - np.asarray(q.interpolate(max(0, pr - 2)).coords[0])
                da = abs((math.atan2(b[1], b[0]) - h + math.pi) % (2 * math.pi) - math.pi)
                if da > math.radians(40):
                    continue
                if d < bd:
                    best, bd = int(j), d
            if best is not None and (not path or path[-1] != best):
                path.append(best)
        return path

    succ = defaultdict(set)
    for t in g["turns"]:
        succ[t["from"]].add(t["to"])
    patterns, pat_index, trip_rows = [], {}, []
    stop_xy = inside.set_index("stop_id")[["e", "n", "stop_name"]]
    for tid, grp in st_times.groupby("trip_id"):
        tr = trips.loc[tid]
        days_on = [k for k, (_, ids) in days.items() if tr.service_id in ids]
        if not days_on or tr.shape_id not in shape_xy:
            continue
        grp = grp.sort_values("stop_sequence")
        key = (tr.shape_id, tuple(grp.stop_id))
        if key not in pat_index:
            ls = shape_xy[tr.shape_id]
            path = match(ls)
            gaps = sum(1 for a, b in zip(path[:-1], path[1:]) if b not in succ[a])
            r = routes.set_index("route_id").loc[tr.route_id]
            pat_index[key] = len(patterns)
            patterns.append({"route": r.route_short_name, "route_id": tr.route_id, "direction": tr.get("direction_id"),
                             "headsign": tr.get("trip_headsign"), "shape": tr.shape_id,
                             "xy": np.round(np.asarray(ls.coords), 1).tolist(),
                             "stops": [{"id": s, "name": stop_xy.loc[s, "stop_name"],
                                        "xy": [round(float(stop_xy.loc[s, "e"]), 1), round(float(stop_xy.loc[s, "n"]), 1)],
                                        "at": round(float(ls.project(shapely.geometry.Point(stop_xy.loc[s, "e"], stop_xy.loc[s, "n"]))), 1)}
                                       for s in grp.stop_id],
                             "links": path, "link_gaps": gaps})
        times = [gtfs_seconds(t) for t in grp.departure_time.fillna(grp.arrival_time)]
        trip_rows.append({"pattern": pat_index[key], "days": days_on, "t": times})
    info = {"release": src.get("release"), "days": {k: v[0].isoformat() for k, v in days.items()},
            "routes": sorted({p["route"] for p in patterns}), "patterns": len(patterns),
            "trips": {k: sum(1 for t in trip_rows if k in t["days"]) for k in days},
            "stops_in_extent": len(in_ids), "patterns_with_link_gaps": sum(1 for p in patterns if p["link_gaps"])}
    return {"info": info, "patterns": patterns, "trips": trip_rows}


def main() -> None:
    g = load_json(MWORK / "graph.json")
    mod = load_json(MWORK / "link_volumes_modelled.json")
    cnt = load_json(MWORK / "link_counts.json")
    card = load_json(MWORK / "volume_model.json")
    vols = link_volumes(g, mod, cnt, card["profiles"])
    ratios = turn_ratios(g, vols)
    gw = []
    for G in g["gateways"]:
        gw.append({"node": G["node"], "xy": G["xy"], "in": G["in"], "out": G["out"],
                   "inflow": {m: [round(sum(vols[str(l)][m]["hours"][h] for l in G["in"]), 1) for h in range(24)]
                              for m in ("veh", "bike")}})
    # pedestrians at walk gateways: the modelled per-sidewalk volume of the nearest street
    from scipy.spatial import cKDTree

    lxy = np.array([np.asarray(L["lane_xy"][0])[len(L["lane_xy"][0]) // 2] for L in g["links"]])
    lt = cKDTree(lxy)
    wgw = []
    for G in g["walk_gateways"]:
        _, j = lt.query(G["xy"])
        wgw.append({"node": G["node"], "xy": G["xy"], "link": g["links"][j]["id"],
                    "inflow": {"ped": [round(v / 2, 1) for v in vols[str(g["links"][j]["id"])]["ped"]["hours"]]}})
    ss, trip_info = sources_sinks(g)
    bus = buses(g)
    out = {"link_volumes": vols, "turn_ratios": ratios,
           "turn_ratio_method": "modelled: proportional to the downstream link's daily vehicle volume (no turning-"
                                "movement counts in the DVRPC API); U-turns x%.2f" % U_TURN_WEIGHT,
           "gateways": gw, "walk_gateways": wgw, "sources_sinks": ss, "indego_trips": trip_info, "buses": bus}
    save_json(MWORK / "demand.json", out)
    flags = defaultdict(int)
    for v in vols.values():
        for m in MODES:
            flags[(m, v[m]["flag"])] += 1
    print("link volume flags:", dict(flags))
    print("turn ratios:", len(ratios), "gateways:", len(gw), "walk gateways:", len(wgw))
    print("sources/sinks:", {k: len(v) for k, v in ss.items()}, "indego trips:", trip_info)
    print("buses:", json.dumps(bus["info"]))


if __name__ == "__main__":
    main()
