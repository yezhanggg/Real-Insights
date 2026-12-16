"""Build a data release: every place's values with provenance, history, neighbors, and search and screen indexes.

    python pipeline/build_release.py                 # the whole country (about an hour the first time; cached after)
    python pipeline/build_release.py --states pa     # one or more states (plus the national and state rows)
    python pipeline/build_release.py --no-edges      # skip tract neighbors (shapes download)
    python pipeline/build_release.py --states pa --release zz-owners --draft institutional-buyers
                                                     # a scratch release with a method not yet approved (never published)

Writes data/out/<release id>/…json.gz (git-ignored). Publish with pipeline/publish_release.py. The file layout is
described in docs/DATA.md; src/core/ reads it.
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import sys
from collections import defaultdict
from pathlib import Path
from typing import Any

sys.path.insert(0, str(Path(__file__).resolve().parent))

from realinsights.release import acs as ACS  # noqa: E402
from realinsights.release import common  # noqa: E402
from realinsights.release.common import OUT, REGION_NAMES, STATES, load_fields, log, write_gz  # noqa: E402
from realinsights.release.geo import Geo, adjacency, areas, within  # noqa: E402
from realinsights.release.geo import DELINEATION_VINTAGE, metro_note, metro_within, metros as metro_areas  # noqa: E402
from realinsights.release.other import bea, bps, cpi, imputed_note, job_fields, lodes, pep, permit_fields, yearly  # noqa: E402
from realinsights.release.other import bea_combos, bea_metro, bps_metro  # noqa: E402
from realinsights.release.owners import METHOD as OWNERS, Ownership  # noqa: E402
from realinsights.release.extras import Extras  # noqa: E402
from realinsights.paths import ROOT  # noqa: E402

import yaml  # noqa: E402



JOB_FIELDS = ("jobs", "pct_jobs_high_wage", "jobs_per_resident", "jobs_growth_yearly")
ACS_GROWTH = {"median_household_income": "income_growth_yearly", "median_gross_rent": "rent_growth_yearly", "median_home_value": "home_value_growth_yearly"}
BEA_FIELDS = ("gdp", "personal_income_per_capita", "gdp_growth_yearly")
SCORE = "county-growth-score"


def model_weights(method: str, draft: bool = False) -> dict[str, float] | None:
    """The weights of an author-approved model, or None. The method (content/methods/<id>.md) must say approved: true
    (or be named with --draft, for a scratch release that is never published), and its weights live outside the public
    repository, in nopush/methodology/<id>.json. A method whose front matter says `weights: none` writes every rule
    in the method itself and gets {}."""
    md = ROOT / "content" / "methods" / f"{method}.md"
    w = ROOT / "nopush" / "methodology" / f"{method}.json"
    if not md.exists():
        return None
    head = md.read_text().split("---")
    meta = (yaml.safe_load(head[1]) if len(head) > 2 else {}) or {}
    if meta.get("approved") is not True and not draft:
        return None
    if meta.get("weights") == "none":
        return {}
    return json.loads(w.read_text())["weights"] if w.exists() else None


def source_at(f: dict, level: str) -> str:
    s = f["source"]
    return s if isinstance(s, str) else s.get(level, s.get("default", next(iter(s.values()))))


class Builder:
    def __init__(self, only: set[str] | None, release: str, edges: bool, drafts: frozenset[str] = frozenset()):
        self.only = only
        self.release = release
        self.edges = edges
        self.drafts = drafts
        # A modelled field is built only while its method is approved (and its weights are on this machine).
        self.weights = {m: model_weights(m, m in drafts) for m in {f["model"] for f in load_fields() if f.get("model")}}
        self.fields = [f for f in load_fields() if not f.get("model") or self.weights.get(f["model"]) is not None]
        self.owners: Ownership | None = None  # ownership fields from county parcel records (owners.py)
        self.extras: Extras | None = None  # need, risk and access; the seven metros in depth (extras.py)
        self.acs_vintage = common.window_label(common.ACS_YEAR)
        w = common.acs_windows()
        self.acs_gap = w[-1] - w[-2]
        self.growth_vintage = f"{common.window_label(w[-2])} to {self.acs_vintage}"
        self.dir = OUT / release
        self.bytes = 0

    def keep(self, st: str) -> bool:
        return self.only is None or st in self.only

    # ------------------------------------------------------------------ provenance per level
    def prov(self, level: str, pep_year: int, bps_years: list[str]) -> dict[str, dict[str, str]]:
        ten = f"{bps_years[-10]}-{bps_years[-1]}"
        out = {}
        for f in self.fields:
            if level not in f["levels"]:
                continue
            src = source_at(f, level)
            fid = f["id"]
            if src == "acs5":
                v = self.acs_vintage
            elif src == "pep":
                v = str(pep_year)
            elif src == "bps":
                v = bps_years[-1] if fid == "permits_units" else ten
            elif src == "lodes":
                v = str(self.lodes_year)
            elif fid == "jobs_per_resident":
                v = str(self.lodes_year)
            elif fid == "population_growth_1yr":
                v = f"{pep_year - 1}-{pep_year}"
            elif fid in ACS_GROWTH.values():
                v = self.growth_vintage
            elif fid in ("rent_to_income", "home_value_to_income", "property_tax_rate"):
                v = self.acs_vintage
            elif fid == "jobs_growth_yearly":
                v = f"{self.lodes_base}-{self.lodes_year}"
            elif src == "bea":
                v = str(self.bea_year if fid == "gdp" else self.pcpi_year)
            elif fid == "gdp_growth_yearly":
                v = f"{self.bea_year - 5}-{self.bea_year}"
            elif fid in ("growth_score", "growth_rank"):
                v = f"through {pep_year}"
            elif fid == "population_growth_5yr":
                v = f"2020-{pep_year}"
            elif fid == "density":
                v = str(pep_year) if level in ("us", "region", "state", "metro", "county", "town") else self.acs_vintage
            else:
                v = ten
            out[fid] = {"source": src, "vintage": v}
        return out

    def row(self, level: str, token: str, name: str, kind: str, parents: list[str], acs: tuple[dict, dict] | None,
            pop: list[int] | None, permits: dict | None, area: float | None = None, lat=None, lon=None,
            flags: list[str] | None = None, prov_override: dict | None = None, permit_note: str | None = None,
            jobs: list[int] | None = None, notes: dict[str, str] | None = None, extra: dict[str, Any] | None = None) -> dict:
        v: dict[str, Any] = {}
        m: dict[str, str] = {}
        if acs:
            v.update(acs[0])
            m.update(acs[1])
        s = dict(prov_override or {})
        if level in ("zip", "tract"):
            pass  # population is the ACS figure, already in v
        elif pop:
            v["population"] = pop[-1]
            v["population_growth_5yr"] = round((pop[-1] / pop[0] - 1) * 100, 1) if pop[0] else None
            v["population_growth_1yr"] = round((pop[-1] / pop[-2] - 1) * 100, 1) if len(pop) > 1 and pop[-2] else None
        else:
            # A CDP has no yearly estimate: its population is the ACS 5-year figure.
            if "population" in v:
                s["population"] = {"source": "acs5", "vintage": self.acs_vintage}
            for k in ("population_growth_5yr", "population_growth_1yr"):
                v[k] = None
                m[k] = "not_published_at_level"
        p0 = v.get("population")
        pe = p0[0] if isinstance(p0, list) else p0
        if area and pe is not None and area > 0:
            v["density"] = round(pe / area, 1)
        elif "density" in self._fields_at(level):
            v["density"] = None
            m["density"] = "no_figure"
        # Affordability: plain ratios of the ACS medians.
        est = lambda k: (v.get(k)[0] if isinstance(v.get(k), list) else v.get(k))
        rent, inc, hv, tax = est("median_gross_rent"), est("median_household_income"), est("median_home_value"), est("median_property_tax")
        if rent and inc:
            v["rent_to_income"] = round(rent * 12 / inc * 100, 1)
        if hv and inc:
            v["home_value_to_income"] = round(hv / inc, 2)
        if tax and hv:
            v["property_tax_rate"] = round(tax / hv * 100, 2)
        if extra:
            v.update({k: x for k, x in extra.items() if x is not None})
        if jobs is not None:
            v.update(job_fields(jobs))
            if pe:
                v["jobs_per_resident"] = round(jobs[0] / pe, 2)
        if level in ("us", "region", "state", "metro", "county", "town"):
            if permits:
                pv, pm, _ = permit_fields(permits, self.bps_years)
                v.update(pv)
                m.update(pm)
                hu = v.get("housing_units")
                hu = hu[0] if isinstance(hu, list) else hu
                if pv.get("permits_units_10yr") is not None and hu:
                    v["permits_per_1k_homes_10yr"] = round(pv["permits_units_10yr"] / hu * 1000, 1)
            else:
                for k in ("permits_units", "permits_units_10yr", "permits_units_5plus_10yr", "permits_pct_5plus_10yr", "permits_value_per_unit_10yr", "permits_per_1k_homes_10yr"):
                    v[k] = None
                    m[k] = "no_figure"
        # Every field this level carries appears, with a reason when it is empty.
        for fid in self._fields_at(level):
            if fid not in v:
                v[fid] = None
                m.setdefault(fid, "no_figure")
            elif v[fid] is None:
                m.setdefault(fid, "no_figure")
        out: dict[str, Any] = {"t": token, "n": name, "k": kind, "p": parents, "v": {k: v[k] for k in self._fields_at(level)}}
        mm = {k: r for k, r in m.items() if k in out["v"] and out["v"][k] is None}
        if mm:
            out["m"] = mm
        if permit_note:
            pnotes = {k: permit_note for k in ("permits_units", "permits_units_10yr", "permits_units_5plus_10yr", "permits_pct_5plus_10yr", "permits_value_per_unit_10yr", "permits_per_1k_homes_10yr") if out["v"].get(k) is not None}
            if pnotes:
                out["x"] = pnotes
        if notes:
            extra = {k: n for k, n in notes.items() if k in out["v"]}
            if extra:
                out["x"] = {**out.get("x", {}), **extra}
        if s:
            out["s"] = s
        if lat is not None and lat == lat:
            out["lat"], out["lon"] = round(float(lat), 5), round(float(lon), 5)
        if area is not None and area == area:
            out["a"] = round(float(area), 3)
        fl = list(flags or [])
        if level in ("tract", "zip", "town") and pe is not None and pe < 500:
            fl.append("small_population")
        if fl:
            out["f"] = fl
        return out

    def score_counties(self, rows: list[dict], P: dict) -> None:
        """The county growth score and rank (content/methods/county-growth-score.md), when its author approved it:
        the weighted sum of the county's yearly growth rates, as fractions. Counties missing an input get none."""
        w = self.weights[SCORE]
        span = int(P["years"][-1]) - int(P["years"][0])
        scored = []
        for r in rows:
            v = r["v"]
            g5 = v.get("population_growth_5yr")
            x = {**{k: v.get(k) for k in w}, "population_growth_yearly": yearly(100, 100 + g5, span) if g5 is not None else None}
            if all(x.get(k) is not None for k in w):
                scored.append((sum(w[k] * x[k] / 100 for k in w), r))
        scored.sort(key=lambda t: -t[0])
        for i, (score, r) in enumerate(scored, 1):
            r["v"]["growth_score"], r["v"]["growth_rank"] = round(score, 4), i
            for k in ("growth_score", "growth_rank"):
                r.get("m", {}).pop(k, None)
            if "m" in r and not r["m"]:
                del r["m"]
        log(f"  growth score: {len(scored):,} of {len(rows):,} counties have every input")

    def _fields_at(self, level: str) -> list[str]:
        return [f["id"] for f in self.fields if level in f["levels"]]

    def metro_redrawn(self, windows: list[int]) -> dict[int, set[str]]:
        """For each earlier ACS window, the metros OMB drew differently then (they gained or lost counties): the
        metro's published population that window differs from the sum of its counties of today. The ACS controls
        both to the same population estimates, so the same counties give exactly the same total."""
        out: dict[int, set[str]] = {}
        for w in windows:
            pub = ACS.fetch("metro", ["B01003_001"], w, moe=False)
            cty = ACS.fetch("county", ["B01003_001"], w, moe=False)
            out[w] = set()
            for tok, members in self.metros.members.items():
                total = pub.get(self.metros.cbsa[tok], {}).get("B01003_001E")
                parts = [cty.get(c, {}).get("B01003_001E") for c in members]
                if total is None or any(p is None for p in parts) or abs(sum(parts) - total) > 1:
                    out[w].add(tok)
            log(f"  metros drawn otherwise in ACS {common.window_label(w)}: {len(out[w])} of {len(self.metros)}")
        return out

    def metro_rows(self, P: dict, B: dict, E: dict, J: dict, J0: dict, acs: dict, acs_series, agrow, past: list[int],
                   counties) -> tuple[list[dict], dict, list[list], list[dict]]:
        """The metro rows (OMB July 2023 metropolitan statistical areas), their series, search entries and screen rows.

        ACS: read at the metro (CBSA) geography, with margins; history only for windows when the metro had today's
        counties. Population: the Census's metro estimates. Permits: the Census's metro files, earlier years summed
        from counties (bps_metro). Jobs (LODES), GDP and personal income (BEA): summed from the member counties, and
        each value says so. Real GDP growth is not summed (chained dollars don't add)."""
        M = self.metros
        combos = bea_combos(E, counties)
        permits, permit_note = bps_metro(B, M.members, M.by_cbsa)
        redrawn = self.metro_redrawn(past)
        both = lambda fips: J["years"].get(fips) == J["year"] and fips in J0["years"]
        rows, ser, search, screen = [], {}, [], []
        growth_fields = ("income_growth_yearly", "rent_growth_yearly", "home_value_growth_yearly")
        for r in M.rows.itertuples():
            tok, code, members = r.token, r.cbsa, list(r.counties)
            sts = sorted({c[:2] for c in members})
            notes: dict[str, str] = {}
            pop = P["metro"].get(code)
            aser = acs_series("metro", code)
            # A window when OMB drew the metro with other counties is no history point, and gives no growth.
            gone = [w for w in past if tok in redrawn.get(w, ())]
            for w in gone:
                i = past.index(w)
                for pts in aser.values():
                    pts[i] = None
            aser = {k: pts for k, pts in aser.items() if sum(p is not None for p in pts) >= 2}
            if past and past[-1] in gone:
                why = (f"The ACS {common.window_label(past[-1]).replace('-', '–')} used OMB's earlier map of this metro, with other counties, "
                       f"so the two windows cover different areas and no growth is computed.")
                notes.update({k: why for k in growth_fields})
            # Jobs: LODES summed from the member counties. Every county has jobs, so one LODES doesn't list is a
            # mismatch of geography, not zero: the metro then has no figure.
            jparts = [J["county"].get(c) for c in members]
            jobs = [sum(p[0] for p in jparts), sum(p[1] for p in jparts)] if all(p is not None for p in jparts) else None
            jgrowth = None
            if jobs is not None and all(both(s) for s in sts):
                before = [J0["county"].get(c) for c in members]
                jgrowth = yearly(sum(x[0] for x in before), jobs[0], 5) if all(x is not None for x in before) else None
            jkeys = ("jobs", "pct_jobs_high_wage", "jobs_per_resident", "jobs_growth_yearly")
            if jobs is not None:
                notes.update({k: metro_note(M, tok, "LEHD LODES, jobs by workplace") for k in jkeys})
                if jgrowth is None:
                    late = [STATES[s][1] for s in sts if not both(s)]
                    notes["jobs_growth_yearly"] = (f"LODES has no {self.lodes_base} file, or no {J['year']} file, for {' and '.join(late)}, so five-year job "
                                                   f"growth can't be measured for this metro." if late else "LODES has no figure for five years ago here.")
                notes["jobs_per_resident"] = f"Jobs {metro_note(M, tok, 'LEHD LODES')[0].lower()}{metro_note(M, tok, 'LEHD LODES')[1:-1]}, over the metro's population."
            elif "72" in sts:
                notes.update({k: "LODES does not cover Puerto Rico." for k in jkeys})
            else:
                gone_st = [STATES[s][1] for s in sts if s not in J["years"]]
                why = (f"This build did not load jobs for {' and '.join(gone_st)}." if self.only and any(s not in self.only for s in sts)
                       else f"LODES has no recent file for {' and '.join(gone_st)}." if gone_st
                       else "LODES lists no jobs for one of this metro's counties, so they are not added up.")
                notes.update({k: why for k in jkeys})
            jyears = {J["years"].get(s) for s in sts} - {None}
            prov = None
            if jobs is not None and jyears and jyears != {J["year"]}:
                y0 = min(jyears)
                prov = {f: {"source": "lodes" if f != "jobs_per_resident" else "derived", "vintage": str(y0)} for f in ("jobs", "pct_jobs_high_wage", "jobs_per_resident")}
            # GDP and personal income: BEA's county figures, summed (BEA's metro figures are the same sums).
            bv, bwhy = bea_metro(E, members, combos)
            for k in ("gdp", "personal_income_per_capita"):
                if bv.get(k) is not None:
                    notes[k] = metro_note(M, tok, "BEA county accounts")
                else:
                    notes[k] = bwhy or ("BEA's county accounts do not cover Puerto Rico." if "72" in sts else "BEA has no figure for one of this metro's counties.")
            notes["gdp_growth_yearly"] = ("BEA publishes real GDP for metro areas only through its API; chained dollars do not add up across "
                                          "counties, so this release does not sum them.")
            row = self.row("metro", tok, r.name, "metro", ["us"], acs["metro"].get(code), pop, permits.get(tok) or None,
                           r.ALAND_SQMI, r.INTPTLAT, r.INTPTLONG, permit_note=permit_note, prov_override=prov, jobs=jobs, notes=notes,
                           extra={**agrow(aser), "jobs_growth_yearly": jgrowth, **{k: bv.get(k) for k in ("gdp", "personal_income_per_capita")}})
            if "gdp_growth_yearly" in row["v"]:
                row.setdefault("m", {})["gdp_growth_yearly"] = "not_loaded"
            if row["v"].get("permits_units_10yr") is None:
                why = ("The Census's county permit files use Connecticut's planning regions only from 2023, so ten years can't be added up for this metro." if "09" in sts
                       else "The Census publishes permits for Puerto Rico's metros only from 2025." if "72" in sts
                       else "The Census's permit files don't give all ten years for this metro's counties.")
                row.setdefault("x", {}).update({k: why for k, val in row["v"].items() if k.startswith("permits_") and k.endswith("_10yr") and val is None})
            # A note belongs only to a value it explains: a figure that is there needs no "why it is missing".
            x = row.get("x", {})
            for k in list(x):
                if k in growth_fields and row["v"].get(k) is not None:
                    del x[k]
            rows.append(row)
            s = dict(aser)
            if pop:
                s["population"] = pop
            if permits.get(tok):
                s["permits_units"] = permit_fields(permits[tok], self.bps_years)[2]
            if s:
                ser[tok] = s
            p = pop[-1] if pop else (row["v"].get("population")[0] if isinstance(row["v"].get("population"), list) else row["v"].get("population"))
            search.append([tok, r.name, "metro", "Metro area", p])
            screen.append(row | {"_st": r.states.lower()})
        log(f"  metros: {len(rows):,}")
        return rows, ser, search, screen

    def put(self, key: str, obj: Any) -> None:
        if key == "release" and self.drafts:
            obj["drafts"] = sorted(self.drafts)  # built with methods not yet approved: publish_release.py refuses it
        if self.extras:  # adds the need, risk, access and seven-metro values to the file
            self.extras.augment(key, obj)
        if self.owners:  # adds the ownership values to the file, and writes its own files (owners/…, tract series)
            for k, o in self.owners.augment(key, obj):
                self.bytes += write_gz(self.dir / f"{k}.json.gz", o)
        self.bytes += write_gz(self.dir / f"{key}.json.gz", obj)

    # ------------------------------------------------------------------ the build
    def run(self) -> None:
        log(f"release {self.release} → {self.dir}")
        geo = Geo(self.only)
        log("places")
        counties = geo.counties()
        towns = geo.towns(counties)
        zips = geo.zips()
        tracts = geo.tracts(towns)
        area = areas(towns, counties, zips, tracts)
        self.metros = metro_areas()
        self.extras = Extras(towns, zips, tracts, self.only, self.fields, self.metros)
        if self.weights.get(OWNERS) is not None:
            self.owners = Ownership(towns, self.only)
        log("population estimates, permits, CPI")
        P = pep()
        B = bps()
        self.bps_years = B["years"]
        C = cpi()
        log("jobs (LEHD LODES)")
        J = lodes(sorted(self.only) if self.only else None)
        self.lodes_year = J["year"]
        jprov = lambda fips: ({f: {"source": "lodes" if f != "jobs_per_resident" else "derived", "vintage": str(J["years"][fips])} for f in ("jobs", "pct_jobs_high_wage", "jobs_per_resident")}
                              if J["years"].get(fips) not in (None, J["year"]) else None)
        # LODES lists only blocks with jobs: a place in a loaded state with none has zero jobs, not a missing figure.
        jget = lambda level, key, fips: J[level].get(key) or ([0, 0] if fips in J["years"] else None)
        whole = self.only is None  # national and regional job totals only when every state is in
        def jsum(members):
            parts = [J["state"][m] for m in members if m in J["state"]]
            return [sum(p[0] for p in parts), sum(p[1] for p in parts)] if whole and parts else None

        def jnote(members):
            gone = [STATES[m][1] for m in members if m not in J["state"] and m != "72"]
            return {k: f"Without {' and '.join(gone)}: LODES has no {self.lodes_year} file for {'it' if len(gone) == 1 else 'them'}." for k in JOB_FIELDS} if gone and whole else None

        def jgone(fips):
            # Places in a state LODES skipped: say so instead of a bare "no figure".
            return {k: f"LODES has no recent file for {STATES[fips][1]}." for k in JOB_FIELDS} if fips not in J["years"] and fips != "72" else None

        # Five years earlier, for jobs growth: the same block geography (LODES 8), exactly that year or nothing.
        self.lodes_base = J["year"] - 5
        log(f"jobs in {self.lodes_base} (LEHD LODES, for growth)")
        J0 = lodes(sorted(self.only) if self.only else None, last_year=self.lodes_base, exact=True)
        both = lambda fips: J["years"].get(fips) == J["year"] and fips in J0["years"]

        def jgrow(level, key, fips):
            if not both(fips):
                return None
            a, b = J0[level].get(key), J[level].get(key)
            return yearly(a[0] if a else None, b[0] if b else None, 5)

        def jgrow_sum(members):
            ok = [m for m in members if both(m)]
            return yearly(sum(J0["state"][m][0] for m in ok), sum(J["state"][m][0] for m in ok), 5) if whole and ok else None

        log("GDP and personal income (BEA)")
        E = bea()
        self.bea_year, self.pcpi_year = E["year"], E["pcpi_year"]

        def bfields(key):
            real = E["gdp_real"].get(key, {})
            return {"gdp": E["gdp"].get(key), "personal_income_per_capita": E["pcpi"].get(key),
                    "gdp_growth_yearly": yearly(real.get(str(self.bea_year - 5)), real.get(str(self.bea_year)), 5)}

        def bnote(geoid):
            if geoid.startswith("09"):
                return {"gdp_growth_yearly": f"BEA's figures for Connecticut's planning regions start in {self.bea_year}, so there is no growth over five years yet."}
            if geoid.startswith("51") and geoid not in E["gdp"]:
                return {k: "BEA publishes this Virginia county or city only combined with a neighbor." for k in BEA_FIELDS}
            return None

        def merge(*notes):
            out = {k: v for n in notes if n for k, v in n.items()}
            return out or None

        def agrow(ser: dict) -> dict:
            # Yearly change between the two latest non-overlapping ACS 5-year windows.
            return {dst: yearly(ser[src][-2], ser[src][-1], self.acs_gap) for src, dst in ACS_GROWTH.items() if src in ser and len(ser[src]) > 1}
        y = common.ACS_YEAR
        past = common.acs_windows()[:-1]
        log(f"ACS {self.acs_vintage} (with margins)")
        sts = sorted(self.only) if self.only else None
        acs = {lv: ACS.fetch_level(lv, y, sts) for lv in ("us", "region", "state", "metro", "county", "place", "county subdivision", "zcta", "tract")}
        log("ACS history windows")
        hist = {y: {lv: ACS.fetch_level(lv, y, sts, series_only=True) for lv in ("us", "region", "state", "metro", "county", "place", "county subdivision")} for y in past}
        series_fields = [f["id"] for f in self.fields if f.get("series") == "acs_windows"]
        windows = [common.window_label(w) for w in common.acs_windows()]

        def acs_series(lv: str, geoid: str) -> dict[str, list]:
            out = {}
            for fid in series_fields:
                pts = []
                for w in past:
                    val = hist[w][lv].get(geoid, ({}, {}))[0].get(fid)
                    pts.append(val[0] if isinstance(val, list) else val)
                cur = acs[lv].get(geoid, ({}, {}))[0].get(fid)
                pts.append(cur[0] if isinstance(cur, list) else cur)
                if sum(p is not None for p in pts) >= 2:
                    out[fid] = pts
            return out

        def sum_years(parts: list[dict]) -> dict:
            out: dict[str, tuple] = {}
            for y in self.bps_years:
                vals = [p[y] for p in parts if y in p]
                if len(vals) == len(parts):
                    out[y] = tuple(sum(x) for x in zip(*vals))
            return out

        pep_years = P["years"]
        seriesmeta = {
            **{fid: {"source": "acs5", "labels": windows} for fid in series_fields},
            "population": {"source": "pep", "labels": pep_years},
            "permits_units": {"source": "bps", "labels": self.bps_years},
        }
        search: list[list] = []
        screens: dict[str, list] = defaultdict(list)

        def series_row(pop: list | None, permits: dict | None, acsser: dict) -> dict:
            r = dict(acsser)
            if pop:
                r["population"] = pop
            if permits:
                r["permits_units"] = permit_fields(permits, self.bps_years)[2]
            return r

        # ---------------- nation and regions
        st50 = [s for s in STATES if s != "72"]
        us_pop = [sum(P["state"][s][i] for s in st50 if s in P["state"]) for i in range(len(pep_years))]
        us_permits = sum_years([B["state"][s] for s in st50 if s in B["state"]])
        aser = acs_series("us", "1")
        rows = [self.row("us", "us", "United States", "nation", [], acs["us"].get("1"), us_pop, us_permits, jobs=jsum(st50), notes=jnote(st50),
                         extra={**agrow(aser), "jobs_growth_yearly": jgrow_sum(st50), **bfields("00000")})]
        ser = {"us": series_row(us_pop, us_permits, aser)}
        for code, region in (("1", "northeast"), ("2", "midwest"), ("3", "south"), ("4", "west")):
            members = [s for s in st50 if STATES[s][2] == region]
            pop = [sum(P["state"][s][i] for s in members if s in P["state"]) for i in range(len(pep_years))]
            per = sum_years([B["state"][s] for s in members if s in B["state"]])
            tok = f"region/{region}"
            aser = acs_series("region", code)
            rows.append(self.row("region", tok, REGION_NAMES[region], "region", ["us"], acs["region"].get(code), pop, per, jobs=jsum(members), notes=jnote(members),
                                 extra={**agrow(aser), "jobs_growth_yearly": jgrow_sum(members)}))
            ser[tok] = series_row(pop, per, aser)
        self.put("table/us", {"level": "us", "shard": "us", "release": self.release, "fields": self.prov("us", P["year"], self.bps_years), "rows": rows})
        self.put("series/us", {"level": "us", "shard": "us", "release": self.release, "fields": seriesmeta, "rows": ser})

        # ---------------- states
        rows, ser = [], {}
        for fips, (abbr, name, region) in STATES.items():
            parents = [f"region/{region}", "us"] if region else ["us"]
            pop = P["state"].get(fips)
            per = dict(B["state"].get(fips, {})) or None
            aser = acs_series("state", fips)
            rows.append(self.row("state", abbr, name, "state", parents, acs["state"].get(fips), pop, per, prov_override=jprov(fips), jobs=J["state"].get(fips), notes=jgone(fips),
                                 extra={**agrow(aser), "jobs_growth_yearly": jgrow("state", fips, fips), **bfields(f"{fips}000")}))
            ser[abbr] = series_row(pop, per, aser)
            search.append([abbr, name, "state", "", pop[-1] if pop else _num(rows[-1]["v"].get("population"))])
        self.put("table/state", {"level": "state", "shard": "state", "release": self.release, "fields": self.prov("state", P["year"], self.bps_years), "rows": rows})
        self.put("series/state", {"level": "state", "shard": "state", "release": self.release, "fields": seriesmeta, "rows": ser})

        # ---------------- metro areas (OMB July 2023), one file
        log(f"metro areas (OMB {DELINEATION_VINTAGE})")
        rows, ser, msearch, mscreen = self.metro_rows(P, B, E, J, J0, acs, acs_series, agrow, past, counties)
        search.extend(msearch)
        screens["metro"].extend(mscreen)
        self.put("table/metro", {"level": "metro", "shard": "metro", "release": self.release, "fields": self.prov("metro", P["year"], self.bps_years), "rows": rows})
        self.put("series/metro", {"level": "metro", "shard": "metro", "release": self.release, "fields": seriesmeta, "rows": ser})

        # ---------------- counties, by state
        cname = {}
        pending = []
        for st, grp in counties.groupby("st"):
            if not self.keep(st):
                cname.update(dict(zip(grp["token"], grp["name"])))
                continue
            rows, ser = [], {}
            for r in grp.itertuples():
                pop = P["county"].get(r.GEOID)
                per = dict(B["county"].get(r.GEOID, {})) or None
                aser = acs_series("county", r.GEOID)
                row = self.row("county", r.token, r.name, "county", r.parents, acs["county"].get(r.GEOID), pop, per, r.ALAND_SQMI, r.INTPTLAT, r.INTPTLONG,
                               prov_override=jprov(st), jobs=jget("county", r.GEOID, st), notes=merge(jgone(st), bnote(r.GEOID)),
                               extra={**agrow(aser), "jobs_growth_yearly": jgrow("county", r.GEOID, st), **bfields(r.GEOID)})
                rows.append(row)
                ser[r.token] = series_row(pop, per, aser)
                cname[r.token] = r.name
                search.append([r.token, r.name, "county", STATES[st][1], _num(row["v"].get("population"))])
                screens["county"].append(row | {"_st": STATES[st][0]})
            pending.append((st, rows, ser))
        if self.weights.get(SCORE):
            self.score_counties([r for _, rows, _ in pending for r in rows], P)
        for st, rows, ser in pending:
            self.put(f"table/county/{st}", {"level": "county", "shard": st, "release": self.release, "fields": self.prov("county", P["year"], self.bps_years), "rows": rows})
            self.put(f"series/county/{st}", {"level": "county", "shard": st, "release": self.release, "fields": seriesmeta, "rows": ser})

        # ---------------- towns, by state
        for st, grp in towns.groupby("st"):
            rows, ser = [], {}
            dupes = grp["name"].duplicated(keep=False)
            for r, dup in zip(grp.itertuples(), dupes):
                is_place = r.acs == "place"
                pop = P["place"].get(r.GEOID) if is_place else P["mcd"].get(r.GEOID)
                per = B["place"].get(r.GEOID) if is_place else B["mcd"].get(r.GEOID)
                per = dict(per) if per else None
                a = acs["place" if is_place else "county subdivision"].get(r.GEOID)
                note = imputed_note(B["months"]["place" if is_place else "mcd"].get(r.GEOID), self.bps_years) if per else None
                aser = acs_series("place" if is_place else "county subdivision", r.GEOID)
                row = self.row("town", r.token, r.name, r.kind, r.parents, a, pop, per, r.ALAND_SQMI, r.INTPTLAT, r.INTPTLONG, permit_note=note,
                               prov_override=jprov(st), jobs=jget("place" if is_place else "mcd", r.GEOID, st), notes=jgone(st),
                               extra={**agrow(aser), "jobs_growth_yearly": jgrow("place" if is_place else "mcd", r.GEOID, st)})
                rows.append(row)
                s = series_row(pop, per, aser)
                if s:
                    ser[r.token] = s
                qual = f"{cname.get(r.county, '')}, {STATES[st][1]}" if dup else STATES[st][1]
                search.append([r.token, r.name, "town", qual, _num(row["v"].get("population"))])
                screens["town"].append(row | {"_st": STATES[st][0]})
            self.put(f"table/town/{st}", {"level": "town", "shard": st, "release": self.release, "fields": self.prov("town", P["year"], self.bps_years), "rows": rows})
            self.put(f"series/town/{st}", {"level": "town", "shard": st, "release": self.release, "fields": seriesmeta, "rows": ser})
            log(f"  towns {STATES[st][0]}: {len(rows):,}")

        # ---------------- ZIPs, by first three digits
        by3: dict[str, list] = defaultdict(list)
        for r in zips.itertuples():
            row = self.row("zip", r.token, r.name, "zcta", r.parents, acs["zcta"].get(r.GEOID), None, None, r.ALAND_SQMI, r.INTPTLAT, r.INTPTLONG,
                           prov_override=jprov(r.st), jobs=jget("zcta", r.GEOID, r.st), notes=jgone(r.st), extra={"jobs_growth_yearly": jgrow("zcta", r.GEOID, r.st)})
            if area.get(r.token):
                row["w"] = area[r.token]
            by3[r.GEOID[:3]].append(row)
            search.append([r.token, r.name, "zip", f"{area.get(r.token) or cname.get(r.parents[0], '')}, {STATES[r.st][1]}", _num(row["v"].get("population"))])
            screens["zip"].append(row | {"_st": STATES[r.st][0]})
        for z3, rows in by3.items():
            self.put(f"table/zip/{z3}", {"level": "zip", "shard": z3, "release": self.release, "fields": self.prov("zip", P["year"], self.bps_years), "rows": rows})
        log(f"  ZIPs: {len(zips):,}")

        # ---------------- tracts, by county, with neighbors
        for county, grp in tracts.groupby(tracts["GEOID"].str[:5]):
            rows = [
                self.row("tract", r.token, r.name, "tract", r.parents, acs["tract"].get(r.GEOID), None, None, r.ALAND_SQMI, r.INTPTLAT, r.INTPTLONG, r.flags,
                         prov_override=jprov(county[:2]), jobs=jget("tract", r.GEOID, county[:2]), notes=jgone(county[:2]),
                         extra={"jobs_growth_yearly": jgrow("tract", r.GEOID, county[:2])})
                for r in grp.itertuples()
            ]
            for row in rows:
                if area.get(row["t"]):
                    row["w"] = area[row["t"]]
            self.put(f"table/tract/{county}", {"level": "tract", "shard": county, "release": self.release, "fields": self.prov("tract", P["year"], self.bps_years), "rows": rows})
        log(f"  tracts: {len(tracts):,}")
        n = 0
        for st, parents in within(towns, zips, tracts).items():
            self.put(f"within/{st}", {"state": STATES[st][0], "release": self.release, "within": parents})
            n += len(parents)
        log(f"  within: {n:,} parents")
        # A metro's counties, towns, ZIPs and tracts, through its member counties: one small file per metro.
        for tok, kids in metro_within(self.metros, counties[counties["st"].map(self.keep)], towns, zips, tracts).items():
            self.put(f"within/{tok}", {"metro": tok, "release": self.release, "within": {tok: kids}})
        if self.edges:
            pairs = 0
            for st in sorted(tracts["st"].unique()):
                for county, prs in adjacency(st).items():
                    self.put(f"adj/{county}", {"county": county, "release": self.release, "pairs": prs})
                    pairs += len(prs)
            log(f"  tract neighbors: {pairs:,} pairs")

        # ---------------- search and screen indexes, release file
        self.put("search", {"release": self.release, "rows": search})
        for lv, rows in screens.items():
            ids = [f["id"] for f in self.fields if f.get("screen") and lv in f["levels"]]
            bases = list(dict.fromkeys(f["base"]["field"] for f in self.fields if f.get("base") and lv in f["levels"] and f["base"]["field"] not in ids))
            cols = ids + bases
            prov = self.prov(lv, P["year"], self.bps_years)
            out = [[r["t"], r["n"], r["_st"], *[_num(r["v"].get(c)) for c in cols]] for r in rows]
            self.put(f"screen/{lv}", {"level": lv, "release": self.release, "fields": cols, "prov": {c: prov[c] for c in cols if c in prov}, "rows": out})
        counts = {"state": len(STATES), "metro": len(self.metros), "county": len(counties) if not self.only else int(counties["st"].isin(self.only).sum()), "town": len(towns), "zip": len(zips), "tract": len(tracts)}
        self.put("release", {"id": self.release, "built": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"), "vintages": {"acs5": self.acs_vintage, "pep": str(P["year"]), "bps": self.bps_years[-1], "lodes": str(J["year"]), "bea": str(self.bea_year), "metro": f"OMB {DELINEATION_VINTAGE}"},
                             "counts": counts, "states": sorted(STATES[s][0] for s in self.only) if self.only else "all", "cpi": C})
        log(f"done: {self.bytes / 1e6:.1f} MB gzipped in {self.dir}")


def _num(v: Any) -> float | None:
    return v[0] if isinstance(v, list) else v


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--states", help="comma-separated state abbreviations (default: all)")
    ap.add_argument("--release", default=dt.date.today().isoformat())
    ap.add_argument("--no-edges", action="store_true")
    ap.add_argument("--acs-year", type=int, help="last year of the ACS 5-year release (default: the newest on the Census API)")
    ap.add_argument("--draft", default="", help="comma-separated methods (content/methods/<id>.md) to build before they are approved, "
                    "for a scratch release to review; the release says so and publish_release.py refuses it")
    a = ap.parse_args()
    only = None
    if a.states:
        by_abbr = {v[0]: k for k, v in STATES.items()}
        only = {by_abbr[s.strip().lower()] for s in a.states.split(",")}
    common.set_acs_year(a.acs_year or common.latest_acs_year())
    log(f"ACS 5-year {common.window_label(common.ACS_YEAR)}")
    Builder(only, a.release, not a.no_edges, frozenset(m.strip() for m in a.draft.split(",") if m.strip())).run()


if __name__ == "__main__":
    main()
