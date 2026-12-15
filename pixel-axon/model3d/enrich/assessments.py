"""OPA assessment history per building: total market value per tax year, summed over the building's parcels.

    .venv/bin/python model3d/enrich/assessments.py            # reads/writes data/center-city/model3d/enrich/

Input: <work>/enrich/_index.geojson (model3d/enrich_index.py). Output: <work>/enrich/assessments.json, keyed by
building index, in the shared enrichment shape (key, title, source, fields, buildings, missing, coverage).

Parcels per building = the OPA numbers already matched to the footprint (`opa`, from buildings.py) UNION every
current OPA parcel whose point (opa_properties_public.the_geom) lies inside the footprint. The second set catches
condo unit parcels the first missed. Assessment rows come from the City's Carto table `assessments`, batched with
IN lists. Only parcel_number, point and market values are read: no owner or mailing fields, ever.

A tax year is kept for a building when (a) the year is populated citywide (2013/2014 hold a few dozen rows in the
whole table) and (b) at least PARCEL_SHARE of the building's parcels have a value that year AND those parcels carry
at least VALUE_SHARE of the building's latest-year value. That drops years before a condo conversion, when the
present unit parcels did not exist yet (their retired parent parcel is not in today's OPA file), and years before
condo units were renumbered. A market value of 0 is OPA's mark for "not valued yet" and counts as no value.
"""

from __future__ import annotations

import datetime as dt
import json
import os
import sys
import time
from collections import defaultdict
from pathlib import Path

import requests
import shapely
from shapely.geometry import shape
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[2]  # pixel-axon/
SITE = os.environ.get("SITE", "center-city")
ENRICH = ROOT / "data" / SITE / "model3d" / "enrich"
INDEX = ENRICH / "_index.geojson"
OUT = ENRICH / "assessments.json"

CARTO = "https://phl.carto.com/api/v2/sql"
UA = {"User-Agent": "clm-enrich/1.0"}
BATCH = 800  # parcel numbers per IN list
PARCEL_SHARE = 0.8  # a year needs this share of the building's parcels ...
VALUE_SHARE = 0.9  # ... carrying this share of its latest-year value
YEAR_MIN_ROWS = 0.5  # a year is "populated" when it has >= this share of the fullest year's rows citywide


def sql(q: str, tries: int = 6) -> list[dict]:
    """One Carto SQL query (POST, so long IN lists fit), with retries and exponential backoff."""
    for k in range(tries):
        try:
            r = requests.post(CARTO, data={"q": q}, headers=UA, timeout=300)
            if r.status_code == 200:
                return r.json()["rows"]
            err = f"HTTP {r.status_code}: {r.text[:200]}"
            if r.status_code in (400, 403, 404):
                raise RuntimeError(err)  # a bad query will not get better
        except (requests.RequestException, ValueError) as e:
            err = repr(e)
        wait = 2 ** k
        print(f"  carto retry {k + 1}/{tries} in {wait}s ({err})", file=sys.stderr)
        time.sleep(wait)
    raise RuntimeError(f"Carto query failed after {tries} tries: {q[:200]}")


def pct(a: float, b: float) -> float | None:
    return round((b - a) / a * 100, 1) if a and a > 0 else None


def main() -> None:
    t0 = time.time()
    feats = json.loads(INDEX.read_text())["features"]
    n_b = len(feats)
    geoms = [shape(f["geometry"]) for f in feats]
    idx = [f["properties"]["index"] for f in feats]
    assert sorted(idx) == list(range(n_b)), "index must run 0..n-1"

    # 1. current OPA points inside the model's footprints (one bbox query, point-in-polygon locally)
    x0, y0, x1, y1 = shapely.total_bounds(geoms)
    pad = 0.0005
    rows = sql("SELECT parcel_number, ST_X(the_geom) AS lon, ST_Y(the_geom) AS lat FROM opa_properties_public "
               f"WHERE the_geom && ST_MakeEnvelope({x0 - pad}, {y0 - pad}, {x1 + pad}, {y1 + pad}, 4326)")
    pts = [(str(r["parcel_number"]), shapely.Point(r["lon"], r["lat"])) for r in rows if r["lon"] is not None]
    print(f"OPA points in bbox: {len(pts)}")
    tree = STRtree(geoms)
    p_idx, g_idx = tree.query([p for _, p in pts], predicate="within")
    inside = defaultdict(set)
    for pi, gi in zip(p_idx, g_idx):
        inside[idx[gi]].add(pts[pi][0])

    parcels: dict[int, set[str]] = {}
    from_list = from_point = 0
    for f in feats:
        i = f["properties"]["index"]
        listed = {str(p) for p in (f["properties"].get("opa") or [])}
        parcels[i] = listed | inside[i]
        from_list += len(listed)
        from_point += len(inside[i] - listed)
    print(f"parcels: {from_list} listed + {from_point} more by point-in-footprint")

    owners = defaultdict(set)  # parcel -> buildings it is counted on
    for i, ps in parcels.items():
        for p in ps:
            owners[p].add(i)
    allp = sorted(owners)

    # 2. which tax years are populated citywide
    yc = {r["year"]: r["n"] for r in sql("SELECT year, count(*) AS n FROM assessments GROUP BY year")}
    top = max(yc.values())
    years = sorted(y for y, n in yc.items() if n >= YEAR_MIN_ROWS * top)
    print(f"years populated citywide: {years[0]}..{years[-1]} (skipped {sorted(set(yc) - set(years))})")

    # 3. assessment rows for every parcel, batched
    hist: dict[str, dict[str, float]] = defaultdict(dict)
    for k in range(0, len(allp), BATCH):
        chunk = allp[k:k + BATCH]
        inl = ",".join("'" + p.replace("'", "") + "'" for p in chunk)
        for r in sql("SELECT parcel_number, year, market_value, objectid FROM assessments "
                     f"WHERE parcel_number IN ({inl}) ORDER BY objectid"):
            v = r["market_value"]
            if r["year"] in years and v is not None and float(v) > 0:  # OPA's 0 = not valued yet, not a value
                hist[str(r["parcel_number"])][r["year"]] = float(v)  # last objectid wins
        print(f"  assessments: {min(k + BATCH, len(allp))}/{len(allp)} parcels")
    print(f"parcels with history: {len(hist)} of {len(allp)}")

    # 4. per building
    latest_all = years[-1]
    y5 = str(int(latest_all) - 5)
    buildings, missing = {}, {}
    for i in range(n_b):
        ps = sorted(p for p in parcels[i] if p in hist)
        if not parcels[i]:
            missing[str(i)] = "no OPA parcel matched to the footprint (by list or by point inside it)"
            continue
        if not ps:
            missing[str(i)] = f"{len(parcels[i])} OPA parcel(s) matched but none has a non-zero assessed value"
            continue
        # latest value per parcel, to weigh how much of the building a year's parcels cover
        last_v = {p: hist[p][max(hist[p])] for p in ps}
        tot_last = sum(last_v.values())
        series, counts = {}, {}
        for y in years:
            have = [p for p in ps if y in hist[p]]
            if len(have) < PARCEL_SHARE * len(ps):
                continue
            if tot_last > 0 and sum(last_v[p] for p in have) < VALUE_SHARE * tot_last:
                continue
            series[y] = int(round(sum(hist[p][y] for p in have)))
            counts[y] = len(have)
        if not series:
            missing[str(i)] = f"{len(ps)} parcel(s) with history but no tax year where most of them have a value"
            continue
        ys = sorted(series)
        b = {"market_value_by_year": series, "first_year": int(ys[0]), "latest_year": int(ys[-1]),
             "market_value_latest": series[ys[-1]], "n_parcels": len(ps)}
        if len(set(counts.values())) > 1:
            b["parcels_by_year"] = counts
        c = pct(series[ys[0]], series[ys[-1]])
        if c is not None and ys[0] != ys[-1]:
            b["change_pct_total"] = c
        if y5 in series and ys[-1] == latest_all:
            c5 = pct(series[y5], series[latest_all])
            if c5 is not None:
                b["change_pct_5y"] = c5
        shared = sum(1 for p in ps if len(owners[p]) > 1)
        if shared:
            b["parcels_shared"] = shared
        nohist = len(parcels[i]) - len(ps)
        if nohist:
            b["parcels_without_history"] = nohist
        buildings[str(i)] = b

    fields = {
        "market_value_by_year": {
            "label": "Assessed market value by tax year", "unit": "USD",
            "note": "Sum of OPA market_value over the building's parcels, per tax year. A year is listed only when "
                    f"at least {int(PARCEL_SHARE * 100)}% of the parcels have a value and they carry at least "
                    f"{int(VALUE_SHARE * 100)}% of the latest-year value. Tax year {latest_all} values were "
                    f"certified in {int(latest_all) - 1}. A market value of 0 (OPA's mark for a parcel not valued yet, "
                    "e.g. under construction) counts as no value, so a year can be absent mid-series."},
        "first_year": {"label": "First tax year in the series"},
        "latest_year": {"label": "Latest tax year in the series"},
        "market_value_latest": {"label": "Assessed market value, latest tax year", "unit": "USD"},
        "n_parcels": {
            "label": "OPA parcels summed",
            "note": "Parcels matched to the footprint (by parcel link or OPA point inside it) that have assessment "
                    "history. Condo towers count every unit parcel."},
        "parcels_by_year": {
            "label": "Parcels with a value, by tax year",
            "note": "Only given when the count changes across the series (new or merged parcels)."},
        "change_pct_total": {
            "label": "Change in market value, first to latest tax year", "unit": "%",
            "note": "Derived: (latest - first) / first x 100, over this building's own first_year..latest_year. "
                    "Large swings are usually new construction or a parcel re-cut, not a market move."},
        "change_pct_5y": {
            "label": f"Change in market value over the last 5 tax years ({y5}-{latest_all})", "unit": "%",
            "note": f"Derived: ({latest_all} - {y5}) / {y5} x 100. Left out when either year is not in the series."},
        "parcels_shared": {
            "label": "Parcels also counted on another building",
            "note": "A parcel that spans several footprints is summed in full on each of them; its value is not split."},
        "parcels_without_history": {
            "label": "Matched parcels with no assessed value",
            "note": "Parcels with no assessment rows, or only zero values, in the series; not summed."},
    }
    coverage = {k: sum(1 for b in buildings.values() if k in b) for k in fields}
    out = {
        "key": "assessments",
        "title": "Assessment history (OPA)",
        "source": {
            "name": "City of Philadelphia, Office of Property Assessment: assessment history "
                    "(Carto tables assessments and opa_properties_public)",
            "url": "https://opendataphilly.org/datasets/philadelphia-properties-and-assessment-history/",
            "licence": "City of Philadelphia open data (OpenDataPhilly; public use, provided as is)",
            "vintage": f"Tax years {years[0]}-{latest_all}",
            "fetched": dt.date.today().isoformat(),
        },
        "fields": fields,
        "buildings": buildings,
        "missing": missing,
        "coverage": coverage,
    }
    assert len(buildings) + len(missing) == n_b
    OUT.write_text(json.dumps(out, separators=(",", ":")))
    print(f"wrote {OUT}: {len(buildings)} buildings, {len(missing)} missing; coverage {coverage}")
    print(f"run time {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
