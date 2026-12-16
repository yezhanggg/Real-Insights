"""DVRPC counts in the graph extent, snapped to the lane graph's links, with their measured hours.

    SITE=center-city /opt/anaconda3/envs/geospatial/bin/python model3d/mobility/counts.py

Each count location (vehicles, bicycles, pedestrians; every year) inside the extent is snapped to an edge of
graph.json: candidates within SNAP_M of the point; score = distance, minus a bonus when the count's road name
matches the edge's (OSM) name or its City centreline name; a directional count must lie along the edge.
Then:
  - a directional count (north/south/east/west) goes to the link whose heading is within 60° of it;
  - a two-way count on a one-way street goes to its one link;
  - a two-way count on a two-way street goes to both links, each with half the measured volume
    ("split 50/50 (assumed)": the API's hourly detail is the two-way total);
  - a pedestrian count goes to the edge's sidewalk on the counted side (per sidewalk, as counted).
Measured hours: the weekday mean by hour of the count's detail (countlib.hourly). Where the API has no
detail, the daily volume is kept and the hours are left to the model's profile (flag "daily only").

A link keeps the most recent count per mode (ties: more days); the others stay listed in the report.

Writes data/<site>/model3d/mobility/link_counts.json (per link and mode: the measured record) and
snap_report.json (every count: where it went and why, or why not).
"""

from __future__ import annotations

import math
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _lib import CX, CY, EXT, MWORK, load_json, norm_street, save_json  # noqa: E402
from countlib import CARDINAL, axis_ok, bearing_ok, hourly, locations  # noqa: E402

SNAP_M = 35.0
NAME_BONUS = 25.0
MEASURED_MIN_YEAR = 2010  # older counts are listed with the link but do not stand in for its volume


def main() -> None:
    import shapely
    from shapely.geometry import LineString, Point
    from common import vector_shift

    g = load_json(MWORK / "graph.json")
    E, links = g["edges"], g["links"]
    sx, sy = vector_shift()
    lines = [LineString(e["xy"]) for e in E]
    tree = shapely.STRtree(lines)
    links_of = defaultdict(list)
    for L in links:
        links_of[L["edge"]].append(L)
    # the City centreline name of each edge, as a second name to match
    cl_name = {}
    feat_p = MWORK / "segment_features.pkl"
    if feat_p.exists():
        import pandas as pd

        f = pd.read_pickle(feat_p).set_index("seg_id")["name"]
        for e in E:
            if e["seg_id"] is not None and e["seg_id"] in f.index:
                cl_name[e["id"]] = f.loc[e["seg_id"]]

    report, per_link = [], defaultdict(dict)
    for c in locations():
        x, y = c["x"] - CX + sx, c["y"] - CY + sy
        if abs(x) > EXT or abs(y) > EXT:
            continue
        p = Point(x, y)
        rec = {"num": c["num"], "mode": c["mode"], "type": c["type"], "year": c["year"], "date": c["date"],
               "road": c["road"], "from": c["from"], "to": c["to"], "cntdir": c["cntdir"], "sidewalk": c["sidewalk"],
               "volume": c["volume"], "xy": [round(x, 1), round(y, 1)]}
        nm = norm_street(c["road"].split(" - ")[0])
        best, bs, info = None, -1e9, None
        for j in tree.query(p.buffer(SNAP_M)):
            e = E[int(j)]
            ls = lines[int(j)]
            d = ls.distance(p)
            if d > SNAP_M:
                continue
            if e["highway"] == "service" and e["service"] in ("parking_aisle", "driveway"):
                continue
            pr = ls.project(p)
            a = np.asarray(ls.interpolate(min(ls.length, pr + 2)).coords[0]) - np.asarray(ls.interpolate(max(0, pr - 2)).coords[0])
            h = math.degrees(math.atan2(a[1], a[0]))
            if not axis_ok(c["cntdir"], h):
                continue
            if c["cntdir"] in CARDINAL and c["mode"] != "ped":
                # a divided street is two one-way edges: take the one that carries the counted direction
                ok = False
                for L in links_of[e["id"]]:
                    v = (np.asarray(e["xy"][-1]) - np.asarray(e["xy"][0])) * (1 if L["sgn"] == 1 else -1)
                    ok |= bool(bearing_ok(c["cntdir"], math.degrees(math.atan2(v[1], v[0]))))
                if not ok:
                    continue
            names = {norm_street(e.get("name")), norm_street(cl_name.get(e["id"]))} - {""}
            match = bool(nm) and nm in names
            s = -d + (NAME_BONUS if match else 0)
            if s > bs:
                best, bs, info = e, s, {"d": round(d, 1), "name_match": match, "edge_heading": round(h, 1)}
        if best is None:
            rec["status"] = "no edge within %.0f m along the count's direction" % SNAP_M
            report.append(rec)
            continue
        rec.update(edge=best["id"], edge_name=best.get("name"), **info)
        if not info["name_match"] and info["d"] > 15:
            rec["status"] = "rejected: no name match and more than 15 m away"
            report.append(rec)
            continue
        Ls = links_of[best["id"]]
        targets = []
        if c["mode"] == "ped":
            targets = [(L, 1.0) for L in Ls]  # a sidewalk count is per side; it is filed on the edge's links
            rec["share"] = "per sidewalk (%s side)" % (c["sidewalk"] or "unknown")
        elif c["cntdir"] in CARDINAL:
            for L in Ls:
                xy = np.asarray(E[L["edge"]]["xy"])
                v = (xy[-1] - xy[0]) * (1 if L["sgn"] == 1 else -1)
                if bearing_ok(c["cntdir"], math.degrees(math.atan2(v[1], v[0]))):
                    targets.append((L, 1.0))
            rec["share"] = "directional"
        elif len(Ls) == 1:
            targets = [(Ls[0], 1.0)]
            rec["share"] = "two-way count on a one-way street"
        else:
            targets = [(L, 0.5) for L in Ls]
            rec["share"] = "two-way count split 50/50 between the directions (assumed)"
        if not targets:
            rec["status"] = "no link in the count's direction (the street is one-way the other way?)"
            report.append(rec)
            continue
        h = hourly(c["num"])
        rec["status"] = "snapped" if (c["year"] or 0) >= MEASURED_MIN_YEAR else "snapped, listed only (before %d)" % MEASURED_MIN_YEAR
        rec["links"] = [L["id"] for L, _ in targets]
        rec["hourly"] = "measured" if h else "daily only (no hourly detail in the API)"
        report.append(rec)
        for L, share in targets:
            m = {"num": c["num"], "year": c["year"], "date": c["date"], "type": c["type"], "share": share,
                 "daily": round(c["volume"] * share, 1), "hours": None, "days": None, "weekday": None,
                 "source": f"DVRPC count {c['num']} ({c['type']}, {c['year']})"}
            if h:
                m.update(hours=[round(v * share, 1) for v in h["hours"]], days=h["days"], weekday=h["weekday"],
                         dates=h["dates"])
            if (c["year"] or 0) < MEASURED_MIN_YEAR:
                per_link[str(L["id"])].setdefault("older_" + c["mode"], []).append(
                    {k: m[k] for k in ("num", "year", "type", "daily")})
                continue
            old = per_link[str(L["id"])].get(c["mode"])
            key = lambda r: (r["hours"] is not None, r["year"] or 0, r["days"] or 0)  # noqa: E731
            if old is None or key(m) > key(old):
                if old is not None:
                    m["older"] = old.get("older", []) + [{k: old[k] for k in ("num", "year", "type", "daily")}]
                per_link[str(L["id"])][c["mode"]] = m
            else:
                old.setdefault("older", []).append({k: m[k] for k in ("num", "year", "type", "daily")})

    save_json(MWORK / "link_counts.json", per_link)
    save_json(MWORK / "snap_report.json", report, indent=1)
    st = defaultdict(int)
    for r in report:
        st[(r["mode"], r["status"].split(":")[0][:40])] += 1
    for k, v in sorted(st.items()):
        print(k, v)
    for mode in ("veh", "bike", "ped"):
        n = sum(1 for v in per_link.values() if mode in v)
        nh = sum(1 for v in per_link.values() if mode in v and v[mode]["hours"])
        yrs = sorted(v[mode]["year"] for v in per_link.values() if mode in v)
        print(f"{mode}: {n} links counted ({nh} with measured hours), years {yrs[:1]}..{yrs[-1:]}")


if __name__ == "__main__":
    main()
