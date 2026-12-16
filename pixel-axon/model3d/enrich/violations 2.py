"""L&I code violations, case investigations and unsafe / imminently dangerous designations per building.

    .venv/bin/python model3d/enrich/violations.py            # reads/writes data/center-city/model3d/enrich/

Input: <work>/enrich/_index.geojson (model3d/enrich_index.py). Output: <work>/enrich/violations.json, keyed by
building index, in the shared enrichment shape (key, title, source, fields, buildings, missing, coverage).

Source: the City's Carto tables `violations` (one row per violation, 2007-), `case_investigations` (one row per
inspection), `unsafe` and `imm_dang` (structures currently designated). Rows are fetched twice and unioned:
every row whose point lies in the model's bounding box, and every row whose opa_account_num is one of the OPA
parcels already matched to a footprint (wherever the City geocoded it).

A row goes to ONE building:
  1. its OPA account is on a footprint's parcel list -> that building (when several footprints share the parcel,
     the one nearest the row's point);
  2. otherwise its point lies inside a footprint grown by BUFFER_M -> that building (nearest footprint if several).
Rows matching neither (street points, parcels outside the model) are dropped.

Privacy: owner fields (opa_owner), addresses and notice documents are never selected. Only counts, dates,
code numbers, the City's short code titles and statuses are written.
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
OUT = ENRICH / "violations.json"

CARTO = "https://phl.carto.com/api/v2/sql"
UA = {"User-Agent": "clm-enrich/1.0"}
BATCH = 800  # OPA numbers per IN list
PAGE = 10000  # rows per page of a bbox query
PAD = 0.0005  # degrees added around the footprints' bounding box (~45 m)
BUFFER_M = 2.0  # a point this close to a footprint counts as inside it
METRIC = "EPSG:32618"  # UTM 18N, metres
TZ = ZoneInfo("America/New_York")
TOP_N, RECENT_N, YEARS_RECENT = 5, 3, 5

# violationstatus buckets; ERROR rows and rows closed as "written in error" are not violations and are dropped
OPEN = {"OPEN"}
CLOSED = {"COMPLIED", "CLOSED", "CLOSEDCASE", "COMPEXCP", "RESOLVE", "DEMOLISH"}
VOID_STATUS = {"ERROR"}
VOID_RESOLUTION = {"CLOSED - WRITTEN IN ERROR"}
# Hansen-era placeholder rows (code <prefix>-000.0/<n>): "VIOL C&I MESSAGE", "VIOL NONE FOUND", ... are notes, not
# violations, and are dropped too
PLACEHOLDER = re.compile(r"^[A-Z]+-000\.0/")

# designation codes (Property Maintenance Code 108.1 unsafe structure, 110.1 imminently dangerous structure); exact
# matches only, so PM15-108.1.2 UNSAFE EQUIPMENT or PM15-110.7 ID WORK SCHEDULE REQ do not count
UNSAFE_TITLES = {"UNSAFE STRUCTURE"}
UNSAFE_CODES = {"PM15-108.1"}
ID_TITLES = {"ID STRUCTURE"}
ID_CODES = {"PM15-110.1"}

XY = "ST_X(the_geom) AS lon, ST_Y(the_geom) AS lat"
COLS = {
    "violations": "cartodb_id, casenumber, violationnumber, violationdate, violationcode, violationcodetitle, "
                  "violationstatus, violationresolutioncode, opa_account_num",
    "case_investigations": "cartodb_id, casenumber, investigationprocessid, investigationcompleted, "
                           "investigationstatus, opa_account_num",
    "unsafe": "cartodb_id, casenumber, violationnumber, violationdate, violationcode, violationcodetitle, "
              "violationresolutiondate, opa_account_num",
    "imm_dang": "cartodb_id, casenumber, violationnumber, violationdate, violationcode, violationcodetitle, "
                "violationresolutiondate, opa_account_num",
}


def sql(q: str, tries: int = 6) -> list[dict]:
    """One Carto SQL query (POST, so long IN lists fit), with retries and exponential backoff."""
    err = ""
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


def fetch(table: str, bbox: tuple[float, float, float, float], opas: list[str]) -> list[dict]:
    """Rows in the bbox (paged by cartodb_id) UNION rows on the given OPA accounts, deduplicated by cartodb_id."""
    x0, y0, x1, y1 = bbox
    env = f"ST_MakeEnvelope({x0}, {y0}, {x1}, {y1}, 4326)"
    rows: dict[int, dict] = {}
    last = -1
    while True:
        page = sql(f"SELECT {COLS[table]}, {XY} FROM {table} WHERE the_geom && {env} AND cartodb_id > {last} "
                   f"ORDER BY cartodb_id LIMIT {PAGE}")
        for r in page:
            rows[r["cartodb_id"]] = r
        if len(page) < PAGE:
            break
        last = page[-1]["cartodb_id"]
    n_box = len(rows)
    for k in range(0, len(opas), BATCH):
        inl = ",".join("'" + p.replace("'", "") + "'" for p in opas[k:k + BATCH])
        for r in sql(f"SELECT {COLS[table]}, {XY} FROM {table} WHERE opa_account_num IN ({inl})"):
            rows[r["cartodb_id"]] = r
    print(f"  {table}: {n_box} rows in bbox, {len(rows) - n_box} more by OPA account")
    return list(rows.values())


def day(ts: str | None) -> str | None:
    """Carto timestamp -> local date. Older (Hansen) rows store a bare date as midnight UTC: keep it as is."""
    if not ts:
        return None
    t = dt.datetime.fromisoformat(ts.replace("Z", "+00:00"))
    if (t.hour, t.minute, t.second) == (0, 0, 0):
        return t.date().isoformat()
    return t.astimezone(TZ).date().isoformat()


def clean(s: str | None) -> str | None:
    return " ".join(s.split()) if s else None


def main() -> None:
    t0 = time.time()
    today = dt.date.today()
    cut5 = today.replace(year=today.year - YEARS_RECENT).isoformat()
    feats = json.loads(INDEX.read_text())["features"]
    n_b = len(feats)
    idx = [f["properties"]["index"] for f in feats]
    assert sorted(idx) == list(range(n_b)), "index must run 0..n-1"
    ll_geoms = [shape(f["geometry"]) for f in feats]
    to_m = Transformer.from_crs("EPSG:4326", METRIC, always_xy=True).transform
    geoms = [shapely.transform(g, lambda c: np.column_stack(to_m(c[:, 0], c[:, 1]))) for g in ll_geoms]
    grown = [g.buffer(BUFFER_M) for g in geoms]
    tree = STRtree(grown)

    by_opa: dict[str, list[int]] = defaultdict(list)
    for f in feats:
        for p in f["properties"].get("opa") or []:
            by_opa[str(p)].append(f["properties"]["index"])
    opas = sorted(by_opa)
    x0, y0, x1, y1 = shapely.total_bounds(ll_geoms)
    bbox = (x0 - PAD, y0 - PAD, x1 + PAD, y1 + PAD)
    print(f"{n_b} buildings, {len(opas)} OPA accounts on footprints; bbox {tuple(round(v, 5) for v in bbox)}")

    def assign(rows: list[dict]) -> tuple[dict[int, list[dict]], Counter]:
        """Each row -> one building index (by OPA account, else by point in footprint)."""
        out: dict[int, list[dict]] = defaultdict(list)
        how: Counter = Counter()
        for r in rows:
            pt = shapely.Point(to_m(r["lon"], r["lat"])) if r.get("lon") is not None else None
            cands = by_opa.get(str(r.get("opa_account_num") or ""), [])
            b = None
            if cands:
                b = cands[0] if len(cands) == 1 or pt is None else min(cands, key=lambda i: geoms[i].distance(pt))
                how["opa"] += 1
                r["_by"] = "parcel"
            elif pt is not None:
                hits = tree.query(pt, predicate="intersects")
                if len(hits):
                    b = int(min(hits, key=lambda i: (geoms[i].distance(pt), i)))
                    how["point"] += 1
                    r["_by"] = "location"
            if b is None:
                how["unmatched"] += 1
                continue
            out[b].append(r)
        return out, how

    print("fetching ...")
    raw = {t: fetch(t, bbox, opas) for t in COLS}

    # violations: drop rows the City marks as entered / written in error, and Hansen placeholder rows
    vio_all = raw["violations"]
    vio = [r for r in vio_all if r.get("violationstatus") not in VOID_STATUS
           and r.get("violationresolutioncode") not in VOID_RESOLUTION]
    n_void = len(vio_all) - len(vio)
    vio2 = [r for r in vio if not PLACEHOLDER.match(r.get("violationcode") or "")]
    n_placeholder = len(vio) - len(vio2)
    vio = vio2
    V, hv = assign(vio)
    I, hi = assign(raw["case_investigations"])
    U, hu = assign(raw["unsafe"])
    D, hd = assign(raw["imm_dang"])
    for name, h in (("violations", hv), ("investigations", hi), ("unsafe", hu), ("imm_dang", hd)):
        print(f"  {name}: {dict(h)}")
    print(f"  violations dropped as entered/written in error: {n_void}; as Hansen placeholders: {n_placeholder}")

    def designation(rows: list[dict], titles: set[str], codes: set[str], current: list[dict]) -> dict | None:
        hits = [r for r in rows if clean(r.get("violationcodetitle")) in titles or r.get("violationcode") in codes]
        nums = {r["violationnumber"] for r in hits}
        cur = [r for r in current if not r.get("violationresolutiondate")]
        extra = [r for r in cur if r["violationnumber"] not in nums]  # on the current list, not in violations
        allr = hits + extra
        if not allr:
            return None
        dates = sorted(d for d in (day(r.get("violationdate")) for r in allr) if d)
        last = max(allr, key=lambda r: (day(r.get("violationdate")) or "", r.get("violationnumber") or ""))
        # OPEN while any designation is open or the building is on the City's current list, else the latest's status
        status = "OPEN" if cur or any(r.get("violationstatus") in OPEN for r in hits) else last.get("violationstatus")
        o = {"first": dates[0] if dates else None, "latest": dates[-1] if dates else None,
             "times": len(nums | {r["violationnumber"] for r in extra}), "status": status,
             "current": bool(cur)}
        if not o["first"]:
            del o["first"], o["latest"]
        return o

    buildings, missing = {}, {}
    used_titles: Counter = Counter()
    all_dates: list[str] = []
    inv_dates: list[str] = []
    for i in range(n_b):
        b: dict = {}
        rows = sorted(V.get(i, []), key=lambda r: (day(r.get("violationdate")) or "", r.get("violationnumber") or ""))
        if rows:
            dates = [d for d in (day(r.get("violationdate")) for r in rows) if d]
            all_dates += dates
            st = Counter(r.get("violationstatus") for r in rows)
            n_open = sum(v for k, v in st.items() if k in OPEN)
            n_closed = sum(v for k, v in st.items() if k in CLOSED)
            b["violations_total"] = len(rows)
            b["violations_open"] = n_open
            b["violations_closed"] = n_closed
            if len(rows) - n_open - n_closed:
                b["violations_other"] = len(rows) - n_open - n_closed
            if dates:
                b["violations_first"] = dates[0]
                b["violations_latest"] = dates[-1]
            b["violations_5y"] = sum(1 for d in dates if d >= cut5)
            tc: Counter = Counter()
            codes: dict[str, Counter] = defaultdict(Counter)
            for r in rows:
                t = clean(r.get("violationcodetitle"))  # None when the City gave no title
                tc[t] += 1
                codes[t][r.get("violationcode") or ""] += 1
                used_titles[t] += 1
            b["violations_top"] = [{"title": t, "code": codes[t].most_common(1)[0][0] or None, "count": n}
                                   for t, n in sorted(tc.items(), key=lambda kv: (-kv[1], kv[0] or ""))[:TOP_N]]
            b["violations_recent"] = [{"date": day(r.get("violationdate")), "code": r.get("violationcode"),
                                       "title": clean(r.get("violationcodetitle")), "status": r.get("violationstatus")}
                                      for r in reversed(rows[-RECENT_N:])]
        inv = I.get(i, [])
        if inv:
            inv = sorted(inv, key=lambda r: (day(r.get("investigationcompleted")) or "",
                                             r.get("investigationcompleted") or "", r.get("investigationprocessid") or 0))
            b["investigations_total"] = len(inv)
            b["investigations_cases"] = len({r["casenumber"] for r in inv if r.get("casenumber")})
            b["investigations_failed"] = sum(1 for r in inv if r.get("investigationstatus") == "FAILED")
            last = inv[-1]
            b["investigations_latest"] = {"date": day(last.get("investigationcompleted")),
                                          "outcome": last.get("investigationstatus")}
            inv_dates += [d for d in (day(r.get("investigationcompleted")) for r in inv) if d]
        u = designation(V.get(i, []), UNSAFE_TITLES, UNSAFE_CODES, U.get(i, []))
        if u:
            b["unsafe"] = u
        d = designation(V.get(i, []), ID_TITLES, ID_CODES, D.get(i, []))
        if d:
            b["imminently_dangerous"] = d
        if b:
            by = {r["_by"] for src in (V, I, U, D) for r in src.get(i, [])}
            b["matched_by"] = "+".join(sorted(by, reverse=True))  # parcel, location or parcel+location
            buildings[str(i)] = b
        elif feats[i]["properties"].get("opa"):
            n = len(feats[i]["properties"]["opa"])
            missing[str(i)] = (f"no L&I violation, investigation or unsafe/ID designation on record for its {n} OPA "
                               "parcel(s) or inside its footprint")
        else:
            missing[str(i)] = ("no L&I violation, investigation or unsafe/ID designation on record inside the "
                               "footprint (no OPA parcel on it, so matched by location only)")

    v_rng = f"{min(all_dates)} to {max(all_dates)}" if all_dates else "none"
    i_rng = f"{min(inv_dates)} to {max(inv_dates)}" if inv_dates else "none"
    fields = {
        "violations_total": {
            "label": "Code violations on record",
            "note": "Each row of the City's violations table (one per violation cited in a case, Hansen 2007-2020 "
                    "and eCLIPSE 2017-). Left out: violations the City marks as entered or written in error, and "
                    "Hansen placeholder rows (codes like A-000.0/10 'VIOL C&I MESSAGE', A-000.0/1 'VIOL NONE FOUND'). "
                    "Matched by OPA account on the footprint's parcels, else by geocoded point inside the footprint "
                    f"(+{BUFFER_M:g} m); each violation is counted on one building only."},
        "violations_open": {"label": "Open violations", "note": "City status OPEN."},
        "violations_closed": {
            "label": "Closed violations",
            "note": "City status COMPLIED, CLOSED, CLOSEDCASE, COMPEXCP, RESOLVE or DEMOLISH."},
        "violations_other": {
            "label": "Violations with another status",
            "note": "Ticketed (SVN ISSUED), WARNING ISSUED or no status; only given when non-zero. "
                    "open + closed + other = total."},
        "violations_first": {"label": "First violation date", "note": "Violation date, local (Philadelphia)."},
        "violations_latest": {"label": "Latest violation date", "note": "Violation date, local (Philadelphia)."},
        "violations_5y": {"label": f"Violations in the last {YEARS_RECENT} years",
                          "note": f"Violation date on or after {cut5}."},
        "violations_top": {
            "label": "Most cited violations",
            "note": f"Up to {TOP_N} code titles by count, with the code number most used under that title "
                    "(codes were renumbered when the 2015 Property Maintenance Code and eCLIPSE came in)."},
        "violations_recent": {"label": f"{RECENT_N} most recent violations",
                              "note": "Newest first: date, code, City short title, City status."},
        "investigations_total": {
            "label": "L&I inspections on record",
            "note": "Rows of the City's case_investigations table (one per inspection, incl. permit and "
                    "license inspections), matched like violations."},
        "investigations_cases": {"label": "Cases inspected", "note": "Distinct case numbers among the inspections."},
        "investigations_failed": {"label": "Failed inspections", "note": "Inspection status FAILED."},
        "investigations_latest": {"label": "Latest inspection",
                                  "note": "Date completed and outcome (PASSED, FAILED, CLOSED, ...)."},
        "unsafe": {
            "label": "Designated unsafe (ever)",
            "note": "Only present when the building has ever been cited UNSAFE STRUCTURE (PM15-108.1) "
                    "or is on the City's current unsafe list. first/latest: designation dates; times: violations "
                    "cited; status: OPEN while one is open or listed, else City status of the latest; current: on "
                    "the City's unsafe list at fetch time. "
                    "Pre-2015 designations filed under other codes may be missed."},
        "imminently_dangerous": {
            "label": "Designated imminently dangerous (ever)",
            "note": "As for unsafe, for ID STRUCTURE (PM15-110.1) and the City's current imminently "
                    "dangerous list."},
        "matched_by": {
            "label": "How records were matched",
            "note": "parcel: OPA account on the footprint; location: geocoded point inside the footprint; "
                    "parcel+location: both."},
    }
    coverage = {k: sum(1 for b in buildings.values() if k in b) for k in fields}
    out = {
        "key": "violations",
        "title": "Code violations (L&I)",
        "source": {
            "name": "City of Philadelphia, Department of Licenses and Inspections: code violations, case "
                    "investigations, unsafe and imminently dangerous structures (Carto tables violations, "
                    "case_investigations, unsafe, imm_dang)",
            "url": "https://opendataphilly.org/datasets/licenses-and-inspections-code-violations/",
            "licence": "City of Philadelphia open data (OpenDataPhilly; public use, provided as is)",
            "vintage": f"Violations {v_rng}; inspections {i_rng}; unsafe/ID lists as of {today.isoformat()}",
            "fetched": today.isoformat(),
        },
        "fields": fields,
        "buildings": buildings,
        "missing": missing,
        "coverage": coverage,
    }
    assert len(buildings) + len(missing) == n_b and not set(buildings) & set(missing)
    OUT.write_text(json.dumps(out, separators=(",", ":")))
    print(f"distinct code titles used: {len(used_titles)}")
    print(f"wrote {OUT}: {len(buildings)} buildings, {len(missing)} missing; coverage {coverage}")
    print(f"vintage: {out['source']['vintage']}")
    print(f"run time {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
