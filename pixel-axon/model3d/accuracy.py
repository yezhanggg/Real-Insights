"""How close the 3D model is to the ground truth we can get: lidar, published heights, the photo, a benchmark.

    SITE=center-city .venv/bin/python model3d/accuracy.py [--fetch] [--model <dir with buildings.npz/json>]
                                                          [--label after] [--report docs/model-accuracy.md]

Measures (all in metres; the model is read from buildings.npz / buildings.json / ground.npz, as built):

1. Roofs: the model's top surface (rasterised at 0.5 m from its triangles) against the 2024 lidar surface (the
   third-highest return per 0.5 m cell, lidar.py) inside each footprint, 1 m in from its edge. Per building:
   median, RMSE and p95 of |model - lidar|; overall, area-weighted (every 0.5 m cell counts once).
2. Tall buildings: the model's highest point above its ground against published heights: CTBUH heights as listed
   on Wikipedia's "List of tallest buildings in Philadelphia" (architectural height, spires in, antennas out),
   Wikidata P2048 and OSM height=*, with the lidar's own highest return in the footprint.
3. Footprints: the City footprints against the lidar's raised surface (> 2.5 m above the ground): IoU per
   building (neighbours' footprints masked out) and the shift (0.5 m steps, within 2 m) that maximises it;
   the dissolved blocks' street edges against the 2025 photo's edges (shift within 3 m). Raised, non-green
   blobs no footprint covers (missing buildings) and footprints with nothing standing (demolished, or low).
4. Ground: the model's ground (terrain + roadway + sidewalk meshes) against the 2024 lidar ground returns
   (class 2, mean per 0.5 m cell); the vertical datum (NAVD88, GEOID18) against the NGS benchmarks in reach.
5. Ortho: the 2025 photo's edges against the lidar surface's edges and the footprints' street edges.

Reference data is fetched once with --fetch into data/<site>/model-raw/accuracy/ (Wikipedia, Wikidata, NGS).
Writes data/<site>/model3d/accuracy.json (or accuracy_<label>.json with --label).
"""

from __future__ import annotations

import argparse
import json
import math
import re
import sys
import time
from pathlib import Path

import numpy as np
import shapely
from rasterio import features
from scipy import ndimage
from shapely.geometry import Point

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BOX_LOCAL, CX, CY, RAW, SIZE, WORK, Grid, lonlat_to_local, polygons_of, read_geojson_local, save_json  # noqa: E402
from frame import ground_min, lidar  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402

REF = RAW / "accuracy"
UA = {"User-Agent": "pixel-axon-model3d/1.0 (open-data 3D model accuracy check)"}
RAISED = 2.5  # m above the lidar ground: standing structure
EDGE_IN = 2  # px (1 m) in from a footprint's edge for the roof comparison
SHIFT_PX = 4  # +-2 m at 0.5 m
NDVI_MIN = 0.12  # as trees.py
NGS_PIDS = ["JU0727", "JU0726"]  # the first-order NAVD88 benchmarks within the lidar tiles (NGS radial search)


# ---------------------------------------------------------------- reference data (fetched once)
def fetch_refs() -> None:
    import requests

    REF.mkdir(parents=True, exist_ok=True)
    r = requests.get("https://en.wikipedia.org/w/api.php", headers=UA, timeout=60,
                     params={"action": "parse", "page": "List_of_tallest_buildings_in_Philadelphia",
                             "prop": "wikitext|revid", "format": "json"})
    r.raise_for_status()
    (REF / "wikipedia_tallest.json").write_text(r.text)
    lon0, lat0, lon1, lat1 = config_bbox()
    q = ("SELECT ?item ?itemLabel ?h ?unit ?coord WHERE { SERVICE wikibase:box { ?item wdt:P625 ?coord . "
         f'bd:serviceParam wikibase:cornerSouthWest "Point({lon0} {lat0})"^^geo:wktLiteral . '
         f'bd:serviceParam wikibase:cornerNorthEast "Point({lon1} {lat1})"^^geo:wktLiteral . }} '
         "?item p:P2048/psv:P2048 [wikibase:quantityAmount ?h; wikibase:quantityUnit ?unit] . "
         'SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }')
    r = requests.get("https://query.wikidata.org/sparql", headers={**UA, "Accept": "application/sparql-results+json"},
                     params={"query": q}, timeout=120)
    r.raise_for_status()
    (REF / "wikidata_heights.json").write_text(r.text)
    lat_c, lon_c = (lat0 + lat1) / 2, (lon0 + lon1) / 2
    r = requests.get("https://geodesy.noaa.gov/api/nde/radial", params={"lat": lat_c, "lon": lon_c, "radius": 1.5},
                     headers=UA, timeout=120)
    r.raise_for_status()
    (REF / "ngs_radial.json").write_text(r.text)
    for pid in NGS_PIDS:
        r = requests.get("https://www.ngs.noaa.gov/cgi-bin/ds_mark.prl", params={"PidBox": pid}, headers=UA, timeout=120)
        r.raise_for_status()
        (REF / f"ngs_{pid}.txt").write_text(re.sub(r"<[^>]*>", "", r.text))
    print(f"reference data in {REF}")


def config_bbox():
    lon0, lat0, lon1, lat1 = json.loads((config.GRID / "site.json").read_text())["bbox_lonlat"]
    return round(lon0 - 0.0007, 4), round(lat0 - 0.0005, 4), round(lon1 + 0.0007, 4), round(lat1 + 0.0005, 4)


# ---------------------------------------------------------------- the model, rasterised
def load_model(d: Path):
    z = np.load(d / "buildings.npz")
    feats = json.loads((d / "buildings.json").read_text())
    return z["pos0"].astype(np.float64), z["idx0"].astype(np.int64), z["fid0"].astype(np.int64), feats


def raster_top(pos: np.ndarray, idx: np.ndarray, g: Grid, fid: np.ndarray | None = None, chunk: int = 20_000_000):
    """Highest model surface per grid cell centre (NaN where none), and the feature id there (-1 where none).
    Only triangles that are not vertical count (walls have no top)."""
    tri = idx.reshape(-1, 3)
    a, b, c = pos[tri[:, 0]], pos[tri[:, 1]], pos[tri[:, 2]]
    nz = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
    keep = np.abs(nz) > 1e-6
    a, b, c = a[keep], b[keep], c[keep]
    tf = fid[tri[keep, 0]] if fid is not None else None
    xs = np.c_[a[:, 0], b[:, 0], c[:, 0]]
    ys = np.c_[a[:, 1], b[:, 1], c[:, 1]]
    c0 = np.ceil((xs.min(1) - g.e0) / g.res - 0.5).astype(np.int64)
    c1 = np.floor((xs.max(1) - g.e0) / g.res - 0.5).astype(np.int64)
    r0 = np.ceil((g.n0 - ys.max(1)) / g.res - 0.5).astype(np.int64)
    r1 = np.floor((g.n0 - ys.min(1)) / g.res - 0.5).astype(np.int64)
    c0, r0 = np.maximum(c0, 0), np.maximum(r0, 0)
    c1, r1 = np.minimum(c1, g.n - 1), np.minimum(r1, g.n - 1)
    nc, nr = np.maximum(c1 - c0 + 1, 0), np.maximum(r1 - r0 + 1, 0)
    cnt = nc * nr
    top = np.full(g.n * g.n, -np.inf)
    i0 = 0
    order = np.arange(len(cnt))
    csum = np.cumsum(cnt)
    while i0 < len(cnt):
        base = csum[i0 - 1] if i0 else 0
        i1 = int(np.searchsorted(csum, base + chunk, side="right"))
        i1 = max(i1, i0 + 1)
        sel = order[i0:i1]
        k = cnt[sel]
        t = np.repeat(sel, k)
        off = np.arange(k.sum()) - np.repeat(np.cumsum(k) - k, k)
        cc = c0[t] + off % nc[t]
        rr = r0[t] + off // nc[t]
        px = g.e0 + (cc + 0.5) * g.res
        py = g.n0 - (rr + 0.5) * g.res
        ax, ay, bx, by, qx, qy = xs[t, 0], ys[t, 0], xs[t, 1], ys[t, 1], xs[t, 2], ys[t, 2]
        den = (by - qy) * (ax - qx) + (qx - bx) * (ay - qy)
        l1 = ((by - qy) * (px - qx) + (qx - bx) * (py - qy)) / den
        l2 = ((qy - ay) * (px - qx) + (ax - qx) * (py - qy)) / den
        l3 = 1 - l1 - l2
        ins = (l1 >= -1e-9) & (l2 >= -1e-9) & (l3 >= -1e-9)
        zz = l1 * a[t, 2] + l2 * b[t, 2] + l3 * c[t, 2]
        cell = rr * g.n + cc
        np.maximum.at(top, cell[ins], zz[ins])
        i0 = i1
    top = top.reshape(g.n, g.n)
    top[~np.isfinite(top)] = np.nan
    if fid is None:
        return top, None
    # the feature id of the highest surface: a second pass, the triangle whose z reaches the top
    fgrid = np.full(g.n * g.n, -1, np.int64)
    flat_top = top.ravel()
    i0 = 0
    while i0 < len(cnt):
        base = csum[i0 - 1] if i0 else 0
        i1 = max(int(np.searchsorted(csum, base + chunk, side="right")), i0 + 1)
        sel = order[i0:i1]
        k = cnt[sel]
        t = np.repeat(sel, k)
        off = np.arange(k.sum()) - np.repeat(np.cumsum(k) - k, k)
        cc = c0[t] + off % nc[t]
        rr = r0[t] + off // nc[t]
        px = g.e0 + (cc + 0.5) * g.res
        py = g.n0 - (rr + 0.5) * g.res
        ax, ay, bx, by, qx, qy = xs[t, 0], ys[t, 0], xs[t, 1], ys[t, 1], xs[t, 2], ys[t, 2]
        den = (by - qy) * (ax - qx) + (qx - bx) * (ay - qy)
        l1 = ((by - qy) * (px - qx) + (qx - bx) * (py - qy)) / den
        l2 = ((qy - ay) * (px - qx) + (ax - qx) * (py - qy)) / den
        l3 = 1 - l1 - l2
        ins = (l1 >= -1e-9) & (l2 >= -1e-9) & (l3 >= -1e-9)
        zz = l1 * a[t, 2] + l2 * b[t, 2] + l3 * c[t, 2]
        cell = rr * g.n + cc
        hit = ins & (zz >= flat_top[cell] - 1e-6)
        fgrid[cell[hit]] = tf[t[hit]]
        i0 = i1
    return top, fgrid.reshape(g.n, g.n)


def footprints_by_id():
    """The footprints as buildings.py reads them (City L&I, edited and added to by model3d/footprints.py), keyed by the
    id buildings.json uses."""
    from buildings import fp_id, load_footprints  # noqa: PLC0415

    return {fp_id(f["props"]): f for f in load_footprints()}


def stats(err: np.ndarray) -> dict:
    if err.size == 0:
        return {}
    a = np.abs(err)
    return {"n_cells": int(err.size), "area_m2": round(err.size * 0.25), "bias": round(float(np.mean(err)), 2),
            "median_abs": round(float(np.median(a)), 2), "rmse": round(float(np.sqrt(np.mean(err ** 2))), 2),
            "p95_abs": round(float(np.percentile(a, 95)), 2), "share_within_1m": round(float(np.mean(a <= 1.0)), 3)}


# ---------------------------------------------------------------- 1. roofs
def roofs(top, fgrid, lab, interior, L, gmin, feats):
    """Model top surface against the lidar surface as the roofs are read from it (lidar.py's robust surface, 3 x 3
    median: single dropouts on glass and dark roofs do not count as errors). "all": every interior cell; "planes":
    cells at least 1 m from a step of more than 2 m in the lidar (the heights of roofs, not where their edges fall)."""
    ref = ndimage.median_filter(np.nan_to_num(L["dsm"], nan=-999), 3)
    ref = np.where(ref > -100, ref - gmin, np.nan)
    big = np.where(np.isfinite(ref), ref, -1e3)
    rng = ndimage.maximum_filter(big, 5) - ndimage.minimum_filter(np.where(np.isfinite(ref), ref, 1e4), 5)
    plane = rng <= 2.0
    ok = interior & np.isfinite(top) & np.isfinite(ref) & (fgrid == lab - 1)
    err_all = (top - ref)[ok]
    pl = plane[ok]
    li = lab[ok] - 1
    per = []
    order = np.argsort(li, kind="stable")
    li_s, e_s, p_s = li[order], err_all[order], pl[order]
    cuts = np.r_[0, np.flatnonzero(np.diff(li_s)) + 1, len(li_s)]
    for a, b in zip(cuts[:-1], cuts[1:]):
        j = int(li_s[a])
        s = stats(e_s[a:b])
        f = feats[j]
        sp = stats(e_s[a:b][p_s[a:b]])
        per.append({"i": j, "id": f["id"], "name": f.get("name") or f.get("address"), "height_m": f["height_m"], **s,
                    "plane_median_abs": sp.get("median_abs"), "plane_rmse": sp.get("rmse"),
                    "volume_error_m3": round(float(np.abs(e_s[a:b]).sum()) * 0.25)})
    by_band = {}
    hts = np.array([feats[int(j)]["height_m"] for j in li])
    for lo, hi in ((0, 15), (15, 40), (40, 100), (100, 1e9)):
        m = (hts >= lo) & (hts < hi)
        by_band[f"{lo}-{int(hi) if hi < 1e8 else 'up'} m"] = {"all": stats(err_all[m]), "planes": stats(err_all[m & pl])}
    worst = sorted([p for p in per if p["n_cells"] >= 80], key=lambda p: -p["rmse"])[:20]
    worst_vol = sorted(per, key=lambda p: -p["volume_error_m3"])[:20]
    return {"reference": "2024 lidar robust surface (third-highest return per 0.5 m cell), 3 x 3 median",
            "overall": stats(err_all), "planes": stats(err_all[pl]), "by_height": by_band,
            "volume_error_m3": round(float(np.abs(err_all).sum()) * 0.25), "buildings_measured": len(per),
            "worst20": worst, "worst20_by_volume": [{k: p[k] for k in ("i", "id", "name", "height_m", "volume_error_m3",
                                                                       "bias", "rmse")} for p in worst_vol]}, per


# ---------------------------------------------------------------- 2. tall buildings
def wiki_tallest():
    p = REF / "wikipedia_tallest.json"
    if not p.exists():
        return [], None
    d = json.loads(p.read_text())["parse"]
    txt = d["wikitext"]["*"]
    sec = txt[txt.find("==Tallest buildings=="):]
    sec = sec[: sec.find("\n|}")]
    out = []
    for row in sec.split("\n|-")[1:]:
        name = re.search(r"\[\[([^\]|]+\|)?([^\]]+)\]\]", row)
        coord = re.search(r"\{\{Coord\|([-\d.]+)\|([-\d.]+)", row)
        h = re.search(r"\{\{convert\|([\d.]+)\|(m|ft)\|", row)
        rank = re.match(r"[^\n]*\n\|\s*(\S+)", row)
        if not (name and coord and h):
            continue
        v = float(h.group(1))
        out.append({"name": name.group(2), "lat": float(coord.group(1)), "lon": float(coord.group(2)),
                    "height_m": round(v if h.group(2) == "m" else v * 0.3048, 1), "rank": rank.group(1) if rank else None})
    return out, d.get("revid")


def wikidata_heights():
    p = REF / "wikidata_heights.json"
    if not p.exists():
        return []
    out = []
    for b in json.loads(p.read_text())["results"]["bindings"]:
        unit = b["unit"]["value"].rsplit("/", 1)[-1]
        v = float(b["h"]["value"])
        v = v * 0.3048 if unit == "Q3710" else v if unit == "Q11573" else None
        lon, lat = map(float, re.findall(r"[-\d.]+", b["coord"]["value"]))
        if v:
            out.append({"qid": b["item"]["value"].rsplit("/", 1)[-1], "name": b["itemLabel"]["value"], "height_m": round(v, 1),
                        "lon": lon, "lat": lat})
    return out


def osm_heights():
    d = json.loads((RAW / "osm.json").read_text())
    from buildings import osm_buildings  # noqa: PLC0415

    return [o for o in osm_buildings() if "height" in o["tags"]], d


def tall(top, fgrid, L, gmin, feats, fps, n=40):
    from buildings import num  # noqa: PLC0415

    # the model's highest point per building (any part of its mesh that is the top surface)
    best = {}
    ok = fgrid >= 0
    for j, z in zip(fgrid[ok], top[ok]):
        if z > best.get(int(j), -1):
            best[int(j)] = float(z)
    wk, rev = wiki_tallest()
    wd = wikidata_heights()
    osm, _ = osm_heights()
    dsmax = L["dsmax"] - gmin
    g = L["fine"]
    rows = []
    cand = sorted(best, key=lambda j: -(best[j] - feats[j]["ground_m"]))[:n]
    for j in cand:
        f = feats[j]
        fp = fps.get(f["id"])
        geom = fp["geom"] if fp else None
        ground = f["ground_m"]
        row = {"i": j, "id": f["id"], "name": f.get("name") or f.get("address"), "model_height_m": f["height_m"],
               "model_top_m": round(best[j] - ground, 1), "city_max_hgt_m": None, "lidar_top_m": None,
               "ctbuh_wikipedia_m": None, "ctbuh_name": None, "wikidata_m": None, "wikidata": None, "osm_m": None}
        if geom is not None:
            p = fp["props"]
            if p.get("max_hgt"):
                row["city_max_hgt_m"] = round(float(p["max_hgt"]) * 0.3048, 1)
            m = features.rasterize([(geom, 1)], out_shape=(g.n, g.n), transform=g.transform(), dtype="uint8") > 0
            v = dsmax[m]
            v = v[np.isfinite(v)]
            if v.size:
                row["lidar_top_m"] = round(float(v.max()) - ground, 1)
                row["lidar_top_p999_m"] = round(float(np.percentile(v, 99.9)) - ground, 1)
            near = geom.buffer(12)
            for w in wk:
                pt = Point(*[float(x) for x in lonlat_to_local(w["lon"], w["lat"])])
                # a footprint holding two listed towers (Centre Square) is measured against the taller
                if near.contains(pt) and (row["ctbuh_wikipedia_m"] is None or w["height_m"] > row["ctbuh_wikipedia_m"]):
                    row["ctbuh_wikipedia_m"], row["ctbuh_name"] = w["height_m"], w["name"]
            for w in wd:
                pt = Point(*[float(x) for x in lonlat_to_local(w["lon"], w["lat"])])
                if near.contains(pt):
                    row["wikidata_m"], row["wikidata"] = w["height_m"], f'{w["qid"]} {w["name"]}'
            hs = [num(o["tags"]["height"]) for o in osm if o["geom"].intersects(geom)
                  and o["geom"].intersection(geom).area > 0.3 * min(o["geom"].area, geom.area)]
            hs = [h for h in hs if h]
            row["osm_m"] = round(max(hs), 1) if hs else None
        refs = [row[k] for k in ("ctbuh_wikipedia_m",) if row[k]]
        if refs:
            row["diff_vs_ctbuh_m"] = round(row["model_top_m"] - refs[0], 1)
        rows.append(row)
    d = np.array([r["diff_vs_ctbuh_m"] for r in rows if "diff_vs_ctbuh_m" in r])
    summ = {"with_ctbuh": int(d.size), "median_abs_m": round(float(np.median(np.abs(d))), 1),
            "mean_abs_m": round(float(np.mean(np.abs(d))), 1), "max_abs_m": round(float(np.max(np.abs(d))), 1),
            "within_3m": int((np.abs(d) <= 3).sum()), "within_5pct": int(sum(abs(r["diff_vs_ctbuh_m"]) <= 0.05 * r["ctbuh_wikipedia_m"]
                                                                            for r in rows if "diff_vs_ctbuh_m" in r))} if d.size else {}
    return {"summary_vs_ctbuh": summ, "buildings": rows, "wikipedia_revid": rev,
            "ctbuh_source": "CTBUH heights as listed in Wikipedia's 'List of tallest buildings in Philadelphia' (CC BY-SA)"}


# ---------------------------------------------------------------- 3. footprints
def footprint_checks(lab, L, gmin, feats, fps):
    g = L["fine"]
    dtm_f = ndimage.zoom(L["dtm"], L["coarse"].res / g.res, order=1)[: g.n, : g.n]
    raised = (L["dsm"] - dtm_f) > RAISED
    import rasterio  # noqa: PLC0415

    with rasterio.open(config.GRID / "naip.tif") as src:
        r_, nir = src.read(1).astype(np.float32), src.read(4).astype(np.float32)
    ndvi = (nir - r_) / np.maximum(nir + r_, 1)
    # NAIP grid (0.6 m, the box) -> lidar grid (0.5 m, box + pad)
    ce, cn = g.centers()
    nr = np.clip(((SIZE / 2 - cn) / config.RES).astype(int), 0, ndvi.shape[0] - 1)
    nc = np.clip(((ce + SIZE / 2) / config.RES).astype(int), 0, ndvi.shape[1] - 1)
    green = ndvi[nr[:, None], nc[None, :]] > NDVI_MIN
    inbox = (np.abs(cn)[:, None] < SIZE / 2) & (np.abs(ce)[None, :] < SIZE / 2)
    per = []
    shifts = []
    k = SHIFT_PX
    for j, f in enumerate(feats):
        m = lab == j + 1
        if m.sum() < 16:
            continue
        rr, cc = np.nonzero(m)
        r0, r1, c0, c1 = rr.min() - 8, rr.max() + 9, cc.min() - 8, cc.max() + 9
        if r0 < k or c0 < k or r1 > g.n - k or c1 > g.n - k:
            continue
        F = m[r0:r1, c0:c1]
        other = (lab[r0 - k:r1 + k, c0 - k:c1 + k] > 0) & (lab[r0 - k:r1 + k, c0 - k:c1 + k] != j + 1)
        R = raised[r0 - k:r1 + k, c0 - k:c1 + k] & ~other & ~(green[r0 - k:r1 + k, c0 - k:c1 + k] & ~(lab[r0 - k:r1 + k, c0 - k:c1 + k] == j + 1))
        best = (-1.0, 0, 0)
        iou0 = None
        for dy in range(-k, k + 1):
            for dx in range(-k, k + 1):
                Rw = R[k + dy:k + dy + F.shape[0], k + dx:k + dx + F.shape[1]]
                inter = (F & Rw).sum()
                uni = (F | Rw).sum()
                v = inter / max(1, uni)
                if dx == 0 and dy == 0:
                    iou0 = v
                if v > best[0] + 1e-9 or (abs(v - best[0]) < 1e-9 and abs(dx) + abs(dy) < abs(best[1]) + abs(best[2])):
                    best = (v, dx, dy)
        cover = float(raised[r0:r1, c0:c1][F].mean())
        # the shift that lines the footprint up with the lidar: footprint moved by (-dx east, +dy north) px
        sh = (-best[1] * g.res, best[2] * g.res)
        per.append({"i": j, "id": f["id"], "iou": round(float(iou0), 3), "iou_best": round(float(best[0]), 3),
                    "shift_e_m": sh[0], "shift_n_m": sh[1], "raised_share": round(cover, 3), "area_m2": round(float(F.sum()) * 0.25)})
        if F.sum() * 0.25 >= 100 and best[0] - iou0 > 0.0:
            shifts.append((sh[0], sh[1], F.sum()))
    iou = np.array([p["iou"] for p in per])
    area = np.array([p["area_m2"] for p in per])
    se = np.array([p["shift_e_m"] for p in per])
    sn = np.array([p["shift_n_m"] for p in per])
    big = area >= 100
    summary = {
        "buildings": len(per),
        "iou_median": round(float(np.median(iou)), 3), "iou_area_weighted": round(float(np.sum(iou * area) / area.sum()), 3),
        "iou_median_100m2_up": round(float(np.median(iou[big])), 3),
        "best_shift_median_e_m": float(np.median(se[big])), "best_shift_median_n_m": float(np.median(sn[big])),
        "best_shift_mean_e_m": round(float(np.average(se[big], weights=area[big])), 2),
        "best_shift_mean_n_m": round(float(np.average(sn[big], weights=area[big])), 2),
        "share_shift_zero": round(float(np.mean((se[big] == 0) & (sn[big] == 0))), 3),
        "share_shift_over_1m": round(float(np.mean(np.hypot(se[big], sn[big]) > 1.0)), 3),
    }
    # gaps: raised, not green, more than 1.5 m from any footprint, at least 25 m^2
    anyfp = ndimage.binary_dilation(lab > 0, iterations=3)
    blob = raised & ~green & ~anyfp & inbox
    blob = ndimage.binary_opening(blob, np.ones((3, 3), bool))
    bl, nb = ndimage.label(blob)
    gaps = []
    if nb:
        sizes = ndimage.sum(blob, bl, range(1, nb + 1)) * 0.25
        hts = ndimage.median(L["dsm"] - dtm_f, bl, range(1, nb + 1))
        for q in np.flatnonzero(sizes >= 25):
            rr, cc = np.nonzero(bl == q + 1)
            e, n = float(ce[cc].mean()), float(cn[rr].mean())
            gaps.append({"e": round(e, 1), "n": round(n, 1), "area_m2": round(float(sizes[q])), "height_m": round(float(hts[q]), 1)})
    gaps.sort(key=lambda x: -x["area_m2"])
    # strays: footprints with almost nothing raised in them
    stray = [p for p in per if p["raised_share"] < 0.2 and p["area_m2"] >= 20]
    for p in stray:
        pr = fps.get(p["id"], {}).get("props", {})
        p["city_approx_hgt_m"] = round(float(pr.get("approx_hgt") or 0) * 0.3048, 1)
        p["address"] = feats[p["i"]].get("address")
        p["model_height_m"] = feats[p["i"]]["height_m"]
    return {"summary": summary, "gaps": gaps, "gap_area_m2": int(sum(x["area_m2"] for x in gaps)), "strays": stray}, per


def overture_check(gaps, fps_geoms):
    """Which gaps Overture (2026-11 release: OSM + Microsoft/Google ML footprints) covers with a building."""
    p = RAW / "overture" / "buildings.geojson"
    if not p.exists():
        return
    ov = read_geojson_local(p)
    tree = shapely.STRtree([g for g, _ in ov])
    for gp in gaps:
        pt = Point(gp["e"], gp["n"])
        hit = [ov[i] for i in tree.query(pt.buffer(3), predicate="intersects")]
        gp["overture"] = [{"height": h.get("height"), "source": (h.get("sources") or [{}])[0].get("dataset"),
                           "area_m2": round(g.area)} for g, h in hit][:2]


# ---------------------------------------------------------------- 4/5. photo and edges
def ortho_checks(lab, L, gmin):
    from PIL import Image  # noqa: PLC0415

    Image.MAX_IMAGE_PIXELS = None
    o = json.loads((WORK / "ortho.json").read_text())
    img = Image.open(WORK / o.get("file_raw", o["file"])).convert("L")
    res = 0.25
    n = int(round(SIZE / res))
    photo = np.asarray(img.resize((n, n), Image.BILINEAR), np.float32)
    gy, gx = np.gradient(ndimage.gaussian_filter(photo, 1.0))
    gph = np.hypot(gx, gy)
    g = L["fine"]
    k = int(round(g.pad / g.res))
    m = int(round(SIZE / g.res))
    dsm = L["dsm"][k:k + m, k:k + m]
    dsm4 = ndimage.zoom(np.nan_to_num(dsm, nan=float(np.nanmin(dsm))), g.res / res, order=1)[:n, :n]
    gy, gx = np.gradient(ndimage.gaussian_filter(dsm4, 1.0))
    gl = np.minimum(np.hypot(gx, gy), 2.0)  # step edges, capped so towers do not dominate
    fp = (lab > 0)[k:k + m, k:k + m]
    fp4 = ndimage.zoom(fp.astype(np.uint8), g.res / res, order=0)[:n, :n] > 0
    edge = fp4 & ~ndimage.binary_erosion(fp4)  # the dissolved blocks' outer edges (party walls drop out)
    er, ec = np.nonzero(edge[16:-16, 16:-16])
    er, ec = er + 16, ec + 16
    S = 12  # +-3 m

    def best_shift(field, rows, cols):
        sc = np.zeros((2 * S + 1, 2 * S + 1))
        for i, dy in enumerate(range(-S, S + 1)):
            for j, dx in enumerate(range(-S, S + 1)):
                sc[i, j] = field[rows + dy, cols + dx].mean()
        i, j = np.unravel_index(np.argmax(sc), sc.shape)
        # sub-pixel: parabola through the peak and its neighbours
        def para(a, b, c):
            d = a - 2 * b + c
            return 0.0 if d == 0 else 0.5 * (a - c) / d
        fi = para(sc[i - 1, j], sc[i, j], sc[i + 1, j]) if 0 < i < 2 * S else 0.0
        fj = para(sc[i, j - 1], sc[i, j], sc[i, j + 1]) if 0 < j < 2 * S else 0.0
        dy, dx = (i - S + fi) * res, (j - S + fj) * res
        # the edges seen in `field` lie (dx east, -dy north) of the footprint's
        return round(float(dx), 2), round(float(-dy), 2), round(float(sc[i, j] / sc[S, S]), 3)

    out = {"photo": o.get("source"), "photo_registration_shift_m": o.get("shift_m")}
    e, nn, gain = best_shift(gph, er, ec)
    out["photo_edges_vs_footprints"] = {"e_m": e, "n_m": nn, "gain": gain}
    e, nn, gain = best_shift(gl, er, ec)
    out["lidar_edges_vs_footprints"] = {"e_m": e, "n_m": nn, "gain": gain}
    # the photo against the lidar: lidar edge pixels (strong steps) as the template
    lr, lc = np.nonzero((gl[16:-16, 16:-16] > 1.0))
    lr, lc = lr + 16, lc + 16
    sel = np.random.default_rng(0).choice(len(lr), min(len(lr), 400_000), replace=False)
    e, nn, gain = best_shift(gph, lr[sel], lc[sel])
    out["photo_edges_vs_lidar_edges"] = {"e_m": e, "n_m": nn, "gain": gain}
    # by quadrant: a rotation or scale error would show as shifts that differ across the box
    quad = {}
    h = n // 2
    for name, rs, cs in (("NW", (0, h), (0, h)), ("NE", (0, h), (h, n)), ("SW", (h, n), (0, h)), ("SE", (h, n), (h, n))):
        q = (er >= rs[0]) & (er < rs[1]) & (ec >= cs[0]) & (ec < cs[1])
        e1, n1, _ = best_shift(gph, er[q], ec[q])
        e2, n2, _ = best_shift(gl, er[q], ec[q])
        ql = (lr[sel] >= rs[0]) & (lr[sel] < rs[1]) & (lc[sel] >= cs[0]) & (lc[sel] < cs[1])
        e3, n3, _ = best_shift(gph, lr[sel][ql], lc[sel][ql])
        quad[name] = {"footprints_vs_photo_e_m": e1, "footprints_vs_photo_n_m": n1, "footprints_vs_lidar_e_m": e2,
                      "footprints_vs_lidar_n_m": n2, "lidar_vs_photo_e_m": e3, "lidar_vs_photo_n_m": n3}
    out["by_quadrant"] = quad
    return out


# ---------------------------------------------------------------- 4. ground
def ground_points():
    """Mean lidar ground return (class 2) per 0.5 m cell over the lidar grid; cached."""
    cache = WORK / "accuracy_ground.npz"
    if cache.exists():
        z = np.load(cache)
        return z["gz"], z["gc"]
    import laspy  # noqa: PLC0415

    g = lidar()["fine"]
    gs = np.zeros(g.n * g.n)
    gc = np.zeros(g.n * g.n, np.int32)
    for f in sorted((RAW / "lidar2024").glob("USGS_LPC_*.laz")):
        if " " in f.name:
            continue
        with laspy.open(f) as rd:
            for pts in rd.chunk_iterator(4_000_000):
                cls = np.asarray(pts.classification)
                k = cls == 2
                e, n, z = np.asarray(pts.x)[k] - CX, np.asarray(pts.y)[k] - CY, np.asarray(pts.z)[k]
                r = np.floor((g.n0 - n) / g.res).astype(np.int64)
                c = np.floor((e - g.e0) / g.res).astype(np.int64)
                ok = (r >= 0) & (r < g.n) & (c >= 0) & (c < g.n)
                cell = r[ok] * g.n + c[ok]
                np.add.at(gs, cell, z[ok])
                np.add.at(gc, cell, 1)
        print(f"  ground returns: {f.name}")
    gz = np.where(gc > 0, gs / np.maximum(gc, 1), np.nan).reshape(g.n, g.n).astype(np.float32)
    gc = gc.reshape(g.n, g.n)
    np.savez_compressed(cache, gz=gz, gc=gc)
    return gz, gc


def ground_check(L, gmin, model_dir: Path):
    g = L["fine"]
    gz, gcnt = ground_points()
    z = np.load(model_dir / "ground.npz")
    names = list(z["names"])
    surf = {}
    for k, nm in enumerate(names):
        if nm in ("terrain", "roadway", "sidewalk"):
            t, _ = raster_top(z[f"pos{k}"].astype(np.float64), z[f"idx{k}"].astype(np.int64), g)
            surf[nm] = t
    top = np.fmax(np.fmax(surf["terrain"], surf.get("roadway", surf["terrain"])), surf.get("sidewalk", surf["terrain"]))
    lid = gz - gmin
    ce, cn = g.centers()
    inbox = (np.abs(cn)[:, None] < SIZE / 2 - 1) & (np.abs(ce)[None, :] < SIZE / 2 - 1)
    ok = np.isfinite(top) & np.isfinite(lid) & (gcnt >= 2) & inbox
    out = {"all": stats((top - lid)[ok])}
    for nm in ("roadway", "sidewalk"):
        if nm in surf:
            m = ok & np.isfinite(surf[nm]) & (surf[nm] >= top - 1e-6)
            out[nm] = stats((top - lid)[m])
    m = ok & ~np.isfinite(surf.get("roadway", np.full_like(top, np.nan))) & ~np.isfinite(surf.get("sidewalk", np.full_like(top, np.nan)))
    out["other (terrain only)"] = stats((top - lid)[m])
    # the lidar DTM itself (1 m, interpolated, blurred) against its own returns
    dtm_f = ndimage.zoom(L["dtm"], L["coarse"].res / g.res, order=1)[: g.n, : g.n]
    out["lidar_dtm_vs_returns"] = stats((dtm_f - gz)[ok])
    return out


def benchmarks(L, gmin):
    """NAVD88 check: the lidar ground at the NGS first-order benchmarks in reach of the four lidar tiles."""
    import laspy  # noqa: PLC0415
    from pyproj import Transformer  # noqa: PLC0415

    tr = Transformer.from_crs(4269, config.CRS, always_xy=True)
    rows = []
    for pid in NGS_PIDS:
        p = REF / f"ngs_{pid}.txt"
        if not p.exists():
            continue
        t = p.read_text()
        h = float(re.search(r"NAVD 88 ORTHO HEIGHT -\s+([\d.]+)", t).group(1))
        pos = re.search(r"POSITION-\s+(\d+) (\d+) ([\d.]+)\s+\(N\) (\d+) (\d+) ([\d.]+)\s+\(W\)\s+(\S+)", t)
        lat = int(pos.group(1)) + int(pos.group(2)) / 60 + float(pos.group(3)) / 3600
        lon = -(int(pos.group(4)) + int(pos.group(5)) / 60 + float(pos.group(6)) / 3600)
        x, y = tr.transform(lon, lat)
        rows.append({"pid": pid, "navd88_m": h, "lat": lat, "lon": lon, "e_utm": round(x, 1), "n_utm": round(y, 1),
                     "how_positioned": pos.group(7), "setting": re.search(r"_SETTING: (.*)", t).group(1).strip(),
                     "description": " ".join(re.findall(r"^ " + pid + r"'(.*)$", t, re.M)[:8])})
    # lidar ground returns within 25 m of each mark (the marks are positioned by hand-held GPS, +-3..10 m)
    near = {r["pid"]: [] for r in rows}
    for f in sorted((RAW / "lidar2024").glob("USGS_LPC_*.laz")):
        if " " in f.name:
            continue
        with laspy.open(f) as rd:
            hd = rd.header
            if not any(hd.mins[0] - 30 < r["e_utm"] < hd.maxs[0] + 30 and hd.mins[1] - 30 < r["n_utm"] < hd.maxs[1] + 30 for r in rows):
                continue
            for pts in rd.chunk_iterator(4_000_000):
                x, y = np.asarray(pts.x), np.asarray(pts.y)
                for r in rows:
                    k = (np.abs(x - r["e_utm"]) < 25) & (np.abs(y - r["n_utm"]) < 25) & (np.asarray(pts.classification) == 2)
                    if k.any():
                        near[r["pid"]].append(np.c_[x[k], y[k], np.asarray(pts.z)[k]])
    for r in rows:
        a = np.concatenate(near[r["pid"]]) if near[r["pid"]] else np.zeros((0, 3))
        r["lidar_ground_returns_within_25m"] = int(len(a))
        if len(a):
            d = np.hypot(a[:, 0] - r["e_utm"], a[:, 1] - r["n_utm"])
            for rad in (5, 10, 25):
                s = a[d <= rad, 2]
                if s.size:
                    r[f"lidar_ground_median_within_{rad}m"] = round(float(np.median(s)), 3)
                    r[f"lidar_ground_p10_p90_within_{rad}m"] = [round(float(np.percentile(s, 10)), 2), round(float(np.percentile(s, 90)), 2)]
            np.save(WORK / f"accuracy_bm_{r['pid']}.npy", a)
    return rows


# ---------------------------------------------------------------- main
def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--fetch", action="store_true", help="fetch the reference data first")
    ap.add_argument("--model", type=Path, default=WORK, help="directory with buildings.npz/json and ground.npz")
    ap.add_argument("--label", default=None, help="write accuracy_<label>.json instead of accuracy.json")
    ap.add_argument("--skip", default="", help="comma list of sections to skip: ground,benchmarks,ortho")
    a = ap.parse_args()
    skip = set(filter(None, a.skip.split(",")))
    if a.fetch:
        fetch_refs()
    t0 = time.time()
    L = lidar()
    g = L["fine"]
    gmin = ground_min()
    pos, idx, fid, feats = load_model(a.model)
    top, fgrid = raster_top(pos, idx, g, fid)
    print(f"model rasterised: {np.isfinite(top).sum() * 0.25:,.0f} m² of roof; {time.time() - t0:.0f} s")
    fps = footprints_by_id()
    geoms = [fps[f["id"]]["geom"] if f["id"] in fps else None for f in feats]
    lab = features.rasterize([(gm, j + 1) for j, gm in enumerate(geoms) if gm is not None], out_shape=(g.n, g.n),
                             transform=g.transform(), dtype="int32")
    same = (ndimage.minimum_filter(lab, 2 * EDGE_IN + 1) == lab) & (ndimage.maximum_filter(lab, 2 * EDGE_IN + 1) == lab)
    interior = same & (lab > 0)
    out = {"model": str(a.model), "built": time.strftime("%Y-%m-%d %H:%M"), "lidar": L["meta"].get("source"),
           "lidar_files": L["meta"].get("files"), "ground_min_m": gmin,
           "vector_shift_m": json.loads((WORK / "frame.json").read_text()).get("vector_shift_m"),
           "buildings": len(feats)}
    out["roofs"], per_roof = roofs(top, fgrid, lab, interior, L, gmin, feats)
    print(f"roofs: {out['roofs']['overall']}; {time.time() - t0:.0f} s")
    out["tall"] = tall(top, fgrid, L, gmin, feats, fps)
    print(f"tall: {len(out['tall']['buildings'])}; {time.time() - t0:.0f} s")
    out["footprints"], per_fp = footprint_checks(lab, L, gmin, feats, fps)
    overture_check(out["footprints"]["gaps"], geoms)
    print(f"footprints: {out['footprints']['summary']}; {len(out['footprints']['gaps'])} gaps, "
          f"{len(out['footprints']['strays'])} strays; {time.time() - t0:.0f} s")
    if "ortho" not in skip:
        out["ortho"] = ortho_checks(lab, L, gmin)
        print(f"ortho: {out['ortho']}; {time.time() - t0:.0f} s")
    if "ground" not in skip:
        out["ground"] = ground_check(L, gmin, a.model if (a.model / "ground.npz").exists() else WORK)
        print(f"ground: {out['ground']}; {time.time() - t0:.0f} s")
    if "benchmarks" not in skip:
        out["benchmarks"] = benchmarks(L, gmin)
        print(f"benchmarks: {out['benchmarks']}; {time.time() - t0:.0f} s")
    fpi = {p["i"]: p for p in per_fp}
    out["per_building"] = [{**r, **{k: fpi[r["i"]][k] for k in ("iou", "iou_best", "shift_e_m", "shift_n_m", "raised_share")
                                     if r["i"] in fpi}} for r in per_roof]
    name = f"accuracy_{a.label}.json" if a.label else "accuracy.json"
    save_json(WORK / name, out)
    print(f"wrote {WORK / name}; {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
