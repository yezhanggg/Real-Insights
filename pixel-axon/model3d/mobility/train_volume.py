"""Train the hourly volume model (vehicles, bikes, pedestrians) on DVRPC counts across Philadelphia County.

    SITE=center-city /opt/anaconda3/envs/geospatial/bin/python model3d/mobility/train_volume.py

Method (content/methods/traffic-volume-model.md is the model card; this script writes its numbers):

1. Training rows: every DVRPC count location in Philadelphia with a daily volume (vehicles: types Volume,
   15 min Volume, Class, set 2008 or later; bicycles and pedestrians: their own layers, 2010 or later),
   snapped to a City centreline segment (within SNAP_M; a street-name match preferred; the segment must run
   along a directional count's direction). The layer's volume is DVRPC's annual average daily volume.
2. Target, per direction of travel (vehicles, bikes): a directional count as is; a two-way count on a
   one-way segment as is; a two-way count on a two-way segment halved. Pedestrians: per sidewalk, as counted.
   log(volume).
3. Features: features.py (class, one-way, length, betweenness, distance to City Hall, bike facility, transit
   stops and Indego docks within 200 m, OPA floor area by use within 150 m, OSM lanes and speed) and the
   count year.
4. Model per mode: scikit-learn HistGradientBoostingRegressor, quantile loss at 0.1, 0.5 and 0.9.
5. Validation: spatially blocked 5-fold cross-validation (BLOCK_M grid cells; a cell's counts are all in
   one fold, so neighbours never leak), with a baseline (the training folds' median per class) to beat.
   Held-out daily error by class and mode: median absolute percentage error (MdAPE), R² on log volume,
   share inside the 10–90% interval.
6. Hours: the daily volume times an hour profile (weekday share of the day by hour), the mean profile of
   the counts with hourly detail in the same (mode, class group, direction to City Hall) group. Held-out
   hourly error: out-of-fold daily prediction times the profile from the other folds, against the counts'
   measured weekday hours; GEH at 08:00 and 17:00.
7. Prediction: for every link of graph.json (its matched centreline segment's features; links without one
   take the nearest segment's area features and class 9), at PRED_YEAR.

Writes data/<site>/model3d/mobility/volume_model.json (the card's numbers and the hour profiles) and
link_volumes_modelled.json (per link: daily q10/q50/q90 and 24 hourly values per mode).
"""

from __future__ import annotations

import json
import math
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _lib import MWORK, norm_street, save_json, today  # noqa: E402
from countlib import axis_ok, hourly, locations  # noqa: E402
from features import FEATURES, load_features, to_utm  # noqa: E402

SNAP_M = 45.0
BLOCK_M = 2000.0
FOLDS = 5
PRED_YEAR = 2024
MIN_YEAR = {"veh": 2008, "bike": 2010, "ped": 2010}
QUANTILES = (0.1, 0.5, 0.9)
CLS_GROUP = {1: "expressway", 2: "arterial", 3: "arterial", 4: "collector", 5: "local", 9: "other"}
MODES = ("veh", "bike", "ped")
X_COLS = FEATURES + ["year"]


def hgb(q):
    from sklearn.ensemble import HistGradientBoostingRegressor

    return HistGradientBoostingRegressor(loss="quantile", quantile=q, max_iter=400, learning_rate=0.05,
                                         max_leaf_nodes=15, min_samples_leaf=12, l2_regularization=1.0,
                                         categorical_features=[X_COLS.index("cls")], random_state=0)


# ---------------------------------------------------------------- snapping counts to centreline segments
def snap_counts(feat):
    from scipy.spatial import cKDTree
    import shapely
    from features import load_centreline

    rows = load_centreline()
    by_id = {r["seg_id"]: r for r in rows}
    pts, owner = [], []
    for i, r in enumerate(rows):
        g = r["geom"]
        n = max(2, int(g.length // 10) + 1)
        for f in np.linspace(0, 1, n):
            pts.append(g.interpolate(f, normalized=True).coords[0])
            owner.append(i)
    tree = cKDTree(np.array(pts))
    owner = np.array(owner)
    out, report = [], defaultdict(int)
    for c in locations():
        if (c["year"] or 0) < MIN_YEAR[c["mode"]]:
            report["too_old"] += 1
            continue
        idx = tree.query_ball_point([c["x"], c["y"]], SNAP_M)
        cands = sorted(set(owner[idx].tolist()))
        best, bs = None, -1e9
        nm = norm_street(c["road"].split(" - ")[0])
        p = shapely.geometry.Point(c["x"], c["y"])
        for i in cands:
            r = rows[i]
            g = r["geom"]
            d = g.distance(p)
            pr = g.project(p)
            a = np.asarray(g.interpolate(min(g.length, pr + 2)).coords[0]) - np.asarray(g.interpolate(max(0, pr - 2)).coords[0])
            h = math.degrees(math.atan2(a[1], a[0]))
            if not axis_ok(c["cntdir"], h):
                continue
            s = -d + (25 if nm and nm == norm_street(r["name"]) else 0)
            if s > bs:
                best, bs, best_h, best_pr = i, s, h, pr
        if best is None:
            report["no_segment"] += 1
            continue
        r = rows[best]
        report["snapped"] += 1
        report["name_match"] += int(bool(nm) and nm == norm_street(r["name"]))
        out.append({**c, "seg_id": r["seg_id"], "snap_d": float(r["geom"].distance(p)), "seg_oneway": r["oneway"],
                    "seg_heading": best_h})
    return out, dict(report), by_id


def target_per_direction(c) -> float:
    if c["mode"] == "ped":
        return c["volume"]
    two_way_seg = c["seg_oneway"] == "B"
    if c["cntdir"] in ("north", "south", "east", "west"):
        return c["volume"]
    return c["volume"] / 2 if two_way_seg else c["volume"]


def inbound(c_xy, heading_deg, cntdir) -> str:
    """'in' if the counted direction heads towards City Hall, 'out' if away, 'both' for two-way counts."""
    if cntdir not in ("north", "south", "east", "west"):
        return "both"
    from countlib import CARDINAL

    ch = np.array(to_utm().transform(-75.16356, 39.95238))
    v = ch - np.asarray(c_xy)
    a = math.radians(CARDINAL[cntdir])
    return "in" if v[0] * math.cos(a) + v[1] * math.sin(a) > 0 else "out"


# ---------------------------------------------------------------- metrics
def metrics(y_true, y_pred, lo=None, hi=None) -> dict:
    yt, yp = np.asarray(y_true), np.asarray(y_pred)
    if len(yt) == 0:
        return {"n": 0}
    lt, lp = np.log(yt), np.log(np.maximum(yp, 1e-3))
    ape = np.abs(yp - yt) / yt
    ss = np.sum((lt - lt.mean()) ** 2)
    m = {"n": int(len(yt)), "mdape": round(float(np.median(ape)) * 100, 1),
         "r2_log": round(float(1 - np.sum((lt - lp) ** 2) / ss), 3) if ss > 0 and len(yt) > 2 else None,
         "within_factor_2": round(float(np.mean(np.abs(lt - lp) <= math.log(2))) * 100, 1)}
    if lo is not None:
        m["in_10_90"] = round(float(np.mean((yt >= lo) & (yt <= hi))) * 100, 1)
    return m


def geh(m, c):
    m, c = np.asarray(m, float), np.asarray(c, float)
    return np.sqrt(2 * (m - c) ** 2 / np.maximum(m + c, 1e-9))


# ---------------------------------------------------------------- main
def main() -> None:
    import pandas as pd
    from sklearn.model_selection import GroupKFold

    feat = load_features().set_index("seg_id")
    snapped, snap_rep, segs = snap_counts(feat)
    print("snap:", snap_rep)
    df = pd.DataFrame(snapped)
    df = df[df.seg_id.isin(feat.index)].copy()
    df["y"] = df.apply(target_per_direction, axis=1)
    df = df[df.y > 0]
    for col in FEATURES:
        df[col] = feat.loc[df.seg_id, col].values
    df["clsg"] = df.cls.map(CLS_GROUP)
    df["block"] = (np.floor(df.x / BLOCK_M).astype(int).astype(str) + "_" + np.floor(df.y / BLOCK_M).astype(int).astype(str))
    df["dirgrp"] = [inbound((x, y), 0, cd) for x, y, cd in zip(df.x, df.y, df.cntdir)]

    card = {"built": today(), "pred_year": PRED_YEAR, "block_m": BLOCK_M, "folds": FOLDS, "features": X_COLS,
            "snap": snap_rep, "modes": {}}
    models = {}
    profiles_all = {}
    oof_all = {}
    for mode in MODES:
        d = df[df["mode"] == mode].reset_index(drop=True)
        X, y = d[X_COLS].astype(float).values, np.log(d.y.values)
        groups = d.block.values
        nfold = min(FOLDS, len(set(groups)))
        oof = np.zeros((len(d), 3))
        base = np.zeros(len(d))
        fold_of = np.zeros(len(d), int)
        fold_models = []
        for k, (tr, te) in enumerate(GroupKFold(n_splits=nfold).split(X, y, groups)):
            fold_of[te] = k
            for qi, q in enumerate(QUANTILES):
                m = hgb(q).fit(X[tr], y[tr])
                oof[te, qi] = m.predict(X[te])
                if q == 0.5:
                    fold_models.append(m)
            med = d.iloc[tr].groupby("cls").y.median()
            base[te] = d.cls.iloc[te].map(med).fillna(np.median(d.y.iloc[tr])).values
        oof = np.sort(oof, axis=1)  # quantiles can cross; keep them ordered
        pred = np.exp(oof)
        mcard = {"rows": int(len(d)), "blocks": int(len(set(groups))),
                 "years": [int(d.year.min()), int(d.year.max())],
                 "rows_by_year_band": {b: int(((d.year >= a) & (d.year <= z)).sum()) for b, (a, z) in
                                       {"2008-2014": (2008, 2014), "2015-2019": (2015, 2019),
                                        "2020-2021": (2020, 2021), "2022+": (2022, 2100)}.items()},
                 "heldout_daily": metrics(d.y, pred[:, 1], pred[:, 0], pred[:, 2]),
                 "baseline_class_median_daily": metrics(d.y, base),
                 "heldout_daily_by_class": {}, "heldout_daily_since_2015": metrics(d.y[d.year >= 2015], pred[d.year >= 2015, 1])}
        for g in sorted(d.clsg.unique()):
            s = (d.clsg == g).values
            mcard["heldout_daily_by_class"][g] = metrics(d.y[s], pred[s, 1], pred[s, 0], pred[s, 2])
        # permutation importance on the held-out folds (drop in R² of log volume when a feature is shuffled)
        rng = np.random.default_rng(0)
        models[mode] = [hgb(q).fit(X, y) for q in QUANTILES]
        r2 = lambda yy, pp: 1 - np.sum((yy - pp) ** 2) / np.sum((yy - yy.mean()) ** 2)  # noqa: E731
        imp = {}
        for j, col in enumerate(X_COLS):
            drops = []
            for k, m in enumerate(fold_models):
                te = fold_of == k
                Xp = X[te].copy()
                Xp[:, j] = rng.permutation(Xp[:, j])
                drops.append(r2(y[te], oof[te, 1]) - r2(y[te], m.predict(Xp)))
            imp[col] = round(float(np.mean(drops)), 3)
        mcard["permutation_importance_r2_drop"] = dict(sorted(imp.items(), key=lambda kv: -kv[1]))
        d["oof50"] = pred[:, 1]
        d["fold"] = fold_of
        oof_all[mode] = d
        card["modes"][mode] = mcard
        print(mode, json.dumps({k: mcard[k] for k in ("rows", "heldout_daily", "baseline_class_median_daily")}))

    # ---------------------------------------------------------------- hour profiles and the hourly check
    prof_rows = []
    for mode in MODES:
        d = oof_all[mode]
        for i, r in d.iterrows():
            h = hourly(int(r.num))
            if not h or sum(h["hours"]) <= 0:
                continue
            hrs = np.array(h["hours"])
            prof_rows.append({"mode": mode, "clsg": r.clsg, "dirgrp": r.dirgrp, "fold": int(r.fold), "num": int(r.num),
                              "share": hrs / hrs.sum(), "hours": hrs, "weekday": h["weekday"],
                              "oof50": float(r.oof50), "y": float(r.y), "cntdir": r.cntdir, "seg_oneway": r.seg_oneway,
                              "year": int(r.year)})
    print(f"hour profiles from {len(prof_rows)} counts with hourly detail")

    def profile(rows, mode, clsg, dirgrp, exclude_fold=None):
        sel = [r for r in rows if r["mode"] == mode and r["fold"] != exclude_fold and r["weekday"]]
        for key in ((clsg, dirgrp), (clsg, None), (None, dirgrp), (None, None)):
            s = [r["share"] for r in sel if (key[0] is None or r["clsg"] == key[0]) and (key[1] is None or r["dirgrp"] == key[1])]
            if len(s) >= 8:
                return np.mean(s, axis=0), len(s), key
        return np.full(24, 1 / 24), 0, None

    profiles = {}
    for mode in MODES:
        for g in set(CLS_GROUP.values()):
            for dg in ("in", "out", "both"):
                p, n, key = profile(prof_rows, mode, g, dg)
                profiles[f"{mode}|{g}|{dg}"] = {"share": np.round(p, 5).tolist(), "n": n,
                                                "from": None if key is None else [key[0], key[1]]}
    card["hour_profiles_counts"] = {m: sum(1 for r in prof_rows if r["mode"] == m and r["weekday"]) for m in MODES}

    # held-out hourly: the count's own measured weekday hours, per direction as the daily target
    hourly_card = {}
    for mode in MODES:
        rows = [r for r in prof_rows if r["mode"] == mode and r["weekday"]]
        obs, prd, h8o, h8p, h17o, h17p, cls_of = [], [], [], [], [], [], []
        for r in rows:
            p, _, _ = profile(prof_rows, mode, r["clsg"], r["dirgrp"], exclude_fold=r["fold"])
            scale = 0.5 if (mode != "ped" and r["cntdir"] == "both" and r["seg_oneway"] == "B") else 1.0
            o = r["hours"] * scale
            q = r["oof50"] * p
            obs.append(o)
            prd.append(q)
            cls_of.append(r["clsg"])
            h8o.append(o[8]); h8p.append(q[8]); h17o.append(o[17]); h17p.append(q[17])
        if not rows:
            hourly_card[mode] = {"n_counts": 0}
            continue
        O, P = np.array(obs), np.array(prd)
        mask = O >= (10 if mode == "veh" else 3)
        hc = {"n_counts": len(rows), "hourly": metrics(O[mask], P[mask]),
              "geh_08": {"share_lt_5": round(float(np.mean(geh(h8p, h8o) < 5)) * 100, 1),
                         "share_lt_10": round(float(np.mean(geh(h8p, h8o) < 10)) * 100, 1)},
              "geh_17": {"share_lt_5": round(float(np.mean(geh(h17p, h17o) < 5)) * 100, 1),
                         "share_lt_10": round(float(np.mean(geh(h17p, h17o) < 10)) * 100, 1)},
              "by_class": {}}
        # the profile alone: measured daily total times the profile (isolates the shape error)
        shape_pred = O.sum(1, keepdims=True) * np.array([profile(prof_rows, mode, r["clsg"], r["dirgrp"], r["fold"])[0] for r in rows])
        hc["profile_shape_only"] = metrics(O[mask], shape_pred[mask])
        for g in sorted(set(cls_of)):
            s = np.array(cls_of) == g
            mk = mask & s[:, None]
            hc["by_class"][g] = metrics(O[mk], P[mk]) | {"n_counts": int(s.sum())}
        hourly_card[mode] = hc
        print(mode, "hourly", json.dumps({k: hc[k] for k in ("n_counts", "hourly", "geh_08", "geh_17")}))
    card["heldout_hourly"] = hourly_card
    card["profiles"] = profiles

    # ---------------------------------------------------------------- predict every link of the graph
    g = json.loads((MWORK / "graph.json").read_text())
    from scipy.spatial import cKDTree
    from _lib import CX, CY
    from common import vector_shift

    sx, sy = vector_shift()
    fx = feat.reset_index()
    ftree = cKDTree(fx[["mx", "my"]].values)
    ch = np.array(to_utm().transform(-75.16356, 39.95238))
    out = {}
    for L in g["links"]:
        e = g["edges"][L["edge"]]
        xy = np.asarray(e["xy"]) if L["sgn"] == 1 else np.asarray(e["xy"])[::-1]
        mid = xy[len(xy) // 2] if len(xy) > 2 else xy.mean(0)
        utm = np.array([mid[0] + CX - sx, mid[1] + CY - sy])
        if e["seg_id"] is not None and e["seg_id"] in feat.index:
            row = feat.loc[e["seg_id"]].copy()
            src = "segment"
        else:
            row = fx.iloc[ftree.query(utm)[1]].copy()
            row["cls"], row["btw"], row["oneway"] = 9, 0.0, int(e["dir"] != 0)
            row["length_m"] = e["length"]
            row["bike"] = L.get("bike", 0)
            row["osm_lanes"] = e["lanes_f"] + e["lanes_b"]
            row["osm_speed"] = e["speed_mph"]
            src = "nearest"
        row["year"] = PRED_YEAR
        x = np.array([[float(row[c]) for c in X_COLS]])
        clsg = CLS_GROUP[int(row["cls"])]
        hd = xy[-1] - xy[0]
        dg = "in" if np.dot(ch - utm, hd) > 0 else "out"
        rec = {"src": src, "seg_id": e["seg_id"], "cls": int(row["cls"]), "clsg": clsg, "dirgrp": dg}
        for mode in MODES:
            q = np.sort([m.predict(x)[0] for m in models[mode]])
            daily = np.exp(q)
            prof = np.array(profiles[f"{mode}|{clsg}|{dg}"]["share"])
            rec[mode] = {"daily": [round(float(v), 1) for v in daily],
                         "hourly": [round(float(v), 2) for v in daily[1] * prof]}
        out[str(L["id"])] = rec
    save_json(MWORK / "link_volumes_modelled.json", out)
    # out-of-fold predictions per count, for validate.py (model-only GEH at the counted links)
    oof = {}
    pcache = {}

    def prof_cached(mode, cg, dg, fo):
        k = (mode, cg, dg, fo)
        if k not in pcache:
            pcache[k] = [round(float(v), 5) for v in profile(prof_rows, mode, cg, dg, exclude_fold=fo)[0]]
        return pcache[k]

    for mode in MODES:
        d = oof_all[mode]
        for num, o, yy, fo, cg, dg in zip(d.num, d.oof50, d.y, d.fold, d.clsg, d.dirgrp):
            oof[str(int(num))] = {"mode": mode, "oof50": round(float(o), 1), "y": round(float(yy), 1), "fold": int(fo),
                                  "clsg": cg, "dirgrp": dg,
                                  "profile_oof": prof_cached(mode, cg, dg, int(fo))}
    save_json(MWORK / "oof.json", oof)
    save_json(MWORK / "volume_model.json", card, indent=1)
    print(f"predicted {len(out)} links; wrote volume_model.json")


if __name__ == "__main__":
    main()
