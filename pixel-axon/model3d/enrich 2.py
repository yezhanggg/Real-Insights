"""Merge the enrichment fetchers' files into one record per building: buildings_detail.json, for the pinned card.

    SITE=center-city .venv/bin/python model3d/enrich.py

Reads <work>/buildings.json (the model's buildings, index = position) and <work>/enrich/<source>.json, each
{key, title, source{name,url,licence,vintage,fetched}, fields{f:{label,unit,note}}, buildings{"<i>":{...}},
missing{"<i>": reason}}. Writes <work>/buildings_detail.json and the viewer's copy <web>/buildings_detail.json:

    {
      "site", "generated",
      "sources":  {<key>: {title, name, url, licence, vintage, fetched, fields{f: {label, unit?, note?}}}},
      "overlays": [zoning overlay names]       (zoning.overlays holds indexes into it, to keep the file small)
      "zoning_rules": {district: {...}},       (what each base district allows, from zoning.json)
      "buildings": [ {                         (one per building, buildings.json order)
          "name": {"v", "src", "how", "other": [[name, src], ...]},
          <key>: {...the CORE source fields...}          (the rest, and {"_m": index into "reasons"} for a missing
                                                           section, are in buildings_detail_more.json)
      } ]
    }

Every section is named by its source key, so every value shown traces to sources[key] (name, licence, vintage)
and sources[key].fields[f] (what the value means, how it was derived). A section absent from a record means the
source has no entry for that building at all; a missing one keeps the fetcher's reason in "_m".

Names: the City names in buildings.json have known errors, so the display name is chosen with a recorded source:
a Wikidata label matched by an OSM wikidata tag or by the item's point inside the footprint, then the OSM name,
then the model's name (City footprint building_name, else OSM, as buildings.py picked it). The rest are kept as
"other" names. Owner names never enter this file (the fetchers do not carry them; checked below).
"""

from __future__ import annotations

import json
import re
import sys
from collections import Counter
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import WEB, WORK  # noqa: E402

SECTIONS = ["opa", "assessments", "sales", "permits", "violations", "zoning", "historic", "energy", "osm", "wikidata",
            "licences", "certificates", "city", "pwd", "census", "overture_places", "overture_buildings", "structures"]

# Two files. buildings_detail.json (prefetched a few seconds after the model is up) holds only what the hover tooltip,
# the card's header, badges and Overview need: the CORE fields below, the display name and the checks. Everything
# else, with every missing reason, is in buildings_detail_more.json (same order, same section keys), fetched the
# first time a building is pinned and merged into the same records by web/src/model/detail.ts.
CORE = {
    "opa": {"use", "use_value_share", "use_conflict", "stories", "year_built", "year_built_estimated",
            "livable_area_sqft", "market_value"},
    "zoning": {"zoning", "zoning_name"},
    "osm": {"height", "building_levels"},
    "wikidata": {"built_year", "opened_year", "match"},
    "historic": {"nrhp_nhl", "nrhp_listed", "on_philadelphia_register", "phila_register_individual"},
    "violations": {"violations_open", "unsafe", "imminently_dangerous"},
    "energy": {"energy_star_score"},
    "city": {"public_owner", "public_value_share", "facility_city_owned", "vacant_indicator"},
}
# Sections where a false flag says nothing an absent one does not: false values are dropped (absent = false).
DROP_FALSE = {"opa", "permits", "osm", "energy", "violations", "licences", "pwd", "overture_buildings", "structures"}

# Fields dropped to keep the file lean: duplicates of another field (codes next to their labels, m2 next to ft2
# that the card converts itself), internal join keys and series the card does not draw.
DROP = {
    "opa": {"exterior_condition", "interior_condition", "livable_area_m2", "land_area_m2", "last_sale_parcel",
            "last_sale_date", "last_sale_price", "last_sale_scope"},  # sales.json carries the deeds
    "assessments": {"first_year", "latest_year"},  # in market_value_by_year's packed form
    "energy": {"floor_area_ft2_series", "matched_opa", "portfolio_manager_id", "floor_area_m2", "ghg_kgco2e_per_m2"},
    "zoning": {"zoning_name", "zoning_group"},  # in zoning_rules (kept when a district has no rule)
}
RECENT_PERMITS = 3
SCOPE_CHARS = 80
TOP_VIOLATIONS = 3
# Lists of small records are stored as rows (arrays) in this column order, to keep the file lean.
PACKED = {
    ("permits", "recent"): ["date", "type", "scope", "status", "number"],
    ("violations", "violations_top"): ["title", "code", "count"],
    ("violations", "violations_recent"): ["date", "code", "title", "status"],
}
# Repeated single strings, stored as indexes into "terms" too.
INTERNED = {
    "opa": ["category", "building_description", "building_description_new", "exterior_condition_label",
            "interior_condition_label", "quality_grade", "match"],
    "energy": ["property_type", "matched_by"],
    "violations": ["matched_by"],
    "osm": ["building", "roof_shape", "building_material"],
    "pwd": ["billing_class"],
    "city": ["facility_type", "facility_use"],
    "overture_buildings": ["subtype", "class", "source", "height_source", "facade_material", "roof_shape"],
    "structures": ["occ_cls", "prim_occ", "sec_occ", "source", "height_source"],
}
SHPO_URL = "https://share.phmc.pa.gov/pashare/resources/view/"
NAME_KEYS = {"owner", "owner_1", "owner_2", "grantor", "grantee", "grantors", "grantees", "mailing_address"}


def cut(text: str | None) -> str | None:
    if not text or len(text) <= SCOPE_CHARS:
        return text
    return text[: SCOPE_CHARS - 1].rstrip() + "…"


def load(key: str) -> dict:
    p = WORK / "enrich" / f"{key}.json"
    if not p.exists():
        print(f"  {key}: no {p.name}, section left out")
        return {}
    return json.loads(p.read_text())


REASONS: dict[str, int] = {}  # missing reasons, in the second file
TERMS: dict[str, int] = {}  # repeated short strings (permit kinds and statuses, violation codes and titles)


def term(text):
    """An index into the top-level "terms" list for a string that repeats across buildings."""
    return TERMS.setdefault(text, len(TERMS)) if isinstance(text, str) else text


def strip(key: str, rec: dict, rules: dict, overlays: dict[str, int], districts: dict[tuple, int]) -> dict:
    out = {k: v for k, v in rec.items() if k not in DROP.get(key, ())}
    if key in DROP_FALSE:
        out = {k: v for k, v in out.items() if v is not False}
    bad = NAME_KEYS & set(out)
    if bad:
        raise SystemExit(f"{key}: personal-name field(s) {sorted(bad)} in a record; refusing to publish them")
    for f in INTERNED.get(key, ()):
        if isinstance(out.get(f), str):
            out[f] = term(out[f])
    if key == "historic":  # every flag is known for every building: keep only the true ones (absent = false)
        out = {k: v for k, v in out.items() if v is not False}
        # districts repeat on hundreds of buildings: store an index into the top-level "districts" list
        if out.get("nrhp_district"):
            t = ("nrhp", out.pop("nrhp_district"), out.pop("nrhp_district_refnum", None), out.pop("nrhp_district_listed", None))
            out["nrhp_district"] = districts.setdefault(t, len(districts))
        if out.get("local_historic_district"):
            t = ("local", out.pop("local_historic_district"), None, out.pop("local_historic_district_designated", None))
            out["local_historic_district"] = districts.setdefault(t, len(districts))
        if str(out.get("pa_shpo_url", "")).startswith(SHPO_URL):
            out["pa_shpo_url"] = out["pa_shpo_url"][len(SHPO_URL):]
    elif key == "assessments" and isinstance(out.get("market_value_by_year"), dict):
        ys = sorted(int(y) for y in out["market_value_by_year"])
        out["market_value_by_year"] = [ys[0]] + [out["market_value_by_year"].get(str(y)) for y in range(ys[0], ys[-1] + 1)]
    elif key == "opa" and out.get("building_description_new"):
        out.pop("building_description", None)
    elif key == "violations":
        if out.get("violations_top"):
            out["violations_top"] = [[term(r.get("title")), term(r.get("code")), r.get("count")] for r in out["violations_top"][:TOP_VIOLATIONS]]
        if out.get("violations_recent"):
            out["violations_recent"] = [[r.get("date"), term(r.get("code")), term(r.get("title")), term(r.get("status"))] for r in out["violations_recent"]]
    elif key == "zoning":
        if out.get("zoning") not in rules:
            out["zoning_name"] = rec.get("zoning_name")
            out["zoning_group"] = rec.get("zoning_group")
        if "overlays" in out:
            out["overlays"] = [overlays.setdefault(o, len(overlays)) for o in out["overlays"]]
    elif key == "permits" and out.get("recent"):  # packed rows: see PACKED
        out["recent"] = [
            [r.get("date"), term(r.get("type")), cut(r.get("scope")), term(r.get("status")), r.get("number")]
            for r in out["recent"][:RECENT_PERMITS]
        ]
    if key == "permits" and isinstance(out.get("by_kind"), dict):
        out["by_kind"] = [[term(k), v] for k, v in out["by_kind"].items()]
    if key == "overture_places" and out.get("names"):
        out["names"] = [[n, term(c)] for n, c in out["names"]]
    if key == "overture_places" and isinstance(out.get("by_group"), dict):
        out["by_group"] = [[term(k), v] for k, v in out["by_group"].items()]
    if key == "licences" and isinstance(out.get("active_by_group"), dict):
        out["active_by_group"] = [[term(k), v] for k, v in out["active_by_group"].items()]
    return out


def split_more(key: str, rec: dict) -> tuple[dict, dict]:
    """(what stays in the first file, what goes to buildings_detail_more.json)."""
    core = CORE.get(key, set())
    return {k: v for k, v in rec.items() if k in core}, {k: v for k, v in rec.items() if k not in core}


# ---------------------------------------------------------------- cross-source checks
# Heights, storeys, year built and address are compared across sources. A disagreement is listed (checks.c); the
# displayed value is replaced (checks.fix) only when one source is clearly wrong: two independent sources agree with
# each other and not with it. Every fix keeps the value it replaces, the sources it rests on and why.
H_TOL_M, H_TOL = 6.0, 0.2  # a height conflict: more than 6 m and 20 % apart
H_AGREE = 0.1  # two sources "agree" within 10 %
STOREY_M = (2.4, 6.5)  # plausible metres a storey (lidar height over storeys)
YEAR_TOL = 3


def _street(a):
    sys.path.insert(0, str(Path(__file__).resolve().parent / "enrich"))
    from opa import parse_address  # noqa: E402

    if not a:
        return None
    t = " ".join(str(a).upper().split())
    for x, y in (("BEN FRANKLIN", "BENJAMIN FRANKLIN"), ("JFK BLVD", "JOHN F KENNEDY BLVD"), (" AVENUE", " AVE"),
                 (" STREET", " ST"), (" BOULEVARD", " BLVD"), (" PLACE", " PL"), (" SQUARE", " SQ")):
        t = t.replace(x, y)
    return parse_address(t)


def _far(a: float, b: float) -> bool:
    return abs(a - b) > max(H_TOL_M, H_TOL * max(a, b))


def _agree(a: float, b: float) -> bool:
    return abs(a - b) <= H_AGREE * max(a, b)


def check(i: int, model: dict, raw: dict) -> dict:
    """Conflicts and fixes for one building, from the fetchers' own (unstripped) records."""
    opa, osm, wd = raw.get("opa") or {}, raw.get("osm") or {}, raw.get("wikidata") or {}
    ob = raw.get("overture_buildings") or {}
    wd_here = wd.get("match") in ("osm", "point")  # the item is this building, not one nearby
    conflicts: list[list[str]] = []
    fix: dict = {}
    # ---- height: the model's lidar height against OSM, Wikidata and Overture (when Overture's height is not OSM's)
    H = model.get("height_m") or 0
    others = []
    if osm.get("height"):
        others.append(("osm", float(osm["height"])))
    if wd_here and wd.get("height_m"):
        others.append(("wikidata", float(wd["height_m"])))
    # Overture's own heights are not used here: where they are not OSM's they are USGS lidar heights that run 11 %
    # above ours at the median (another method, older flights) or Microsoft ML estimates that run 72 % below; the
    # card shows them, with their difference, under Cross-check.
    far = [(k, h) for k, h in others if H > 0 and _far(H, h)]
    for k, h in far:
        conflicts.append(["height", f"{k} {h:.0f} m vs lidar {H:.0f} m"])
    if model.get("source") == "lidar" and len(far) >= 2:
        pairs = [(a, b) for x, a in enumerate(far) for b in far[x + 1:] if _agree(a[1], b[1])]
        if pairs:
            a, b = pairs[0]
            v = round((a[1] + b[1]) / 2, 1)
            fix["height_m"] = [v, f"{a[0]}+{b[0]}", f"{a[0]} {a[1]:.0f} m and {b[0]} {b[1]:.0f} m agree; the lidar's {H:.0f} m does not (a part outside the footprint, or built after the 2024 flight)"]
    Hd = fix.get("height_m", [H])[0]
    # ---- storeys: plausible against the (checked) height
    ok = lambda n: bool(n) and Hd > 0 and STOREY_M[0] <= Hd / n <= STOREY_M[1]  # noqa: E731
    cands = []
    if wd_here and wd.get("floors"):
        cands.append(("wikidata", int(wd["floors"])))
    if osm.get("building_levels"):
        cands.append(("osm", int(float(osm["building_levels"]))))
    if ob.get("num_floors") and ob.get("height_source") not in (None, "OpenStreetMap") and ob.get("source") != "OpenStreetMap":
        cands.append(("overture", int(ob["num_floors"])))
    st = opa.get("stories")
    if st and Hd > 0 and not ok(st) and Hd >= 8:
        good = [(k, n) for k, n in cands if ok(n)]
        conflicts.append(["stories", f"OPA {st} storeys for {Hd:.0f} m ({Hd / st:.1f} m a storey)"])
        if good:
            k, n = good[0]
            fix["stories"] = [n, k, f"OPA's {st} gives {Hd / st:.1f} m a storey for a {Hd:.0f} m building; {k}'s {n} gives {Hd / n:.1f} m"]
    elif st:
        for k, n in cands:
            if abs(n - st) > max(2, 0.15 * st):
                conflicts.append(["stories", f"{k} {n} vs OPA {st}"])
    # ---- year built: OPA against Wikidata (on the building) and OSM start_date
    y = opa.get("year_built")
    ys = []
    if wd_here and (wd.get("built_year") or wd.get("opened_year")):
        ys.append(("wikidata", int(wd.get("built_year") or wd.get("opened_year"))))
    m = re.match(r"^~?(\d{4})", str(osm.get("start_date") or ""))
    if m:
        ys.append(("osm", int(m.group(1))))
    if y:
        far_y = [(k, v) for k, v in ys if abs(v - y) > YEAR_TOL]
        for k, v in far_y:
            conflicts.append(["year", f"{k} {v} vs OPA {y}{' (estimated)' if opa.get('year_built_estimated') else ''}"])
        agree = [(a, b) for x, a in enumerate(far_y) for b in far_y[x + 1:] if abs(a[1] - b[1]) <= 2]
        if agree or (far_y and opa.get("year_built_estimated")):
            k, v = (agree[0][0] if agree else far_y[0])
            why = (f"{agree[0][0][0]} {agree[0][0][1]} and {agree[0][1][0]} {agree[0][1][1]} agree" if agree
                   else f"OPA's {y} is flagged as an estimate")
            fix["year_built"] = [v, k if not agree else f"{agree[0][0][0]}+{agree[0][1][0]}", f"{why}; OPA says {y}"]
    # ---- address: the City footprint's address against the main OPA record's
    a, b = _street(model.get("address")), _street(opa.get("main_address"))
    if a and b:
        if a[2] != b[2]:
            conflicts.append(["address", f"footprint {model['address']} vs OPA {opa['main_address'].title()} (another street: a corner or through lot?)"])
        elif not (a[0] <= b[1] and b[0] <= a[1]) and min(abs(a[0] - b[1]), abs(b[0] - a[1])) > 20:
            conflicts.append(["address", f"footprint {model['address']} vs OPA {opa['main_address'].title()} (numbers apart)"])
    elif not model.get("address") and opa.get("main_address"):
        fix["address"] = [opa["main_address"].title(), "opa", "the footprint has no address; the main OPA record's"]
    out = {}
    if conflicts:
        out["c"] = conflicts
    if fix:
        out["fix"] = fix
    return out


# Checked by hand: an upstream name that is wrong, the name to show instead, and why (the source stays recorded)
NAME_FIXES = {
    662: ("Historical Society of Pennsylvania", "model", "OSM spells it 'Pennsylvaina'; the City's name is right"),
    # The City footprint still carries the old filling station's name, and OPA still records vacant land, but the
    # 2024 lidar shows a ~78 m structure on the lot; no source names it yet, so the address is shown instead.
    758: ("2000-24 Arch St", "model", "the City's name 'Gulf Gasoline Station' is out of date: the 2024 lidar shows a ~78 m structure here"),
}


def pick_name(i: int, model: dict, wd: dict | None, osm: dict | None) -> dict:
    """The display name and where it came from; the others are kept, each with its source."""
    cands: list[tuple[str, str, str]] = []  # (name, src, how)
    if i in NAME_FIXES:
        n, src, why = NAME_FIXES[i]
        cands.append((n, src, "fixed: " + why))
    if wd and wd.get("label") and wd.get("match") in ("osm", "point"):
        cands.append((wd["label"], "wikidata", "wd-" + wd["match"]))
    if osm and osm.get("osm_name"):
        cands.append((osm["osm_name"], "osm", "osm"))
    if (model.get("name") or "").strip():
        cands.append((model["name"].strip(), "model", "model"))
    if wd and wd.get("label") and wd.get("match") not in ("osm", "point"):
        cands.append((wd["label"], "wikidata", "wd-near"))
    for n in (osm or {}).get("alt_names") or []:
        cands.append((n, "osm", "osm-alt"))
    for n in (osm or {}).get("old_names") or []:
        cands.append((n, "osm", "osm-old"))
    if not cands:
        return {"v": None, "src": None}
    v, src, how = cands[0]
    seen, other = {v.casefold()}, []
    for n, s, _h in cands[1:]:
        if n.casefold() not in seen:
            seen.add(n.casefold())
            other.append([n, s])
    out = {"v": v, "src": src, "how": how}
    if other:
        out["other"] = other
    return out


def main() -> None:
    model = json.loads((WORK / "buildings.json").read_text())
    n = len(model)
    files = {k: load(k) for k in SECTIONS}
    files = {k: d for k, d in files.items() if d}
    rules = files.get("zoning", {}).get("rules", {})

    credits = []
    mj = WEB / "model.json"
    if mj.exists():
        credits = json.loads(mj.read_text()).get("credits") or []
    sources: dict[str, dict] = {
        "model": {
            "title": "The 3D model",
            "name": "Pixel Axon model: City of Philadelphia L&I building footprints (plus Overture, OSM or lidar outlines for the buildings they miss); heights from the USGS 3DEP lidar (2024)",
            "url": "https://opendataphilly.org/datasets/buildings/",
            "licence": "City of Philadelphia open data terms; USGS 3DEP lidar public domain",
            "vintage": "lidar flown 2024-12-17 to 2025-04-02",
            "fields": {
                "height_m": {"label": "Height", "unit": "m", "note": "Measured: highest lidar roof return above the footprint's ground (2024 lidar)."},
                "name": {"label": "Name in the model", "note": "City footprint building_name, else the OSM name (buildings.py)."},
                "footprint": {"label": "Footprint", "note": "Buildings the City footprints miss (model3d/footprints.py): raised in the 2024 lidar, checked against the City's April 2025 aerial photo, outlined by Overture Maps (2026-11-18 release; OpenStreetMap or Microsoft ML outlines) or OSM minus the City footprints, else vectorised from the lidar. part_of: the City building whose edge or court it is."},
                "footprint_note": {"label": "Footprint edit", "note": "A City footprint edited from the 2024 lidar (model3d/footprints.py): a taller neighbour's roof that reaches up to 4 m inside a low building's City footprint, along their shared edge, is moved to the neighbour's footprint."},
            },
            "credits": [c for c in credits if "footprint" in c or "lidar" in c],
        },
        "name": {
            "title": "Display name",
            "name": "Chosen here from Wikidata, OpenStreetMap and the model's City name",
            "url": "",
            "licence": "Wikidata CC0; OpenStreetMap ODbL 1.0; City of Philadelphia open data terms",
            "vintage": date.today().isoformat(),
            "fields": {"v": {"label": "Name", "note": "Wikidata label when the item is tagged on the OSM building or its point is inside the footprint; else the OSM name; else the model's (City) name. 'how' says which won: wd-osm (Wikidata item tagged on the OSM building), wd-point (its point inside the footprint), osm (OSM name), model (the model's name). 'other' keeps the rest as [name, source]."}},
        },
    }
    sources["checks"] = {
        "title": "Cross-source checks",
        "name": "Computed here (model3d/enrich.py) from the model's lidar height and the OPA, OSM, Wikidata and Overture records",
        "url": "",
        "licence": "Derived from the sources it compares",
        "vintage": date.today().isoformat(),
        "fields": {
            "c": {"label": "Disagreements", "note": f"[kind, what disagrees]: heights more than {H_TOL_M:.0f} m and {H_TOL * 100:.0f} % apart; (lidar vs OSM and Wikidata; Overture's heights are shown, not used, as their methods differ); storeys giving less than {STOREY_M[0]} or more than {STOREY_M[1]} m a storey, or other sources more than 2 floors off; years more than {YEAR_TOL} apart; a footprint address on another street than the main OPA record's."},
            "fix": {"label": "Values corrected for display", "note": "{field: [value shown, sources, why]}: only where two independent sources agree with each other and not with the value replaced (height, storeys, year), or OPA flags its year as an estimate, or the footprint has no address. The replaced value stays on the card."},
            "height_m": {"label": "Checked height", "unit": "m"},
            "stories": {"label": "Checked storeys"},
            "year_built": {"label": "Checked year built"},
            "address": {"label": "Address (from OPA)"},
        },
    }
    for k, d in files.items():
        s = d.get("source", {})
        sources[k] = {
            "title": d.get("title", k),
            **{f: s.get(f) for f in ("name", "url", "licence", "vintage", "fetched")},
            "fields": {f: {kk: vv for kk, vv in meta.items() if vv} for f, meta in d.get("fields", {}).items() if f not in DROP.get(k, ())},
        }
    notes = {
        ("historic", "nrhp_district"): "Index into the top-level 'districts' list (name, NRHP reference number, listing date).",
        ("historic", "local_historic_district"): "Index into the top-level 'districts' list (name, designation date).",
        ("historic", "pa_shpo_url"): f"PA-SHARE resource id: {SHPO_URL}<id>.",
        ("assessments", "market_value_by_year"): "Packed: [first tax year, value that year, the next year, ...]; null = no value that year.",
    }
    for (k, f), cols in PACKED.items():
        notes[(k, f)] = ("Packed rows: [" + ", ".join(cols) + "]; type, status, code and title are indexes into the top-level 'terms' list."
                         + (f" Scope cut to {SCOPE_CHARS} characters." if f == "recent" else ""))
    for k, fs in INTERNED.items():
        for f in fs:
            notes[(k, f)] = "Stored as an index into the top-level 'terms' list."
    notes[("permits", "by_kind")] = "Packed rows: [kind (index into 'terms'), permits]."
    notes[("overture_places", "names")] = "Rows [name, category (index into 'terms')]."
    notes[("overture_places", "by_group")] = "Packed rows: [kind (index into 'terms'), places]."
    notes[("licences", "active_by_group")] = "Packed rows: [kind (index into 'terms'), active licences]."

    for (k, f), extra in notes.items():
        if k in sources and f in sources[k]["fields"]:
            meta = sources[k]["fields"][f]
            meta["note"] = (meta.get("note", "") + " " + extra).strip()
    if "census" in files:
        sources["census"]["tract_fields"] = files["census"].get("tract_fields", {})
    if "zoning" in files:
        sources["zoning"]["fields"]["overlays"]["note"] = (
            sources["zoning"]["fields"]["overlays"].get("note", "") + " Stored as indexes into the top-level 'overlays' list."
        ).strip()

    overlays: dict[str, int] = {}
    districts: dict[tuple, int] = {}
    out, more, cov, name_src, changed = [], [], Counter(), Counter(), Counter()
    conflict_rows: list[dict] = []
    fixes: Counter = Counter()
    changes = []
    for i in range(n):
        key = str(i)
        rec: dict = {}
        extra: dict = {}
        for k, d in files.items():
            b, m = d.get("buildings", {}), d.get("missing", {})
            if key in b:
                core, heavy = split_more(k, strip(k, b[key], rules, overlays, districts))
                if core:
                    rec[k] = core
                extra[k] = heavy
                cov[k] += 1
            elif key in m:
                extra[k] = {"_m": REASONS.setdefault(m[key], len(REASONS))}  # reasons repeat: index into "reasons"
        more.append(extra)
        ck = check(i, model[i], {k: d.get("buildings", {}).get(key) for k, d in files.items()})
        if ck:
            rec["checks"] = ck
            for kind, text in ck.get("c", []):
                conflict_rows.append({"index": i, "kind": kind, "text": text})
            for f, (v, src, why) in ck.get("fix", {}).items():
                fixes[f] += 1
                conflict_rows.append({"index": i, "kind": "fix:" + f, "text": f"{v} from {src}: {why}"})
        wd = files.get("wikidata", {}).get("buildings", {}).get(key)
        osm = files.get("osm", {}).get("buildings", {}).get(key)
        nm = pick_name(i, model[i], wd, osm)
        rec = {"name": nm, **rec}
        name_src[nm["src"] or "none"] += 1
        city = (model[i].get("name") or "").strip()
        if nm["v"] and nm["v"] != city:
            changed[nm["src"]] += 1
            changes.append((i, city or "(none)", nm["v"], nm["src"]))
        out.append(rec)

    doc = {
        "site": WEB.parent.name,
        "generated": date.today().isoformat(),
        "sources": sources,
        "overlays": list(overlays),
        "terms": list(TERMS),
        "districts": [{"kind": k, "name": nm, "refnum": ref, "date": dt} for k, nm, ref, dt in districts],
        "zoning_rules": rules,
        "tracts": files.get("census", {}).get("tracts", []),
        "more": "buildings_detail_more.json",
        "buildings": out,
    }
    text = json.dumps(doc, separators=(",", ":"), ensure_ascii=False)
    text_more = json.dumps({"site": doc["site"], "generated": doc["generated"], "reasons": list(REASONS), "buildings": more},
                           separators=(",", ":"), ensure_ascii=False)
    for name, t in (("buildings_detail.json", text), ("buildings_detail_more.json", text_more)):
        for p in (WORK / name, WEB / name):
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(t)
    import gzip

    for name, t in (("buildings_detail.json", text), ("buildings_detail_more.json", text_more)):
        b = t.encode()
        print(f"{name}: {n} buildings, {len(b) / 1e6:.2f} MB ({len(gzip.compress(b, 9)) / 1e6:.2f} MB gzip)")
    print(f"  {len(overlays)} overlay names, {len(TERMS)} terms")
    (WORK / "enrich" / "conflicts.json").write_text(json.dumps(conflict_rows, indent=1, ensure_ascii=False))
    kinds = Counter(r["kind"] for r in conflict_rows if not r["kind"].startswith("fix:"))
    print(f"  cross-source checks: {sum(kinds.values())} disagreements on {len({r['index'] for r in conflict_rows})} buildings "
          f"{dict(kinds)}; display fixes {dict(fixes)} (list: enrich/conflicts.json)")
    print("  coverage (buildings with a record / missing with a reason / no entry):")
    for k in files:
        miss = sum(1 for r in more if "_m" in r.get(k, {}))
        print(f"    {k:<12} {cov[k]:>4} / {miss:>4} / {n - cov[k] - miss:>4}")
    print(f"  display name from: {dict(name_src)}")
    print(f"  names that differ from the model's: {sum(changed.values())} ({dict(changed)}); added where the model had none: "
          f"{sum(1 for c in changes if c[1] == '(none)')}")
    for i, a, b, s in changes:
        if a != "(none)":
            print(f"    #{i}: {a} -> {b} [{s}]")
    print(f"  wrote {WORK / 'buildings_detail.json'} and {WEB / 'buildings_detail.json'}")


if __name__ == "__main__":
    main()
