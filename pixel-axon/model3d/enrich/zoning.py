"""Philadelphia zoning per building: the base district and the overlays over each footprint.

    .venv/bin/python model3d/enrich/zoning.py            # reads/writes data/center-city/model3d/enrich/

Input: <work>/enrich/_index.geojson (model3d/enrich_index.py). Output: <work>/enrich/zoning.json, keyed by building
index, in the shared enrichment shape (key, title, source, fields, rules, buildings, missing, coverage).

Source: the City's live zoning layers on ArcGIS Online (org fLeGjb7u4uXqeF9q, owner maps.phl.data, no key):
Zoning_BaseDistricts and Zoning_Overlays, queried with the box's envelope (outSR=4326, f=geojson, paged with
resultOffset). District long names come from the City's zoning_descriptions table.

Join (in metres, EPSG:26918): polygons are dissolved per district code / per overlay name, then each footprint's
area is split among them.
  - base district = the code covering the largest share of the footprint (zoning_share); a second code is kept
    when it covers more than SECOND_MIN of the footprint. The base-district layer leaves streets unzoned, so
    footprints that reach over the street line (or are clipped at the box edge) are partly outside every district:
    that share is reported above OUTSIDE_MIN, and a footprint with under MIN_SHARE in any district goes to missing.
  - overlays = every overlay (and supplemental control) covering more than OVERLAY_MIN of the footprint.

Rules: what each base district found in the box means, with the dimensional limits of Title 14 (§ 14-701, Tables
14-701-1/2/3) as the City Planning Commission's Zoning Quick Guide (Feb 2026) prints them, one cited page each.
Only limits that page states are kept; where it gives none (no height cap in CMX-3/4/5, for instance) the key is
left out rather than guessed. Overlays (/CTR etc.) can change any of these limits; the rules are base-district only.
"""

from __future__ import annotations

import datetime as dt
import json
import os
import time
from collections import defaultdict
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np
import requests
import shapely
from pyproj import Transformer
from shapely.geometry import shape
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[2]  # pixel-axon/
SITE = os.environ.get("SITE", "center-city")
ENRICH = ROOT / "data" / SITE / "model3d" / "enrich"
INDEX = ENRICH / "_index.geojson"
OUT = ENRICH / "zoning.json"

ORG = "https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services"
BASE = f"{ORG}/Zoning_BaseDistricts/FeatureServer/0"
OVER = f"{ORG}/Zoning_Overlays/FeatureServer/0"
DESC = f"{ORG}/zoning_descriptions/FeatureServer/0"
UA = {"User-Agent": "clm-enrich/1.0"}
METRIC = "EPSG:26918"  # UTM 18N, the model's CRS
PAD = 0.0005  # degrees added around the footprints' bounds for the envelope query (~50 m)
PAGE = 1000  # records per query page (the layers allow 2000)
MIN_SHARE = 0.10  # below this share in its largest district a footprint counts as street, not zoned land
SECOND_MIN = 0.10  # keep a second base district above this share of the footprint
OUTSIDE_MIN = 0.10  # report the share outside every district (street right-of-way) above this
OVERLAY_MIN = 0.10  # keep an overlay above this share of the footprint
TZ = ZoneInfo("America/New_York")

GUIDE = "https://www.phila.gov/media/20260213170558/ZONING-QUICK-GUIDE_feb-2026.pdf"
CODE_701 = "https://codelibrary.amlegal.com/codes/philadelphia/latest/philadelphia_pa/0-0-0-292909"  # § 14-701
SAME_OCC = "Buildings <= 5 stories with 1 or more dwelling units: 90%; others: 100%"
SAME_SIDE = "If used: buildings <= 4 stories with three or fewer dwelling units 5 ft; others 8 ft"

# Base-district limits, transcribed from the Zoning Quick Guide (Feb 2026), which reproduces Title 14's dimensional
# tables; the guide states that the Zoning Code governs where they differ. Percentages are of lot area.
RULES: dict[str, dict] = {
    "RSA-5": {"page": 10, "table": "Table 14-701-1 (Lower Density Residential Districts)",
              "intent": "Attached and semi-detached houses on individual lots",
              "limits": {"max_height_ft": 38,
                         "max_occupied_area": "Intermediate lot 75%; corner lot 80% (lots <= 45 ft deep exempt)",
                         "min_lot_width_ft": 16,
                         "min_lot_area_sqft": "960 in Council Districts 1, 2, 3, 5, 7; 1,440 in 4, 6, 8, 9, 10",
                         "min_rear_yard_ft": "9 (7 for lots <= 45 ft deep)",
                         "building_types": "Detached, semi-detached, attached"}},
    "RM-1": {"page": 16, "table": "Table 14-701-2 (Higher Density Residential Districts)",
             "intent": "Moderate- to high-density, multi-unit residential buildings",
             "limits": {"max_height_ft": 38,
                        "max_occupied_area": "Intermediate lot 75%; corner lot 80% (lots < 45 ft deep exempt)",
                        "min_lot_width_ft": 16, "min_lot_area_sqft": 1440,
                        "min_rear_yard_ft": "9 (7 for lots < 45 ft deep)",
                        "dwelling_unit_density": "360 sq ft of lot area per unit for the first 1,440 sq ft; "
                                                 "480 sq ft per unit beyond"}},
    "RM-4": {"page": 18, "table": "Table 14-701-2 (Higher Density Residential Districts)",
             "intent": "Moderate- to high-density, multi-unit residential buildings",
             "limits": {"max_far_pct": 350,
                        "max_occupied_area": "Intermediate lot 75%; corner lot 80%",
                        "min_lot_width_ft": 20, "min_lot_area_sqft": 2500,
                        "min_side_yard_ft": 5, "min_rear_yard_ft": "5 if used",
                        "bonus_far_pct": {"mixed_income_housing_moderate": 100, "mixed_income_housing_low": 175}}},
    "RMX-3": {"page": 20, "table": "Table 14-701-2 (Higher Density Residential Districts)",
              "intent": "Residential and mixed-use development, including master plan development",
              "limits": {"max_far_pct": 500, "max_occupied_area": SAME_OCC, "min_side_yard": SAME_SIDE,
                         "bonus_far_pct": {"mixed_income_housing_moderate": 150, "mixed_income_housing_low": 250}}},
    "CMX-1": {"page": 24, "table": "Table 14-701-3 (Commercial Districts)",
              "intent": "Neighborhood-serving retail and service uses, including pedestrian friendly retail "
                        "commercial corridors",
              "limits": {"dimensions": "Occupied area, building dimensions and height follow the most restrictive "
                                       "adjacent (residential) district (Table note [1])"}},
    "CMX-2": {"page": 26, "table": "Table 14-701-3 (Commercial Districts)",
              "intent": "Neighborhood-serving retail and service uses, including pedestrian friendly retail "
                        "commercial corridors",
              "limits": {"max_height_ft": 38,
                         "max_occupied_area": "Intermediate lot 75%; corner lot 80%",
                         "min_side_yard_ft": "5 if used",
                         "min_rear_yard": "The greater of 9 ft or 10% of lot depth",
                         "bonus_height_ft": {"mixed_income_housing_moderate": 7, "mixed_income_housing_low": 7}}},
    "CMX-3": {"page": 30, "table": "Table 14-701-3 (Commercial Districts)",
              "intent": "Community- and region-serving mixed use development, including retail and service uses",
              "limits": {"max_far_pct": 500,
                         "max_occupied_area": "Intermediate lot 75%; corner lot 80%",
                         "min_side_yard_ft": "8 if used, for buildings containing dwelling units",
                         "bonus_far_pct": {"mixed_income_housing_moderate": 150, "mixed_income_housing_low": 250,
                                           "green_building": "up to 100"},
                         "bonus_far_note": "FAR bonuses apply only in the Center City Commercial District Control "
                                           "Area (§ 14-502(2)(b)(.29)) and the Old City Residential Area, Bridge "
                                           "Approach"}},
    "CMX-4": {"page": 32, "table": "Table 14-701-3 (Commercial Districts)",
              "intent": "Community- and region-serving mixed use development, including retail and service uses",
              "limits": {"max_far_pct": 500, "max_occupied_area": SAME_OCC, "min_side_yard": SAME_SIDE,
                         "bonus_far_pct": {"public_art": 50, "public_space": "up to 200",
                                           "mixed_income_housing_moderate": 150, "mixed_income_housing_low": 250,
                                           "transit_improvements": "up to 200",
                                           "underground_parking_loading": 200, "green_building": "up to 200"}}},
    "CMX-5": {"page": 34, "table": "Table 14-701-3 (Commercial Districts)",
              "intent": "Mixed-use development in the central core area of Center City",
              "limits": {"max_far_pct": 1200,
                         "max_far_pct_far_map": 1600,
                         "max_far_far_map_note": "1600% for certain lots within the Center City/University City "
                                                 "FAR Map (the overlay 'Dimensional Standards - ... Floor Area "
                                                 "Ratio Map', § 14-701(3)(a))",
                         "max_occupied_area": SAME_OCC, "min_side_yard": SAME_SIDE,
                         "bonus_far_pct": {"public_art": 100, "public_space": "up to 400",
                                           "mixed_income_housing_moderate": 300, "mixed_income_housing_low": 400,
                                           "transit_improvements": "up to 400",
                                           "underground_parking_loading": 200, "green_building": "up to 400"}}},
    "SP-PO-A": {"page": 44, "table": None,
                "intent": "Preserve and protect lands set aside for park and open space use",
                "limits": {"dimensions": "Buildings, structures and improvements follow the dimensional "
                                         "regulations of the most restrictive adjacent district"}},
}


def get(url: str, params: dict, tries: int = 6) -> dict:
    """GET one ArcGIS REST call (JSON or GeoJSON), retrying with exponential backoff."""
    err = ""
    for k in range(tries):
        try:
            r = requests.get(url, params=params, headers=UA, timeout=120)
            if r.status_code == 200:
                d = r.json()
                if "error" not in d:
                    return d
                err = f"ArcGIS error: {d['error']}"
            else:
                err = f"HTTP {r.status_code}: {r.text[:200]}"
        except (requests.RequestException, ValueError) as e:
            err = repr(e)
        wait = 2 ** k
        print(f"  retry {k + 1}/{tries} in {wait}s ({err})")
        time.sleep(wait)
    raise RuntimeError(f"{url} failed after {tries} tries: {err}")


def query_box(layer: str, bbox: tuple[float, float, float, float]) -> list[dict]:
    """Every feature of `layer` intersecting the lon/lat envelope, as GeoJSON features (EPSG:4326)."""
    env = {"xmin": bbox[0], "ymin": bbox[1], "xmax": bbox[2], "ymax": bbox[3], "spatialReference": {"wkid": 4326}}
    feats: list[dict] = []
    while True:
        d = get(f"{layer}/query", {
            "geometry": json.dumps(env), "geometryType": "esriGeometryEnvelope", "inSR": 4326,
            "spatialRel": "esriSpatialRelIntersects", "outFields": "*", "returnGeometry": "true",
            "outSR": 4326, "orderByFields": "objectid", "resultOffset": len(feats), "resultRecordCount": PAGE,
            "f": "geojson"})
        page = d.get("features", [])
        feats += page
        more = (d.get("properties") or {}).get("exceededTransferLimit") or d.get("exceededTransferLimit")
        if not page or (len(page) < PAGE and not more):
            return feats


def ny_date(ms: int | None) -> str | None:
    return dt.datetime.fromtimestamp(ms / 1000, TZ).date().isoformat() if ms else None


def last_edit(layer: str) -> str | None:
    e = get(layer, {"f": "json"}).get("editingInfo") or {}
    return ny_date(e.get("dataLastEditDate") or e.get("lastEditDate"))


def descriptions() -> dict[str, str]:
    d = get(f"{DESC}/query", {"where": "1=1", "outFields": "new_code,code_description", "returnGeometry": "false",
                              "f": "json"})
    return {f["attributes"]["new_code"]: f["attributes"]["code_description"] for f in d["features"]}


def dissolve(feats: list[dict], key, to_m) -> dict[str, shapely.Geometry]:
    """Union the features' polygons (projected to metres) per key(properties)."""
    parts: dict[str, list] = defaultdict(list)
    for f in feats:
        if f.get("geometry"):
            parts[key(f["properties"])].append(shapely.make_valid(to_m(shape(f["geometry"]))))
    return {k: shapely.union_all(v) for k, v in parts.items()}


def shares(fp: shapely.Geometry, polys: dict[str, shapely.Geometry], tree: STRtree, keys: list[str]) -> dict:
    a = fp.area
    out = {}
    for i in tree.query(fp):
        s = fp.intersection(polys[keys[i]]).area / a
        if s > 0:
            out[keys[i]] = s
    return out


def main() -> None:
    idx = json.loads(INDEX.read_text())["features"]
    n = len(idx)
    tr = Transformer.from_crs("EPSG:4326", METRIC, always_xy=True)

    def to_m(g: shapely.Geometry) -> shapely.Geometry:
        return shapely.transform(g, lambda xy: np.column_stack(tr.transform(xy[:, 0], xy[:, 1])))

    fps = {f["properties"]["index"]: shapely.make_valid(to_m(shape(f["geometry"]))) for f in idx}
    b = shapely.total_bounds([shape(f["geometry"]) for f in idx])
    bbox = (b[0] - PAD, b[1] - PAD, b[2] + PAD, b[3] + PAD)

    print("fetching base districts, overlays, district names ...")
    base = query_box(BASE, bbox)
    over = query_box(OVER, bbox)
    names = descriptions()
    v_base, v_over = last_edit(BASE), last_edit(OVER)
    print(f"  {len(base)} base district polygons, {len(over)} overlay polygons")

    # one row of attributes per district code / overlay name
    base_attr = {f["properties"]["long_code"]: f["properties"] for f in base}
    over_attr = {f["properties"]["overlay_name"]: f["properties"] for f in over}
    bpoly = dissolve(base, lambda p: p["long_code"], to_m)
    opoly = dissolve(over, lambda p: p["overlay_name"], to_m)
    bkeys, okeys = list(bpoly), list(opoly)
    btree, otree = STRtree([bpoly[k] for k in bkeys]), STRtree([opoly[k] for k in okeys])
    zoned = shapely.union_all(list(bpoly.values()))  # everything inside some base district (streets are not)

    buildings: dict[str, dict] = {}
    missing: dict[str, str] = {}
    for i in range(n):
        fp = fps.get(i)
        if fp is None or fp.is_empty or fp.area <= 0:
            missing[str(i)] = "no usable footprint in the building index"
            continue
        bs = sorted(shares(fp, bpoly, btree, bkeys).items(), key=lambda kv: -kv[1])
        if not bs or bs[0][1] < MIN_SHARE:
            near = f"; {bs[0][0]} covers {bs[0][1]:.1%}" if bs else ""
            missing[str(i)] = ("footprint lies outside every zoning base district polygon (street right-of-way, "
                               f"which the zoning map leaves unzoned){near}")
            continue
        code, s = bs[0]
        outside = 1 - fp.intersection(zoned).area / fp.area
        p = base_attr[code]
        rec: dict = {"zoning": code}
        if names.get(code):
            rec["zoning_name"] = names[code]
        rec["zoning_group"] = p.get("zoninggroup")
        rec["zoning_share"] = round(min(s, 1.0), 3)
        if len(bs) > 1 and bs[1][1] > SECOND_MIN:
            rec["zoning_2"] = bs[1][0]
            rec["zoning_2_share"] = round(min(bs[1][1], 1.0), 3)
        if outside > OUTSIDE_MIN:
            rec["zoning_outside_share"] = round(outside, 3)
        if p.get("pending") == "Yes":
            rec["zoning_pending_bill"] = p.get("pendingbill")
        ov = sorted(k for k, v in shares(fp, opoly, otree, okeys).items() if v > OVERLAY_MIN)
        if ov:
            rec["overlays"] = ov
        buildings[str(i)] = rec

    # rules for every district code the buildings use
    used = sorted({r[k] for r in buildings.values() for k in ("zoning", "zoning_2") if k in r})
    rules = {}
    for code in used:
        r = RULES.get(code)
        entry = {"name": names.get(code) or code, "group": base_attr[code].get("zoninggroup")}
        if r:
            entry["intent"] = r["intent"]
            if r["table"]:
                entry["code_section"] = f"Phila. Code § 14-701, {r['table']}"
                entry["code_url"] = CODE_701
            entry["limits"] = r["limits"]
            entry["source"] = f"{GUIDE}#page={r['page']}"
        else:
            entry["limits"] = {}
            entry["source"] = DESC
            entry["note"] = "no dimensional limits transcribed for this district"
        rules[code] = entry

    # overlay notes: pending amendments and sunsets, from the layer's own attributes
    used_ov = sorted({o for r in buildings.values() for o in r.get("overlays", [])})
    flags = []
    for o in used_ov:
        a = over_attr[o]
        if a.get("pending") == "Yes":
            flags.append(f"'{o}' has a pending amendment (bill {a.get('pendingbill')})")
        if a.get("sunset_date"):
            flags.append(f"'{o}' sunsets {ny_date(a['sunset_date'])} (bill {a.get('sunsetbillnum')})")

    fields = {
        "zoning": {"label": "Base zoning district",
                   "note": "The district covering the largest share of the footprint. Overlays (e.g. /CTR) can "
                           "change its use and bulk rules; see rules for the base limits."},
        "zoning_name": {"label": "District name"},
        "zoning_group": {"label": "District group"},
        "zoning_share": {"label": "Share of footprint in that district", "unit": "fraction"},
        "zoning_2": {"label": "Second base district",
                     "note": f"Only when it covers more than {SECOND_MIN:.0%} of the footprint (split-zoned)."},
        "zoning_2_share": {"label": "Share of footprint in the second district", "unit": "fraction"},
        "zoning_outside_share": {"label": "Share of footprint outside any district", "unit": "fraction",
                                 "note": f"Only above {OUTSIDE_MIN:.0%}. The zoning map leaves streets unzoned; this "
                                         "is the part of the footprint over the street line or cut by the box "
                                         "edge."},
        "zoning_pending_bill": {"label": "Pending rezoning bill"},
        "overlays": {"label": "Zoning overlays and supplemental controls",
                     "note": f"Every overlay covering more than {OVERLAY_MIN:.0%} of the footprint, by name, from "
                             f"{OVER}. Absent = none. Each carries its code section in the layer."
                             + (" " + "; ".join(flags) + "." if flags else "")},
    }
    coverage = {k: sum(k in r for r in buildings.values()) for k in fields}
    fields = {k: v for k, v in fields.items() if coverage[k]}
    coverage = {k: c for k, c in coverage.items() if c}

    vintage = v_base if v_base == v_over else f"base districts {v_base}; overlays {v_over}"
    doc = {
        "key": "zoning",
        "title": "Zoning",
        "source": {
            "name": "City of Philadelphia, Zoning Base Districts and Zoning Overlays (ArcGIS Online, maps.phl.data); "
                    "district limits from Title 14 via the City Planning Commission's Zoning Quick Guide (Feb 2026)",
            "url": BASE,
            "licence": "City of Philadelphia open data, provided as is without warranty (ArcGIS item licence)",
            "vintage": vintage,
            "fetched": dt.date.today().isoformat(),
        },
        "fields": fields,
        "rules": rules,
        "buildings": buildings,
        "missing": missing,
        "coverage": coverage,
    }
    assert len(buildings) + len(missing) == n and not set(buildings) & set(missing)
    OUT.write_text(json.dumps(doc, indent=1, ensure_ascii=False))

    by = defaultdict(int)
    for r in buildings.values():
        by[r["zoning"]] += 1
    print(f"wrote {OUT}: {len(buildings)} buildings, {len(missing)} missing")
    print("  base:", dict(sorted(by.items(), key=lambda kv: -kv[1])))
    print("  split-zoned (> 10% in a second district):", coverage.get("zoning_2", 0))
    print("  overlays used:", len(used_ov))


if __name__ == "__main__":
    main()
