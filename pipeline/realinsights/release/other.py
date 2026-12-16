"""Population estimates (PEP), building permits (BPS) and the CPI-U, each read from the publisher's own files."""
from __future__ import annotations

import datetime as dt

import csv
import io
from collections import defaultdict

import pandas as pd

from .common import RAW, STATES, download, log

# ------------------------------------------------------------------ Census Population Estimates
PEP_SUB = "https://www2.census.gov/programs-surveys/popest/datasets/2020-{y}/cities/totals/sub-est{y}.csv"
PEP_CO = "https://www2.census.gov/programs-surveys/popest/datasets/2020-{y}/counties/totals/co-est{y}-alldata.csv"
PEP_CBSA = "https://www2.census.gov/programs-surveys/popest/datasets/2020-{y}/metro/totals/cbsa-est{y}-alldata.csv"


def _latest(url: str, name: str, years: tuple[int, ...] | None = None) -> tuple[pd.DataFrame, int]:
    this = dt.date.today().year
    for y in years or range(this, this - 4, -1):
        try:
            p = download(url.format(y=y), RAW / "pep" / name.format(y=y))
            return pd.read_csv(p, dtype=str, encoding="latin-1"), y
        except FileNotFoundError:
            continue
    raise FileNotFoundError(url)


def pep() -> dict:
    """{'year': 2025, 'years': [...], 'state': {fips: [pops]}, 'county': {geoid5: [...]}, 'place': {geoid7: [...]}, 'mcd': {geoid10: [...]},
    'metro': {cbsa: [...]}} (metro areas as the estimates delineate them: OMB July 2023 for vintage 2023 on)"""
    sub, y = _latest(PEP_SUB, "sub-est{y}.csv")
    co, y2 = _latest(PEP_CO, "co-est{y}-alldata.csv")
    y = min(y, y2)
    years = list(range(2020, y + 1))
    cols = [f"POPESTIMATE{v}" for v in years]
    out: dict = {"year": y, "years": [str(v) for v in years], "state": {}, "county": {}, "place": {}, "mcd": {}, "metro": {}}
    for _, r in co.iterrows():
        vals = [int(r[c]) for c in cols]
        if r["SUMLEV"] == "040":
            out["state"][r["STATE"]] = vals
        elif r["SUMLEV"] == "050":
            out["county"][r["STATE"] + r["COUNTY"]] = vals
    for _, r in sub.iterrows():
        try:
            vals = [int(r[c]) for c in cols]
        except (TypeError, ValueError):
            continue
        if r["SUMLEV"] in ("162", "170"):
            out["place"][r["STATE"] + r["PLACE"]] = vals
        elif r["SUMLEV"] == "061":
            out["mcd"][r["STATE"] + r["COUNTY"] + r["COUSUB"]] = vals
    try:
        cb, _ = _latest(PEP_CBSA, "cbsa-est{y}-alldata.csv", years=(y,))
        for _, r in cb[cb["LSAD"] == "Metropolitan Statistical Area"].iterrows():
            out["metro"][r["CBSA"]] = [int(r[c]) for c in cols]
    except FileNotFoundError:
        log(f"  population estimates: no {y} metro file yet; metros take the ACS population")
    log(f"  population estimates {y}: {len(out['place']):,} places, {len(out['mcd']):,} townships, {len(out['county']):,} counties, {len(out['metro']):,} metros")
    return out


# ------------------------------------------------------------------ Census Building Permits Survey
BPS = "https://www2.census.gov/econ/bps/{kind}/{name}"
REGION_FILES = {"Northeast Region": "ne", "Midwest Region": "mw", "South Region": "so", "West Region": "we"}
FIRST_YEAR = 2010


def _rows(text: str) -> list[list[str]]:
    out = []
    for row in csv.reader(io.StringIO(text)):
        if len(row) > 5 and row[0].strip()[:4].isdigit():
            out.append([c.strip() for c in row])
    return out


def _units(cells: list[str]) -> tuple[int, int, int]:
    """(all units, units in 5+ unit buildings, declared value) from the 12 imputed columns."""
    n = [int(float(c or 0)) for c in cells[:12]]
    units = n[1] + n[4] + n[7] + n[10]
    value = n[2] + n[5] + n[8] + n[11]
    return units, n[10], value


def bps(last_year: int | None = None) -> dict:
    """{'years': [...], 'state': {fips: {year: (units, u5, value)}}, 'county': {...}, 'place': {state+place5: ...}, 'mcd': {geoid10: ...}}"""
    out: dict = {"state": defaultdict(dict), "county": defaultdict(dict), "place": defaultdict(dict), "mcd": defaultdict(dict), "years": [],
                 "months": {"place": defaultdict(dict), "mcd": defaultdict(dict)}}
    y = last_year or dt.date.today().year
    while True:
        try:
            download(BPS.format(kind="County", name=f"co{y}a.txt"), RAW / "bps" / f"co{y}a.txt")
            break
        except FileNotFoundError:
            y -= 1
    last = y
    for year in range(FIRST_YEAR, last + 1):
        out["years"].append(str(year))
        co = (RAW / "bps" / f"co{year}a.txt")
        download(BPS.format(kind="County", name=f"co{year}a.txt"), co)
        for r in _rows(co.read_text(encoding="latin-1")):
            out["county"][r[1].zfill(2) + r[2].zfill(3)][str(year)] = _units(r[6:])
        st = RAW / "bps" / f"st{year}a.txt"
        download(BPS.format(kind="State", name=f"st{year}a.txt"), st)
        for r in _rows(st.read_text(encoding="latin-1")):
            u, u5, v = _units(r[5:])
            out["state"][r[1].zfill(2)][str(year)] = (u, u5, v * 1000)  # state files give value in thousands of dollars
        for region, short in REGION_FILES.items():
            p = RAW / "bps" / f"{short}{year}a.txt"
            download(BPS.format(kind=f"Place/{region}", name=f"{short}{year}a.txt").replace(" ", "%20"), p)
            for r in _rows(p.read_text(encoding="latin-1")):
                stf, county, fplace, fmcd = r[1].zfill(2), r[3].zfill(3), r[5].zfill(5), r[6].zfill(5)
                u = _units(r[17:])
                months = int(float(r[15] or 0))  # months this permit office reported; the rest is Census imputation
                if fplace not in ("00000", "99990", "99999"):
                    k = stf + fplace
                    prev = out["place"][k].get(str(year))
                    out["place"][k][str(year)] = tuple(a + b for a, b in zip(prev, u)) if prev else u
                    out["months"]["place"][k][str(year)] = min(months, out["months"]["place"][k].get(str(year), 12))
                if fmcd not in ("00000", "99990", "99999"):
                    out["mcd"][stf + county + fmcd][str(year)] = u
                    out["months"]["mcd"][stf + county + fmcd][str(year)] = months
    log(f"  building permits {FIRST_YEAR}–{last}: {len(out['place']):,} places, {len(out['mcd']):,} townships, {len(out['county']):,} counties")
    return out


BPS_CBSA = "https://www2.census.gov/econ/bps/CBSA%20(beginning%20Jan%202024)/cbsa{y}a.txt"
BPS_CBSA_FIRST = 2024  # the first year the Census tabulated metros on the July 2023 delineation


def bps_metro(B: dict, members: dict[str, list[str]], cbsa_of: dict[str, str]) -> tuple[dict[str, dict], str]:
    """Permits by metro on today's boundaries: {metro token: {year: (units, units in 5+, value)}}, and a note.

    From 2024 the Census publishes metro (CBSA) files on the July 2023 delineation, and they are read as published.
    Its earlier metro files use older boundaries, so earlier years are the sum of the metro's counties: the same sum
    the Census makes (its 2024 and 2025 metro figures equal the sum of the counties in its county files, counties not
    in those files adding nothing). A year with none of the metro's counties in the county file has no figure."""
    out: dict[str, dict] = {m: {} for m in members}
    cbsa_years = [y for y in B["years"] if int(y) >= BPS_CBSA_FIRST]
    read = []
    for y in cbsa_years:
        try:
            p = download(BPS_CBSA.format(y=y), RAW / "bps" / f"cbsa{y}a.txt")
        except FileNotFoundError:
            continue
        read.append(y)
        for r in _rows(p.read_text(encoding="latin-1")):
            m = cbsa_of.get(r[2].zfill(5))
            if m:
                u, u5, v = _units(r[5:])
                out[m][y] = (u, u5, v * 1000)  # metro files give value in thousands of dollars
    for m, cs in members.items():
        for y in B["years"]:
            if y in read:
                continue
            parts = [B["county"][c][y] for c in cs if c in B["county"] and y in B["county"][c]]
            if parts:
                out[m][y] = tuple(sum(x) for x in zip(*parts))
    first = read[0] if read else None
    note = (f"From {first} on, the Census's own metro (CBSA) figures; earlier years are the sum of the metro's counties, as "
            f"the Census adds them, so every year uses the July 2023 metro boundaries.") if first else \
        "Summed from the metro's counties (Census county files), so every year uses the July 2023 metro boundaries."
    log(f"  building permits by metro: {len(members):,} metros (metro files {', '.join(read) or 'none'}; earlier years from counties)")
    return out, note


def imputed_note(months: dict[str, int] | None, years: list[str]) -> str | None:
    """A note when a permit office did not report every month of the ten years (the Census estimated the rest)."""
    if not months:
        return None
    last10 = years[-10:]
    short = [y for y in last10 if months.get(y, 12) < 12]
    none = [y for y in last10 if months.get(y, 12) == 0]
    if not short:
        return None
    if len(none) == len(last10):
        return "This permit office did not report to the Census in these ten years; every figure is a Census estimate."
    return f"This permit office reported for only part of {len(short)} of the ten years; the Census estimated the rest."


def permit_fields(by_year: dict[str, tuple[int, int, int]], years: list[str]) -> tuple[dict, dict, list]:
    """Latest-year and ten-year permit fields, the yearly series, and missing reasons for incomplete histories."""
    vals: dict = {}
    missing: dict = {}
    last10 = years[-10:]
    latest = years[-1]
    if latest in by_year:
        vals["permits_units"] = by_year[latest][0]
    else:
        vals["permits_units"] = None
        missing["permits_units"] = "no_figure"
    if all(y in by_year for y in last10):
        u = sum(by_year[y][0] for y in last10)
        u5 = sum(by_year[y][1] for y in last10)
        v = sum(by_year[y][2] for y in last10)
        vals.update(permits_units_10yr=u, permits_units_5plus_10yr=u5)
        vals["permits_pct_5plus_10yr"] = round(u5 / u * 100, 1) if u else None
        vals["permits_value_per_unit_10yr"] = int(round(v / u)) if u else None  # declared value in dollars
        if not u:
            missing.update(permits_pct_5plus_10yr="small_base", permits_value_per_unit_10yr="small_base")
    else:
        for k in ("permits_units_10yr", "permits_units_5plus_10yr", "permits_pct_5plus_10yr", "permits_value_per_unit_10yr"):
            vals[k] = None
            missing[k] = "no_figure"
    series = [by_year[y][0] if y in by_year else None for y in years]
    return vals, missing, series


# ------------------------------------------------------------------ CPI-U (yearly averages, via FRED)
FRED = "https://fred.stlouisfed.org/graph/fredgraph.csv?id=CPIAUCNS"


def cpi() -> dict[str, float]:
    p = download(FRED, RAW / "cpi" / "CPIAUCNS.csv")
    df = pd.read_csv(p)
    df.columns = ["date", "v"]
    df["y"] = df["date"].str[:4]
    df["v"] = pd.to_numeric(df["v"], errors="coerce")
    g = df.groupby("y")["v"].agg(["mean", "count"])
    return {y: round(r["mean"], 3) for y, r in g.iterrows() if r["count"] == 12 and int(y) >= 2000}


def state_fips_ok(f: str) -> bool:
    return f in STATES


# ------------------------------------------------------------------ Census LEHD LODES (jobs by workplace)
LODES_WAC = "https://lehd.ces.census.gov/data/lodes/LODES8/{st}/wac/{st}_wac_S000_JT00_{y}.csv.gz"
LODES_XWALK = "https://lehd.ces.census.gov/data/lodes/LODES8/{st}/{st}_xwalk.csv.gz"


def lodes(states: list[str] | None = None, last_year: int | None = None, exact: bool = False) -> dict:
    """Jobs by workplace, summed from blocks: {'year': 2024, 'years': {fips: year}, level: {geoid: [jobs, jobs over $3,333]}}.

    Levels: state, county (5), tract (11), zcta (5), place (state+place, 7), mcd (10). A state whose newest file is
    missing falls back up to four years, unless `exact` (for a fixed base year); `years` says which year each state is."""
    import gzip as _gz

    out: dict = {"years": {}, "state": {}, "county": defaultdict(lambda: [0, 0]), "tract": defaultdict(lambda: [0, 0]),
                 "zcta": defaultdict(lambda: [0, 0]), "place": defaultdict(lambda: [0, 0]), "mcd": defaultdict(lambda: [0, 0])}
    top = last_year or dt.date.today().year
    for fips in sorted(states or STATES):
        st = STATES[fips][0]
        if fips == "72":
            continue  # LODES has no Puerto Rico
        wac, year = None, None
        for y in range(top, top - (1 if exact else 5), -1):
            try:
                wac = download(LODES_WAC.format(st=st, y=y), RAW / "lodes" / f"{st}_wac_{y}.csv.gz")
                year = y
                break
            except FileNotFoundError:
                continue
        if wac is None:
            log(f"  LODES: no file for {st}")
            continue
        xw = download(LODES_XWALK.format(st=st), RAW / "lodes" / f"{st}_xwalk.csv.gz")
        x = pd.read_csv(_gz.open(xw), dtype=str, usecols=["tabblk2020", "zcta", "stplc", "ctycsub"])
        x = x.set_index("tabblk2020")
        w = pd.read_csv(_gz.open(wac), dtype={"w_geocode": str}, usecols=["w_geocode", "C000", "CE03"])
        w = w.join(x, on="w_geocode")
        w["county"] = w["w_geocode"].str[:5]
        w["tract"] = w["w_geocode"].str[:11]
        if fips == "09":
            _ct_planning_regions(w)
        out["years"][fips] = year
        out["state"][fips] = [int(w["C000"].sum()), int(w["CE03"].sum())]
        for level, col in (("county", "county"), ("tract", "tract"), ("zcta", "zcta"), ("place", "stplc"), ("mcd", "ctycsub")):
            g = w[w[col].notna() & ~w[col].astype(str).str.fullmatch(r"9+")].groupby(col)[["C000", "CE03"]].sum()
            for k, r in g.iterrows():
                acc = out[level][str(k)]
                acc[0] += int(r["C000"])
                acc[1] += int(r["CE03"])
    ys = sorted(set(out["years"].values()))
    out["year"] = ys[-1] if ys else None
    log(f"  LODES {out['year']}: {len(out['state'])} states, {len(out['tract']):,} tracts" + (f" (some states from {ys[0]})" if len(ys) > 1 else ""))
    return out


def _ct_planning_regions(w: pd.DataFrame) -> None:
    """Connecticut: LODES keeps the 2020 blocks' old counties, but the release (like the ACS since 2022) uses the
    planning regions, with new county codes for its counties, towns and tracts. Each block's town (county
    subdivision, the same five-digit code in both) says which planning region it is in; tract codes are unchanged.
    Without this, Connecticut's counties, towns and tracts would find no jobs and read as zero."""
    from .geo import gazetteer

    cs = gazetteer("cousubs")
    region = {g[5:]: g[:5] for g in cs["GEOID"] if g.startswith("09")}
    town = w["ctycsub"].astype(str).str[-5:]
    new = town.map(region)
    ok = new.notna()
    w.loc[ok, "county"] = new[ok]
    w.loc[ok, "tract"] = new[ok] + w.loc[ok, "w_geocode"].str[5:11]
    w.loc[ok, "ctycsub"] = new[ok] + town[ok]


def yearly(a: float | None, b: float | None, years: int) -> float | None:
    """The compound yearly rate from a to b over `years`, in percent (one decimal); None without both."""
    if a is None or b is None or a <= 0 or b <= 0 or years <= 0:
        return None
    return round(((b / a) ** (1 / years) - 1) * 100, 1)


# ------------------------------------------------------------------ BEA regional accounts (GDP, personal income)
BEA = "https://apps.bea.gov/regional/zip/{table}.zip"


def _bea_table(name: str) -> tuple[pd.DataFrame, list[str]]:
    """One BEA bulk table, every area: rows keyed by GeoFIPS ('00000' the nation, 'SS000' a state, a county's FIPS)."""
    import time
    import zipfile

    path = RAW / "bea" / f"{name}.zip"
    # The address never changes; BEA replaces the file each year. Re-download after a month.
    stale = not path.exists() or time.time() - path.stat().st_mtime > 30 * 86400
    download(BEA.format(table=name), path, refresh=stale)
    with zipfile.ZipFile(path) as z:
        member = next(n for n in z.namelist() if "__ALL_AREAS_" in n and n.endswith(".csv"))
        df = pd.read_csv(z.open(member), dtype=str, encoding="latin-1")
    df.columns = [c.strip() for c in df.columns]
    df = df[df["LineCode"].fillna("").str.strip().str.isdigit()].copy()
    df["GeoFIPS"] = df["GeoFIPS"].str.replace('"', "").str.strip()
    df["LineCode"] = df["LineCode"].str.strip()
    years = [c for c in df.columns if c.isdigit()]
    return df, years


def bea() -> dict:
    """{'year': 2024, 'gdp': {fips: dollars}, 'gdp_real': {fips: {year: chained dollars}}, 'pcpi': {fips: dollars},
    'pcpi_year': 2024}. GeoFIPS keys: '00000' the nation, 'SS000' a state, a county's five digits. BEA's own
    combined areas (Virginia's independent cities with a county) don't match any county and are skipped."""
    num = lambda s: pd.to_numeric(s, errors="coerce")
    gdp, gy = _bea_table("CAGDP1")
    real = gdp[gdp["LineCode"] == "1"].set_index("GeoFIPS")[gy].apply(num)
    cur = gdp[gdp["LineCode"] == "3"].set_index("GeoFIPS")[gy].apply(num)
    year = max(y for y in gy if pd.notna(real.loc["00000", y]))
    inc, iy = _bea_table("CAINC1")
    pc = inc[inc["LineCode"] == "3"].set_index("GeoFIPS")[iy].apply(num)
    pyear = max(y for y in iy if pd.notna(pc.loc["00000", y]))
    pi = inc[inc["LineCode"] == "1"].set_index("GeoFIPS")[iy].apply(num)
    ppop = inc[inc["LineCode"] == "2"].set_index("GeoFIPS")[iy].apply(num)
    out = {
        "year": int(year),
        "pcpi_year": int(pyear),
        "gdp": {f: float(v) * 1000 for f, v in cur[year].items() if pd.notna(v)},
        "gdp_real": {f: {y: float(v) for y, v in r.items() if pd.notna(v)} for f, r in real.iterrows()},
        "pcpi": {f: float(v) for f, v in pc[pyear].items() if pd.notna(v)},
        # For metros, summed from counties: personal income (dollars) and the population BEA divides it by.
        "pi": {f: float(v) * 1000 for f, v in pi[pyear].items() if pd.notna(v)},
        "pi_pop": {f: float(v) for f, v in ppop[pyear].items() if pd.notna(v)},
        "names": dict(zip(gdp["GeoFIPS"], gdp["GeoName"].str.strip())),
    }
    log(f"  BEA: GDP {year} for {len(out['gdp']):,} areas, personal income {pyear} for {len(out['pcpi']):,}")
    return out


def bea_combos(E: dict, counties: pd.DataFrame) -> dict[str, str]:
    """County GEOID -> BEA area code, for the counties BEA publishes only combined with a neighbor: Virginia's
    independent cities ("Albemarle + Charlottesville, VA*" is 51901) and Kalawao with Maui. Read off BEA's own names."""
    import re

    out: dict[str, str] = {}
    for code, name in E["names"].items():
        if "+" not in name:
            continue
        mine = counties[counties["GEOID"].str[:2] == code[:2]]
        by_name = {n.lower(): g for g, n in zip(mine["GEOID"], mine["name"])}
        for p in re.split(r",\s*|\s*\+\s*", re.sub(r",\s*[A-Z]{2}\*?$", "", name).strip()):
            p = p.strip().rstrip("*")
            # "James City" is a county, "Fairfax City" a city: try the county first.
            cand = [f"{p} County", f"{p} city", *([f"{p[:-5]} city"] if p.endswith(" City") else [])]
            hit = next((by_name[c.lower()] for c in cand if c.lower() in by_name), None)
            if hit:
                out[hit] = code
    return out


def bea_metro(E: dict, members: list[str], combos: dict[str, str]) -> tuple[dict, str | None]:
    """GDP (current dollars) and personal income per resident for one metro, summed from its counties (BEA's metro
    figures are the same sums), and a note when a county can't be placed. Real GDP is not summed: chained dollars
    don't add up across areas."""
    areas: set[str] = set()
    for c in members:
        if c in E["gdp"] or c in E["pi"]:
            areas.add(c)
        elif c in combos:
            areas.add(combos[c])
        else:
            return {}, None
    inside = set(members)
    split = [a for a in areas if a in combos.values() and any(combos.get(c) == a and c not in inside for c in combos)]
    if split:
        return {}, "BEA publishes one of this metro's counties only combined with a neighbor outside the metro."
    gdp = [E["gdp"].get(a) for a in areas]
    pi = [E["pi"].get(a) for a in areas]
    pop = [E["pi_pop"].get(a) for a in areas]
    out: dict = {}
    if all(v is not None for v in gdp):
        out["gdp"] = sum(gdp)
    if all(v is not None for v in pi + pop) and sum(pop):
        out["personal_income_per_capita"] = round(sum(pi) / sum(pop))
    return out, None


def job_fields(acc: list[int] | None) -> dict:
    """jobs and the share over $3,333 a month, from [jobs, high-wage jobs]."""
    if acc is None:
        return {}
    jobs, high = acc
    return {"jobs": jobs, "pct_jobs_high_wage": round(high / jobs * 100, 1) if jobs else None}
