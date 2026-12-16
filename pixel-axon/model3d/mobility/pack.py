"""Pack the mobility model for the viewer: web/public/data/<site>/model/mobility.json + mobility.bin.

    SITE=center-city /opt/anaconda3/envs/geospatial/bin/python model3d/mobility/pack.py

Reads data/<site>/model3d/mobility/{graph,demand,volume_model,link_counts}.json. Budget: json + bin
<= 500 KB gzipped (checked; the script fails above it).

SCHEMA (version 1.1)
====================

v1.1 (2026-12-15) adds: `names`, `link_name`, `walk_signal`, `walk_link`, `walk_ped_daily`.

Frame: the model's web frame (model.json `axes`): metres, origin at the box centre, x = east, z = -north,
y = up from model.json ground_min_m. In the bin, x and z are int16 in units of `quant_xz` (0.05 m), y is int16
in centimetres. The extent is |x|, |z| <= extent_half_m (box + 300 m); the box is |x|, |z| <= box_half_m.

mobility.json
  version, built, site, frame {axes, quant_xz, quant_y, ground_min_m}, extent_half_m, box_half_m, walk_half_m
  bin {file, bytes, arrays: {name: {offset, dtype, count, comp}}}   every array of mobility.bin; little-endian,
                                                                     each starts on a 4-byte boundary
  names       street names: [str] (index = `link_name`); OSM `name`, else the City centreline street name
  counts      the snapped DVRPC counts used as measured volumes: [{num, mode, year, date, type, days, weekday,
              source}] (index = `cnt_ref` below)
  profiles    hour profiles: [{key "mode|class group|in/out", share [24], n}] (index = `vol_profile`)
  model       the volume model's held-out numbers, per mode (daily and hourly), and its method id
  classes     link class codes -> OSM highway; ctrl codes; crossing / walk kinds; bike codes; turn kinds
  gateways    [{node, in [link], out [link]}]  vehicle/bike entry and exit points (node index)
  walk_gateways [{node}]                       walk node indices where people enter/leave
  buses       {info, routes: [{route, headsign, direction, pts [start, count], stops [{name, at (m along)}],
              links [start, count] into bus_links}]}
  sources_sinks {parking: [{link, share, w_src}], transit: [{walk_node, name, share}],
              indego: [{walk_node, link, name, docks, trip_ends_per_day_by_hour}]}; buildings are in the bin
  turn_ratio_method, signal_timing ("assumed"), notes, credits

mobility.bin arrays (N* = counts in mobility.json `bin.arrays[name].count / comp`)
  pts_xz   int16 x2   shared point pool for lanes, turns, crossings, walk edges, bus routes (x, z)
  pts_y    int16      heights of the same points (cm)
  poly_xz  int16 x2   point pool for the link polygons (2D)
  node_xz  int16 x2   graph nodes            node_y int16    node_ctrl uint8 (0 none, 1 signal, 2 all-way stop,
                                                             3 stop, 4 other)  node_ctrl_src uint8 (0 none, 1 City
                                                             Intersection_Controls, 2 OSM)  node_gw uint8 (1 gateway)
  link_from, link_to uint16 (node)  link_edge uint16  link_name uint16 (row of `names`, 65535 none)
           link_lane0 uint16 (first row in lane_*; lanes of a link
           are contiguous, lane 0 = kerb side/rightmost)  link_nlanes uint8  link_speed uint8 (km/h)
           link_class uint8 (classes.link)  link_flags uint8 (bit 0 one-way street, 1 shared single lane (narrow
           two-way), 2 bridge, 3 tunnel/below ground, 4 lanes defaulted (not tagged in OSM), 5 speed defaulted,
           6 inside the box, 7 bus lane)  link_bike uint8 (0 none, 1 sharrow/advisory, 2 painted/bus-bike lane,
           3 separated)  link_bike_src uint8 (0 none, 1 City bike network, 2 OSM)  link_sig_group uint8 (signal
           phase group 0/1 at its downstream signal, 255 none; ASSUMED)  link_poly uint32 x2 (start, count into
           poly_xz; the link's edge polygon: both directions of a street share it)
  lane_link uint16  lane_pts uint32 x2 (start, count into pts)
  turn_from uint16, turn_to uint16 (rows of lane_*)  turn_node uint16  turn_kind uint8 (0 straight, 1 right,
           2 left, 3 U)  turn_src uint8 (0 OSM turn:lanes, 1 default, 2 continue)  turn_ratio uint16 (share of the
           from-link's vehicles that take this to-link, x 1e4; modelled)  turn_pts uint32 x2
  vol_daily float32 x3     per link: daily volume per direction (veh, bike) / per sidewalk (ped): measured
                           (the count's measured weekday total, or its daily volume) or modelled median
  vol_q float32 x6         per link: modelled daily 10% and 90% quantiles (veh lo, veh hi, bike lo, ...)
  vol_flag uint8 x3        per link and mode: 0 modelled, 1 measured hours, 2 measured daily with modelled hours
  vol_profile uint8 x3     per link and mode: row of `profiles` (used for modelled hours)
  cnt_ref uint16 x3        per link and mode: row of `counts` (65535 none)
  meas_hours uint16 x24    measured weekday hours, one row per (link, mode) with vol_flag 1, in link order then
                           mode order (veh, bike, ped); rounded to whole vehicles / people
  Hour volume of link l, mode m, hour h: measured row if vol_flag 1, else vol_daily[l, m] * profiles[vol_profile[l, m]].share[h].
  cross_pts uint32 x2  cross_node uint16 (65535 none)  cross_kind uint8 (0 unknown, 1 signals, 2 marked/zebra,
           3 uncontrolled, 4 unmarked)
  walk_xz int16 x2  walk_y int16  (walk nodes)  walk_u, walk_v uint16  walk_kind uint8 (classes.walk)
           walk_pts uint32 x2
           walk_signal uint16  per walk edge: the signalised graph node a crossing edge belongs to (OSM crossing
                       way -> its junction; the junction is signalised), 65535 none (also every non-crossing edge)
           walk_link uint16    per walk edge: the nearest drivable link (lane 0 centreline to the edge's middle);
                       its pedestrian hours (vol_* above, per sidewalk) are the edge's, 65535 none
           walk_ped_daily float32  per walk edge: that link's pedestrian daily volume per sidewalk (measured or
                       modelled, as the link's vol_flag says); crossings take the larger of the crossed street's
                       links (people crossing are not counted; this is the sidewalk volume next to it)
  bus_links uint16      the link path of each bus route (routes[i].links)
  trip_route uint16  trip_days uint8 (bit 0 weekday, 1 Saturday, 2 Sunday)  trip_t uint32 x2 (start, count into
           trip_times)  trip_times uint32  (seconds after midnight at each of the route's stops in the extent;
           can exceed 86400 for after-midnight trips)
  bld_walk uint16 (walk node)  bld_gfa float32 (m², footprint area x storeys)  building sources of pedestrians
"""

from __future__ import annotations

import gzip
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _lib import EXT, HALF, MWORK, WEB, load_json, sources, today  # noqa: E402

Q_XZ = 0.05
BUDGET = 500 * 1024
LINK_CLASSES = ["motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary",
                "secondary_link", "tertiary", "tertiary_link", "unclassified", "residential", "living_street",
                "service", "busway"]
WALK_KINDS = ["sidewalk", "crossing", "footway", "island", "plaza", "path", "steps", "sidewalk_city"]
CTRL = {"none": 0, "signal": 1, "allway": 2, "stop": 3, "other": 4}
CTRL_SRC = {"none": 0, "city": 1, "osm": 2}
TURN_KIND = {"S": 0, "R": 1, "L": 2, "U": 3}
TURN_SRC = {"osm": 0, "default": 1, "continue": 2}
MODES = ("veh", "bike", "ped")


class Pool:
    def __init__(self, dims=3):
        self.xz, self.y, self.n = [], [], 0
        self.dims = dims

    def add(self, xy, y=None) -> tuple[int, int]:
        xy = np.asarray(xy, float)
        s = self.n
        self.xz.append(np.c_[np.round(xy[:, 0] / Q_XZ), np.round(-xy[:, 1] / Q_XZ)].astype(np.int16))
        if self.dims == 3:
            yy = np.zeros(len(xy)) if y is None else np.asarray(y, float)
            self.y.append(np.round(yy * 100).astype(np.int16))
        self.n += len(xy)
        return s, len(xy)


def kind_crossing(c):
    k = (c.get("control") or "").lower()
    m = (c.get("marked") or "").lower()
    if "signal" in k or "traffic_signals" in k:
        return 1
    if k in ("marked", "zebra", "uncontrolled") and m not in ("no",):
        return 2 if k in ("marked", "zebra") else 3
    if k in ("unmarked", "no"):
        return 4
    return 0


def main() -> None:
    g = load_json(MWORK / "graph.json")
    dm = load_json(MWORK / "demand.json")
    card = load_json(MWORK / "volume_model.json")
    from frame import ground_min

    g0 = ground_min()
    arrays: dict[str, np.ndarray] = {}
    pool = Pool(3)
    ppool = Pool(2)

    # nodes
    nkeys = list(g["nodes"])
    nidx = {k: i for i, k in enumerate(nkeys)}
    from graph import Heights

    H = Heights()
    nxy = np.array([g["nodes"][k]["xy"] for k in nkeys])
    arrays["node_xz"] = np.c_[np.round(nxy[:, 0] / Q_XZ), np.round(-nxy[:, 1] / Q_XZ)].astype(np.int16)
    arrays["node_y"] = np.round(H(nxy[:, 0], nxy[:, 1]) * 100).astype(np.int16)
    arrays["node_ctrl"] = np.array([CTRL[g["ctrl"].get(k, ["none"])[0]] for k in nkeys], np.uint8)
    arrays["node_ctrl_src"] = np.array([CTRL_SRC[g["ctrl"].get(k, ["none", "none"])[1]] for k in nkeys], np.uint8)
    arrays["node_gw"] = np.array([1 if g["nodes"][k].get("gateway") else 0 for k in nkeys], np.uint8)

    # signal phase groups per in-link
    sig_group = {}
    for s in g["signals"]:
        for li, gr in zip(s["in"], s["group"]):
            sig_group[li] = gr

    # edge polygons
    epoly = [ppool.add(p) for p in g["polygons"]]

    # links and lanes
    links = g["links"]
    E = g["edges"]
    lane_rows = []
    cols = {k: [] for k in ("link_from", "link_to", "link_edge", "link_lane0", "link_nlanes", "link_speed",
                            "link_class", "link_flags", "link_bike", "link_bike_src", "link_sig_group", "link_name")}
    # street names: OSM name, else the City centreline name (title case)
    names, name_idx = [], {}
    cl_names = {}
    fp = MWORK / "segment_features.pkl"
    if fp.exists():
        import pandas as pd

        sf = pd.read_pickle(fp)
        cl_names = {int(k): " ".join(w.capitalize() if not w[:1].isdigit() else w.lower() for w in str(v).split())
                    for k, v in zip(sf.seg_id, sf.name) if v}
    link_poly = []
    lane_link, lane_pts = [], []
    lane_of = {}
    for L in links:
        e = E[L["edge"]]
        cols["link_from"].append(nidx[str(L["from"])])
        cols["link_to"].append(nidx[str(L["to"])])
        cols["link_edge"].append(L["edge"])
        cols["link_lane0"].append(len(lane_link))
        cols["link_nlanes"].append(len(L["lane_xy"]))
        cols["link_speed"].append(int(round(L["speed"] * 3.6)))
        cols["link_class"].append(LINK_CLASSES.index(e["highway"]) if e["highway"] in LINK_CLASSES else 255)
        xy0 = np.asarray(e["xy"])
        f = (e["dir"] != 0) | (e["shared"] << 1) | (e["bridge"] << 2) | (e["tunnel"] << 3) \
            | ((e["lanes_src"] == "default") << 4) | ((e["speed_src"] == "default") << 5) \
            | (bool(np.any(np.all(np.abs(xy0) <= HALF, axis=1))) << 6) | ((e.get("bus_lanes", 0) > 0) << 7)
        cols["link_flags"].append(int(f))
        cols["link_bike"].append(L.get("bike", 0))
        cols["link_bike_src"].append({None: 0, "city": 1, "osm": 2}[L.get("bike_src")])
        cols["link_sig_group"].append(sig_group.get(L["id"], 255))
        nm = e.get("name") or cl_names.get(e.get("seg_id"))
        if nm and nm not in name_idx:
            name_idx[nm] = len(names)
            names.append(nm)
        cols["link_name"].append(name_idx[nm] if nm else 65535)
        link_poly.append(epoly[L["edge"]])
        for i, (xy, y) in enumerate(zip(L["lane_xy"], L["lane_y"])):
            lane_of[(L["id"], i)] = len(lane_link)
            lane_link.append(L["id"])
            lane_pts.append(pool.add(xy, y))
    dt = {"link_from": np.uint16, "link_to": np.uint16, "link_edge": np.uint16, "link_lane0": np.uint16,
          "link_nlanes": np.uint8, "link_speed": np.uint8, "link_class": np.uint8, "link_flags": np.uint8,
          "link_bike": np.uint8, "link_bike_src": np.uint8, "link_sig_group": np.uint8,
          "link_name": np.uint16}
    for k, v in cols.items():
        arrays[k] = np.array(v, dt[k])
    arrays["link_poly"] = np.array(link_poly, np.uint32).ravel()
    arrays["lane_link"] = np.array(lane_link, np.uint16)
    arrays["lane_pts"] = np.array(lane_pts, np.uint32).ravel()

    # turns
    ratios = dm["turn_ratios"]
    tcols = {k: [] for k in ("turn_from", "turn_to", "turn_node", "turn_kind", "turn_src", "turn_ratio", "turn_pts")}
    for t in g["turns"]:
        tcols["turn_from"].append(lane_of[(t["from"], t["from_lane"])])
        tcols["turn_to"].append(lane_of[(t["to"], t["to_lane"])])
        tcols["turn_node"].append(nidx[str(t["node"])])
        tcols["turn_kind"].append(TURN_KIND[t["kind"]])
        tcols["turn_src"].append(TURN_SRC[t["src"]])
        tcols["turn_ratio"].append(int(round(ratios.get(f"{t['from']}>{t['to']}", 0) * 1e4)))
        tcols["turn_pts"].append(pool.add(t["xy"], t["y"]))
    arrays["turn_from"] = np.array(tcols["turn_from"], np.uint16)
    arrays["turn_to"] = np.array(tcols["turn_to"], np.uint16)
    arrays["turn_node"] = np.array(tcols["turn_node"], np.uint16)
    arrays["turn_kind"] = np.array(tcols["turn_kind"], np.uint8)
    arrays["turn_src"] = np.array(tcols["turn_src"], np.uint8)
    arrays["turn_ratio"] = np.array(tcols["turn_ratio"], np.uint16)
    arrays["turn_pts"] = np.array(tcols["turn_pts"], np.uint32).ravel()

    # volumes
    prof_keys = list(card["profiles"])
    pidx = {k: i for i, k in enumerate(prof_keys)}
    mod = load_json(MWORK / "link_volumes_modelled.json")
    counts, cidx = [], {}
    vol_daily = np.zeros((len(links), 3), np.float32)
    vol_q = np.zeros((len(links), 6), np.float32)
    vol_flag = np.zeros((len(links), 3), np.uint8)
    vol_prof = np.zeros((len(links), 3), np.uint8)
    cnt_ref = np.full((len(links), 3), 65535, np.uint16)
    meas = []
    cnt = load_json(MWORK / "link_counts.json")
    for L in links:
        k = str(L["id"])
        m = mod[k]
        for j, mode in enumerate(MODES):
            v = dm["link_volumes"][k][mode]
            vol_prof[L["id"], j] = pidx[f"{mode}|{m['clsg']}|{m['dirgrp']}"]
            vol_q[L["id"], 2 * j: 2 * j + 2] = [m[mode]["daily"][0], m[mode]["daily"][2]]
            if v["flag"] == "modelled":
                vol_daily[L["id"], j] = m[mode]["daily"][1]
                continue
            c = cnt[k][mode]
            key = (c["num"], mode)
            if key not in cidx:
                cidx[key] = len(counts)
                counts.append({"num": c["num"], "mode": mode, "year": c["year"], "date": c["date"], "type": c["type"],
                               "days": c["days"], "weekday": c["weekday"], "share": c["share"], "source": c["source"]})
            cnt_ref[L["id"], j] = cidx[key]
            if v["flag"] == "measured":
                vol_flag[L["id"], j] = 1
                vol_daily[L["id"], j] = float(np.sum(v["hours"]))
                meas.append(np.round(v["hours"]).astype(np.uint16))
            else:
                vol_flag[L["id"], j] = 2
                vol_daily[L["id"], j] = c["daily"]
    arrays["vol_daily"] = vol_daily.ravel()
    arrays["vol_q"] = vol_q.ravel()
    arrays["vol_flag"] = vol_flag.ravel()
    arrays["vol_profile"] = vol_prof.ravel()
    arrays["cnt_ref"] = cnt_ref.ravel()
    arrays["meas_hours"] = (np.array(meas, np.uint16) if meas else np.zeros((0, 24), np.uint16)).ravel()

    # crossings
    cr = g["crossings"]
    arrays["cross_pts"] = np.array([pool.add(c["xy"], c["y"]) for c in cr], np.uint32).ravel()
    arrays["cross_node"] = np.array([nidx[str(c["node"])] if c["node"] is not None else 65535 for c in cr], np.uint16)
    arrays["cross_kind"] = np.array([kind_crossing(c) for c in cr], np.uint8)

    # walk graph
    wkeys = list(g["walk_nodes"])
    widx = {k: i for i, k in enumerate(wkeys)}
    wxy = np.array([g["walk_nodes"][k]["xy"] for k in wkeys])
    arrays["walk_xz"] = np.c_[np.round(wxy[:, 0] / Q_XZ), np.round(-wxy[:, 1] / Q_XZ)].astype(np.int16)
    arrays["walk_y"] = np.round((H(wxy[:, 0], wxy[:, 1]) + 0.15) * 100).astype(np.int16)
    we = g["walk_edges"]
    arrays["walk_u"] = np.array([widx[str(e["u"])] for e in we], np.uint16)
    arrays["walk_v"] = np.array([widx[str(e["v"])] for e in we], np.uint16)
    arrays["walk_kind"] = np.array([WALK_KINDS.index(e["kind"]) for e in we], np.uint8)
    arrays["walk_pts"] = np.array([pool.add(e["xy"], e["y"]) for e in we], np.uint32).ravel()
    # crossings -> signalised junctions; walk edges -> nearest link's pedestrian volume
    from scipy.spatial import cKDTree

    cross_node = {c["osm"]: c["node"] for c in g["crossings"]}
    cross_edges = {c["osm"]: c["edges"] for c in g["crossings"]}
    sigset = {str(sg["node"]) for sg in g["signals"]}
    walk_signal, walk_link, walk_ped = [], [], []
    lmid = np.array([np.asarray(L["lane_xy"][0])[len(L["lane_xy"][0]) // 2] for L in links])
    lt = cKDTree(lmid)
    by_edge = {}
    for L in links:
        by_edge.setdefault(L["edge"], []).append(L["id"])
    for e in we:
        nd = cross_node.get(e["osm"]) if e["kind"] == "crossing" else None
        walk_signal.append(nidx[str(nd)] if nd is not None and str(nd) in sigset else 65535)
        xy = np.asarray(e["xy"])
        _, j = lt.query(xy[len(xy) // 2] if len(xy) > 2 else xy.mean(0))
        lid = links[j]["id"]
        if e["kind"] == "crossing" and cross_edges.get(e["osm"]):
            cand = [l for ed in cross_edges[e["osm"]] for l in by_edge.get(ed, [])]
            if cand:
                lid = max(cand, key=lambda l: vol_daily[l, 2])
        walk_link.append(lid)
        walk_ped.append(vol_daily[lid, 2])
    arrays["walk_signal"] = np.array(walk_signal, np.uint16)
    arrays["walk_link"] = np.array(walk_link, np.uint16)
    arrays["walk_ped_daily"] = np.array(walk_ped, np.float32)

    # buses
    bus = dm["buses"]
    routes, bus_links = [], []
    for p in bus["patterns"]:
        xy = np.asarray(p["xy"])
        y = H(xy[:, 0], xy[:, 1]) + 0.03
        s = pool.add(xy, y)
        routes.append({"route": p["route"], "headsign": p["headsign"], "direction": p["direction"],
                       "pts": list(s), "stops": [{"name": st["name"], "at": st["at"]} for st in p["stops"]],
                       "links": [len(bus_links), len(p["links"])], "link_gaps": p["link_gaps"]})
        bus_links += p["links"]
    arrays["bus_links"] = np.array(bus_links, np.uint16)
    trip_times = []
    tr_route, tr_days, tr_t = [], [], []
    for t in bus["trips"]:
        tr_route.append(t["pattern"])
        tr_days.append(sum(1 << i for i, d in enumerate(("weekday", "saturday", "sunday")) if d in t["days"]))
        tr_t.append((len(trip_times), len(t["t"])))
        trip_times += t["t"]
    arrays["trip_route"] = np.array(tr_route, np.uint16)
    arrays["trip_days"] = np.array(tr_days, np.uint8)
    arrays["trip_t"] = np.array(tr_t, np.uint32).ravel()
    arrays["trip_times"] = np.array(trip_times, np.uint32)

    # building sources
    blds = dm["sources_sinks"]["buildings"]
    arrays["bld_walk"] = np.array([widx[str(b["walk_node"])] for b in blds], np.uint16)
    arrays["bld_gfa"] = np.array([b["gfa_m2"] for b in blds], np.float32)

    # the pools last
    arrays["pts_xz"] = np.concatenate(pool.xz).ravel()
    arrays["pts_y"] = np.concatenate(pool.y)
    arrays["poly_xz"] = np.concatenate(ppool.xz).ravel()

    # check index ranges
    assert len(nkeys) < 65535 and len(lane_link) < 65535 and len(links) < 65535 and len(wkeys) < 65535
    comp = {"node_xz": 2, "link_poly": 2, "lane_pts": 2, "turn_pts": 2, "vol_daily": 3, "vol_q": 6, "vol_flag": 3,
            "vol_profile": 3, "cnt_ref": 3, "meas_hours": 24, "cross_pts": 2, "walk_xz": 2, "walk_pts": 2, "trip_t": 2,
            "pts_xz": 2, "poly_xz": 2}
    blob, meta, off = bytearray(), {}, 0
    for name, a in arrays.items():
        a = np.ascontiguousarray(a)
        pad = (-len(blob)) % 4
        blob += b"\0" * pad
        meta[name] = {"offset": len(blob), "dtype": a.dtype.name, "count": int(a.size), "comp": comp.get(name, 1)}
        blob += a.astype(a.dtype.newbyteorder("<")).tobytes()

    vm = {m: {"daily": card["modes"][m]["heldout_daily"], "daily_by_class": card["modes"][m]["heldout_daily_by_class"],
              "hourly": card["heldout_hourly"].get(m, {}).get("hourly"), "rows": card["modes"][m]["rows"],
              "years": card["modes"][m]["years"]} for m in MODES}
    src = sources()
    doc = {
        "version": "1.1", "built": today(), "site": "center-city",
        "frame": {"axes": "x east, z -north, y up from ground_min_m (as model.json)", "quant_xz": Q_XZ, "quant_y": 0.01,
                  "ground_min_m": g0},
        "extent_half_m": EXT, "box_half_m": HALF, "walk_half_m": g["report"]["walk_extent_half_m"],
        "bin": {"file": "mobility.bin", "bytes": len(blob), "arrays": meta},
        "names": names,
        "counts": counts,
        "profiles": [{"key": k, "share": card["profiles"][k]["share"], "n": card["profiles"][k]["n"]} for k in prof_keys],
        "model": {"method": "traffic-volume-model", "approved": False, "pred_year": card["pred_year"], "heldout": vm},
        "classes": {"link": LINK_CLASSES, "ctrl": list(CTRL), "ctrl_src": list(CTRL_SRC), "walk": WALK_KINDS,
                    "crossing": ["unknown", "signals", "marked", "uncontrolled", "unmarked"],
                    "bike": ["none", "sharrow/advisory", "painted or bus/bike lane", "separated"],
                    "turn": list(TURN_KIND), "turn_src": list(TURN_SRC), "modes": list(MODES),
                    "vol_flag": ["modelled", "measured", "measured daily, modelled hours"]},
        "gateways": [{"node": nidx[str(G["node"])], "in": G["in"], "out": G["out"]} for G in dm["gateways"]],
        "walk_gateways": [{"node": widx[str(G["node"])]} for G in dm["walk_gateways"]],
        "buses": {"info": bus["info"], "routes": routes},
        "sources_sinks": {
            "parking": [{"link": p["link"], "share": p["share"], "w_src": p["w_src"]} for p in dm["sources_sinks"]["parking"]],
            "transit": [{"walk_node": widx[str(t["walk_node"])], "name": t["name"], "share": t["share"]} for t in dm["sources_sinks"]["transit"]],
            "indego": [{"walk_node": widx.get(str(t["walk_node"])), "link": t["link"], "name": t["name"], "docks": t["docks"],
                        "trip_ends_per_day_by_hour": t["trip_ends_per_day_by_hour"]} for t in dm["sources_sinks"]["indego"]],
            "indego_trips": dm.get("indego_trips")},
        "turn_ratio_method": dm["turn_ratio_method"],
        "signal_timing": "assumed: no signal timing data is published; phase groups by approach axis",
        "notes": ["Volumes are per direction of travel (vehicles, bikes) and per sidewalk (pedestrians).",
                  "Measured: DVRPC counts snapped to the link, with their year; two-way counts on two-way streets are "
                  "split 50/50 (assumed). Counts before 2010 are not used as measured volumes.",
                  "Modelled: the trained volume model (content/methods/traffic-volume-model.md, not yet approved).",
                  "Lanes not tagged in OSM use a default by street class (link_flags bit 4)."],
        "credits": sorted({v.get("credit") for v in src.values() if v.get("credit")}),
    }
    WEB.mkdir(parents=True, exist_ok=True)
    js = json.dumps(doc, separators=(",", ":"), ensure_ascii=False).encode()
    (WEB / "mobility.json").write_bytes(js)
    (WEB / "mobility.bin").write_bytes(bytes(blob))
    gz = len(gzip.compress(js, 9)) + len(gzip.compress(bytes(blob), 9))
    print(f"mobility.json {len(js) / 1024:.0f} KB, mobility.bin {len(blob) / 1024:.0f} KB, gzip total {gz / 1024:.0f} KB")
    big = sorted(((len(gzip.compress(np.ascontiguousarray(a).tobytes(), 6)), k) for k, a in arrays.items()), reverse=True)[:8]
    print("largest (gzip KB):", [(k, round(s / 1024)) for s, k in big])
    if gz > BUDGET:
        raise SystemExit(f"over budget: {gz / 1024:.0f} KB > {BUDGET / 1024:.0f} KB")


if __name__ == "__main__":
    main()
