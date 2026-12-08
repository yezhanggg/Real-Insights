"""Every place in the release: names, tokens, parents, land area and interior points.

Sources: Census Gazetteer files (2024, matching the ACS 2020–2024 geography), cartographic boundary shapes (to put a
town's interior point in its county and a tract's in its town) and the 2020 ZCTA–county relationship file.
"""
from __future__ import annotations

import io
import zipfile
from collections import defaultdict
import geopandas as gpd
import pandas as pd

from . import common
from .common import RAW, STATES, STRONG_MCD, download, log, slug, split_kind

GAZ = "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/{y}_Gazetteer/{y}_Gaz_{kind}_national.zip"
CB = "https://www2.census.gov/geo/tiger/GENZ{y}/shp/cb_{y}_{area}_{kind}_500k.zip"
ZCTA_COUNTY = "https://www2.census.gov/geo/docs/maps-data/data/rel2020/zcta520/tab20_zcta520_county20_natl.txt"
YEAR = 2024  # the default; the build uses common.ACS_YEAR


def gazetteer(kind: str, year: int | None = None) -> pd.DataFrame:
    year = year or common.ACS_YEAR
    path = download(GAZ.format(y=year, kind=kind), RAW / "gaz" / f"{year}_{kind}.zip")
    with zipfile.ZipFile(path) as z:
        name = [n for n in z.namelist() if n.endswith(".txt")][0]
        raw = z.read(name)
        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError:
            text = raw.decode("latin-1")
        df = pd.read_csv(io.StringIO(text), sep="\t", dtype=str)
    df.columns = [c.strip() for c in df.columns]
    for c in ("ALAND_SQMI", "INTPTLAT", "INTPTLONG", "ALAND"):
        if c in df.columns:
            df[c] = pd.to_numeric(df[c], errors="coerce")
    return df


def shapes(kind: str, area: str = "us", year: int | None = None) -> gpd.GeoDataFrame:
    year = year or common.ACS_YEAR
    path = download(CB.format(y=year, area=area, kind=kind), RAW / "cb" / f"cb_{year}_{area}_{kind}_500k.zip")
    return gpd.read_file(f"zip://{path}")


def tract_name(code6: str) -> str:
    base, dec = code6[:4].lstrip("0") or "0", code6[4:]
    return f"Tract {base}" + (f".{dec}" if dec != "00" else "")


def _point_join(points: pd.DataFrame, polys: gpd.GeoDataFrame, key: str) -> pd.Series:
    """For each row with INTPTLAT/INTPTLONG, the `key` of the polygon that contains it (or None)."""
    g = gpd.GeoDataFrame(points[[]].copy(), geometry=gpd.points_from_xy(points["INTPTLONG"], points["INTPTLAT"]), crs="EPSG:4326")
    j = gpd.sjoin(g, polys[[key, "geometry"]].to_crs("EPSG:4326"), how="left", predicate="within")
    j = j[~j.index.duplicated(keep="first")]
    return j[key].reindex(points.index)


class Geo:
    """The place list. `states` limits towns, ZIPs and tracts to some states (the state and U.S. rows are always full)."""

    def __init__(self, states: set[str] | None = None):
        self.only = states  # state FIPS codes, or None for all

    def keep(self, st: str) -> bool:
        return self.only is None or st in self.only

    # ------------------------------------------------------------------ states and counties
    def counties(self) -> pd.DataFrame:
        df = gazetteer("counties")
        df["st"] = df["GEOID"].str[:2]
        df = df[df["st"].isin(STATES)].copy()
        df["token"] = "county/" + df["GEOID"]
        df["name"] = df["NAME"].str.strip()
        df["parents"] = df["st"].map(lambda s: [STATES[s][0], *([f"region/{STATES[s][2]}"] if STATES[s][2] else []), "us"])
        return df[["GEOID", "st", "token", "name", "parents", "INTPTLAT", "INTPTLONG", "ALAND_SQMI"]]

    # ------------------------------------------------------------------ towns: places, plus townships in MCD states
    def towns(self, counties: pd.DataFrame) -> pd.DataFrame:
        cshape = shapes("county")
        places = gazetteer("place")
        places["st"] = places["GEOID"].str[:2]
        places = places[places["st"].isin(STATES) & places["st"].map(self.keep)].copy()
        places["acs"] = "place"
        places["county"] = "county/" + _point_join(places, cshape, "GEOID").fillna("")
        places["incorporated"] = places["FUNCSTAT"].str.strip().isin(["A", "B", "C", "G"]) if "FUNCSTAT" in places else ~places["NAME"].str.endswith(" CDP")
        frames = [places]
        mcd_states = [s for s in STRONG_MCD if self.keep(s)]
        if mcd_states:
            cs = gazetteer("cousubs")
            cs["st"] = cs["GEOID"].str[:2]
            cs = cs[cs["st"].isin(mcd_states) & ~cs["GEOID"].str.endswith("00000") & (cs["ALAND_SQMI"].fillna(0) > 0)].copy()
            cs = cs[~cs["NAME"].str.contains("not defined", case=False)]
            cs["acs"] = "county subdivision"
            cs["county"] = "county/" + cs["GEOID"].str[:5]
            cs["incorporated"] = True
            # A borough or city that is both a place and a county subdivision appears once, as the place.
            inc = places[places["incorporated"]]
            seen = set(zip(inc["NAME"].str.strip(), inc["county"]))
            cs = cs[[(n.strip(), c) not in seen for n, c in zip(cs["NAME"], cs["county"])]]
            frames.append(cs)
        t = pd.concat(frames, ignore_index=True)
        t = t[t["county"] != "county/"].copy()
        split = t["NAME"].map(split_kind)
        t["name"] = split.map(lambda x: x[0])
        t["kind"] = split.map(lambda x: x[1])
        t["abbr"] = t["st"].map(lambda s: STATES[s][0])
        t["base"] = t["name"].map(slug)
        cname = dict(zip(counties["token"], counties["name"]))
        t["county_slug"] = t["county"].map(lambda c: slug(cname.get(c, "").replace(" County", "").replace(" Parish", "")))
        t["token"] = None
        for (abbr, base), grp in t.groupby(["abbr", "base"]):
            if len(grp) == 1:
                t.loc[grp.index, "token"] = f"{abbr}/{base}"
                continue
            # A name shared by several towns: an incorporated city keeps the plain name when it is the only one;
            # everyone else gets the county added, then the kind if that still collides.
            cities = grp[grp["incorporated"] & grp["kind"].isin(["city"]) & (grp["acs"] == "place")]
            keeper = cities.index[0] if len(cities) == 1 else None
            for i, r in grp.iterrows():
                t.at[i, "token"] = f"{abbr}/{base}" if i == keeper else f"{abbr}/{base}-{r['county_slug']}"
        dup = t["token"].duplicated(keep=False)
        t.loc[dup, "token"] = t.loc[dup].apply(lambda r: f"{r['token']}-{slug(r['kind'])}", axis=1)
        dup = t["token"].duplicated(keep=False)
        t.loc[dup, "token"] = t.loc[dup].apply(lambda r: f"{r['token']}-{r['GEOID'][-5:]}", axis=1)
        t["parents"] = [[c, STATES[s][0], *([f"region/{STATES[s][2]}"] if STATES[s][2] else []), "us"] for c, s in zip(t["county"], t["st"])]
        log(f"  towns: {len(t):,} ({(t['acs'] == 'place').sum():,} places, {(t['acs'] != 'place').sum():,} townships and towns)")
        return t[["GEOID", "st", "acs", "token", "name", "kind", "county", "parents", "INTPTLAT", "INTPTLONG", "ALAND_SQMI", "incorporated"]]

    # ------------------------------------------------------------------ ZIPs (ZCTAs)
    def zips(self) -> pd.DataFrame:
        z = gazetteer("zcta")
        z["GEOID"] = z["GEOID"].str.zfill(5)
        rel = pd.read_csv(download(ZCTA_COUNTY, RAW / "rel" / "zcta_county.txt"), sep="|", dtype=str)
        rel = rel[rel["GEOID_ZCTA5_20"].notna()].copy()
        rel["AREALAND_PART"] = pd.to_numeric(rel["AREALAND_PART"], errors="coerce")
        main = rel.sort_values("AREALAND_PART", ascending=False).drop_duplicates("GEOID_ZCTA5_20")
        county = dict(zip(main["GEOID_ZCTA5_20"], main["GEOID_COUNTY_20"]))
        z["cgeoid"] = z["GEOID"].map(county)
        z = z[z["cgeoid"].notna()].copy()
        z["st"] = z["cgeoid"].str[:2]
        z = z[z["st"].isin(STATES) & z["st"].map(self.keep)].copy()
        z["token"] = "zip/" + z["GEOID"]
        z["name"] = "ZIP " + z["GEOID"]
        z["parents"] = [[f"county/{c}", STATES[s][0], *([f"region/{STATES[s][2]}"] if STATES[s][2] else []), "us"] for c, s in zip(z["cgeoid"], z["st"])]
        return z[["GEOID", "st", "token", "name", "parents", "INTPTLAT", "INTPTLONG", "ALAND_SQMI"]]

    # ------------------------------------------------------------------ tracts
    def tracts(self, towns: pd.DataFrame) -> pd.DataFrame:
        tr = gazetteer("tracts")
        tr["st"] = tr["GEOID"].str[:2]
        tr = tr[tr["st"].isin(STATES) & tr["st"].map(self.keep)].copy()
        code = tr["GEOID"].str[5:]
        tr["token"] = "tract/" + tr["GEOID"]
        tr["name"] = code.map(tract_name)
        tr["flags"] = [["special_use"] if "980000" <= c < "990000" else ["water"] if c >= "990000" else [] for c in code]
        # The town a tract sits in: an incorporated place, else a township (MCD states), else a CDP.
        town_token = pd.Series([None] * len(tr), index=tr.index, dtype=object)
        sts = sorted(tr["st"].unique())
        place_shapes = shapes("place")
        place_shapes = place_shapes[place_shapes["STATEFP"].isin(sts)]
        tok = dict(zip(towns.loc[towns["acs"] == "place", "GEOID"], towns.loc[towns["acs"] == "place", "token"]))
        inc = set(towns.loc[(towns["acs"] == "place") & towns["incorporated"], "GEOID"])
        hit = _point_join(tr, place_shapes, "GEOID")
        town_token[hit.isin(inc)] = hit[hit.isin(inc)].map(tok)
        mcd_sts = [s for s in sts if s in STRONG_MCD]
        if mcd_sts:
            cs = shapes("cousub")
            cs = cs[cs["STATEFP"].isin(mcd_sts)]
            ctok = dict(zip(towns.loc[towns["acs"] != "place", "GEOID"], towns.loc[towns["acs"] != "place", "token"]))
            mh = _point_join(tr, cs, "GEOID").map(ctok)
            town_token = town_token.where(town_token.notna(), mh)
        cdp = hit.map(tok)
        town_token = town_token.where(town_token.notna(), cdp)
        tr["town"] = town_token
        tr["parents"] = [
            [*([t] if isinstance(t, str) else []), f"county/{g[:5]}", STATES[s][0], *([f"region/{STATES[s][2]}"] if STATES[s][2] else []), "us"]
            for t, g, s in zip(tr["town"], tr["GEOID"], tr["st"])
        ]
        log(f"  tracts: {len(tr):,} ({tr['town'].notna().sum():,} inside a town)")
        return tr[["GEOID", "st", "token", "name", "flags", "parents", "town", "INTPTLAT", "INTPTLONG", "ALAND_SQMI"]]


ZCTA_REL = "https://www2.census.gov/geo/docs/maps-data/data/rel2020/zcta520/tab20_zcta520_{kind}20_natl.txt"


def _zcta_rel(kind: str) -> pd.DataFrame:
    """A 2020 ZCTA relationship file (place, cousub or tract): the land each ZIP shares with each place."""
    path = download(ZCTA_REL.format(kind=kind), RAW / "rel" / f"zcta_{kind}.txt")
    df = pd.read_csv(path, sep="|", dtype=str, encoding="utf-8-sig")
    df = df[df["GEOID_ZCTA5_20"].notna()].copy()
    for c in ("AREALAND_ZCTA5_20", "AREALAND_PART"):
        df[c] = pd.to_numeric(df[c], errors="coerce").fillna(0)
    return df


def areas(towns: pd.DataFrame, counties: pd.DataFrame, zips: pd.DataFrame, tracts: pd.DataFrame) -> dict[str, str]:
    """A short "where" label for each ZIP and tract (token -> name), so lists read "ZIP 15213 · Pittsburgh", not just a number.

    ZIP   -> the town (incorporated place, township in strong-MCD states, else CDP) sharing the most of its land
             (2020 ZCTA-place and ZCTA-county subdivision files), else its main county
    tract -> the town it sits in (as its parents say), else its county
    """
    cname = dict(zip(counties["token"], counties["name"]))
    tname = dict(zip(towns["token"], towns["name"]))
    best: dict[str, tuple[int, float, str]] = {}
    for kind, acs in (("place", "place"), ("cousub", "county subdivision")):
        rel = _zcta_rel(kind)
        rel = rel[rel["AREALAND_PART"] > 0]
        mine = towns["acs"] == acs
        tok = dict(zip(towns.loc[mine, "GEOID"], towns.loc[mine, "token"]))
        inc = dict(zip(towns.loc[mine, "GEOID"], towns.loc[mine, "incorporated"]))
        for z, g, land in zip(rel["GEOID_ZCTA5_20"], rel[f"GEOID_{kind.upper()}_20"], rel["AREALAND_PART"]):
            t = tok.get(g)
            if not t:
                continue
            # incorporated places and townships outrank CDPs; then the larger shared land wins
            key = (1 if (kind == "cousub" or inc.get(g)) else 0, float(land), t)
            if z not in best or key[:2] > best[z][:2]:
                best[z] = key
    out: dict[str, str] = {}
    for g, tok, parents in zip(zips["GEOID"], zips["token"], zips["parents"]):
        hit = best.get(g)
        name = tname.get(hit[2]) if hit else None
        out[tok] = name or cname.get(parents[0], "")
    for tok, town, parents in zip(tracts["token"], tracts["town"], tracts["parents"]):
        county = next((p for p in parents if p.startswith("county/")), None)
        out[tok] = (tname.get(town) if isinstance(town, str) else None) or cname.get(county, "")
    return {k: v for k, v in out.items() if v}


def within(towns: pd.DataFrame, zips: pd.DataFrame, tracts: pd.DataFrame) -> dict[str, dict[str, dict[str, list[str]]]]:
    """What lies inside what, for the "within" rankings: per state FIPS, parent token → {level: [child tokens]}.

    county → towns (by interior point, as their parents say) and ZIPs (their main county)
    town   → ZIPs with at least half their land in it (2020 ZCTA–place and ZCTA–county subdivision files), and tracts
             (by interior point, as their parents say)
    ZIP    → tracts with more of their land in it than in any other ZIP (2020 ZCTA–tract file)
    A state's counties and towns, and a county's tracts, are whole release files already, so they are not listed.
    """
    out: dict[str, dict[str, dict[str, list[str]]]] = defaultdict(lambda: defaultdict(lambda: defaultdict(list)))
    for st, county, tok in zip(towns["st"], towns["county"], towns["token"]):
        out[st][county]["town"].append(tok)
    zip_st = dict(zip(zips["GEOID"], zips["st"]))
    for st, parents, tok in zip(zips["st"], zips["parents"], zips["token"]):
        out[st][parents[0]]["zip"].append(tok)
    for st, town, tok in zip(tracts["st"], tracts["town"], tracts["token"]):
        if isinstance(town, str):
            out[st][town]["tract"].append(tok)
    town_st = dict(zip(towns["token"], towns["st"]))
    for kind, acs in (("place", "place"), ("cousub", "county subdivision")):
        rel = _zcta_rel(kind)
        rel = rel[(rel["AREALAND_ZCTA5_20"] > 0) & (rel["AREALAND_PART"] / rel["AREALAND_ZCTA5_20"].where(rel["AREALAND_ZCTA5_20"] > 0) >= 0.5)]
        mine = towns["acs"] == acs
        tok = dict(zip(towns.loc[mine, "GEOID"], towns.loc[mine, "token"]))
        for z, g in zip(rel["GEOID_ZCTA5_20"], rel[f"GEOID_{kind.upper()}_20"]):
            t = tok.get(g)
            if t and z in zip_st:
                out[town_st[t]][t]["zip"].append(f"zip/{z}")
    rel = _zcta_rel("tract")
    rel = rel[rel["AREALAND_PART"] > 0].sort_values("AREALAND_PART", ascending=False).drop_duplicates("GEOID_TRACT_20")
    have = set(tracts["GEOID"])
    for z, t in zip(rel["GEOID_ZCTA5_20"], rel["GEOID_TRACT_20"]):
        if t in have and z in zip_st:
            out[zip_st[z]][f"zip/{z}"]["tract"].append(f"tract/{t}")
    return {st: {p: {lv: sorted(set(v)) for lv, v in kids.items()} for p, kids in parents.items()} for st, parents in out.items()}


def tract_shapes(st: str) -> gpd.GeoDataFrame:
    return shapes("tract", area=st)


def adjacency(st: str) -> dict[str, list[tuple[str, str]]]:
    """Pairs of tracts in the same county that share a boundary (a line, not a corner), per county."""
    g = tract_shapes(st)[["GEOID", "geometry"]].to_crs("EPSG:5070")
    g = g[~g["GEOID"].str[5:].str.startswith("99")]  # water tracts
    j = gpd.sjoin(g, g, how="inner", predicate="intersects")
    j = j[j["GEOID_left"] < j["GEOID_right"]]
    j = j[j["GEOID_left"].str[:5] == j["GEOID_right"].str[:5]]
    left = g.set_index("GEOID").geometry
    a = left.loc[j["GEOID_left"]].values
    b = left.loc[j["GEOID_right"]].values
    shared = gpd.GeoSeries(a, crs=g.crs).intersection(gpd.GeoSeries(b, crs=g.crs), align=False).length.values
    out: dict[str, list[tuple[str, str]]] = defaultdict(list)
    for l, r, s in zip(j["GEOID_left"], j["GEOID_right"], shared):
        if s > 1.0:  # meters of shared edge
            out[l[:5]].append((f"tract/{l}", f"tract/{r}"))
    return out

