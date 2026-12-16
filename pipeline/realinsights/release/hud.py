"""Need and subsidy, from HUD (and Treasury's Opportunity Zones as HUD maps them):

- Housing Choice Vouchers by tract (HUD open data, ArcGIS): vouchers in use; per 100 renter households (ACS)
- Qualified Census Tracts (2027 from HUD open data; 2026 only from HUD User, which refuses scripted downloads)
- Small Area and non-metropolitan Difficult Development Areas, by ZIP (same: 2027 loaded, 2026 not)
- Opportunity Zones: the 2018 designations (on 2010 tracts) and the 2027 designations (on 2020 tracts)
- the LIHTC property database (HUD open data): tax credit properties and their low-income units
- CHAS 2018-2022 (HUD User files): read when they are in pipeline/raw/release/extra/chas/ (HUD User answers a
  script with an AWS WAF challenge, so they are downloaded by hand from https://www.huduser.gov/portal/datasets/cp.html)
- Fair Market Rents, Small Area FMRs and income limits: the HUD User API, only with HUD_API_KEY in the repo .env

Each function returns a rollup.Store; extras.py writes it into the release.
"""
from __future__ import annotations

import io
import json
import os
import re
import zipfile
from collections import defaultdict
from typing import Any

import geopandas as gpd
import pandas as pd
import requests

from ..paths import ROOT
from . import common
from .common import STATES, download
from .rollup import RAW_X, Places, Store, all_tracts, arcgis, num, points_in, rollup, say, shown, tract_acs, tract_shapes_all, town_and_zip_tokens

HUD = "https://services.arcgis.com/VTyQ9soqVukalItT/arcgis/rest/services/{name}/FeatureServer/{layer}"
ALL = ("tract", "county", "state", "region", "us", "town", "zip", "metro")
UP = ("county", "state", "region", "us", "town", "zip", "metro")


# ------------------------------------------------------------------ Housing Choice Vouchers
def hcv(places: Places) -> Store:
    s = Store()
    rows = arcgis(HUD.format(name="Housing_Choice_Vouchers_by_Tract", layer=0), RAW_X / "hud" / "hcv_by_tract.json",
                  fields="GEOID,HCV_PUBLIC,HCV_PUBLIC_PCT")
    listed = {str(r["GEOID"]): num(r.get("HCV_PUBLIC")) for r in rows if r.get("GEOID")}
    renters = tract_acs(["B25003_003"])
    parts: dict[str, dict[str, float]] = {}
    for g in set(renters) | set(listed):
        if g[:2] not in STATES:
            continue
        n = listed.get(g)
        rent = renters.get(g, {}).get("B25003_003")
        sup = 1.0 if g in listed and n is None else 0.0
        parts[g] = {"hcv": n or 0.0, "renters": rent or 0.0, "suppressed": sup, "known": 0.0 if n is None else 1.0}
        tok = f"tract/{g}"
        if g not in listed:
            s.miss(tok, "hcv_vouchers", "no_figure", "HUD's file has no row for this tract.")
            s.miss(tok, "hcv_per_100_renters", "no_figure", "HUD's file has no row for this tract.")
        elif n is None:
            note = "HUD withholds tracts with 10 or fewer voucher holders."
            s.miss(tok, "hcv_vouchers", "suppressed", note)
            s.miss(tok, "hcv_per_100_renters", "suppressed", note)
        else:
            s.put(tok, "hcv_vouchers", int(n))
            if rent:
                s.put(tok, "hcv_per_100_renters", round(n / rent * 100, 1))
            else:
                s.miss(tok, "hcv_per_100_renters", "no_figure", "No renter households here (ACS).")
    for tok, o in rollup(parts, places, UP).items():
        if not o.get("known"):
            note = "HUD withholds every tract here (10 or fewer voucher holders each)." if o.get("suppressed") else None
            s.miss(tok, "hcv_vouchers", "suppressed" if note else "no_figure", note)
            s.miss(tok, "hcv_per_100_renters", "suppressed" if note else "no_figure", note)
            continue
        k = int(o.get("suppressed", 0))
        note = (f"Leaves out {k:,} tract{'s' if k != 1 else ''} where HUD withholds the count (10 or fewer voucher holders "
                f"each), so the true number is up to {10 * k:,} higher.") if k else None
        s.put(tok, "hcv_vouchers", int(o["hcv"]), note)
        if o.get("renters"):
            s.put(tok, "hcv_per_100_renters", round(o["hcv"] / o["renters"] * 100, 1), note)
    s.prov["hcv_vouchers"] = {"source": "hud_hcv", "vintage": "September 2026"}
    s.prov["hcv_per_100_renters"] = {"source": "derived", "vintage": f"HUD September 2026; ACS {common.window_label(common.ACS_YEAR)}"}
    s.vintages["hud_hcv"] = "2026-09"
    say(s, f"HUD Housing Choice Vouchers: {sum(1 for v in listed.values() if v is not None):,} tracts with a count, "
           f"{sum(1 for v in listed.values() if v is None):,} withheld (10 or fewer)")
    return s


# ------------------------------------------------------------------ QCT, DDA, Opportunity Zones
REFUSED = "HUD User (www.huduser.gov) answers scripted downloads with HTTP 202 and x-amzn-waf-action: challenge"


def designations(places: Places, zips_all: pd.DataFrame) -> Store:
    """Tract flags (1 or 0) for QCTs and Opportunity Zones, ZIP flags for DDAs, and counts of them in larger places."""
    s = Store()
    tracts = all_tracts()
    flags: dict[str, dict[str, float]] = {g: {} for g in tracts}

    # QCT 2027: HUD's open-data layer "Qualified Census Tracts 2027" (service QUALIFIED_CENSUS_TRACTS_2026)
    q27 = {str(r["GEOID"]) for r in arcgis(HUD.format(name="QUALIFIED_CENSUS_TRACTS_2026", layer=0), RAW_X / "hud" / "qct_2027.json", fields="GEOID") if r.get("GEOID")}
    for g in tracts:
        flags[g]["qct_2027"] = 1.0 if g in q27 else 0.0
    say(s, f"HUD Qualified Census Tracts 2027: {len(q27):,} listed, {len(q27 & set(tracts)):,} match a 2020 tract")
    q26 = _hud_user_csv("QCT2026CSV.zip")
    if q26 is not None:
        col = next(c for c in q26.columns if c.lower() in ("geoid", "fips", "tract_fips"))
        got = set(q26[col].astype(str).str.zfill(11))
        for g in tracts:
            flags[g]["qct_2026"] = 1.0 if g in got else 0.0
        s.prov["qct_2026"] = {"source": "hud_qct", "vintage": "2026"}
    else:
        s.unloaded.add("qct_2026")
        say(s, f"HUD Qualified Census Tracts 2026: not loaded ({REFUSED}; only 2025 and 2027 are on HUD's open-data site)")

    # Opportunity Zones, 2018 designations: 2010 tracts, carried to 2020 tracts by land (at least half the land)
    oz18 = {str(r["GEOID10"]) for r in arcgis(HUD.format(name="Opportunity_Zones", layer=13), RAW_X / "hud" / "oz_2018.json", fields="GEOID10") if r.get("GEOID10")}
    share = _land_share_2010(oz18)
    for g in tracts:
        sh = share.get(g, 0.0)
        flags[g]["oz_2018"] = 1.0 if sh >= 0.5 else 0.0
        if 0.05 <= sh < 0.95:  # slivers along redrawn tract lines are left unsaid
            s.x[f"tract/{g}"]["oz_2018"] = f"About {sh * 100:.0f}% of this tract's land lay in 2010 tracts designated in 2018 (a tract counts when it is at least half)."
    say(s, f"Opportunity Zones 2018: {len(oz18):,} 2010 tracts -> {sum(1 for g in tracts if flags[g]['oz_2018']):,} 2020 tracts (at least half their land)")
    # Opportunity Zones designated for 2027 (HUD's map of Treasury's November 2026 designations, on 2020 tracts)
    oz27 = {str(r["GEOID"]) for r in arcgis(HUD.format(name="Opportunity_Zones_2", layer=0), RAW_X / "hud" / "oz_2027.json", fields="GEOID,DESIGNATED_OZ2", where="DESIGNATED_OZ2 = 1") if r.get("GEOID")}
    for g in tracts:
        flags[g]["oz_2027"] = 1.0 if g in oz27 else 0.0
    say(s, f"Opportunity Zones 2027: {len(oz27):,} designated tracts, {len(oz27 & set(tracts)):,} match")

    for g, fl in flags.items():
        for f, v in fl.items():
            s.put(f"tract/{g}", f, int(v), s.x.get(f"tract/{g}", {}).get(f))
    for tok, o in rollup(flags, places, ("county", "state", "region", "us", "town", "metro")).items():
        for f in ("qct_2027", "qct_2026", "oz_2018", "oz_2027"):
            if f in o or (f == "qct_2026" and q26 is not None):
                s.put(tok, f, int(o.get(f, 0)))

    # Difficult Development Areas 2027: Small Area DDAs are ZCTAs; a non-metropolitan DDA is a whole county.
    d27 = arcgis(HUD.format(name="Difficult_Development_Areas_2026", layer=0), RAW_X / "hud" / "dda_2027.json", fields="ZCTA5,DDA_TYPE,DDA_NAME")
    sa = {str(r["ZCTA5"]).zfill(5) for r in d27 if r.get("DDA_TYPE") == "SA" and r.get("ZCTA5")}
    nm = {str(r["ZCTA5"]).zfill(5) for r in d27 if r.get("DDA_TYPE") == "NM" and r.get("ZCTA5")}
    zflags: dict[str, float] = {}
    for z, county in zip(zips_all["GEOID"], zips_all["cgeoid"]):
        hit = z in sa or county in nm
        zflags[z] = 1.0 if hit else 0.0
        note = "In a non-metropolitan county HUD designates whole." if (county in nm and z not in sa) else None
        s.put(f"zip/{z}", "dda_2027", int(hit), note)
    counts: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    for g in {t[:5] for t in tracts}:  # every county counts, from zero (a county no ZIP is filed under has none)
        for tok in places.parents(g + "000000", ("county", "state", "region", "us", "metro")):
            counts[tok]["dda_2027"] += 0
    for z, county in zip(zips_all["GEOID"], zips_all["cgeoid"]):
        for tok in places.parents(county + "000000", ("county", "state", "region", "us", "metro")):
            counts[tok]["dda_2027"] += zflags[z]
    for tok, o in counts.items():
        s.put(tok, "dda_2027", int(o["dda_2027"]))
    s.unloaded.add("dda_2026")
    say(s, f"HUD Difficult Development Areas 2027: {len(sa):,} Small Area DDA ZIPs, {len(nm):,} non-metropolitan DDA counties; 2026 not loaded ({REFUSED})")

    s.prov.update({
        "qct_2027": {"source": "hud_qct", "vintage": "2027"},
        "dda_2027": {"source": "hud_dda", "vintage": "2027"},
        "oz_2018": {"source": "oz", "vintage": "2018 designations"},
        "oz_2027": {"source": "oz", "vintage": "2027 designations"},
    })
    s.vintages.update({"hud_qct": "2027", "hud_dda": "2027", "oz": "2018 and 2027"})
    return s


def _land_share_2010(designated: set[str]) -> dict[str, float]:
    """For each 2020 tract, the share of its land that lay in the given 2010 tracts (2020-2010 tract relationship file)."""
    url = "https://www2.census.gov/geo/docs/maps-data/data/rel2020/tract/tab20_tract20_tract10_natl.txt"
    rel = pd.read_csv(download(url, common.RAW / "rel" / "tract20_tract10.txt"), sep="|", dtype=str, encoding="utf-8-sig")
    rel["part"] = pd.to_numeric(rel["AREALAND_PART"], errors="coerce").fillna(0)
    rel["land20"] = pd.to_numeric(rel["AREALAND_TRACT_20"], errors="coerce").fillna(0)
    rel["hit"] = rel["GEOID_TRACT_10"].isin(designated)
    g = rel.groupby("GEOID_TRACT_20").agg(part=("part", lambda p: 0), land=("land20", "first"))
    hit = rel[rel["hit"]].groupby("GEOID_TRACT_20")["part"].sum()
    g["hit"] = hit.reindex(g.index).fillna(0)
    return {t: (h / land if land > 0 else 0.0) for t, h, land in zip(g.index, g["hit"], g["land"])}


# ------------------------------------------------------------------ LIHTC properties
FINE = {"R", "4", "B", "T", "2"}  # geocoded to a rooftop, ZIP+4, block, block group or tract: placed in a tract reliably


def lihtc(places: Places, towns: pd.DataFrame) -> Store:
    s = Store()
    rows = arcgis(HUD.format(name="LIHTC", layer=0), RAW_X / "hud" / "lihtc.json",
                  fields="HUD_ID,N_UNITS,LI_UNITS,YR_PIS,LAT,LON,LVL2KX,PROJ_ST")  # never the contact, company or phone fields
    df = pd.DataFrame(rows)
    df["LAT"], df["LON"] = pd.to_numeric(df["LAT"], errors="coerce"), pd.to_numeric(df["LON"], errors="coerce")
    df = df[df["LAT"].notna() & df["LON"].notna() & (df["LAT"] != 0)].copy()
    df["li"] = pd.to_numeric(df["LI_UNITS"], errors="coerce")
    yrs = pd.to_numeric(df["YR_PIS"], errors="coerce")
    last = int(yrs[(yrs > 1980) & (yrs < 2100)].max())
    pts = gpd.GeoDataFrame(df, geometry=gpd.points_from_xy(df["LON"], df["LAT"]), crs="EPSG:4326")
    tr = tract_shapes_all()
    j = gpd.sjoin(pts, tr[["GEOID", "geometry"]], how="inner", predicate="within")
    j = j[~j.index.duplicated()]
    fine = j["LVL2KX"].isin(FINE)
    # Every tract starts at zero, so a county, state or metro without a property reads 0, not "no figure".
    parts: dict[str, dict[str, float]] = defaultdict(lambda: {"p": 0.0, "u": 0.0}, {g: {"p": 0.0, "u": 0.0} for g in all_tracts()})
    for g, u in zip(j["GEOID"], j["li"]):
        parts[g]["p"] += 1
        parts[g]["u"] += u if u == u else 0
    # Tracts: only properties geocoded at least to a tract; counties and up: every geocoded property.
    tparts: dict[str, dict[str, float]] = defaultdict(lambda: {"p": 0.0, "u": 0.0})
    for g, u in zip(j.loc[fine, "GEOID"], j.loc[fine, "li"]):
        tparts[g]["p"] += 1
        tparts[g]["u"] += u if u == u else 0
    for g in all_tracts():
        p = tparts.get(g, {"p": 0, "u": 0})
        s.put(f"tract/{g}", "lihtc_properties", int(p["p"]))
        s.put(f"tract/{g}", "lihtc_units", int(p["u"]))
    for tok, o in rollup(dict(parts), places, ("county", "state", "region", "us", "metro")).items():
        s.put(tok, "lihtc_properties", int(o["p"]))
        s.put(tok, "lihtc_units", int(o["u"]))
    # Towns and ZIPs: the property's point in the town or ZCTA shape (precise geocodes only).
    finepts = pts.loc[pts["LVL2KX"].isin(FINE)]
    for tok, (p, u) in points_in(finepts, towns, "li").items():
        s.put(tok, "lihtc_properties", p)
        s.put(tok, "lihtc_units", u)
    for tok in town_and_zip_tokens(places):
        if not s.has(tok, "lihtc_properties"):
            s.put(tok, "lihtc_properties", 0)
            s.put(tok, "lihtc_units", 0)
    v = f"placed in service through {last}"
    s.prov["lihtc_properties"] = {"source": "hud_lihtc", "vintage": v}
    s.prov["lihtc_units"] = {"source": "hud_lihtc", "vintage": v}
    s.vintages["hud_lihtc"] = str(last)
    say(s, f"HUD LIHTC database: {len(df):,} geocoded properties ({int(df['li'].sum()):,} low-income units), through {last}; "
           f"{int(fine.sum()):,} geocoded finely enough for tracts")
    return s


# ------------------------------------------------------------------ CHAS 2018-2022 (HUD User files, placed by hand)
CHAS_LEVELS = {"140": "tract", "050": "county", "160": "place", "060": "county subdivision", "040": "state", "010": "us"}
CHAS_FIELDS = ["chas_renters", "chas_renters_le30", "chas_renters_30_50", "chas_renters_50_80",
               "chas_le30_burden_share", "chas_le30_severe_share", "chas_30_50_burden_share", "chas_30_50_severe_share",
               "chas_50_80_burden_share", "chas_50_80_severe_share"]


def _hud_user_csv(name: str) -> pd.DataFrame | None:
    """A HUD User file someone placed in pipeline/raw/release/extra/hud_user/ (HUD User refuses scripts); else None."""
    path = RAW_X / "hud_user" / name
    if not path.exists():
        return None
    if name.endswith(".zip"):
        with zipfile.ZipFile(path) as z:
            inner = [n for n in z.namelist() if n.lower().endswith((".csv", ".txt"))][0]
            return pd.read_csv(io.BytesIO(z.read(inner)), dtype=str, encoding="latin-1")
    return pd.read_csv(path, dtype=str, encoding="latin-1")


def chas(places: Places, towns: pd.DataFrame) -> Store:
    """Renter households by HAMFI band and the share paying over 30% and 50% of income, from CHAS Table 8 at each
    level HUD publishes (tract, county, place, county subdivision, state, nation); regions and metros add up states
    and counties (counts add exactly; shares are recomputed from the sums)."""
    s = Store()
    folder = RAW_X / "hud_user"
    dictionary = folder / "CHAS-data-dictionary-18-22.xlsx"
    files = {lv: folder / f"2018thru2022-{lv}-csv.zip" for lv in CHAS_LEVELS}
    if not dictionary.exists() or not files["140"].exists():
        s.unloaded |= set(CHAS_FIELDS)
        say(s, f"HUD CHAS 2018-2022: not loaded ({REFUSED}). To load it, download the tract, county, place, county "
               f"subdivision, state and nation CSV zips and the data dictionary from https://www.huduser.gov/portal/datasets/cp.html "
               f"into {shown(folder)}/")
        return s
    cols = chas_columns(pd.read_excel(dictionary, sheet_name=None))
    town_tok = {(a, g): t for g, a, t in zip(towns["GEOID"], towns["acs"], towns["token"])}
    state_parts: dict[str, dict[str, float]] = {}
    county_parts: dict[str, dict[str, float]] = {}
    for lv, kind in CHAS_LEVELS.items():
        if not files[lv].exists():
            say(s, f"  CHAS {kind}: file {files[lv].name} not there, level skipped")
            continue
        with zipfile.ZipFile(files[lv]) as z:
            name = next(n for n in z.namelist() if re.search(r"table8\.csv$", n, re.I))
            df = pd.read_csv(io.BytesIO(z.read(name)), dtype=str, encoding="latin-1")
        for r in df.to_dict("records"):
            g = str(r.get("geoid", "")).split("US")[-1]
            parts = {k: _rss(r, v) for k, v in cols.items()}
            if kind == "tract":
                tok = f"tract/{g}"
            elif kind == "county":
                tok = f"county/{g}"
                county_parts[g] = {k: v[0] for k, v in parts.items() if v[0] is not None}
            elif kind == "state":
                tok = STATES.get(g, ("",))[0]
                state_parts[g] = {k: v[0] for k, v in parts.items() if v[0] is not None}
            elif kind == "us":
                tok = "us"
            else:
                tok = town_tok.get((kind, g))
            if tok:
                _chas_values(s, tok, parts)
    # Regions (whole states) and metros (whole counties): published counts added; shares from the sums.
    for tok, o in rollup({f"{g}000000": p for g, p in state_parts.items()}, places, ("region",)).items():
        _chas_values(s, tok, {k: (o.get(k), None) for k in cols})
    # A metro needs every member county in HUD's county file (geo.to_metro's rule: a missing member gives no figure).
    members: dict[str, list[str]] = {}
    for c, m in places.metro_of_county.items():
        members.setdefault(m, []).append(c.split("/")[-1])
    for tok, o in rollup({f"{g}000000": p for g, p in county_parts.items()}, places, ("metro",)).items():
        if all(c in county_parts for c in members.get(tok, [])):
            _chas_values(s, tok, {k: (o.get(k), None) for k in cols})
        else:
            for f in CHAS_FIELDS:
                s.miss(tok, f, "no_figure", "HUD's county file lacks one of this metro's counties.")
    for f in CHAS_FIELDS:
        s.prov[f] = {"source": "chas", "vintage": "2018-2022"}
    s.vintages["chas"] = "2018-2022"
    say(s, "HUD CHAS 2018-2022: loaded from HUD User files")
    return s


def chas_columns(sheets: dict[str, pd.DataFrame]) -> dict[str, list[str]]:
    """Table 8 estimate columns for each part, read from the CHAS data dictionary (rows of renters by income and cost
    burden, all facilities): renters; renters <=30%, 30-50%, 50-80% HAMFI; and in each band those paying more than 30%
    (the >30-50% and >50% cells) and more than 50%."""
    t8 = next(df for name, df in sheets.items() if re.sub(r"\W", "", name).lower() in ("table8", "t8"))
    t8.columns = [str(c).strip().lower() for c in t8.columns]
    name = next(c for c in t8.columns if "column" in c and "name" in c)
    text = t8.drop(columns=[name]).astype(str).agg(" | ".join, axis=1).str.lower()
    renter = text.str.contains("renter")
    detail = t8.get("line_type", pd.Series([""] * len(t8))).astype(str).str.lower()
    bands = {"le30": r"less than or equal to 30% of hamfi", "30_50": r"greater than 30% but less than or equal to 50% of hamfi",
             "50_80": r"greater than 50% but less than or equal to 80% of hamfi"}
    out: dict[str, list[str]] = {}
    est = lambda m: [c for c in t8.loc[m, name].astype(str) if "est" in c.lower()]
    out["renters"] = est(renter & detail.str.contains("subtotal") & ~text.str.contains("hamfi"))[:1]
    for b, pat in bands.items():
        inb = renter & text.str.contains(pat)
        out[f"r_{b}"] = est(inb & detail.str.contains("subtotal") & ~text.str.contains("cost burden"))[:1]
        rows = inb & detail.str.contains("detail")
        out[f"b30_{b}"] = est(rows & (text.str.contains("greater than 30% but less than or equal to 50%") & text.str.contains("cost burden")
                                       | text.str.contains("cost burden greater than 50%")))
        out[f"b50_{b}"] = est(rows & text.str.contains("cost burden greater than 50%"))
    missing = [k for k, v in out.items() if not v]
    if missing:
        raise ValueError(f"CHAS dictionary: could not find Table 8 columns for {missing}")
    return out


def _rss(row: dict[str, Any], cols: list[str]) -> tuple[float | None, float | None]:
    """The sum of estimate columns and the root-sum-square of their margins (HUD's moe columns)."""
    est, moe2 = 0.0, 0.0
    for c in cols:
        e = num(row.get(c) or row.get(c.lower()))
        if e is None:
            return None, None
        est += e
        m = num(row.get(c.replace("est", "moe")) or row.get(c.lower().replace("est", "moe")))
        moe2 += (m or 0) ** 2
    return est, moe2 ** 0.5


def _chas_values(s: Store, tok: str, p: dict[str, tuple[float | None, float | None]]) -> None:
    def pack(e, m):
        return [round(e), round(m)] if m else round(e)

    r, rm = p.get("renters", (None, None))
    s.put(tok, "chas_renters", pack(r, rm) if r is not None else None)
    for b, f in (("le30", "le30"), ("30_50", "30_50"), ("50_80", "50_80")):
        n, nm = p.get(f"r_{b}", (None, None))
        fid = "chas_renters_" + b
        s.put(tok, fid, pack(n, nm) if n is not None else None)
        for k, label in (("b30", "burden"), ("b50", "severe")):
            x, xm = p.get(f"{k}_{b}", (None, None))
            sf = f"chas_{b}_{label}_share"
            if n is None or x is None:
                s.put(tok, sf, None)
            elif n < 10:
                s.miss(tok, sf, "small_base")
            else:
                share = x / n * 100
                moe = None
                if xm is not None and nm is not None:
                    q = xm ** 2 - (x / n) ** 2 * nm ** 2  # ACS proportion formula; ratio formula when negative
                    q = q if q >= 0 else xm ** 2 + (x / n) ** 2 * nm ** 2
                    moe = q ** 0.5 / n * 100
                s.put(tok, sf, [round(share, 1), round(moe, 1)] if moe is not None else round(share, 1))


# ------------------------------------------------------------------ Fair Market Rents and income limits (HUD User API)
HUD_API = "https://www.huduser.gov/hudapi/public"
FMR_FIELDS = ["fmr_2br", "safmr_2br", "income_limit_eli_4p", "income_limit_vli_4p", "income_limit_li_4p"]


def hud_api_key() -> str | None:
    """HUD_API_KEY from the environment or this repository's .env (never printed)."""
    if os.environ.get("HUD_API_KEY"):
        return os.environ["HUD_API_KEY"]
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text().splitlines():
            if line.startswith("HUD_API_KEY="):
                return line.split("=", 1)[1].strip().strip('"') or None
    return None


def fmr(year: int | None = None) -> Store:
    s = Store()
    key = hud_api_key()
    if not key:
        s.unloaded |= set(FMR_FIELDS)
        say(s, "HUD Fair Market Rents, Small Area FMRs and income limits: not loaded (waits for a HUD API token in the repo .env as HUD_API_KEY)")
        return s
    year = year or (pd.Timestamp.today().year + (1 if pd.Timestamp.today().month >= 10 else 0))
    head = {"Authorization": f"Bearer {key}"}
    cache = RAW_X / "hud_api" / str(year)
    cache.mkdir(parents=True, exist_ok=True)

    def get(path: str) -> Any:
        f = cache / (re.sub(r"\W+", "_", path) + ".json")
        if f.exists():
            return json.loads(f.read_text())
        r = requests.get(f"{HUD_API}/{path}", headers=head, timeout=120)
        r.raise_for_status()
        f.write_text(r.text)
        return r.json()

    metros: set[str] = set()
    for fips, (abbr, _, _) in STATES.items():
        d = (get(f"fmr/statedata/{abbr.upper()}?year={year}") or {}).get("data", {})
        for c in d.get("counties", []):
            g = str(c.get("fips_code", ""))[:5]
            if g and num(c.get("Two-Bedroom")) is not None:
                s.put(f"county/{g}", "fmr_2br", int(num(c["Two-Bedroom"])))
        for m in d.get("metroareas", []):
            if str(m.get("smallarea_status", "0")) == "1" and m.get("code"):
                metros.add(m["code"])
        il = get(f"il/statedata/{abbr.upper()}?year={year}") or {}
        for c in il.get("data", []) if isinstance(il.get("data"), list) else il.get("data", {}).get("counties", []):
            g = str(c.get("fips_code", ""))[:5]
            for f, band, k in (("income_limit_eli_4p", "extremely_low", "il30_p4"), ("income_limit_vli_4p", "very_low", "il50_p4"), ("income_limit_li_4p", "low", "il80_p4")):
                x = num((c.get(band) or {}).get(k))
                if g and x is not None:
                    s.put(f"county/{g}", f, int(x))
    for code in sorted(metros):
        d = (get(f"fmr/data/{code}?year={year}") or {}).get("data", {})
        for z in d.get("basicdata", []) if isinstance(d.get("basicdata"), list) else []:
            zc = str(z.get("zip_code", "")).zfill(5)
            x = num(z.get("Two-Bedroom"))
            if zc.strip("0") and x is not None:
                s.put(f"zip/{zc}", "safmr_2br", int(x))
    for f in FMR_FIELDS:
        s.prov[f] = {"source": "hud_il" if f.startswith("income") else "hud_fmr", "vintage": f"FY{year}"}
    s.vintages["hud_fmr"] = f"FY{year}"
    say(s, f"HUD FMR FY{year}: {sum(1 for t in s.v if t.startswith('county/') and 'fmr_2br' in s.v[t]):,} counties; SAFMR in {len(metros)} metro areas")
    return s


def zips_all() -> pd.DataFrame:
    """Every ZCTA with its main county (the release's ZIP rule), for national ZIP counts."""
    from .geo import ZCTA_COUNTY, gazetteer  # noqa: PLC0415

    z = gazetteer("zcta")
    z["GEOID"] = z["GEOID"].str.zfill(5)
    rel = pd.read_csv(download(ZCTA_COUNTY, common.RAW / "rel" / "zcta_county.txt"), sep="|", dtype=str)
    rel = rel[rel["GEOID_ZCTA5_20"].notna()].copy()
    rel["AREALAND_PART"] = pd.to_numeric(rel["AREALAND_PART"], errors="coerce")
    main = rel.sort_values("AREALAND_PART", ascending=False).drop_duplicates("GEOID_ZCTA5_20")
    z["cgeoid"] = z["GEOID"].map(dict(zip(main["GEOID_ZCTA5_20"], main["GEOID_COUNTY_20"])))
    return z[z["cgeoid"].notna() & z["cgeoid"].str[:2].isin(STATES)][["GEOID", "cgeoid"]]
