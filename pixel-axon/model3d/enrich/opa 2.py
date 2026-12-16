"""OPA property records per building: use, value, size, age, condition and last sale, aggregated over the footprint.

    .venv/bin/python model3d/enrich/opa.py            # reads/writes data/<SITE>/model3d/enrich/

Input: <work>/enrich/_index.geojson (model3d/enrich_index.py). Output: <work>/enrich/opa.json, keyed by building
index, in the shared enrichment shape (key, title, source, fields, buildings, missing, coverage).

Source: the City's Carto table opa_properties_public (Office of Property Assessment, one row per OPA account, so
one row per condo unit). Two kinds of request, all batched: every record whose point lies in the footprints' box
(paged), then any parcel already matched in the index that the box missed (IN lists). Only the columns in COLS are
read: never owner names, mailing or care-of fields, or grantor/grantee names.

Each OPA record is counted under at most one building, so values add up across buildings:
  1. point: its point lies inside a footprint (the largest, if several overlap);
  2. lot: it is in the index's `opa` list (OPA point on the footprint's PWD lot, as buildings.py matched it);
     when a lot holds several footprints, the record goes to the largest of them;
  3. address: its location shares street, side and house-number range with a footprint's address and its point
     is within ADDRESS_M metres of that footprint (the nearest one wins). This catches condo units and lots
     whose point sits just off the footprint.
A footprint whose records all went to a larger footprint on the same lot or address is listed under `missing`,
naming that building.

Condition code meanings are the ones the City's own property viewer shows (github.com/CityOfPhiladelphia/
property-data-explorer, src/components/PropertyCard.vue and DataPanel.vue); the two disagree on code 6.
"""

from __future__ import annotations

import datetime as dt
import json
import os
import re
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import requests
import shapely
from pyproj import Transformer
from shapely.geometry import Point, shape
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[2]  # pixel-axon/
SITE = os.environ.get("SITE", "center-city")
ENRICH = ROOT / "data" / SITE / "model3d" / "enrich"
INDEX = ENRICH / "_index.geojson"
OUT = ENRICH / "opa.json"

CARTO = "https://phl.carto.com/api/v2/sql"
UA = {"User-Agent": "clm-enrich/1.0"}
PAGE = 2000  # rows per box page
BATCH = 400  # parcel numbers per IN list
PAUSE = 0.5  # seconds between requests
BOX_PAD = 0.0008  # degrees (~70 m) added around the footprints' box
VACANT_TALL_M = 8.0  # a "vacant land" use on a footprint at least this tall (lidar) is flagged, not silently shown
ADDRESS_M = 40.0  # an address match must have its OPA point within this many metres of the footprint
SQFT_M2 = 0.09290304

# Only these columns are ever requested. No owner_*, mailing_*, or other personal fields.
COLS = [
    "parcel_number", "location", "unit", "category_code_description", "building_code_description",
    "building_code_description_new", "exterior_condition", "interior_condition", "quality_grade",
    "total_livable_area", "total_area", "number_stories", "year_built", "year_built_estimate", "zoning",
    "market_value", "taxable_land", "taxable_building", "exempt_land", "exempt_building", "census_tract",
    "sale_date", "sale_price", "assessment_date",
]
SELECT = ", ".join(COLS) + ", ST_X(the_geom) AS lon, ST_Y(the_geom) AS lat"

CONDITION = {  # code -> meaning, as the City's property viewer labels it
    "0": "Not applicable", "1": "Newer construction", "2": "Rehabbed", "3": "Above average", "4": "Average",
    "5": "Below average", "6": "Vacant or poor (the City's viewer shows both)",
    "7": "Sealed / structurally compromised",
}
CODE_NOTE = ("Meaning of the code as the City's own property viewer labels it "
             "(github.com/CityOfPhiladelphia/property-data-explorer, src/components/PropertyCard.vue).")


def sql(q: str, tries: int = 6) -> list[dict]:
    """One Carto SQL query (POST, so long IN lists fit), with retries and exponential backoff."""
    err = ""
    for k in range(tries):
        try:
            r = requests.post(CARTO, data={"q": q}, headers=UA, timeout=180)
            if r.status_code == 200:
                return r.json()["rows"]
            err = f"HTTP {r.status_code}: {r.text[:200]}"
            if r.status_code in (400, 401, 403, 404):
                raise RuntimeError(err)  # a bad query will not get better
        except (requests.RequestException, ValueError) as e:
            err = repr(e)
        wait = 2 ** k
        print(f"  carto retry {k + 1}/{tries} in {wait}s: {err}", file=sys.stderr)
        time.sleep(wait)
    raise RuntimeError(f"Carto query failed after {tries} tries: {err}")


def fetch(feats: list[dict]) -> tuple[list[dict], int]:
    """All OPA records in the padded footprint box, plus listed parcels outside it. Returns (rows, requests)."""
    from shapely.geometry import shape  # noqa: PLC0415

    b = [shape(f["geometry"]).bounds for f in feats]  # Polygon or MultiPolygon (an edited or added footprint)
    env = (min(x[0] for x in b) - BOX_PAD, min(x[1] for x in b) - BOX_PAD, max(x[2] for x in b) + BOX_PAD, max(x[3] for x in b) + BOX_PAD)
    rows, off, n_req = [], 0, 0
    while True:
        q = (f"SELECT {SELECT} FROM opa_properties_public "
             f"WHERE the_geom && ST_MakeEnvelope({env[0]:.7f},{env[1]:.7f},{env[2]:.7f},{env[3]:.7f},4326) "
             f"ORDER BY parcel_number LIMIT {PAGE} OFFSET {off}")
        page = sql(q)
        n_req += 1
        rows += page
        off += len(page)
        print(f"  box page: {len(page)} rows (total {len(rows)})")
        time.sleep(PAUSE)
        if len(page) < PAGE:
            break
    have = {r["parcel_number"] for r in rows}
    listed = sorted({p for f in feats for p in f["properties"].get("opa") or []} - have)
    for i in range(0, len(listed), BATCH):
        ids = ",".join(f"'{p}'" for p in listed[i:i + BATCH] if re.fullmatch(r"\d{9}", p))
        if ids:
            rows += sql(f"SELECT {SELECT} FROM opa_properties_public WHERE parcel_number IN ({ids})")
            n_req += 1
            time.sleep(PAUSE)
    if listed:
        print(f"  {len(listed)} listed parcels outside the box fetched by number")
    seen, out = set(), []
    for r in rows:  # one row per parcel
        if r["parcel_number"] not in seen:
            seen.add(r["parcel_number"])
            out.append(r)
    return out, n_req


def tax_year(rows: list[dict]) -> str | None:
    """The assessment year whose values equal today's market_value, checked on a sample of parcels."""
    sample = [r["parcel_number"] for r in rows if r.get("market_value")][::max(1, len(rows) // 60)][:60]
    ids = ",".join(f"'{p}'" for p in sample)
    q = ("SELECT a.year, count(*) n FROM assessments a JOIN opa_properties_public p "
         "ON a.parcel_number = p.parcel_number AND a.market_value = p.market_value "
         f"WHERE p.parcel_number IN ({ids}) GROUP BY a.year ORDER BY n DESC LIMIT 1")
    got = sql(q)
    return str(got[0]["year"]) if got and got[0]["n"] >= 0.8 * len(sample) else None


# ---------- addresses ----------

ADDR = re.compile(r"^(\d+)[A-Z]?(?:-(\d+)[A-Z]?)?\s+(.+)$")


def parse_address(s: str | None):
    """'1919-43 Market St' -> (1919, 1943, 'MARKET ST'); unit suffixes ('# 1') dropped."""
    if not s:
        return None
    s = " ".join(str(s).upper().split("#")[0].split())
    m = ADDR.match(s)
    if not m:
        return None
    lo = int(m.group(1))
    hi = m.group(2)
    if hi:
        a = m.group(1)
        hi = int(a[: max(0, len(a) - len(hi))] + hi) if len(hi) < len(a) else int(hi)
        if hi < lo:
            hi = lo
    else:
        hi = lo
    return lo, hi, m.group(3).strip()


def same_address(a, b) -> bool:
    return a[2] == b[2] and a[0] % 2 == b[0] % 2 and a[0] <= b[1] and b[0] <= a[1]


# ---------- values ----------

def num(v):
    if v is None or v == "":
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def text(v):
    if v is None:
        return None
    s = " ".join(str(v).split())
    return s or None


def year(v):
    try:
        y = int(str(v).strip())
    except (TypeError, ValueError):
        return None
    return y if 1650 <= y <= dt.date.today().year + 5 else None


def most_common(vals):
    c = Counter(v for v in vals if v is not None)
    return c.most_common(1)[0][0] if c else None


def value_weighted(recs: list[dict], get) -> tuple[str | None, float | None]:
    """The value of get(record) that carries the most market value over the records (ties and an all-zero
    footprint fall back to the record count, then the first seen), and the share of the value it carries.
    A tower on one big record and a few vacant-land lots is its tower, not the commonest code."""
    val: dict = defaultdict(float)
    cnt: Counter = Counter()
    for r in recs:
        v = get(r)
        if v is None:
            continue
        val[v] += max(num(r.get("market_value")) or 0.0, 0.0)
        cnt[v] += 1
    if not cnt:
        return None, None
    best = max(cnt, key=lambda v: (val[v], cnt[v]))
    tot = sum(val.values())
    return best, (round(val[best] / tot, 3) if tot > 0 else None)


def is_unit_record(r) -> bool:
    """A condo unit account (residential or commercial): it describes the unit, not the building or its lot."""
    desc = " ".join(text(r.get(c)) or "" for c in ("building_code_description", "building_code_description_new"))
    return "CONDO" in desc or (bool(text(r.get("unit"))) and text(r.get("category_code_description")) == "SINGLE FAMILY")


def aggregate(recs: list[dict], how: set[str]) -> dict:
    out: dict = {"records": len(recs)}
    lead = max(recs, key=lambda r: num(r.get("market_value")) or 0)
    out["main_parcel"] = lead["parcel_number"]
    if text(lead.get("location")):
        out["main_address"] = text(lead.get("location"))
    out["match"] = "+".join(m for m in ("point", "lot", "address") if m in how)

    cats = Counter(text(r.get("category_code_description")) for r in recs if text(r.get("category_code_description")))
    if cats:
        out["category"] = value_weighted(recs, lambda r: text(r.get("category_code_description")))[0]
        if len(cats) > 1:
            out["category_mix"] = [[k, n] for k, n in cats.most_common()]
    for key, col in (("building_description", "building_code_description"),
                     ("building_description_new", "building_code_description_new")):
        v = value_weighted(recs, lambda r, col=col: text(r.get(col)))[0]
        if v:
            out[key] = v
    use, share = value_weighted(recs, lambda r: text(r.get("building_code_description_new"))
                                or text(r.get("building_code_description")) or text(r.get("category_code_description")))
    if use:
        out["use"] = use
        if share is not None and share < 0.995:
            out["use_value_share"] = share

    def total(col):
        vals = [num(r.get(col)) for r in recs]
        vals = [v for v in vals if v is not None]
        return sum(vals) if vals else None

    mv = total("market_value")
    if mv is not None:
        out["market_value"] = round(mv)
    tl, tb, el, eb = (total(c) for c in ("taxable_land", "taxable_building", "exempt_land", "exempt_building"))
    if tl is not None or tb is not None:
        out["taxable_value"] = round((tl or 0) + (tb or 0))
    if el is not None or eb is not None:
        out["exempt_value"] = round((el or 0) + (eb or 0))

    liv = [(num(r.get("total_livable_area")), num(r.get("market_value"))) for r in recs]
    liv = [(a, v) for a, v in liv if a and a > 0]
    if liv:
        sqft = sum(a for a, _ in liv)
        out["livable_area_sqft"] = round(sqft)
        out["livable_area_m2"] = round(sqft * SQFT_M2)
        valued = [(a, v) for a, v in liv if v and v > 0]
        if valued:
            out["market_value_per_m2"] = round(sum(v for _, v in valued) / (sum(a for a, _ in valued) * SQFT_M2))
    land = [num(r.get("total_area")) for r in recs if not is_unit_record(r)]
    land = [a for a in land if a and a > 0]
    if land:
        out["land_area_sqft"] = round(sum(land))
        out["land_area_m2"] = round(sum(land) * SQFT_M2)

    yrs = [(year(r.get("year_built")), r) for r in recs]
    yrs = [(y, r) for y, r in yrs if y]
    if yrs:
        y0 = min(y for y, _ in yrs)
        out["year_built"] = y0
        out["year_built_estimated"] = any(text(r.get("year_built_estimate")) == "Y" for y, r in yrs if y == y0)

    st = [num(r.get("number_stories")) for r in recs]
    st = [s for s in st if s and s > 0]
    if any(is_unit_record(r) for r in recs):
        st = []  # condo records carry the unit's own storeys, not the building's
    if st:
        out["stories"] = int(max(st))

    zones = Counter(text(r.get("zoning")) for r in recs if text(r.get("zoning")))
    if zones:
        out["zoning"] = ", ".join(z for z, _ in zones.most_common())

    for key in ("exterior_condition", "interior_condition"):
        c = most_common(text(r.get(key)) for r in recs)
        if c is not None:
            out[key] = c
            if c in CONDITION:
                out[key + "_label"] = CONDITION[c]
    g = most_common(text(r.get("quality_grade")) for r in recs)
    if g:
        out["quality_grade"] = g
    t = most_common(text(r.get("census_tract")) for r in recs)
    if t:
        out["census_tract"] = t

    sold = [r for r in recs if r.get("sale_date")]
    if sold:
        last = max(sold, key=lambda r: r["sale_date"])
        out["last_sale_date"] = last["sale_date"][:10]
        p = num(last.get("sale_price"))
        if p is not None:
            out["last_sale_price"] = round(p)
        out["last_sale_parcel"] = last["parcel_number"]
        out["last_sale_scope"] = ("whole property (its only OPA record)" if len(recs) == 1
                                  else f"one of {len(recs)} OPA records (a single unit or parcel)")
    return out


FIELDS = {
    "records": {"label": "OPA records on this footprint",
                "note": "One per OPA account; a condo tower has one per unit. Each record is counted under one building only."},
    "main_parcel": {"label": "Main OPA parcel number", "note": "The record with the highest market value; look it up at property.phila.gov."},
    "main_address": {"label": "Address of the main OPA record", "note": "location of the record with the highest market value (a property address, never a mailing address)."},
    "match": {"label": "How records were matched",
              "note": "point = OPA point inside the footprint; lot = OPA point on the footprint's lot (PWD parcel); address = same street, side and number range, point within 40 m."},
    "use": {"label": "Main use",
            "note": "The OPA building type (new coding, else the older one, else the category) that carries the most market value among the records; the record count breaks ties. So a tower on several vacant-land lots reads as its tower, and a condo tower as its units."},
    "use_conflict": {"label": "Use disagrees with the model",
                     "note": "Set when OPA's main use is vacant land but the model's lidar height is 8 m or more."},
    "use_value_share": {"label": "Share of the market value with the main use",
                        "note": "Derived: market value of the records with the main use over the value of all records; left out when it is all of it."},
    "category": {"label": "Use category (most value)", "note": "OPA category carrying the most market value (record count breaks ties); residential condo units are recorded as SINGLE FAMILY."},
    "category_mix": {"label": "Use categories and record counts", "note": "Only when the records have more than one category."},
    "building_description": {"label": "Building type (most value)", "note": "OPA building code description, older coding."},
    "building_description_new": {"label": "Building type, new coding (most value)", "note": "OPA building_code_description_new among the records that have one, carrying the most market value; empty for most condo units, so see 'use' for the building as a whole."},
    "market_value": {"label": "Market value (sum)", "unit": "USD", "note": "Sum over the records; OPA certified value for the tax year in source.vintage."},
    "taxable_value": {"label": "Taxable value (sum)", "unit": "USD", "note": "taxable_land + taxable_building, summed."},
    "exempt_value": {"label": "Exempt value (sum)", "unit": "USD", "note": "exempt_land + exempt_building, summed (includes abatements and homestead exemptions)."},
    "market_value_per_m2": {"label": "Market value per m² of livable area", "unit": "USD/m²",
                            "note": "Derived: market value of the records that have a livable area, divided by that area in m²."},
    "livable_area_sqft": {"label": "Livable floor area (sum)", "unit": "sq ft", "note": "OPA total_livable_area, summed."},
    "livable_area_m2": {"label": "Livable floor area (sum)", "unit": "m²", "note": "Derived from livable_area_sqft."},
    "land_area_sqft": {"label": "Land area (sum)", "unit": "sq ft",
                       "note": "OPA total_area (the City viewer's 'Land Area'), summed over non-condo-unit records; as recorded, and for a few new mixed buildings it looks like floor area rather than land."},
    "land_area_m2": {"label": "Land area (sum)", "unit": "m²", "note": "Derived from land_area_sqft."},
    "year_built": {"label": "Year built (earliest record)"},
    "year_built_estimated": {"label": "Year built is an OPA estimate", "note": "True when OPA flags the earliest year as estimated."},
    "stories": {"label": "Stories (max)",
                "note": "Highest OPA number_stories among the records; left out for buildings with condo records, which carry the unit's own storeys. As recorded: it can disagree with the model height."},
    "zoning": {"label": "Zoning as recorded by OPA", "note": "Distinct values, most common first; not the zoning map."},
    "exterior_condition": {"label": "Exterior condition code (most common)", "note": "OPA code 0-7."},
    "exterior_condition_label": {"label": "Exterior condition", "note": CODE_NOTE},
    "interior_condition": {"label": "Interior condition code (most common)", "note": "OPA code 0-7."},
    "interior_condition_label": {"label": "Interior condition", "note": CODE_NOTE},
    "quality_grade": {"label": "Construction quality grade (most common)", "note": "As recorded by OPA (letter grades, some legacy digits); no published legend found."},
    "census_tract": {"label": "Census tract (OPA)", "note": "As recorded by OPA: a short tract number, not a full census GEOID."},
    "last_sale_date": {"label": "Most recent sale date", "note": "Latest sale_date among the records."},
    "last_sale_price": {"label": "Most recent sale price", "unit": "USD", "note": "As recorded; nominal transfers (e.g. $1) are not filtered out."},
    "last_sale_parcel": {"label": "Parcel of the most recent sale"},
    "last_sale_scope": {"label": "What the most recent sale covered", "note": "Whether that sale was the whole property or one unit/parcel among several."},
}


def main() -> None:
    t0 = time.time()
    feats = json.loads(INDEX.read_text())["features"]
    feats.sort(key=lambda f: f["properties"]["index"])
    n = len(feats)
    print(f"{n} buildings; fetching OPA records from Carto ...")
    rows, n_req = fetch(feats)
    ty = tax_year(rows)
    n_req += 1
    print(f"  {len(rows)} OPA records in {n_req} requests; market values = tax year {ty}")

    tr = Transformer.from_crs("EPSG:4326", "EPSG:32618", always_xy=True)  # UTM 18N, metres

    def to_m(g):
        return shapely.transform(g, lambda xy: np.column_stack(tr.transform(xy[:, 0], xy[:, 1])))

    geoms = [to_m(shape(f["geometry"])) for f in feats]
    area = [g.area for g in geoms]
    pts = [to_m(Point(r["lon"], r["lat"])) if r.get("lon") is not None else None for r in rows]
    tree = STRtree(geoms)

    owner: dict[int, int] = {}  # row -> building index
    how: dict[int, str] = {}
    # 1. point inside a footprint
    for ri, p in enumerate(pts):
        if p is None:
            continue
        hits = [int(i) for i in tree.query(p, predicate="within")]
        if hits:
            owner[ri], how[ri] = max(hits, key=lambda i: area[i]), "point"
    # 2. the index's lot match
    row_of = {r["parcel_number"]: ri for ri, r in enumerate(rows)}
    listed = defaultdict(list)
    for f in feats:
        for pn in f["properties"].get("opa") or []:
            if pn in row_of:
                listed[row_of[pn]].append(f["properties"]["index"])
    for ri, bs in listed.items():
        if ri not in owner:
            owner[ri], how[ri] = max(bs, key=lambda i: area[i]), "lot"
    # 3. address match near the footprint
    addr = [parse_address(f["properties"].get("address")) for f in feats]
    by_street = defaultdict(list)
    for i, a in enumerate(addr):
        if a:
            by_street[a[2]].append(i)
    row_addr = [parse_address(r.get("location")) for r in rows]
    added = []
    for ri, r in enumerate(rows):
        if ri in owner or pts[ri] is None:
            continue
        a = row_addr[ri]
        if not a:
            continue
        cand = [(geoms[i].distance(pts[ri]), i) for i in by_street.get(a[2], []) if same_address(addr[i], a)]
        cand = [(d, i) for d, i in cand if d <= ADDRESS_M]
        if cand:
            d, i = min(cand, key=lambda c: (round(c[0], 1), -area[c[1]]))
            owner[ri], how[ri] = i, "address"
            added.append((i, r["location"], r.get("unit"), round(d, 1)))
    print(f"  attributed: {Counter(how.values())}")
    for i, loc, unit, d in added[:40]:
        print(f"    address match -> {i} {feats[i]['properties']['address']!r}: {loc} {unit or ''} ({d} m)")

    recs = defaultdict(list)
    kinds = defaultdict(set)
    for ri, bi in owner.items():
        recs[bi].append(rows[ri])
        kinds[bi].add(how[ri])

    # where a footprint's own candidates went, for the missing reasons
    elsewhere = defaultdict(Counter)
    for ri, bs in listed.items():
        for b in bs:
            if owner.get(ri) not in (None, b):
                elsewhere[b][owner[ri]] += 1
    for i, a in enumerate(addr):
        if not a or recs.get(i):
            continue
        for ri, ra in enumerate(row_addr):
            b = owner.get(ri)
            if b is None or b == i or pts[ri] is None:
                continue
            if ra and same_address(a, ra) and geoms[i].distance(pts[ri]) <= ADDRESS_M:
                elsewhere[i][b] += 1
        if not elsewhere.get(i):  # a footprint with the very same address as one that has records
            for j, aj in enumerate(addr):
                if j != i and aj == a and recs.get(j):
                    elsewhere[i][j] += len(recs[j])

    buildings, missing = {}, {}
    for f in feats:
        i = f["properties"]["index"]
        if recs.get(i):
            b = buildings[str(i)] = aggregate(recs[i], kinds[i])
            h = f["properties"].get("height_m") or 0
            if "VACANT LAND" in (b.get("use") or "").upper() and h >= VACANT_TALL_M:
                b["use_conflict"] = (f"OPA records this as vacant land, but the 2024 lidar measures a {h:.0f} m "
                                     f"building on the footprint; OPA's record may predate the building")
        elif elsewhere.get(i):
            b = elsewhere[i].most_common(1)[0][0]
            addr_b = feats[b]["properties"].get("address") or "the same lot"
            missing[str(i)] = (f"part of a lot or address shared with building {b} ({addr_b}); its OPA record(s) "
                               f"are counted under that larger or nearer footprint, not repeated here")
        else:
            missing[str(i)] = ("no OPA record matched this footprint (no OPA point inside it or on its lot, "
                               "and no OPA address match within 40 m)")
    assert len(buildings) + len(missing) == n

    used = [k for k in FIELDS if any(k in b for b in buildings.values())]
    coverage = {k: sum(1 for b in buildings.values() if k in b) for k in used}
    stamp = max((r.get("assessment_date") or "")[:10] for r in rows)
    out = {
        "key": "opa",
        "title": "Property assessment (OPA)",
        "source": {
            "name": ("City of Philadelphia, Office of Property Assessment: properties "
                     "(Carto table opa_properties_public)"),
            "url": "https://opendataphilly.org/datasets/philadelphia-properties-and-assessment-history/",
            "licence": "City of Philadelphia open data (OpenDataPhilly; public use, provided as is)",
            "vintage": (f"Tax year {ty} certified market values; records updated to {stamp}" if ty
                        else f"records updated to {stamp}"),
            "fetched": dt.date.today().isoformat(),
        },
        "fields": {k: FIELDS[k] for k in used},
        "buildings": buildings,
        "missing": missing,
        "coverage": coverage,
    }
    OUT.write_text(json.dumps(out, indent=1, ensure_ascii=False))
    print(f"wrote {OUT}: {len(buildings)} buildings with OPA data, {len(missing)} missing; "
          f"{len(owner)} of {len(rows)} records attributed; {time.time() - t0:.1f}s")
    for k, v in coverage.items():
        print(f"  {k:28s} {v}")


if __name__ == "__main__":
    main()
