"""L&I building and zoning permits per building, from the City of Philadelphia's Carto table `permits`.

    SITE=center-city .venv/bin/python model3d/enrich/permits.py    # writes <work>/enrich/permits.json

Reads <work>/enrich/_index.geojson (model3d/enrich_index.py). Two batched queries, no key:
  1. every permit whose point falls in the box (footprints' bounds + ~40 m),
  2. every permit filed under one of the buildings' OPA parcel numbers (catches points geocoded outside the box).
Then joins locally:
  - by OPA account number: a permit belongs to the building(s) carrying its parcel. When a parcel sits on several
    footprints and the permit point falls in one of them (2 m buffer), it goes to that one only;
  - by location: a permit with no OPA number, or with one that no building in the box carries (old parcel numbers
    from before a consolidation, parcels the footprint matcher missed), goes to the footprint its point falls in
    (2 m buffer; the nearest footprint if the buffers overlap). Permits whose OPA belongs to another building are
    never moved by location.
Records are de-duplicated by permit number. Applicant and contractor names, owners and addresses are not kept;
scopes of work are cut to 120 characters.
"""

from __future__ import annotations

import datetime as dt
import json
import re
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path
from zoneinfo import ZoneInfo

import requests
import shapely
from pyproj import Transformer
import numpy as np
from shapely.geometry import Point, shape

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import config  # noqa: E402

WORK = config.DATA / "model3d"
INDEX = WORK / "enrich" / "_index.geojson"
OUT = WORK / "enrich" / "permits.json"

API = "https://phl.carto.com/api/v2/sql"
UA = {"User-Agent": "clm-enrich/1.0"}
COLS = ("cartodb_id, permitnumber, permittype, permitdescription, typeofwork, approvedscopeofwork, "
        "permitissuedate, status, opa_account_num, ST_X(the_geom) AS lon, ST_Y(the_geom) AS lat")
PAGE = 10000
OPA_CHUNK = 700
BUFFER_M = 2.0
PAD_DEG = 0.0004  # ~40 m around the footprints' bounds for the spatial query
SCOPE_MAX = 120
RECENT_N = 5
NY = ZoneInfo("America/New_York")
TODAY = dt.date.today()
FIVE_YEARS_AGO = TODAY.replace(year=TODAY.year - 5)
VOID = {"denied", "refused", "cancelled", "canceled"}  # never authorised work: left out of the two flags

# One kind per permit. Legacy Hansen codes (2007 to 2019) and eCLIPSE types (late 2019 on) map to the same kinds.
KIND_BY_TYPE = {
    "BP_NEWCNST": "New construction",
    "BP_ALTER": "Alterations and additions", "BP_ADDITON": "Alterations and additions",
    "BUILDING": "Alterations and additions", "RESIDENTIAL BUILDING": "Alterations and additions",
    "L_FFORM": "Alterations and additions",
    "BP_DEMO": "Demolition", "DEMOLITION": "Demolition",
    "GENERAL PERMIT MINOR": "Minor work (EZ permits)",
    "EP_ELECTRL": "Electrical", "ELECTRICAL": "Electrical",
    "PP_PLUMBNG": "Plumbing", "PLUMBING": "Plumbing",
    "BP_MECH": "Mechanical", "MECHANICAL": "Mechanical",
    "BP_FIRESUP": "Fire suppression", "FIRE SUPPRESSION": "Fire suppression",
    "ZONING": "Zoning and use", "ZP_ZONING": "Zoning and use", "ZP_ZON/USE": "Zoning and use",
    "ZP_USE": "Zoning and use", "ZP_ADMIN": "Zoning and use", "MASTER PLAN": "Zoning and use",
    "BP_SIGN": "Signs",
    "BP_ADMINST": "Certificates of occupancy and admin", "ADMINISTRATIVE": "Certificates of occupancy and admin",
    "OPS PERMIT": "Operations (tents, hot work, fireworks)", "OPERATIONS": "Operations (tents, hot work, fireworks)",
    "TANK TEST": "Operations (tents, hot work, fireworks)",
    "SITE / UTILITY PERMIT": "Site and utility",
    "GENERAL": "Other general permits",
}

# Legacy Hansen type-of-work codes, in words (codes not listed are shown as filed).
WORK_WORDS = {
    "MAJOR": "Major alteration", "MINOR": "Minor alteration", "FITOUT": "Fit-out", "INTERI": "Interior",
    "ENTIRE": "Entire structure", "SHELL": "Shell", "FOUND": "Foundation", "SITE": "Site work", "TANK": "Tank",
    "AMEND": "Amendment", "ALTER": "Alteration", "ADD": "Addition", "FULL": "Full demolition",
    "PARTIA": "Partial demolition", "TANKRI": "Tank removal or install",
    "EZELEC": "EZ electrical", "ELECWP": "Electrical work", "EZPLUM": "EZ plumbing", "PLUMWP": "Plumbing work",
    "NHVAC": "New HVAC", "AHVAC": "HVAC alteration", "DIFFU": "Ductwork and diffusers", "APPL": "Appliance",
    "KITCHH": "Kitchen hood", "KITCH1": "Kitchen hood suppression", "WARMA": "Warm-air heating", "FUEL": "Fuel gas",
    "RELOCA": "Sprinkler relocation", "NEWIN": "New installation", "STAND": "Standpipe",
    "BACKFL": "Backflow preventer", "PUMP": "Fire pump", "REMOV": "Removal", "TANKRI": "Tank removal or closure",
    "CO": "Certificate of occupancy", "TCO": "Temporary certificate of occupancy", "SPEV": "Special event",
    "NEWLO": "New lawful occupancy", "DUPLO": "Duplicate lawful occupancy", "PREPL": "Preliminary plan review",
    "ELECAN": "Annual maintenance", "PLUMAN": "Annual maintenance",
    "SIGNAC": "Accessory sign", "SIGNNA": "Non-accessory sign",
    "TENTS": "Tents and canopies", "HOTWRK": "Hot work", "FIREPY": "Fireworks display", "FIRSAL": "Fireworks sale",
    "EXPUSE": "Explosives use", "ENTSTR": "Entire structure", "PARTCH": "Part of structure",
    "LOTLIN": "Lot line relocation", "FENCE": "Fence", "SFADD": "Addition", "PARTBL": "Partial demolition",
    "ZBAADM": "Zoning board administrative review", "COMDEM": "Complete demolition", "NEWCON": "New construction",
}


def get(sql: str) -> list[dict]:
    """One Carto SQL query (POST, so long IN lists fit), with retries and backoff."""
    for attempt in range(6):
        try:
            r = requests.post(API, data={"q": sql, "format": "json"}, headers=UA, timeout=120)
            if r.status_code == 200:
                return r.json()["rows"]
            if r.status_code < 500 and r.status_code != 429:
                raise SystemExit(f"Carto {r.status_code}: {r.text[:300]}")
            err = f"HTTP {r.status_code}"
        except (requests.RequestException, ValueError) as e:
            err = str(e)
        wait = 2 ** attempt
        print(f"  retry in {wait}s ({err})", file=sys.stderr)
        time.sleep(wait)
    raise SystemExit("Carto: gave up after 6 attempts")


def fetch(bounds, opas) -> dict[int, dict]:
    x0, y0, x1, y1 = bounds
    rows: dict[int, dict] = {}
    last = 0
    env = f"ST_MakeEnvelope({x0 - PAD_DEG},{y0 - PAD_DEG},{x1 + PAD_DEG},{y1 + PAD_DEG},4326)"
    while True:
        page = get(f"SELECT {COLS} FROM permits WHERE the_geom && {env} AND cartodb_id > {last} "
                   f"ORDER BY cartodb_id LIMIT {PAGE}")
        rows.update((r["cartodb_id"], r) for r in page)
        print(f"  box: {len(rows)} rows")
        if len(page) < PAGE:
            break
        last = page[-1]["cartodb_id"]
    n_box = len(rows)
    opas = sorted(opas)
    for i in range(0, len(opas), OPA_CHUNK):
        chunk = ",".join(f"'{o}'" for o in opas[i:i + OPA_CHUNK])
        rows.update((r["cartodb_id"], r) for r in get(f"SELECT {COLS} FROM permits WHERE opa_account_num IN ({chunk})"))
    print(f"  + {len(rows) - n_box} rows by OPA number outside the box")
    return rows


def norm_opa(v) -> str | None:
    d = re.sub(r"\D", "", str(v or ""))
    return d.zfill(9) if d and int(d) else None


def issue_date(v) -> str | None:
    if not v:
        return None
    t = dt.datetime.fromisoformat(v.replace("Z", "+00:00"))
    return t.astimezone(NY).date().isoformat()


def sentence(s: str | None) -> str | None:
    s = " ".join(str(s or "").split()).lower()
    return s[0].upper() + s[1:] if s else None


def kind_of(r) -> str:
    pt = (r["permittype"] or "").strip().upper()
    tw = (r["typeofwork"] or "").strip()
    if pt in ("BUILDING", "RESIDENTIAL BUILDING") and tw.lower().startswith("new construction"):
        return "New construction"
    if pt == "GENERAL" and tw.lower() == "sign":
        return "Signs"
    return KIND_BY_TYPE.get(pt, "Other general permits")


def is_new_construction(r) -> bool:
    """A new-construction building permit for a structure (whole, shell, foundation or fit-out); site work and
    tank installs under a new-construction permit are left out."""
    return kind_of(r) == "New construction" and (r["typeofwork"] or "").strip().upper() not in ("SITE", "TANK")


def is_structural_demolition(r) -> bool:
    """Full or partial demolition of a structure (building or zoning permit); interior-only and tank work excluded."""
    pt = (r["permittype"] or "").strip().upper()
    tw = (r["typeofwork"] or "").strip().upper()
    return ((pt == "BP_DEMO" and tw in ("FULL", "PARTIA")) or pt == "DEMOLITION"
            or tw in ("COMDEM", "PARTBL", "FULL DEMOLITION"))


def work_words(r) -> str | None:
    tw = (r["typeofwork"] or "").strip()
    if not tw:
        return None
    return WORK_WORDS.get(tw.upper(), tw)


def short_scope(s) -> str | None:
    """The approved scope of work as filed (often upper case), whitespace collapsed, cut to SCOPE_MAX."""
    s = " ".join(str(s or "").split())
    if not s:
        return None
    return s if len(s) <= SCOPE_MAX else s[:SCOPE_MAX - 1].rstrip(" ,;.-") + "…"


def missing_reason(p, feats, opa_map, opa_used, per_bldg) -> str:
    opas = [norm_opa(o) for o in p["opa"] if norm_opa(o)]
    if opas:
        sib = sorted({j for o in opas if o in opa_used for j in opa_map[o] if j != p["index"] and j in per_bldg})
        if sib:
            return (f"its parcel is shared with building {', '.join(map(str, sib))}, where the parcel's permits are "
                    f"counted (each permit goes to the footprint its point falls in)")
        return "no permit on record for its OPA parcels or located inside the footprint"
    same = sorted(f["properties"]["index"] for f in feats if p["address"] and f["properties"]["address"] == p["address"]
                  and f["properties"]["index"] != p["index"] and f["properties"]["index"] in per_bldg)
    if same:
        return (f"no OPA parcel on this footprint; permits for {p['address']} are counted on building "
                f"{', '.join(map(str, same))}")
    return "no OPA parcel on this footprint and no permit located inside it"


def main() -> None:
    t0 = time.time()
    feats = json.loads(INDEX.read_text())["features"]
    n = len(feats)
    to_m = Transformer.from_crs("EPSG:4326", "EPSG:32618", always_xy=True).transform  # UTM 18N, metres
    geoms = [shapely.transform(shape(f["geometry"]), lambda c: np.column_stack(to_m(c[:, 0], c[:, 1])))
             for f in feats]
    bufs = [g.buffer(BUFFER_M) for g in geoms]
    tree = shapely.STRtree(bufs)
    opa_map: dict[str, list[int]] = defaultdict(list)
    for f in feats:
        for o in f["properties"]["opa"]:
            if norm_opa(o):
                opa_map[norm_opa(o)].append(f["properties"]["index"])
    bounds = shapely.total_bounds([shape(f["geometry"]) for f in feats])

    print(f"fetching permits for {n} buildings ({len(opa_map)} OPA parcels)")
    rows = fetch(bounds, opa_map.keys())

    per_bldg: dict[int, dict[str, tuple[dict, str]]] = defaultdict(dict)  # index -> permitnumber -> (row, method)
    opa_used: set[str] = set()
    stats = Counter()
    for r in rows.values():
        opa = norm_opa(r["opa_account_num"])
        hits: list[int] = []
        if r["lon"] is not None and r["lat"] is not None:
            p = Point(to_m(r["lon"], r["lat"]))
            hits = [int(i) for i in tree.query(p, predicate="intersects")]

        def pick(cands):  # the footprint(s) holding the point, else the nearest buffered one
            inside = [i for i in cands if geoms[i].contains(p)]
            return inside or [min(cands, key=lambda i: geoms[i].distance(p))]

        if opa and opa in opa_map:
            owners = opa_map[opa]
            near = [i for i in owners if i in hits]
            targets, method = (pick(near) if len(owners) > 1 and near else owners), "opa"
            opa_used.add(opa)
        elif hits:
            targets, method = pick(hits), "location"
        else:
            stats["unmatched"] += 1
            continue
        stats[method] += 1
        key = (r["permitnumber"] or f"row{r['cartodb_id']}").strip()
        for i in targets:  # one record per permit number: the latest row, matched by OPA if any of its rows was
            prev = per_bldg[i].get(key)
            m = "opa" if "opa" in (method, prev and prev[1]) else method
            newer = prev is None or (issue_date(r["permitissuedate"]) or "") > (issue_date(prev[0]["permitissuedate"]) or "")
            per_bldg[i][key] = (r if newer else prev[0], m)
    print(f"  matched by OPA {stats['opa']}, by location {stats['location']}, unmatched {stats['unmatched']}")

    buildings, missing = {}, {}
    all_dates = []
    for f in feats:
        idx = f["properties"]["index"]
        recs = per_bldg.get(idx)
        if not recs:
            missing[str(idx)] = missing_reason(f["properties"], feats, opa_map, opa_used, per_bldg)
            continue
        items = []
        for num, (r, method) in recs.items():
            items.append({"num": num, "date": issue_date(r["permitissuedate"]), "kind": kind_of(r), "row": r,
                          "method": method})
        dates = sorted(d for d in (it["date"] for it in items) if d)
        all_dates += dates
        kinds = Counter(it["kind"] for it in items)
        items.sort(key=lambda it: (it["date"] or "", it["num"]), reverse=True)
        valid = [it for it in items if (it["row"]["status"] or "").strip().lower() not in VOID]
        newc = sorted(it["date"] for it in valid if is_new_construction(it["row"]) and it["date"])
        demo = sorted(it["date"] for it in valid if is_structural_demolition(it["row"]) and it["date"])
        rec = {
            "permits": len(items),
            "by_kind": dict(sorted(kinds.items(), key=lambda kv: (-kv[1], kv[0]))),
            "first_date": dates[0] if dates else None,
            "latest_date": dates[-1] if dates else None,
            "last_5y": sum(1 for d in dates if d >= FIVE_YEARS_AGO.isoformat()),
            "recent": [{
                "date": it["date"],
                "type": sentence(it["row"]["permitdescription"]) or sentence(it["row"]["permittype"]),
                "work": work_words(it["row"]),
                "scope": short_scope(it["row"]["approvedscopeofwork"]),
                "status": sentence(it["row"]["status"]),
                "number": it["num"],
            } for it in items[:RECENT_N]],
            "has_new_construction_permit": bool(newc),
            "new_construction_date": newc[0] if newc else None,
            "has_demolition_permit": bool(demo),
            "demolition_date": demo[0] if demo else None,
            "by_location": sum(1 for it in items if it["method"] == "location"),
        }
        buildings[str(idx)] = {k: v for k, v in rec.items() if v is not None}

    fields = {
        "permits": {"label": "Permits on record", "unit": "permits",
                    "note": "L&I building, zoning, trade and operations permits filed under this footprint's OPA "
                            "parcels or located inside it; de-duplicated by permit number"},
        "by_kind": {"label": "Permits by kind", "unit": "permits",
                    "note": "Legacy (2007 to 2019) and eCLIPSE (late 2019 on) permit types folded into one set of kinds"},
        "first_date": {"label": "First permit", "note": "Issue date; the online record starts in 2007"},
        "latest_date": {"label": "Latest permit", "note": "Issue date"},
        "last_5y": {"label": "Permits in the last 5 years", "unit": "permits",
                    "note": f"Issued on or after {FIVE_YEARS_AGO.isoformat()}"},
        "recent": {"label": "Most recent permits",
                   "note": f"Up to {RECENT_N}, newest first: issue date, permit type, type of work, scope of work "
                           f"(cut to {SCOPE_MAX} characters), status and permit number"},
        "has_new_construction_permit": {"label": "Has a new-construction permit",
                                        "note": "A building permit for new construction of a structure (whole, shell, "
                                                "foundation or fit-out; site work, tanks and denied or cancelled "
                                                "permits not counted). It may cover part of the property, such as "
                                                "an addition or a canopy. Coverage counts buildings where true"},
        "new_construction_date": {"label": "First new-construction permit", "note": "Issue date"},
        "has_demolition_permit": {"label": "Has a demolition permit",
                                  "note": "Full or partial demolition of a structure (building or zoning permit); "
                                          "interior demolition, denied and cancelled permits not counted. On a "
                                          "standing building this usually means an earlier building on the lot came "
                                          "down. Coverage counts buildings where true"},
        "demolition_date": {"label": "First demolition permit", "note": "Issue date"},
        "by_location": {"label": "Permits matched by location", "unit": "permits",
                        "note": "Permits with no OPA number, or one no building here carries, placed by their "
                                "point falling inside the footprint (2 m buffer)"},
    }
    coverage = {k: sum(1 for b in buildings.values() if k in b and b[k] not in ([], {})) for k in fields}
    for k in ("has_new_construction_permit", "has_demolition_permit"):
        coverage[k] = sum(1 for b in buildings.values() if b.get(k))
    coverage["by_location"] = sum(1 for b in buildings.values() if b.get("by_location"))

    out = {
        "key": "permits",
        "title": "Building permits (L&I)",
        "source": {
            "name": "City of Philadelphia, Department of Licenses and Inspections: building and zoning permits "
                    "(Carto table `permits`)",
            "url": "https://opendataphilly.org/datasets/licenses-and-inspections-building-and-zoning-permits/",
            "licence": "City of Philadelphia License",
            "vintage": f"{min(all_dates)} to {max(all_dates)}" if all_dates else None,
            "fetched": TODAY.isoformat(),
        },
        "fields": fields,
        "buildings": buildings,
        "missing": missing,
        "coverage": coverage,
    }
    assert len(buildings) + len(missing) == n
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
    print(f"wrote {OUT} ({OUT.stat().st_size / 1e3:.0f} kB): {len(buildings)} buildings with permits, "
          f"{len(missing)} missing, {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
