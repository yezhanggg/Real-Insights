"""Real estate transfers (Department of Records) per building: how often it sold, when, and for how much.

    .venv/bin/python model3d/enrich/sales.py            # reads/writes data/center-city/model3d/enrich/

Input: <work>/enrich/_index.geojson (model3d/enrich_index.py). Output: <work>/enrich/sales.json, keyed by building
index, in the shared enrichment shape (key, title, source, fields, buildings, missing, coverage).

Source: the City's Carto table `rtt_summary` (realty transfer tax records from the Department of Records). Only
dates, prices, document ids/types, parcel and address keys and the record's point are read: grantor and grantee
columns are never selected, so no person's name can reach the output.

Matching deeds to buildings
  Parcels per building = the OPA numbers matched to the footprint (`opa`, from buildings.py) UNION every current
  OPA parcel whose point (opa_properties_public.the_geom) lies inside the footprint (catches condo unit parcels).
  In Center City most deed rows carry no opa_account_num (condo units especially), so deed rows are gathered two
  ways and unioned by objectid: (a) opa_account_num IN the building parcels, batched; (b) every deed row whose
  point falls in the model's bounding box. Each row then goes to:
    1. the building(s) whose parcel list holds its opa_account_num; else
    2. the building whose footprint contains its point (the records are geocoded to the same address points as
       OPA); else
    3. the building(s) holding an OPA parcel whose point lies within NEAR_M metres of it.
  A parcel listed on several footprints (a complex on one lot) puts its deeds on each of them (`shared_with`).

Cleaning
  Ownership transfers only: document_type containing DEED (DEED, DEED SHERIFF, SHERIFF'S DEED, DEED MISCELLANEOUS
  [TAXABLE], DEED LAND BANK, ...) plus CERTIFICATE OF STOCK TRANSFER (a taxable sale of the company that owns the
  real estate: how most Center City office towers change hands, e.g. 1735 Market St in 2019). Mortgages,
  satisfactions, assignments and condo declarations are not read. One sale per document_id (a multi-parcel deed
  has one row per parcel), and one per (price, address) within FOLD_DAYS to fold re-recorded deeds.
  Price = total_consideration (cash + other), falling back to cash_consideration. Transfers under MIN_PRICE (or with no consideration) are nominal and dropped; their count is
  kept per building. Miscellaneous deeds (DEED MISCELLANEOUS, MISCELLANEOUS DEED and their TAXABLE variants) count
  as sales only when they cover at most MISC_MAX_PARCELS parcels: singly they are mostly co-op share and odd-form
  sales, but the few that bundle many parcels are easements and partial interests at token prices (e.g. a 14-parcel
  $41,600 concourse deed under the Penn Center towers). Date = display_date, or recording_date when display_date
  is not a plausible date.

Whole vs condo
  A building is "condo" when its parcels hold at least CONDO_MIN_CODED condo-coded unit parcels (OPA building code
  says CONDO) or at least CONDO_MIN_UNITS parcels with a unit number; else "whole". Whole buildings list their last
  3 sales. Condo buildings report unit sales: deeds covering at most UNIT_MAX_PARCELS parcels (a unit, or a unit
  plus its parking or storage unit); bulk deeds are counted as sales but kept out of the medians.
"""

from __future__ import annotations

import datetime as dt
import json
import os
import statistics
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

import requests
import shapely
from pyproj import Transformer
from shapely.geometry import shape
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[2]  # pixel-axon/
SITE = os.environ.get("SITE", "center-city")
ENRICH = ROOT / "data" / SITE / "model3d" / "enrich"
INDEX = ENRICH / "_index.geojson"
OUT = ENRICH / "sales.json"

CARTO = "https://phl.carto.com/api/v2/sql"
UA = {"User-Agent": "clm-enrich/1.0"}
BATCH = 300  # parcel numbers per IN list
PAGE = 10000  # rows per keyset page of the bounding-box query
PAD = 0.0005  # degrees around footprints and parcel points for the bbox queries (~45 m)
NEAR_M = 1.0  # rule 3: a deed point this close to a building's OPA point belongs to that building
MIN_PRICE = 1000  # USD; below this a transfer is nominal
CONDO_MIN_CODED = 3
CONDO_MIN_UNITS = 10
UNIT_MAX_PARCELS = 2
MISC_MAX_PARCELS = 4
FOLD_DAYS = 31  # same price + same address within this many days = one sale filed twice
MIN_MEDIAN = 3  # unit sales needed in a window to report its median
DEED_FILTER = "(document_type LIKE '%DEED%' OR document_type = 'CERTIFICATE OF STOCK TRANSFER')"
COLS = ("objectid, document_id, document_type, display_date, recording_date, total_consideration, "
        "cash_consideration, opa_account_num, street_address, unit_num, property_count, "
        "ST_X(the_geom) AS lon, ST_Y(the_geom) AS lat")  # never grantors / grantees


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


def inlist(ps) -> str:
    return ",".join("'" + str(p).replace("'", "") + "'" for p in ps)


def env(b) -> str:
    return f"ST_MakeEnvelope({b[0] - PAD}, {b[1] - PAD}, {b[2] + PAD}, {b[3] + PAD}, 4326)"


def years_back(d: dt.date, n: int) -> dt.date:
    try:
        return d.replace(year=d.year - n)
    except ValueError:  # 29 Feb
        return d.replace(year=d.year - n, day=28)


def sale_date(r: dict, today: dt.date) -> dt.date | None:
    for k in ("display_date", "recording_date"):
        v = r.get(k)
        if v:
            try:
                d = dt.date.fromisoformat(v[:10])
            except ValueError:  # e.g. year "206"
                continue
            if dt.date(1970, 1, 2) <= d <= today:  # 1969-12-31 is an epoch-zero placeholder
                return d
    return None


def price_of(r: dict) -> float | None:
    v = r.get("total_consideration")
    if v is None:
        v = r.get("cash_consideration")
    return float(v) if v is not None else None


def is_condo_code(r: dict) -> bool:
    return any("CONDO" in (r.get(k) or "").upper() for k in ("bcd", "bcdn"))


def month(d: dt.date) -> str:
    return d.strftime("%b %Y")


def main() -> None:
    t0 = time.time()
    today = dt.date.today()
    feats = json.loads(INDEX.read_text())["features"]
    n_b = len(feats)
    geoms = [shape(f["geometry"]) for f in feats]
    idx = [f["properties"]["index"] for f in feats]
    assert idx == list(range(n_b)), "index must run 0..n-1 in file order"
    tree = STRtree(geoms)
    box = shapely.total_bounds(geoms)

    # 1. OPA parcels: points in the bbox, plus every listed parcel wherever its point is
    ocols = ("parcel_number, unit, building_code_description AS bcd, building_code_description_new AS bcdn, "
             "ST_X(the_geom) AS lon, ST_Y(the_geom) AS lat")
    opa = {str(r["parcel_number"]): r for r in
           sql(f"SELECT {ocols} FROM opa_properties_public WHERE the_geom && {env(box)}")}
    listed = sorted({str(p) for f in feats for p in (f["properties"].get("opa") or [])} - set(opa))
    for k in range(0, len(listed), BATCH):
        for r in sql(f"SELECT {ocols} FROM opa_properties_public "
                     f"WHERE parcel_number IN ({inlist(listed[k:k + BATCH])})"):
            opa[str(r["parcel_number"])] = r
    print(f"OPA parcels read: {len(opa)}")
    opa_ids = [p for p, r in opa.items() if r["lon"] is not None]
    p_idx, g_idx = tree.query([shapely.Point(opa[p]["lon"], opa[p]["lat"]) for p in opa_ids], predicate="within")
    inside = defaultdict(set)
    for pi, gi in zip(p_idx, g_idx):
        inside[idx[gi]].add(opa_ids[pi])
    parcels = {i: {str(p) for p in (feats[i]["properties"].get("opa") or [])} | inside[i] for i in range(n_b)}
    owners: dict[str, set[int]] = defaultdict(set)
    for i, ps in parcels.items():
        for p in ps:
            owners[p].add(i)
    allp = sorted(owners)
    print(f"parcels on buildings: {len(allp)} ({sum(bool(v) for v in parcels.values())} buildings have some)")

    # 2. deed rows: by OPA number (batched) and by point in the bbox (footprints + the buildings' parcel points)
    rows: dict[int, dict] = {}
    for k in range(0, len(allp), BATCH):
        for r in sql(f"SELECT {COLS} FROM rtt_summary WHERE {DEED_FILTER} "
                     f"AND opa_account_num IN ({inlist(allp[k:k + BATCH])})"):
            rows[r["objectid"]] = r
    n_by_opa = len(rows)
    own_pts = [shapely.Point(opa[p]["lon"], opa[p]["lat"]) for p in allp if p in opa and opa[p]["lon"] is not None]
    big = shapely.total_bounds(geoms + own_pts)
    last = -1
    while True:
        page = sql(f"SELECT {COLS} FROM rtt_summary WHERE {DEED_FILTER} AND the_geom && {env(big)} "
                   f"AND objectid > {last} ORDER BY objectid LIMIT {PAGE}")
        for r in page:
            rows[r["objectid"]] = r
        if len(page) < PAGE:
            break
        last = page[-1]["objectid"]
    print(f"deed rows: {n_by_opa} by OPA number, {len(rows)} after adding the bbox query")

    # 3. rows -> buildings
    to_m = Transformer.from_crs(4326, 2272, always_xy=True)  # PA South, US feet
    ft = NEAR_M / 0.3048006
    own_ids = [p for p in allp if p in opa and opa[p]["lon"] is not None]
    ox, oy = to_m.transform([opa[p]["lon"] for p in own_ids], [opa[p]["lat"] for p in own_ids])
    otree = STRtree([shapely.Point(x, y) for x, y in zip(ox, oy)])
    rl = list(rows.values())
    has_pt = [r for r in rl if r["lon"] is not None]
    in_fp = defaultdict(set)
    a, b = tree.query([shapely.Point(r["lon"], r["lat"]) for r in has_pt], predicate="within")
    for ri, gi in zip(a, b):
        in_fp[has_pt[ri]["objectid"]].add(idx[gi])
    rx, ry = to_m.transform([r["lon"] for r in has_pt], [r["lat"] for r in has_pt])
    near = defaultdict(set)
    for r, x, y in zip(has_pt, rx, ry):
        for j in otree.query(shapely.Point(x, y).buffer(ft)):
            near[r["objectid"]] |= owners[own_ids[j]]
    per_b: dict[int, list[dict]] = defaultdict(list)
    how = Counter()
    for r in rl:
        o = str(r["opa_account_num"]) if r["opa_account_num"] else None
        if o and o in owners:
            bs, h = owners[o], "opa"
        elif in_fp.get(r["objectid"]):
            bs, h = in_fp[r["objectid"]], "point in footprint"
        elif near.get(r["objectid"]):
            bs, h = near[r["objectid"]], "point at a building's OPA point"
        else:
            how["unmatched (outside the model)"] += 1
            continue
        how[h] += 1
        for i in bs:
            per_b[i].append(r)
    print("rows matched by: " + ", ".join(f"{k} {v}" for k, v in how.most_common()))

    # 4. per building
    t5, t10 = years_back(today, 5), years_back(today, 10)
    buildings, missing = {}, {}
    dmin, dmax = None, None
    nominal_total, misc_total, refiled_total, kinds = 0, 0, 0, Counter()
    sale_sets: dict[int, frozenset] = {}
    for i in range(n_b):
        rs = per_b.get(i, [])
        if not rs:
            missing[str(i)] = ("no OPA parcel on the footprint and no deed geocoded inside it" if not parcels[i] else
                               f"no deed matched to its {len(parcels[i])} OPA parcel(s) (records thin before 2000)")
            continue
        docs: dict = {}
        for r in rs:
            key = r["document_id"] or f"o{r['objectid']}"
            d = docs.setdefault(key, {"rows": [], "pc": 0, "type": (r["document_type"] or "").upper()})
            d["rows"].append(r)
            d["pc"] = max(d["pc"], int(r["property_count"] or 1))
        cands, nominal, misc, undated = [], 0, 0, 0
        for key, d in docs.items():
            r0 = d["rows"][0]
            date = min((x for x in (sale_date(r, today) for r in d["rows"]) if x), default=None)
            price = max((x for x in (price_of(r) for r in d["rows"]) if x is not None), default=None)
            if price is None or price < MIN_PRICE:
                nominal += 1
                continue
            if date is None:
                undated += 1
                continue
            if "MISC" in d["type"] and d["pc"] > MISC_MAX_PARCELS:
                misc += 1
                continue
            unit = any(r["unit_num"] for r in d["rows"]) or any(
                (opa.get(str(r["opa_account_num"])) or {}).get("unit") for r in d["rows"] if r["opa_account_num"])
            addr = " ".join((r0["street_address"] or "").upper().split())
            cands.append({"key": key, "date": date, "price": price, "pc": d["pc"], "unit": unit, "addr": addr})
        sales, seen = [], defaultdict(list)
        for c in sorted(cands, key=lambda c: (c["date"], str(c["key"]))):
            prev = seen[(c["price"], c["addr"])]
            if any((c["date"] - x).days <= FOLD_DAYS for x in prev):
                refiled_total += 1  # the same sale filed again
                continue
            prev.append(c["date"])
            sales.append(c)
        nominal_total += nominal
        misc_total += misc
        if not sales:
            got = [f"{nominal} nominal (under ${MIN_PRICE:,})" if nominal else "",
                   f"{misc} easement-type bundle(s)" if misc else "", f"{undated} undated" if undated else ""]
            missing[str(i)] = "no sale recorded, only transfers that are not sales: " + ", ".join(g for g in got if g)
            continue
        sales.sort(key=lambda s: (s["date"], s["price"]))
        sale_sets[i] = frozenset(s["key"] for s in sales)
        dmin = min(dmin or sales[0]["date"], sales[0]["date"])
        dmax = max(dmax or sales[-1]["date"], sales[-1]["date"])
        prs = [opa[p] for p in parcels[i] if p in opa]
        coded = sum(1 for r in prs if is_condo_code(r))
        units = sum(1 for r in prs if r.get("unit"))
        kind = "condo" if coded >= CONDO_MIN_CODED or units >= CONDO_MIN_UNITS else "whole"
        kinds[kind] += 1
        latest = sales[-1]
        b = {"kind": kind, "n_parcels": len(parcels[i]),
             "sales_count": len(sales),
             "sales_count_10y": sum(1 for s in sales if s["date"] > t10),
             "first_sale_date": sales[0]["date"].isoformat(),
             "latest_sale_date": latest["date"].isoformat(),
             "latest_sale_price": int(round(latest["price"]))}
        if latest["pc"] > 1:
            b["latest_sale_parcels"] = latest["pc"]
        if kind == "whole":
            b["last_sales"] = [{"date": s["date"].isoformat(), "price": int(round(s["price"])),
                                **({"parcels": s["pc"]} if s["pc"] > 1 else {})} for s in reversed(sales[-3:])]
        else:
            us = [s for s in sales if s["unit"] and s["pc"] <= UNIT_MAX_PARCELS]
            w1 = [s["price"] for s in us if s["date"] > t5]
            w0 = [s["price"] for s in us if t10 < s["date"] <= t5]
            b["unit_sales_5y"] = len(w1)
            b["unit_sales_prev_5y"] = len(w0)
            if len(w1) >= MIN_MEDIAN:
                b["unit_median_price_5y"] = int(round(statistics.median(w1)))
            if len(w0) >= MIN_MEDIAN:
                b["unit_median_price_prev_5y"] = int(round(statistics.median(w0)))
            if us:
                b["latest_unit_sale_date"] = us[-1]["date"].isoformat()
            bulk = sum(1 for s in sales if s["pc"] > UNIT_MAX_PARCELS)
            if bulk:
                b["bulk_sales"] = bulk
        if nominal:
            b["nominal_dropped"] = nominal
        buildings[str(i)] = b

    # deeds that sit on several buildings (one lot under several footprints, or one deed for adjacent lots)
    doc_b = defaultdict(set)
    for i, ks in sale_sets.items():
        for k in ks:
            doc_b[k].add(i)
    for i, ks in sale_sets.items():
        others = set().union(*(doc_b[k] for k in ks)) - {i}
        if others:
            buildings[str(i)]["shared_with"] = len(others)

    p5 = f"{month(t5)} to {month(today)}"
    p0 = f"{month(t10)} to {month(t5)}"
    fields = {
        "kind": {"label": "Treated as condo (sold unit by unit) or whole building",
                 "note": f"condo when its parcels include at least {CONDO_MIN_CODED} condo-coded unit parcels (OPA "
                         f"building code) or at least {CONDO_MIN_UNITS} parcels with a unit number; else whole."},
        "n_parcels": {"label": "OPA parcels on the footprint",
                      "note": "Parcels matched to the footprint by parcel link or by OPA point inside it."},
        "sales_count": {"label": "Sales recorded, all years",
                        "note": f"Distinct deeds (and certificates of stock transfer, i.e. sales of the owning "
                                f"company) of ${MIN_PRICE:,} or more matched to the building, any year in the records "
                                "(dense from 1999/2000, sparse before). Condo buildings count unit sales. "
                                f"Miscellaneous deeds bundling more than {MISC_MAX_PARCELS} parcels (easements, "
                                f"partial interests; {misc_total} summed over buildings) are not counted as sales, and a deed re-filed at the "
                                f"same price and address within {FOLD_DAYS} days counts once."},
        "sales_count_10y": {"label": f"Sales recorded, last 10 years ({month(t10)} to {month(today)})"},
        "first_sale_date": {"label": "Earliest sale in the records"},
        "latest_sale_date": {"label": "Latest sale date"},
        "latest_sale_price": {"label": "Latest sale price", "unit": "USD",
                              "note": "Total consideration on the deed. A deed can cover several parcels."},
        "latest_sale_parcels": {"label": "Parcels on the latest sale's deed",
                                "note": "Given only when more than one: the latest price is for all of them "
                                        "(a portfolio, a lot with several buildings, or a bulk sale of condo units)."},
        "last_sales": {"label": "Last 3 sales (newest first)", "unit": "USD",
                       "note": "Whole buildings only. {date, price}; 'parcels' is added when the deed covered more "
                               "than one parcel, so the price is for the lot, possibly including other buildings."},
        "unit_sales_5y": {"label": f"Unit sales, last 5 years ({p5})",
                          "note": f"Condo buildings only. Deeds covering at most {UNIT_MAX_PARCELS} parcels "
                                  "(a unit, or a unit with its parking or storage unit)."},
        "unit_sales_prev_5y": {"label": f"Unit sales, the 5 years before ({p0})"},
        "unit_median_price_5y": {"label": f"Median unit sale price, {p5}", "unit": "USD",
                                 "note": f"Derived: median of the unit sale prices in the window; given only with "
                                         f"{MIN_MEDIAN}+ sales. Not adjusted for unit size or inflation."},
        "unit_median_price_prev_5y": {"label": f"Median unit sale price, {p0}", "unit": "USD",
                                      "note": f"Derived, as above; given only with {MIN_MEDIAN}+ sales."},
        "latest_unit_sale_date": {"label": "Latest unit sale date"},
        "bulk_sales": {"label": "Bulk sales (several units on one deed)",
                       "note": f"Condo buildings only. Deeds covering more than {UNIT_MAX_PARCELS} parcels; in the "
                               "sales counts, not in the medians."},
        "nominal_dropped": {"label": "Nominal transfers dropped",
                            "note": f"Deeds with no consideration or under ${MIN_PRICE:,} (gifts, corrective and "
                                    f"family transfers). {nominal_total} in all, summed over buildings."},
        "shared_with": {"label": "Other buildings sharing these sales",
                        "note": "Buildings that carry at least one of the same deeds: a parcel spanning several "
                                "footprints, or one deed covering several lots (portfolio sales)."},
    }
    coverage = Counter()
    for b in buildings.values():
        coverage.update(b.keys())
    out = {
        "key": "sales",
        "title": "Sales (Department of Records)",
        "source": {
            "name": "City of Philadelphia, Department of Records: Real Estate Transfers (rtt_summary), "
                    "matched via OPA properties (opa_properties_public)",
            "url": "https://opendataphilly.org/datasets/real-estate-transfers/",
            "licence": "City of Philadelphia open data (OpenDataPhilly terms of use)",
            "vintage": f"{dmin.isoformat()} to {dmax.isoformat()}",
            "fetched": today.isoformat(),
        },
        "fields": fields,
        "buildings": buildings,
        "missing": missing,
        "coverage": {k: coverage[k] for k in fields if coverage[k]},
    }
    assert len(buildings) + len(missing) == n_b and not set(buildings) & set(missing)
    OUT.write_text(json.dumps(out, indent=1))
    print(f"wrote {OUT}: {len(buildings)} buildings with sales ({dict(kinds)}), {len(missing)} missing, "
          f"{nominal_total} nominal transfers, {misc_total} multi-parcel misc deeds and {refiled_total} re-filed "
          f"deeds dropped, deeds {dmin}..{dmax}, {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
