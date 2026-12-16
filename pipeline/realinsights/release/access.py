"""Access, for every place:

- EPA Smart Location Database v3 (January 2021): the National Walkability Index and D4C, the transit service
  frequency within a quarter mile at the evening peak. Published for 2010 census block groups (2019 ACS households,
  GTFS schedules gathered around 2020); carried to 2020 tracts with the Census 2010-2020 block group relationship file
  and averaged weighted by households (each 2010 block group's households split by the share of its land in the
  2020 block group), then up to larger places the same way. EPA's -99999 (no transit schedules in its data) is a
  missing value, never a zero.
- NCES Common Core of Data school directory (Urban Institute Education Data Portal, latest year): open, regular,
  not fully virtual public schools (district and charter), counted where their coordinates fall.
"""
from __future__ import annotations

import json
import time
from collections import defaultdict

import geopandas as gpd
import pandas as pd
import requests

from . import common
from .common import STATES, download, log
from .rollup import RAW_X, Places, Store, all_tracts, points_in, rollup, say, tract_shapes_all, town_and_zip_tokens

SLD_URL = "https://edg.epa.gov/EPADataCommons/public/OA/EPA_SmartLocationDatabase_V3_Jan_2021_Final.csv"
BG_REL = "https://www2.census.gov/geo/docs/maps-data/data/rel2020/blkgrp/tab20_blkgrp20_blkgrp10_natl.txt"
ALL_UP = ("county", "state", "region", "us", "town", "zip", "metro")


def sld(places: Places) -> Store:
    s = Store()
    path = download(SLD_URL, RAW_X / "sld" / "EPA_SmartLocationDatabase_V3_Jan_2021_Final.csv")
    df = pd.read_csv(path, usecols=["STATEFP", "COUNTYFP", "TRACTCE", "BLKGRPCE", "HH", "NatWalkInd", "D4C"],
                     dtype={"STATEFP": str, "COUNTYFP": str, "TRACTCE": str, "BLKGRPCE": str})
    df["bg10"] = df["STATEFP"].str.zfill(2) + df["COUNTYFP"].str.zfill(3) + df["TRACTCE"].str.zfill(6) + df["BLKGRPCE"].str[:1]
    df["HH"] = pd.to_numeric(df["HH"], errors="coerce").fillna(0)
    for c in ("NatWalkInd", "D4C"):
        df[c] = pd.to_numeric(df[c], errors="coerce")
        df.loc[df[c] < 0, c] = None  # -99999: no transit schedules in EPA's data; never a zero
    rel = pd.read_csv(download(BG_REL, common.RAW / "rel" / "blkgrp20_blkgrp10.txt"), sep="|", dtype=str, encoding="utf-8-sig")
    rel["part"] = pd.to_numeric(rel["AREALAND_PART"], errors="coerce").fillna(0)
    rel["land10"] = pd.to_numeric(rel["AREALAND_BLKGRP_10"], errors="coerce").fillna(0)
    rel = rel[(rel["part"] > 0) & (rel["land10"] > 0)]
    j = rel.merge(df[["bg10", "HH", "NatWalkInd", "D4C"]], left_on="GEOID_BLKGRP_10", right_on="bg10", how="inner")
    j["w"] = j["HH"] * j["part"] / j["land10"]
    j["tract"] = j["GEOID_BLKGRP_20"].str[:11]
    j["w_walk"] = j["w"].where(j["NatWalkInd"].notna(), 0)
    j["w_d4c"] = j["w"].where(j["D4C"].notna(), 0)
    j["wx_walk"] = (j["w"] * j["NatWalkInd"]).fillna(0)
    j["wx_d4c"] = (j["w"] * j["D4C"]).fillna(0)
    g = j.groupby("tract")[["w", "w_walk", "w_d4c", "wx_walk", "wx_d4c"]].sum()
    parts = {t: r._asdict() for t, r in zip(g.index, g.itertuples(index=False))}
    known = set(parts)
    for t in all_tracts():
        _sld_values(s, f"tract/{t}", parts.get(t))
    for tok, o in rollup({t: p for t, p in parts.items() if t in known}, places, ALL_UP).items():
        _sld_values(s, tok, o)
    s.prov["walkability_index"] = {"source": "epa_sld", "vintage": "2021 (v3; 2019 households)"}
    s.prov["transit_frequency_d4c"] = {"source": "epa_sld", "vintage": "2021 (v3; schedules around 2020)"}
    s.vintages["epa_sld"] = "v3 (2021)"
    say(s, f"EPA Smart Location Database v3: {len(df):,} 2010 block groups -> {len(parts):,} 2020 tracts")
    return s


def _sld_values(s: Store, tok: str, p: dict | None) -> None:
    if not p or not p.get("w"):
        s.miss(tok, "walkability_index", "no_figure", "No households here in EPA's data.")
        s.miss(tok, "transit_frequency_d4c", "no_figure", "No households here in EPA's data.")
        return
    if p.get("w_walk", 0) / p["w"] >= 0.5:
        s.put(tok, "walkability_index", round(p["wx_walk"] / p["w_walk"], 1))
    else:
        s.miss(tok, "walkability_index", "no_figure", "EPA has no index for most homes here.")
    if p.get("w_d4c", 0) / p["w"] >= 0.5:
        s.put(tok, "transit_frequency_d4c", round(p["wx_d4c"] / p["w_d4c"], 1))
    else:
        s.miss(tok, "transit_frequency_d4c", "no_figure", "EPA's database has no transit schedules for most homes here.")


# ------------------------------------------------------------------ NCES public schools
EDP = "https://educationdata.urban.org/api/v1/schools/ccd/directory/{year}/"
OPEN = {1, 3, 4, 5, 8}  # open, new, added, changed boundary, reopened


def schools(places: Places, towns: pd.DataFrame, year: int | None = None) -> Store:
    s = Store()
    year = year or _latest_ccd_year()
    rows = []
    for fips in sorted(STATES):
        rows += _ccd_state(year, int(fips))
    df = pd.DataFrame(rows)
    keep = df["school_status"].isin(OPEN) & (df["school_type"] == 1) & (df["virtual"] != 1)
    df = df[keep & df["latitude"].notna() & df["longitude"].notna()].copy()
    pts = gpd.GeoDataFrame(df, geometry=gpd.points_from_xy(df["longitude"], df["latitude"]), crs="EPSG:4326")
    tr = tract_shapes_all()
    j = gpd.sjoin(pts, tr[["GEOID", "geometry"]], how="inner", predicate="within")
    j = j[~j.index.duplicated()]
    # Every tract starts at zero, so a county, state or metro without a school reads 0, not "no figure".
    parts: dict[str, dict[str, float]] = defaultdict(lambda: {"n": 0.0}, {g: {"n": 0.0} for g in all_tracts()})
    for g in j["GEOID"]:
        parts[g]["n"] += 1
    for g in all_tracts():
        s.put(f"tract/{g}", "public_schools", int(parts.get(g, {"n": 0})["n"]))
    for tok, o in rollup(dict(parts), places, ("county", "state", "region", "us", "metro")).items():
        s.put(tok, "public_schools", int(o["n"]))
    for tok, (n, _) in points_in(pts, towns, None).items():
        s.put(tok, "public_schools", n)
    for tok in town_and_zip_tokens(places):
        if not s.has(tok, "public_schools"):
            s.put(tok, "public_schools", 0)
    for tok in ("us",) + tuple(f"region/{r}" for r in ("northeast", "midwest", "south", "west")) + tuple(v[0] for v in STATES.values()):
        if not s.has(tok, "public_schools"):
            s.put(tok, "public_schools", 0)
    v = f"{year}-{str(year + 1)[2:]} school year"
    s.prov["public_schools"] = {"source": "nces_ccd", "vintage": v}
    s.vintages["nces_ccd"] = v
    say(s, f"NCES CCD directory {v}: {len(df):,} open regular public schools with coordinates, {len(j):,} placed in a tract")
    return s


def _latest_ccd_year() -> int:
    y = pd.Timestamp.today().year
    for yr in range(y, y - 5, -1):
        try:
            r = requests.get(EDP.format(year=yr), params={"fips": 11}, timeout=60)
            if r.ok and r.json().get("count"):
                return yr
        except requests.RequestException:
            continue
    return 2024


def _ccd_state(year: int, fips: int) -> list[dict]:
    cache = RAW_X / "nces" / str(year) / f"{fips:02d}.json"
    if cache.exists():
        return json.loads(cache.read_text())
    out, url, params = [], EDP.format(year=year), {"fips": fips}
    while url:
        for attempt in range(5):
            try:
                r = requests.get(url, params=params, timeout=300)
                r.raise_for_status()
                d = r.json()
                break
            except Exception as e:  # noqa: BLE001
                if attempt == 4:
                    raise
                log(f"    retry {attempt + 1} for NCES {fips:02d}: {str(e)[:100]}")
                time.sleep(3 + 5 * attempt)
        out += [{k: x.get(k) for k in ("ncessch", "school_status", "school_type", "virtual", "charter", "latitude", "longitude")} for x in d.get("results", [])]
        url, params = d.get("next"), None
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps(out))
    return out
