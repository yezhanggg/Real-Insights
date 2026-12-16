"""Energy benchmarking per building: the City's yearly disclosures under Philadelphia's benchmarking law.

    .venv/bin/python model3d/enrich/energy.py            # reads/writes data/center-city/model3d/enrich/

Input: <work>/enrich/_index.geojson (model3d/enrich_index.py). Output: <work>/enrich/energy.json, keyed by building
index, in the shared enrichment shape (key, title, source, fields, buildings, missing, coverage).

Source: "Large Building Energy Benchmarking Data" (OpenDataPhilly), one table per year. Owners of commercial
buildings of 50,000 ft2 or more and of residential buildings with 50 or more units self-report energy and water use
through EPA ENERGY STAR Portfolio Manager. Data years 2013-2017 live on the City's Carto (phl.carto.com), 2018 onward on its
ArcGIS Online feature services (properties_reported_<year>). The script also asks ArcGIS for years after the last
known one, so a new release is picked up without edits. The year is the one in the City's table name; from 2022
each record also carries data_year and it equals the table year. The 2013 and 2014 Carto copies hold exactly 1,000
rows each (a cap in the City's copy), so a few buildings miss those two years.

Matching, in order, per building:
  1. OPA: the record's OPA account number(s) (philadelphia_building_id / opa_account_num; from 2023 a
     semicolon list, e.g. every condo unit) intersect the building's parcels = the index's `opa` UNION every current
     OPA parcel whose point lies inside the footprint (Carto opa_properties_public).
  2. Address: same normalised street and an overlapping house-number range of the same parity
     (upper case, suite/unit dropped, standard street types, JFK -> JOHN F KENNEDY, "1901-17" -> 1901..1917).
  3. Name: every distinctive word of the building's name is in the reported property name, record within 250 m
     (only for buildings still unmatched, or whose matches stopped reporting 3+ years before the last year).
  4. Point: the record's point lies inside an unmatched footprint, the property is not matched elsewhere, and the
     footprint's rough floor area is within 2x of the reported one (points are often on a neighbouring lot).
A property (Portfolio Manager ID) matched by any record brings all of its years, and properties that never reported
energy data (blank compliance rows) are ignored. The headline is the latest year with energy data (site EUI, score,
GHG); if several matched properties reported that year (e.g. office and hotel condos of one tower), the largest by
reported floor area is the headline and the others are listed under other_properties. The series follow the
headline property, and in years it did not report, a matched property sharing an OPA number with it (the same parcel
re-registered under a new ID). A property can also span several model footprints (podium and tower, plaza
pavilions): each gets the whole property's values, shares_property_with lists the others and
property_main_building names the largest, the one to compare the reported floor area with.

Floor area is
kept exactly as reported (ft2), with m2 = ft2 x 0.09290304; 2018 published only OPA's area, so it is never used as
reported floor area. A headline floor area 2.5x off the property's median in other years is kept but flagged.
GHG intensity is computed here (total GHG / reported floor area) and says so.
Missing reasons separate buildings on the City's 2024 not-reported list from those with no record at all, and give
the model's rough floor-area estimate (footprint x height / 3.5 m) against the 50,000 ft2 threshold.
"""

from __future__ import annotations

import datetime as dt
import json
import math
import os
import re
import sys
import time
from collections import defaultdict
from pathlib import Path

import requests
import shapely
from shapely.geometry import Point, shape
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[2]  # pixel-axon/
SITE = os.environ.get("SITE", "center-city")
ENRICH = ROOT / "data" / SITE / "model3d" / "enrich"
INDEX = ENRICH / "_index.geojson"
OUT = ENRICH / "energy.json"

UA = {"User-Agent": "clm-enrich/1.0"}
CARTO = "https://phl.carto.com/api/v2/sql"
AGOL = "https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services"
PAGE_URL = "https://opendataphilly.org/datasets/large-building-energy-benchmarking-data/"
LICENCE = "City of Philadelphia License (OpenDataPhilly terms of use; public use, provided as is)"
CARTO_YEARS = {
    2013: "energy_usage_large_commercial_buildings_reported_2013",
    2014: "energy_usage_large_commercial_buildings_reported_2014",
    2015: "properties_reported_2015",
    2016: "properties_reported_2016",
    2017: "properties_reported_2017",
}
AGOL_FIRST = 2018
NOT_REPORTED = "properties_not_reported_{year}"
FT2_M2 = 0.09290304
THRESHOLD_FT2 = 50_000
STOREY_M = 3.5
NAME_M = 250.0  # a name match needs the record within this distance of the building
POINT_SIZE = 2.0  # a point match needs the footprint's rough floor area within this factor of the reported one
NAME_STOP = {"THE", "PHILADELPHIA", "PHILA", "PHL", "CENTER", "CENTRE", "CITY", "BUILDING", "BLDG", "TOWER", "APARTMENTS",
             "APTS", "CONDOMINIUM", "CONDOMINIUMS", "CONDO", "LLC", "LP", "INC", "AT", "OF", "AND", "ON", "ST", "STREET"}
GFA_ODD = 2.5  # a reported floor area this many times off the property's other years is flagged
STALE_YEARS = 3  # a building whose matches all stopped this many years before the last can also take name/point matches


# ---------------------------------------------------------------- fetching

def get_json(url: str, params: dict | None = None, tries: int = 6, ok_missing: bool = False) -> dict | None:
    """GET JSON with retries and exponential backoff. ok_missing: an ArcGIS 'no such service' answer returns None."""
    err = ""
    for k in range(tries):
        try:
            r = requests.get(url, params=params, headers=UA, timeout=180)
            if r.status_code == 200:
                d = r.json()
                if isinstance(d, dict) and "error" in d:
                    code = d["error"].get("code") if isinstance(d["error"], dict) else None
                    if ok_missing and code in (400, 404, 499):
                        return None
                    if isinstance(d["error"], list):  # Carto: a bad query will not get better
                        raise RuntimeError(f"Carto error: {d['error']}")
                    err = f"service error {d['error']}"
                else:
                    return d
            elif r.status_code in (400, 404) and ok_missing:
                return None
            else:
                err = f"HTTP {r.status_code}: {r.text[:200]}"
        except (requests.RequestException, ValueError) as e:
            err = repr(e)
        wait = 2 ** k
        print(f"  retry {k + 1}/{tries} in {wait}s ({err})", file=sys.stderr)
        time.sleep(wait)
    raise RuntimeError(f"request failed after {tries} tries: {url} {params}")


def carto(q: str) -> list[dict]:
    return get_json(CARTO, {"q": q})["rows"]


def agol_layer(service: str) -> list[dict] | None:
    """All features of an ArcGIS feature service layer 0 as attribute dicts with lon/lat, paged; None if absent."""
    url = f"{AGOL}/{service}/FeatureServer/0/query"
    rows, off = [], 0
    while True:
        d = get_json(url, {"where": "1=1", "outFields": "*", "outSR": 4326, "f": "json",
                           "resultOffset": off, "resultRecordCount": 2000},
                     ok_missing=True)
        if d is None:
            return None if off == 0 else rows
        feats = d.get("features", [])
        for f in feats:
            a = {k.lower(): v for k, v in f["attributes"].items()}
            g = f.get("geometry") or {}
            a["_lon"], a["_lat"] = g.get("x"), g.get("y")
            rows.append(a)
        if not feats or not d.get("exceededTransferLimit"):
            return rows
        off += len(feats)


def carto_table(table: str) -> list[dict]:
    rows = carto(f"select *, st_x(the_geom) as _lon, st_y(the_geom) as _lat from {table}")
    for r in rows:
        for k in ("the_geom", "the_geom_webmercator", "cartodb_id"):
            r.pop(k, None)
    return rows


# ---------------------------------------------------------------- cleaning

ALIASES = {
    "pm_id": ("portfolio_manager_id",),
    "name": ("property_name",),
    "address": ("street_address", "address", "geom_address", "location_1_address"),
    "opa": ("philadelphia_building_id", "opa_account_num", "opa_number"),
    "type": ("primary_prop_type_epa_calc", "primary_property_type_epa_calculated"),
    "gfa": ("total_floor_area_bld_pk_ft2", "property_floor_area_buildings_and_parking_ft"),
    "es": ("energy_star_score",),
    "site_eui": ("site_eui_kbtuft2", "site_eui_kbtu_ft2", "site_eui_kbtu_ft"),
    "source_eui": ("source_eui_kbtuft2", "source_eui_kbtu_ft2", "source_eui_kbtu_ft"),
    "ghg": ("total_ghg_emissions_mtco2e",),
    "water": ("water_use_all_kgal", "water_use_all_water_sources_kgal"),
    "nbldg": ("num_of_buildings", "number_of_buildings"),
    "year_built": ("year_built",),
    "data_year": ("data_year",),
}
BLANK = {"", "not available", "n/a", "na", "none", "null", "-"}


def num(v):
    """Number or None; strings with thousands commas are fine; float noise (55.800000000000004) is rounded off."""
    if v is None:
        return None
    if isinstance(v, str):
        s = v.strip().replace(",", "")
        if s.lower() in BLANK:
            return None
        try:
            v = float(s)
        except ValueError:
            return None
    v = float(v)
    if v != v:  # NaN
        return None
    v = round(v, 3)
    return int(v) if v == int(v) else v


def text(v):
    if v is None:
        return None
    s = str(v).strip()
    return None if s.lower() in BLANK else s


def normalise(raw: dict, year: int) -> dict:
    r = {}
    for key, names in ALIASES.items():
        r[key] = next((raw[n] for n in names if n in raw and raw[n] is not None), None)
    for k in ("gfa", "es", "site_eui", "source_eui", "ghg", "water", "nbldg", "year_built", "data_year"):
        r[k] = num(r[k])
    for k in ("pm_id", "name", "address", "type"):
        r[k] = text(r[k])
    if r["es"] is not None and not 1 <= r["es"] <= 100:
        r["es"] = None
    for k in ("site_eui", "source_eui", "ghg"):  # 0 is a placeholder (e.g. 2022-23 rows of '0' properties), not data
        if r[k] is not None and r[k] <= 0:
            r[k] = None
    if r["pm_id"] is not None:  # Portfolio Manager IDs are positive integers; '0' and the like are placeholders
        pm = r["pm_id"].split(".")[0]
        r["pm_id"] = pm if pm.isdigit() and int(pm) > 0 else None
    if r["gfa"] is not None and r["gfa"] <= 0:
        r["gfa"] = None
    if r["year_built"] is not None and not 1600 <= r["year_built"] <= 2100:
        r["year_built"] = None
    r["opas"] = set(re.findall(r"\d{9}", str(r["opa"] or "")))
    r["year"] = year
    r["lon"], r["lat"] = num(raw.get("_lon")), num(raw.get("_lat"))
    return r


def has_energy(r: dict) -> bool:
    return any(r[k] is not None for k in ("site_eui", "es", "ghg", "source_eui"))


# ---------------------------------------------------------------- addresses

STREET_TYPES = {
    "STREET": "ST", "STR": "ST", "AVENUE": "AVE", "AV": "AVE", "BOULEVARD": "BLVD", "BLV": "BLVD", "BLVD": "BLVD",
    "ROAD": "RD", "PLACE": "PL", "SQUARE": "SQ", "LANE": "LN", "DRIVE": "DR", "PARKWAY": "PKWY", "PKY": "PKWY",
    "COURT": "CT", "TERRACE": "TER", "ALLEY": "ALY", "PLAZA": "PLZ",
}
DIRS = {"NORTH": "N", "SOUTH": "S", "EAST": "E", "WEST": "W"}
UNIT_RE = re.compile(r"\s(#|STE\b|SUITE\b|UNIT\b|FL\b|FLOOR\b|RM\b|ROOM\b|APT\b|BLDG\b).*$")
NUM_RE = re.compile(r"^(\d+)([A-Z])?(?:\s*-\s*(\d+)[A-Z]?)?\s+(.+)$")


def parse_address(a: str | None):
    """'1901-17 Market St # 2' -> (1901, 1917, 'MARKET ST'); None if there is no house number."""
    if not a:
        return None
    s = " " + re.sub(r"[.,]", " ", a.upper()) + " "
    s = re.sub(r"\bJFK\b", "JOHN F KENNEDY", s)
    s = re.sub(r"\bJ F KENNEDY\b|\bJOHN FITZGERALD KENNEDY\b", "JOHN F KENNEDY", s)
    s = re.sub(r"\bBEN FRANKLIN\b", "BENJAMIN FRANKLIN", s)
    s = re.sub(r"\s+", " ", s).strip()
    s = UNIT_RE.sub("", " " + s).strip()
    m = NUM_RE.match(s)
    if not m:
        return None
    lo = int(m.group(1))
    hi = m.group(3)
    if hi is None:
        hi = lo
    else:
        hi = int(str(lo)[: max(0, len(str(lo)) - len(hi))] + hi)  # 1500-42 -> 1542
        if hi < lo:
            hi = lo
    toks = m.group(4).split()
    if toks and toks[0] in DIRS:
        toks[0] = DIRS[toks[0]]
    toks = [STREET_TYPES.get(t, t) for t in toks]
    toks = [re.sub(r"^0+(\d)", r"\1", t) for t in toks]  # 02ND -> 2ND
    return lo, hi, " ".join(toks)


def address_overlap(a, b) -> bool:
    return a[2] == b[2] and a[0] % 2 == b[0] % 2 and a[0] <= b[1] and b[0] <= a[1]


# ---------------------------------------------------------------- main

def main() -> None:
    t0 = time.time()
    feats = json.loads(INDEX.read_text())["features"]
    n_b = len(feats)
    props = [f["properties"] for f in feats]
    assert sorted(p["index"] for p in props) == list(range(n_b)), "index must run 0..n-1"
    geoms = [shape(f["geometry"]) for f in feats]
    x0, y0, x1, y1 = shapely.total_bounds(geoms)

    # 1. the building's parcels: the index's OPA list UNION current OPA parcel points inside the footprint
    rows = carto("select parcel_number, st_x(the_geom) as lon, st_y(the_geom) as lat from opa_properties_public "
                 f"where the_geom && st_makeenvelope({x0}, {y0}, {x1}, {y1}, 4326)")
    tree = STRtree(geoms)
    opas = [set(p.get("opa") or []) for p in props]
    n_added = 0
    for r in rows:
        if r["lon"] is None or not r["parcel_number"]:
            continue
        for i in tree.query(Point(r["lon"], r["lat"]), predicate="within"):
            if r["parcel_number"] not in opas[i]:
                opas[i].add(r["parcel_number"])
                n_added += 1
    print(f"parcels: {sum(1 for o in opas if o)} of {n_b} buildings have OPA numbers ({n_added} added from points)")

    # 2. every year's disclosures
    years: dict[int, list[dict]] = {}
    for y, table in CARTO_YEARS.items():
        years[y] = [normalise(r, y) for r in carto_table(table)]
    y = AGOL_FIRST
    while y <= dt.date.today().year:
        got = agol_layer(f"properties_reported_{y}")
        if got is None:
            if y > AGOL_FIRST + 6:
                break  # past the last release
            raise RuntimeError(f"properties_reported_{y} is missing")
        years[y] = [normalise(r, y) for r in got]
        y += 1
    for y, recs in years.items():
        bad = {r["data_year"] for r in recs if r["data_year"] not in (None, y)}
        if bad:
            print(f"  note: {y} table carries data_year {sorted(bad)}", file=sys.stderr)
    print("records per year: " + ", ".join(f"{y}:{len(v)}" for y, v in sorted(years.items())))

    # all records city-wide (matching is exact, so there is no need to pre-filter by place)
    recs = [r for y in sorted(years) for r in years[y]]
    for k, r in enumerate(recs):
        r["key"] = k
        r["addr"] = parse_address(r["address"])

    # 3. match to properties (a property = its Portfolio Manager ID; a match carries all of the property's years):
    #    OPA, then address, then name, then point
    def prop(r):
        return r["pm_id"] or f"k{r['key']}"

    by_prop = defaultdict(list)
    for r in recs:
        by_prop[prop(r)].append(r)
    # a property that never reported energy data (blank compliance rows, e.g. condo units in 2024) matches nothing
    by_prop = {pp: rs for pp, rs in by_prop.items() if any(has_energy(r) for r in rs)}
    recs = [r for rs in by_prop.values() for r in rs]
    print(f"records with energy data: {len(recs)} in {len(by_prop)} properties")
    est_ft2 = [(p.get("area_m2") or 0) * max(1.0, (p.get("height_m") or 0) / STOREY_M) / FT2_M2 for p in props]
    how_of: list[dict[str, str]] = [{} for _ in range(n_b)]  # building -> {property: how}

    by_opa = defaultdict(set)
    for r in recs:
        for o in r["opas"]:
            by_opa[o].add(prop(r))
    for i in range(n_b):
        for o in opas[i]:
            for pp in by_opa.get(o, ()):
                how_of[i].setdefault(pp, "opa")
    opa_hit = [bool(h) for h in how_of]

    # address: a property by its latest address with a house number; older addresses only if that one hits nothing
    b_addr = [parse_address(p.get("address")) for p in props]
    by_street = defaultdict(list)
    for i, ad in enumerate(b_addr):
        if ad:
            by_street[ad[2]].append(i)
    for pp, rs in by_prop.items():
        seen = []
        for r in sorted(rs, key=lambda r: -r["year"]):
            if r["addr"] and r["addr"] not in seen:
                seen.append(r["addr"])
        for ad in seen:
            hits = [i for i in by_street.get(ad[2], ()) if address_overlap(ad, b_addr[i])]
            if hits:
                for i in hits:
                    if not opa_hit[i]:
                        how_of[i].setdefault(pp, "address")
                break

    # name: every distinctive word of the building's name (generic words such as PHILADELPHIA, CENTER, TOWER dropped;
    # at least two words, or one of 6+ letters) is in a property's reported name, and the record lies within NAME_M
    # of the building. A name match may join a property another building already took.
    def name_key(x):
        return frozenset(t for t in re.sub(r"[^A-Z0-9]+", " ", (x or "").upper()).split() if t not in NAME_STOP)

    def name_match(building, reported):
        return (len(building) >= 2 or (len(building) == 1 and len(next(iter(building))) >= 6)) and building <= reported

    def metres(i, r):
        p = props[i]
        return math.hypot((r["lon"] - p["lon"]) * 111_320 * math.cos(math.radians(p["lat"])), (r["lat"] - p["lat"]) * 110_540)

    def open_for_more(i):
        """Unmatched, or matched only to properties that stopped reporting before the last STALE_YEARS years."""
        last = max((r["year"] for pp in how_of[i] for r in by_prop[pp] if has_energy(r)), default=None)
        return last is None or last < last_year - STALE_YEARS

    last_year = max(years)
    for i in range(n_b):
        nm = name_key(props[i].get("name"))
        if not nm or not open_for_more(i):
            continue
        for pp, rs in by_prop.items():
            if any(r["lon"] is not None and has_energy(r) and name_match(nm, name_key(r["name"])) and metres(i, r) <= NAME_M
                   for r in rs):
                how_of[i].setdefault(pp, "name")

    # point: the record's point inside an unmatched footprint, for a property no building took yet, when the
    # footprint's rough floor area is within POINT_SIZE x of the reported one (record points are often geocoded to
    # a neighbouring lot, so this is the last and strictest step)
    used = {pp for h in how_of for pp in h}
    unmatched = {i for i in range(n_b) if not how_of[i]}
    for r in recs:
        if r["lon"] is None or not has_energy(r) or prop(r) in used:
            continue
        gfas = sorted(x["gfa"] for x in by_prop[prop(r)] if x["gfa"])
        for i in tree.query(Point(r["lon"], r["lat"]), predicate="within"):
            i = int(i)
            if i in unmatched and gfas and 1 / POINT_SIZE <= est_ft2[i] / gfas[len(gfas) // 2] <= POINT_SIZE:
                how_of[i][prop(r)] = "point"

    # 4. per building: headline = the latest year with energy data (largest property that year); the series follows
    #    the headline property, and in years it did not report, a matched property sharing an OPA number with it
    #    (the same parcel re-registered under a new Portfolio Manager ID)
    out, missing = {}, {}
    prop_buildings = defaultdict(set)  # headline property -> buildings
    head_of = {}
    prop_opas = {pp: set().union(*(r["opas"] for r in rs)) for pp, rs in by_prop.items()}
    for i in range(n_b):
        if not how_of[i]:
            continue
        cand = [r for pp in how_of[i] for r in by_prop[pp] if has_energy(r)]
        y_head = max(r["year"] for r in cand)
        head = max((r for r in cand if r["year"] == y_head), key=lambda r: r["gfa"] or 0)
        hp = prop(head)
        line = {hp} | {pp for pp in how_of[i] if prop_opas[pp] & prop_opas[hp]}
        pick = {}
        for r in cand:
            if prop(r) in line:
                cur = pick.get(r["year"])
                if cur is None or (prop(r) == hp, r["gfa"] or 0) > (prop(cur) == hp, cur["gfa"] or 0):
                    pick[r["year"]] = r
        pick[y_head] = head
        others = {}
        for r in cand:
            if r["year"] == y_head and prop(r) != hp:
                if prop(r) not in others or (r["gfa"] or 0) > (others[prop(r)]["gfa"] or 0):
                    others[prop(r)] = r
        head_of[i] = (y_head, head, pick, sorted(others.values(), key=lambda r: -(r["gfa"] or 0)))
        prop_buildings[hp].add(i)

    for i, (y_head, head, pick, others) in head_of.items():
        how = how_of[i][prop(head)]
        b = {"year": y_head}
        if head["name"]:
            b["property_name"] = head["name"]
        if head["address"]:
            b["address_reported"] = head["address"]
        if head["type"]:
            b["property_type"] = head["type"]
        # floor area as reported, from the headline year or else the latest year that reported it
        gfa_year = y_head if head["gfa"] else next((y for y in sorted(pick, reverse=True) if pick[y]["gfa"]), None)
        gfa_odd = False
        if gfa_year is not None:
            gfa = pick[gfa_year]["gfa"]
            b["floor_area_ft2"] = gfa
            b["floor_area_m2"] = round(gfa * FT2_M2, 1)
            if gfa_year != y_head:
                b["floor_area_year"] = gfa_year
            rest = sorted(pick[y]["gfa"] for y in pick if y != gfa_year and pick[y]["gfa"])
            if len(rest) >= 2:
                med = rest[len(rest) // 2]
                if not 1 / GFA_ODD <= gfa / med <= GFA_ODD:
                    gfa_odd = True
                    b["floor_area_flag"] = (f"{gfa_year} value is far from this property's other years (median {med:,} ft²); "
                                            "likely a reporting error")
        for k_out, k_in in (("energy_star_score", "es"), ("site_eui", "site_eui"), ("source_eui", "source_eui"),
                            ("ghg_tco2e", "ghg"), ("water_kgal", "water"), ("buildings_in_property", "nbldg"),
                            ("year_built", "year_built")):
            if head[k_in] is not None:
                b[k_out] = head[k_in]
        if head["ghg"] is not None and head["gfa"] and not gfa_odd:
            b["ghg_kgco2e_per_ft2"] = round(head["ghg"] * 1000 / head["gfa"], 2)
            b["ghg_kgco2e_per_m2"] = round(head["ghg"] * 1000 / (head["gfa"] * FT2_M2), 1)
        ser_es = {str(y): pick[y]["es"] for y in sorted(pick) if pick[y]["es"] is not None}
        ser_eui = {str(y): pick[y]["site_eui"] for y in sorted(pick) if pick[y]["site_eui"] is not None}
        ser_gfa = {str(y): pick[y]["gfa"] for y in sorted(pick) if pick[y]["gfa"] is not None}
        if ser_es:
            b["energy_star_series"] = ser_es
        if ser_eui:
            b["site_eui_series"] = ser_eui
        if ser_gfa:
            b["floor_area_ft2_series"] = ser_gfa
        if others:
            b["other_properties"] = [
                {k: v for k, v in (("property_name", o["name"]), ("property_type", o["type"]),
                                   ("floor_area_ft2", o["gfa"]), ("energy_star_score", o["es"]),
                                   ("site_eui", o["site_eui"]), ("ghg_tco2e", o["ghg"])) if v is not None}
                for o in others]
        group = prop_buildings[prop(head)]
        if len(group) > 1:
            b["shares_property_with"] = sorted(group - {i})
            b["property_main_building"] = max(group, key=lambda j: est_ft2[j])
        if head["pm_id"]:
            b["portfolio_manager_id"] = head["pm_id"]
        b["matched_by"] = how
        if how == "opa":
            b["matched_opa"] = sorted(set().union(*(r["opas"] for r in by_prop[prop(head)])) & opas[i])
        out[str(i)] = b

    # 5. missing reasons
    nr_opa, nr_year = {}, None
    for y in sorted(years, reverse=True):
        got = agol_layer(NOT_REPORTED.format(year=y))
        if got:
            nr_year = y
            for r in got:
                for o in re.findall(r"\d{9}", str(r.get("opa_number") or r.get("opa_account_num") or "")):
                    nr_opa[o] = num(r.get("opa_square_footage"))
            break
    for i in range(n_b):
        if str(i) in out:
            continue
        est = est_ft2[i]
        est_s = f"model estimate ~{round(est, -3):,.0f} ft²" if est >= 1000 else f"model estimate ~{est:,.0f} ft²"
        hit = sorted(opas[i] & nr_opa.keys())
        if hit:
            sq = nr_opa[hit[0]]
            missing[str(i)] = (f"required to report for {nr_year} but on the City's not-reported list"
                               + (f" (OPA {hit[0]}, {sq:,} ft²)" if sq else f" (OPA {hit[0]})"))
        elif est < THRESHOLD_FT2:
            missing[str(i)] = f"not a reporting building (likely under 50,000 ft²; {est_s})"
        elif not opas[i] and not b_addr[i]:
            missing[str(i)] = f"not matched: no OPA number or street address to match on ({est_s})"
        else:
            missing[str(i)] = (f"not matched: no benchmarking record for its parcels, address, name or footprint "
                               f"in {min(years)}–{max(years)} ({est_s}; may be exempt or report under another parcel)")

    fields = {
        "year": {"label": "Latest reporting year with energy data", "note": "the year in the City's table name (calendar year of the energy use)"},
        "property_name": {"label": "Property name as reported"},
        "address_reported": {"label": "Address as reported"},
        "property_type": {"label": "Primary property type (EPA calculated)"},
        "floor_area_ft2": {"label": "Gross floor area as reported", "unit": "ft²", "note": "buildings and parking, exactly as reported; for the whole property when shares_property_with is set"},
        "floor_area_m2": {"label": "Gross floor area as reported", "unit": "m²", "note": "floor_area_ft2 × 0.09290304"},
        "floor_area_year": {"label": "Year of the floor area, when the latest year did not report one"},
        "floor_area_flag": {"label": "Warning on the reported floor area", "note": "kept exactly as reported; GHG intensity is then left out"},
        "energy_star_score": {"label": "ENERGY STAR score", "unit": "1–100", "note": "only for property types EPA can score"},
        "site_eui": {"label": "Site energy use intensity", "unit": "kBtu/ft²"},
        "source_eui": {"label": "Source energy use intensity", "unit": "kBtu/ft²"},
        "ghg_tco2e": {"label": "Total greenhouse gas emissions", "unit": "t CO2e"},
        "ghg_kgco2e_per_ft2": {"label": "Greenhouse gas intensity", "unit": "kg CO2e/ft²", "note": "computed here: total GHG ÷ reported floor area, same year"},
        "ghg_kgco2e_per_m2": {"label": "Greenhouse gas intensity", "unit": "kg CO2e/m²", "note": "computed here: total GHG ÷ reported floor area, same year"},
        "water_kgal": {"label": "Water use, all sources", "unit": "thousand gallons"},
        "buildings_in_property": {"label": "Number of buildings in the reported property"},
        "year_built": {"label": "Year built as reported"},
        "energy_star_series": {"label": "ENERGY STAR score by year", "unit": "{year: score}"},
        "site_eui_series": {"label": "Site EUI by year", "unit": "{year: kBtu/ft²}"},
        "floor_area_ft2_series": {"label": "Reported floor area by year", "unit": "{year: ft²}", "note": "2018 published no reported floor area"},
        "other_properties": {"label": "Other reported properties on this footprint in the same year", "note": "e.g. separately reported condos; the headline record is the largest"},
        "shares_property_with": {"label": "Other model buildings matched to the same reported property", "note": "their values are the whole property's, not per footprint"},
        "property_main_building": {"label": "The largest model building of a shared property", "note": "the one to compare the reported floor area with"},
        "portfolio_manager_id": {"label": "EPA Portfolio Manager property ID"},
        "matched_by": {"label": "How the property was matched", "note": "opa, address, name (every distinctive word of the building's name in the reported name, within 250 m) or point (record point inside the footprint)"},
        "matched_opa": {"label": "OPA account number(s) that linked the property"},
    }
    coverage = {f: sum(1 for b in out.values() if f in b) for f in fields}
    coverage = {f: c for f, c in coverage.items() if c}
    fields = {f: v for f, v in fields.items() if f in coverage}
    yrs = sorted({b["year"] for b in out.values()})
    ser_years = sorted({int(y) for b in out.values() for y in b.get("site_eui_series", {})})
    doc = {
        "key": "energy",
        "title": "Energy benchmarking",
        "source": {
            "name": ("City of Philadelphia, Large Building Energy Benchmarking Data (Office of Sustainability): "
                     "owner self-reported via EPA ENERGY STAR Portfolio Manager, unaudited; Carto tables 2013-2017, "
                     "ArcGIS Online properties_reported_<year> 2018 on"),
            "url": PAGE_URL,
            "licence": LICENCE,
            "vintage": (f"Data years {min(years)}–{max(years)} (year as in the City's table names; the 2013 and 2014 "
                        f"tables are capped at 1,000 rows); latest year per building {yrs[0]}–{yrs[-1]}"),
            "fetched": dt.date.today().isoformat(),
        },
        "fields": fields,
        "buildings": dict(sorted(out.items(), key=lambda kv: int(kv[0]))),
        "missing": dict(sorted(missing.items(), key=lambda kv: int(kv[0]))),
        "coverage": coverage,
    }
    assert len(doc["buildings"]) + len(doc["missing"]) == n_b and not (doc["buildings"].keys() & doc["missing"].keys())
    OUT.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")) + "\n")

    by_how = defaultdict(int)
    for b in out.values():
        by_how[b["matched_by"]] += 1
    print(f"energy: {len(out)} of {n_b} buildings matched ({dict(by_how)}), series years {ser_years[0]}–{ser_years[-1]}, "
          f"headline years {dict(sorted((y, sum(1 for b in out.values() if b['year'] == y)) for y in yrs))}")
    print(f"  shared properties: {sum(1 for b in out.values() if 'shares_property_with' in b)} buildings; "
          f"several properties on one footprint: {sum(1 for b in out.values() if 'other_properties' in b)}")
    print(f"  wrote {OUT.relative_to(ROOT)} in {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
