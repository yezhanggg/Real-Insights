"""Every place in the release: names, tokens, parents, land area and interior points.

Sources: Census Gazetteer files (2024, matching the ACS 2020–2024 geography), cartographic boundary shapes (to put a
town's interior point in its county and a tract's in its town) and the 2020 ZCTA–county relationship file. Metro
areas come from the OMB July 2023 delineation (Census list 1, metropolitan statistical areas only).

Metro values from county or tract figures (for a new source): `metros()` lists every metro and its member counties,
and `to_metro()` rolls county- or tract-level values up to them. Counts are summed; a share is summed as numerator
and denominator, then divided (never an average of shares); a metro with any member missing gets None, never zero.

    M = metros()                                          # build_release.py keeps one as Builder.metros
    units = to_metro({"42101": 690_000, ...}, M)          # county GEOIDs: {"metro/philadelphia-camden-wilmington": n}
    share = to_metro(renters_burdened, M, den=renters, expected=tracts["GEOID"])   # tract GEOIDs: pass expected=
    note = metro_note(M, token, "HUD CHAS")               # "Summed from the metro's 11 counties (HUD CHAS)."

`M.of_county` maps a county GEOID ("42003") to its metro token and `M.members` a metro token to its county GEOIDs.
Put the note in the row's per-value notes (`notes=` in Builder.row), so the datasheet says how the figure was made.
A published index or score (SVI, the National Risk Index) can't be summed: leave it out of metro rows.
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


def _place_county(places: pd.DataFrame, cshape: gpd.GeoDataFrame) -> pd.Series:
    """The county GEOID of each Census place: the county holding its interior point, else the county holding most of
    its land (cartographic boundaries), else the county nearest its interior point.

    The cartographic county shapes are clipped to the shoreline, so a coastal city's Gazetteer interior point can lie
    in the water (San Francisco's is in the Pacific, 37.727, -123.032) and match no county; those towns used to be
    dropped. 23 places in the 2024 Gazetteer, among them San Francisco, Santa Monica, Manhattan Beach, Coronado,
    Monterey and Portland (Maine). Their interior point (`INTPTLAT`/`INTPTLONG`, where the map flies) is moved, in
    `places`, to a point on their largest piece of land in that county.
    """
    out = _point_join(places, cshape, "GEOID")
    miss = places.index[out.isna()]
    if len(miss) == 0:
        return out
    sts = sorted(places.loc[miss, "st"].unique())
    pshape = shapes("place")
    pshape = pshape[pshape["GEOID"].isin(set(places.loc[miss, "GEOID"]))][["GEOID", "geometry"]].to_crs("EPSG:5070")
    cs = cshape[cshape["STATEFP"].isin(sts)][["GEOID", "geometry"]].rename(columns={"GEOID": "county"}).to_crs("EPSG:5070")
    ov = gpd.overlay(pshape, cs, how="intersection", keep_geom_type=True)
    ov["area"] = ov.geometry.area
    top = ov.sort_values("area", ascending=False).drop_duplicates("GEOID").set_index("GEOID")
    best = top["county"]
    by_geoid = places.loc[miss, "GEOID"].map(best)
    out.loc[miss] = by_geoid
    # The interior point is in the water, so the map would fly there: use a point on the place's largest piece of land
    # in that county instead (San Francisco's own point is past the Farallon Islands, which are part of the city).
    parts = top.geometry.explode(index_parts=False)
    largest = parts.groupby(level=0).apply(lambda g: max(g, key=lambda p: p.area))
    pts = gpd.GeoSeries(largest, crs="EPSG:5070").representative_point().to_crs("EPSG:4326")
    for i in miss:
        p = pts.get(places.at[i, "GEOID"])
        if p is not None:
            places.at[i, "INTPTLAT"], places.at[i, "INTPTLONG"] = round(p.y, 6), round(p.x, 6)
    still = by_geoid.index[by_geoid.isna()]
    if len(still):
        pts = gpd.GeoDataFrame(places.loc[still, []], geometry=gpd.points_from_xy(places.loc[still, "INTPTLONG"], places.loc[still, "INTPTLAT"]), crs="EPSG:4326").to_crs("EPSG:5070")
        near = gpd.sjoin_nearest(pts, cs, how="left")
        near = near[~near.index.duplicated(keep="first")]
        out.loc[still] = near["county"].reindex(still)
    log(f"  towns: {len(miss)} places with an interior point off the county shapes placed by land or nearest county")
    return out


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
        places["county"] = "county/" + _place_county(places, cshape).fillna("")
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



# ------------------------------------------------------------------ metro areas (OMB July 2023 delineation)
DELINEATION = "https://www2.census.gov/programs-surveys/metro-micro/geographies/reference-files/2023/delineation-files/list1_2023.xlsx"
DELINEATION_VINTAGE = "July 2023"
GAZ_CBSA = "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/{y}_Gazetteer/{y}_Gaz_cbsa_national.zip"


def read_xlsx(path) -> list[list[str | None]]:
    """The first sheet of an .xlsx file as rows of text (a few lines of zip and XML, so the build needs no Excel reader)."""
    import re
    import xml.etree.ElementTree as ET

    ns = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
    with zipfile.ZipFile(path) as z:
        shared = []
        if "xl/sharedStrings.xml" in z.namelist():
            for si in ET.fromstring(z.read("xl/sharedStrings.xml")).iter(f"{ns}si"):
                shared.append("".join(t.text or "" for t in si.iter(f"{ns}t")))
        sheet = ET.fromstring(z.read("xl/worksheets/sheet1.xml"))
    rows = []
    for r in sheet.iter(f"{ns}row"):
        cells: dict[int, str | None] = {}
        for c in r.iter(f"{ns}c"):
            col = 0
            for ch in re.match(r"[A-Z]+", c.get("r", "A")).group(0):
                col = col * 26 + ord(ch) - 64
            v = c.find(f"{ns}v")
            kind = c.get("t")
            if kind == "s" and v is not None:
                val = shared[int(v.text)]
            elif kind == "inlineStr":
                val = "".join(t.text or "" for t in c.iter(f"{ns}t"))
            else:
                val = v.text if v is not None else None
            cells[col - 1] = val.strip() if isinstance(val, str) else val
        rows.append([cells.get(i) for i in range(max(cells) + 1)] if cells else [])
    return rows


class Metros:
    """Every metropolitan statistical area (OMB July 2023), with its token and member counties.

    rows       one per metro: cbsa (code), token, name (the CBSA title), states ("PA-NJ-DE-MD"), counties (GEOIDs),
               INTPTLAT, INTPTLONG, ALAND_SQMI (Census Gazetteer)
    members    metro token -> member county GEOIDs
    of_county  county GEOID -> metro token
    """

    def __init__(self, rows: pd.DataFrame):
        self.rows = rows
        self.members: dict[str, list[str]] = dict(zip(rows["token"], rows["counties"]))
        self.of_county: dict[str, str] = {c: t for t, cs in self.members.items() for c in cs}
        self.by_cbsa: dict[str, str] = dict(zip(rows["cbsa"], rows["token"]))
        self.cbsa: dict[str, str] = dict(zip(rows["token"], rows["cbsa"]))

    def __len__(self) -> int:
        return len(self.rows)


def metro_tokens(titles: dict[str, str]) -> dict[str, str]:
    """CBSA code -> token. The slug of the title's names ("Philadelphia-Camden-Wilmington, PA-NJ-DE-MD" ->
    metro/philadelphia-camden-wilmington); names shared by several metros all take their states (metro/springfield-il,
    metro/springfield-ma…), and the CBSA code if that still clashes. Sorted by code, so the result never depends on
    the order of the file."""
    base = {c: slug(t.split(",")[0]) for c, t in titles.items()}
    count: dict[str, int] = defaultdict(int)
    for b in base.values():
        count[b] += 1
    tok = {c: (slug(t) if count[base[c]] > 1 else base[c]) for c, t in sorted(titles.items())}
    seen: dict[str, int] = defaultdict(int)
    for t in tok.values():
        seen[t] += 1
    return {c: f"metro/{t}" if seen[t] == 1 else f"metro/{t}-{c}" for c, t in tok.items()}


def metros(year: int | None = None) -> Metros:
    """The metro areas of the OMB July 2023 delineation (Census list 1; micropolitan areas left out), with the
    Gazetteer's land area and interior point."""
    path = download(DELINEATION, RAW / "metro" / "list1_2023.xlsx")
    rows = read_xlsx(path)
    head_i = next(i for i, r in enumerate(rows) if r and r[0] == "CBSA Code")
    head = rows[head_i]
    data = [dict(zip(head, r)) for r in rows[head_i + 1:] if r and r[0] and str(r[0]).isdigit()]
    titles: dict[str, str] = {}
    counties: dict[str, list[str]] = defaultdict(list)
    for d in data:
        if d.get("Metropolitan/Micropolitan Statistical Area") != "Metropolitan Statistical Area":
            continue
        code = d["CBSA Code"]
        titles[code] = d["CBSA Title"]
        counties[code].append(str(d["FIPS State Code"]).zfill(2) + str(d["FIPS County Code"]).zfill(3))
    tok = metro_tokens(titles)
    year = year or common.ACS_YEAR
    gz = download(GAZ_CBSA.format(y=year), RAW / "gaz" / f"{year}_cbsa.zip")
    with zipfile.ZipFile(gz) as z:
        name = [n for n in z.namelist() if n.endswith(".txt")][0]
        g = pd.read_csv(io.BytesIO(z.read(name)), sep="\t", dtype=str, encoding="latin-1")
    g.columns = [c.strip() for c in g.columns]
    for c in ("ALAND_SQMI", "INTPTLAT", "INTPTLONG"):
        g[c] = pd.to_numeric(g[c], errors="coerce")
    gi = g.set_index("GEOID")
    out = pd.DataFrame({
        "cbsa": list(titles),
        "token": [tok[c] for c in titles],
        "name": [titles[c] for c in titles],
        "states": [titles[c].split(",")[-1].strip() for c in titles],
        "counties": [sorted(set(counties[c])) for c in titles],
    })
    for c in ("ALAND_SQMI", "INTPTLAT", "INTPTLONG"):
        out[c] = out["cbsa"].map(gi[c]) if c in gi else None
    out = out.sort_values("cbsa").reset_index(drop=True)
    log(f"  metros: {len(out):,} (OMB {DELINEATION_VINTAGE}), {sum(len(c) for c in out['counties']):,} member counties")
    return Metros(out)


def to_metro(values, metros: Metros, *, den=None, expected=None) -> dict[str, float | None]:
    """Roll county- or tract-level values up to metro areas: {metro token: number or None}.

    values    {GEOID: number or None}, county (5 digits) or tract (11) GEOIDs; each counts toward its county's metro
    den       optional {GEOID: number or None}: the metro value is then 100 × sum(values) ÷ sum(den), a share in percent
    expected  the GEOIDs that must all have a figure (default: every member county, for county GEOIDs; pass the
              release's tract GEOIDs for tract figures). A metro with any of them missing gets None: missing is never zero.
    """
    keys = list(values)
    if expected is None:
        if keys and any(len(k) != 5 for k in keys):
            raise ValueError("to_metro: pass expected= (the GEOIDs that should be there) for values below the county level")
        expected = [c for cs in metros.members.values() for c in cs]
    want: dict[str, list[str]] = defaultdict(list)
    for g in expected:
        m = metros.of_county.get(str(g)[:5])
        if m:
            want[m].append(str(g))
    out: dict[str, float | None] = {}
    for m in metros.members:
        parts = want.get(m, [])
        nums = [values.get(g) for g in parts]
        if not parts or any(v is None for v in nums):
            out[m] = None
            continue
        if den is None:
            out[m] = sum(nums)
            continue
        ds = [den.get(g) for g in parts]
        d = sum(ds) if all(v is not None for v in ds) else None
        out[m] = round(sum(nums) / d * 100, 1) if d else None
    return out


def metro_note(metros: Metros, token: str, source: str) -> str:
    n = len(metros.members.get(token, []))
    return f"Summed from the metro's {n} {'county' if n == 1 else 'counties'} ({source})."


def metro_within(metros: Metros, counties: pd.DataFrame, towns: pd.DataFrame, zips: pd.DataFrame, tracts: pd.DataFrame) -> dict[str, dict[str, list[str]]]:
    """What lies inside each metro, through its member counties: {metro token: {county|town|zip|tract: [tokens]}}.

    county → the counties OMB lists in the metro
    town   → towns whose county (by interior point, as their parents say) is a member
    ZIP    → ZIPs whose main county is a member
    tract  → tracts in a member county
    Only places in the release (a build of some states lists the loaded ones).
    """
    out: dict[str, dict[str, list[str]]] = {m: defaultdict(list) for m in metros.members}
    have = set(counties["GEOID"])
    for m, cs in metros.members.items():
        out[m]["county"] = [f"county/{c}" for c in cs if c in have]
    for tok, county in zip(towns["token"], towns["county"]):
        m = metros.of_county.get(county.split("/")[-1])
        if m:
            out[m]["town"].append(tok)
    for tok, parents in zip(zips["token"], zips["parents"]):
        m = metros.of_county.get(parents[0].split("/")[-1])
        if m:
            out[m]["zip"].append(tok)
    for tok, g in zip(tracts["token"], tracts["GEOID"]):
        m = metros.of_county.get(g[:5])
        if m:
            out[m]["tract"].append(tok)
    return {m: {lv: sorted(v) for lv, v in kids.items() if v} for m, kids in out.items()}
