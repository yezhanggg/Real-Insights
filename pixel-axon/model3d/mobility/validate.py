"""Checks of the mobility build that can run offline (before the browser simulation exists).

    SITE=center-city /opt/anaconda3/envs/geospatial/bin/python model3d/mobility/validate.py

1. Lane graph completeness against OSM: every drivable OSM way inside the box (graph.py's DRIVE classes) must
   be in the graph; length covered by graph edges of the same way, by class; missing ways listed.
2. One-way agreement with the City street centreline: per centreline segment (seg_id) in the box, the travel
   directions of the graph edges matched to it (both carriageways of a divided street together) against the
   City's `oneway` (B, FT, TF). Target (plan C acceptance): >= 98% agree; the rest listed.
3. GEH checks possible without a simulator:
   a. the volume model alone at the counted links in the extent: out-of-fold (spatially held-out) model hours
      against the measured weekday hours at 08:00 and 17:00 (GEH < 5 share). This is what the browser
      simulation must at least match when it is calibrated to the same volumes;
   b. flow balance at nodes: for every node that is not a gateway, the hour's inflow against outflow of the
      link volumes the simulation is given (measured where counted, else modelled), GEH at 08:00 and 17:00.
      Large imbalances are demand the simulation cannot reproduce on every link at once;
   c. the GEH targets for the simulation (counted links, hours) written to geh_targets.json; the plan's
      acceptance test (simulated flow GEH < 5 on >= 85% of counted links at 08:00 and 17:00) runs on them in C2.
4. A summary of graph.py's own checks (kerb fit, signals City vs OSM, sidewalk coverage, bike sources) and of
   the pack size.

Writes data/<site>/model3d/mobility/validate_report.json and geh_targets.json.
"""

from __future__ import annotations

import gzip
import json
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _lib import HALF, MWORK, WEB, load_json, save_json, today  # noqa: E402
from countlib import hourly  # noqa: E402

CHECK_HOURS = (8, 17)


def geh(m, c):
    m, c = np.asarray(m, float), np.asarray(c, float)
    return np.sqrt(2 * (m - c) ** 2 / np.maximum(m + c, 1e-9))


def completeness(g) -> dict:
    import shapely
    from shapely.geometry import LineString, box as sbox
    from graph import DRIVE, load_osm, way_local

    _, _, ways, _ = load_osm()
    bx = sbox(-HALF, -HALF, HALF, HALF)
    have = defaultdict(float)
    for e in g["edges"]:
        have[e["way"]] += LineString(e["xy"]).intersection(bx).length
    by_cls = defaultdict(lambda: [0.0, 0.0, 0, 0])
    missing = []
    for w in ways:
        tg = w.get("tags", {})
        if tg.get("highway") not in DRIVE or tg.get("area") == "yes":
            continue
        L = LineString(way_local(w)).intersection(bx).length
        if L < 1:
            continue
        c = by_cls[tg["highway"]]
        c[0] += L
        c[1] += min(L, have.get(w["id"], 0.0))
        c[2] += 1
        ok = have.get(w["id"], 0.0) >= 0.98 * L
        c[3] += ok
        if not ok:
            missing.append({"way": w["id"], "highway": tg["highway"], "name": tg.get("name"), "in_box_m": round(L, 1),
                            "in_graph_m": round(have.get(w["id"], 0.0), 1)})
    tot = sum(v[0] for v in by_cls.values())
    cov = sum(v[1] for v in by_cls.values())
    return {"ways": sum(v[2] for v in by_cls.values()), "ways_complete": sum(v[3] for v in by_cls.values()),
            "length_share": round(cov / max(tot, 1), 4),
            "by_class": {k: {"ways": v[2], "complete": v[3], "km": round(v[0] / 1000, 2),
                             "share": round(v[1] / max(v[0], 1), 4)} for k, v in sorted(by_cls.items())},
            "missing": missing}


def oneway_agreement(g) -> dict:
    from shapely.geometry import LineString, box as sbox

    bx = sbox(-HALF, -HALF, HALF, HALF)
    per_seg = defaultdict(lambda: {"dirs": set(), "city": None, "names": set(), "service_only": True, "edges": []})
    for e in g["edges"]:
        if e["seg_id"] is None or not LineString(e["xy"]).intersects(bx):
            continue
        s = per_seg[e["seg_id"]]
        s["city"] = e["city_oneway"]
        s["names"].add(e["name"])
        s["edges"].append(e["id"])
        s["service_only"] &= e["highway"] == "service"
        if e["dir"] == 0 or e.get("shared"):
            s["dirs"] |= {"FT", "TF"}
        else:
            s["dirs"].add("FT" if e["dir"] * e["seg_dir"] > 0 else "TF")
    rows = []
    for sid, s in per_seg.items():
        ours = "B" if s["dirs"] == {"FT", "TF"} else next(iter(s["dirs"]))
        rows.append({"seg_id": sid, "city": s["city"], "graph": ours, "agree": ours == s["city"],
                     "names": sorted(n for n in s["names"] if n), "service_only": s["service_only"], "edges": s["edges"]})
    streets = [r for r in rows if not r["service_only"]]
    return {"segments": len(rows), "agree": sum(r["agree"] for r in rows),
            "share": round(sum(r["agree"] for r in rows) / max(len(rows), 1), 4),
            "streets_only": {"segments": len(streets), "share": round(sum(r["agree"] for r in streets) / max(len(streets), 1), 4)},
            "target": 0.98, "disagree": [r for r in rows if not r["agree"]]}


def geh_checks(g) -> dict:
    dm = load_json(MWORK / "demand.json")
    cnt = load_json(MWORK / "link_counts.json")
    oof = load_json(MWORK / "oof.json")
    vols = dm["link_volumes"]
    out = {}
    # a. model alone vs measured, out of fold
    targets = []
    for mode in ("veh", "bike", "ped"):
        o_m, o_c = defaultdict(list), defaultdict(list)
        for lid, rec in cnt.items():
            c = rec.get(mode)
            if not c or not c.get("hours"):
                continue
            targets.append({"link": int(lid), "mode": mode, "num": c["num"], "year": c["year"],
                            "hours": {h: c["hours"][h] for h in CHECK_HOURS}})
            f = oof.get(str(c["num"]))
            if not f:
                continue
            # both are per direction (vehicles, bikes) or per sidewalk (pedestrians): the training target's unit
            pred = np.array(f["profile_oof"]) * f["oof50"]
            for h in CHECK_HOURS:
                o_m[h].append(pred[h])
                o_c[h].append(c["hours"][h])
        out[f"model_only_{mode}"] = {f"{h:02d}:00": {"links": len(o_m[h]),
                                                     "geh_lt_5": round(float(np.mean(geh(o_m[h], o_c[h]) < 5)) * 100, 1) if o_m[h] else None,
                                                     "geh_lt_10": round(float(np.mean(geh(o_m[h], o_c[h]) < 10)) * 100, 1) if o_m[h] else None,
                                                     "median_geh": round(float(np.median(geh(o_m[h], o_c[h]))), 2) if o_m[h] else None}
                                     for h in CHECK_HOURS}
    save_json(MWORK / "geh_targets.json", {"built": today(), "hours": list(CHECK_HOURS), "targets": targets,
                                          "rule": "GEH < 5 on >= 85% of counted links at 08:00 and 17:00 (plan C)"}, indent=1)
    out["sim_targets"] = {m: sum(1 for t in targets if t["mode"] == m) for m in ("veh", "bike", "ped")}
    # b. node flow balance (vehicles)
    gw = {k for k, n in g["nodes"].items() if n.get("gateway")}
    ins, outs = defaultdict(list), defaultdict(list)
    for L in g["links"]:
        outs[str(L["from"])].append(L["id"])
        ins[str(L["to"])].append(L["id"])
    bal = {}
    for h in CHECK_HOURS:
        a, b, n_meas = [], [], 0
        for k in g["nodes"]:
            if k in gw or not ins[k] or not outs[k]:
                continue
            vi = sum(vols[str(l)]["veh"]["hours"][h] for l in ins[k])
            vo = sum(vols[str(l)]["veh"]["hours"][h] for l in outs[k])
            a.append(vi)
            b.append(vo)
            n_meas += any(vols[str(l)]["veh"]["flag"] != "modelled" for l in ins[k] + outs[k])
        gg = geh(a, b)
        bal[f"{h:02d}:00"] = {"nodes": len(a), "nodes_touching_a_count": n_meas,
                              "geh_lt_5": round(float(np.mean(gg < 5)) * 100, 1),
                              "median_geh": round(float(np.median(gg)), 2), "p90_geh": round(float(np.percentile(gg, 90)), 2)}
    out["node_balance_veh"] = bal
    tin = {h: sum(G["inflow"]["veh"][h] for G in dm["gateways"]) for h in CHECK_HOURS}
    tout = {h: sum(sum(vols[str(l)]["veh"]["hours"][h] for l in G["out"]) for G in dm["gateways"]) for h in CHECK_HOURS}
    out["gateway_in_out_veh"] = {f"{h:02d}:00": {"in": round(tin[h]), "out": round(tout[h])} for h in CHECK_HOURS}
    return out


def main() -> None:
    g = load_json(MWORK / "graph.json")
    rep = {"built": today()}
    rep["completeness_vs_osm"] = completeness(g)
    rep["oneway_vs_city"] = oneway_agreement(g)
    rep["geh"] = geh_checks(g)
    gr = g["report"]
    rep["graph"] = {k: gr[k] for k in ("nodes", "junctions", "gateways", "edges", "links", "lanes", "lane_km", "turns",
                                       "turns_restricted_by_osm", "turn_src", "lanes_src", "controls",
                                       "signals_osm_vs_city", "crossings", "walk_km", "walk_kinds", "walk_components",
                                       "walk_largest_component_node_share", "kerb_with_osm_sidewalk_within_8m_share",
                                       "kerb_with_any_walkway_within_8m_share_after_fill", "bike_links",
                                       "drive_largest_scc_node_share", "shared_single_lane_edges",
                                       "road_polygon_vs_ground_streets_symdiff_share") if k in gr}
    rep["graph"]["kerb_fit"] = {k: v for k, v in gr["kerb_fit"].items() if k != "too_narrow_list"}
    card = load_json(MWORK / "volume_model.json")
    rep["model"] = {m: {"daily": card["modes"][m]["heldout_daily"], "baseline": card["modes"][m]["baseline_class_median_daily"],
                        "hourly": card["heldout_hourly"].get(m, {}).get("hourly")} for m in ("veh", "bike", "ped")}
    js, bn = WEB / "mobility.json", WEB / "mobility.bin"
    if js.exists() and bn.exists():
        rep["pack"] = {"json_kb": round(js.stat().st_size / 1024), "bin_kb": round(bn.stat().st_size / 1024),
                       "gzip_kb": round((len(gzip.compress(js.read_bytes(), 9)) + len(gzip.compress(bn.read_bytes(), 9))) / 1024),
                       "budget_kb": 500}
    save_json(MWORK / "validate_report.json", rep, indent=1)
    c = rep["completeness_vs_osm"]
    o = rep["oneway_vs_city"]
    print(f"completeness: {c['ways_complete']}/{c['ways']} ways complete, length share {c['length_share']}")
    for m in c["missing"][:15]:
        print("  missing:", m)
    print(f"one-way vs City: {o['agree']}/{o['segments']} = {o['share']} (streets only {o['streets_only']})")
    for d in o["disagree"][:30]:
        print("  disagree:", {k: d[k] for k in ("seg_id", "names", "city", "graph", "service_only")})
    print("GEH:", json.dumps(rep["geh"], indent=1))
    print("pack:", rep.get("pack"))


if __name__ == "__main__":
    main()
