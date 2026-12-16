"""Seven metros in depth: Philadelphia, Pittsburgh, New York, Chicago, Los Angeles, San Francisco and Seattle, for the
core counties listed in METROS. For each tract, county, town and ZIP that lies (at least 98% of its area) inside
those counties:

- transit (the agencies' own public GTFS feeds, keyless only), the measures VisionPitts uses: weekday departures at
  stops within 400 m of the place, per household (ACS 2020-2024 households, at least 400: a smaller place is divided
  by 400), and the share of households (2020 Census blocks) within 400 m of a stop with 64 or more departures that
  day (about one every 15 minutes over 16 hours). One representative Wednesday per metro, named in the vintage.
- FEMA National Flood Hazard Layer: the share of land (TIGER water removed) in the 1% annual-chance flood zone (SFHA)
- USFS/NLCD tree canopy cover 2021 (30 m, MRLC): the average canopy over the place's land
- OpenStreetMap (Overpass API, one query per metro): grocery stores, pharmacies, clinics and hospitals, parks,
  each element counted once (VisionPitts' osm_services definitions, with parks added)
- Eviction Lab's Eviction Tracking System: filings by year, when its CSV has been placed in
  pipeline/raw/release/extra/eviction/ (evictionlab.org refuses scripted downloads)

Everything here is a `partial` field: places outside these counties leave it out (it reads as not loaded).
"""
from __future__ import annotations

import datetime as dt
import json
import math
import time
import zipfile
from pathlib import Path
from typing import Any

import geopandas as gpd
import numpy as np
import pandas as pd
import requests
import shapely
from shapely import STRtree
from shapely.ops import unary_union

from . import acs as ACS
from . import common
from .common import STATES, download, log
from .rollup import RAW_X, Places, Store, say, shown

# Core counties and the feeds that serve them (direct, keyless URLs; from each agency's developer page or the Mobility
# Database catalog). A feed that fails to download is skipped and reported.
METROS: dict[str, dict[str, Any]] = {
    "philadelphia": {
        "name": "Philadelphia", "counties": ["42101", "42045", "42091", "42017", "42029"],
        "feeds": [("septa_bus", "SEPTA bus", "https://www3.septa.org/developer/google_bus.zip"),
                  ("septa_rail", "SEPTA rail", "https://www3.septa.org/developer/google_rail.zip"),
                  ("patco", "PATCO", "https://rapid.nationalrtap.org/GTFSFileManagement/UserUploadFiles/13562/PATCO_GTFS.zip")]},
    "pittsburgh": {
        "name": "Pittsburgh", "counties": ["42003"],
        "feeds": [("prt", "Pittsburgh Regional Transit", "https://www.rideprt.org/developerresources/GTFS.zip")]},
    "new-york": {
        "name": "New York", "counties": ["36005", "36047", "36061", "36081", "36085"],
        "feeds": [("nyct_subway", "MTA NYC Transit subway", "http://web.mta.info/developers/data/nyct/subway/google_transit.zip"),
                  *[(f"nyct_bus_{b}", f"MTA NYC Transit bus ({b.replace('_', ' ').title()})", f"http://web.mta.info/developers/data/nyct/bus/google_transit_{b}.zip")
                    for b in ("bronx", "brooklyn", "manhattan", "queens", "staten_island")],
                  ("mta_busco", "MTA Bus Company", "http://web.mta.info/developers/data/busco/google_transit.zip"),
                  ("lirr", "Long Island Rail Road", "http://web.mta.info/developers/data/lirr/google_transit.zip"),
                  ("mnr", "Metro-North Railroad", "http://web.mta.info/developers/data/mnr/google_transit.zip")]},
    "chicago": {
        "name": "Chicago", "counties": ["17031"],
        "feeds": [("cta", "CTA", "https://www.transitchicago.com/downloads/sch_data/google_transit.zip"),
                  ("pace", "Pace", "https://www.pacebus.com/gtfsdownload"),
                  ("metra", "Metra", "https://schedules.metrarail.com/gtfs/schedule.zip")]},
    "los-angeles": {
        "name": "Los Angeles", "counties": ["06037"],
        "feeds": [("lametro_bus", "LA Metro bus", "https://gitlab.com/LACMTA/gtfs_bus/raw/master/gtfs_bus.zip"),
                  ("lametro_rail", "LA Metro rail", "https://gitlab.com/LACMTA/gtfs_rail/raw/master/gtfs_rail.zip"),
                  ("metrolink", "Metrolink", "https://metrolinktrains.com/globalassets/about/gtfs/gtfs.zip"),
                  ("ladot", "LADOT", "https://ladotbus.com/gtfs"),
                  ("bigbluebus", "Big Blue Bus", "http://gtfs.bigbluebus.com/current.zip"),
                  ("foothill", "Foothill Transit", "https://foothilltransit.rideralerts.com/myStop/GTFS-Zip.ashx"),
                  ("torrance", "Torrance Transit", "https://transit.torranceca.gov/home/showdocument?id=16673"),
                  ("culver", "Culver CityBus", "https://web.culvercity.org/gtfs/gtfsexport.zip"),
                  ("norwalk", "Norwalk Transit", "https://nts.rideralerts.com/InfoPoint/gtfs-zip.ashx"),
                  ("montebello", "Montebello Bus Lines", "https://mbl.rideralerts.com/infopoint/gtfs-zip.ashx"),
                  ("gtrans", "GTrans", "https://ridegtrans.com/gtfs.zip"),
                  ("pasadena", "Pasadena Transit", "http://rt.pasadenatransit.net/rtt/public/utility/gtfs.aspx"),
                  ("santaclarita", "Santa Clarita Transit", "http://apps.santaclaritatransit.com/rtt/public/utility/gtfs.aspx"),
                  ("burbank", "BurbankBus", "https://rideburbankbus.com/gtfs"),
                  ("glendale", "Glendale Beeline", "https://www.glendaleca.gov/home/showdocument?id=29549")]},
    "san-francisco": {
        "name": "San Francisco", "counties": ["06075"],
        "feeds": [("sfmta", "SFMTA (Muni)", "https://muni-gtfs.apps.sfmta.com/data/muni_gtfs-current.zip"),
                  ("bart", "BART", "http://www.bart.gov/dev/schedules/google_transit.zip"),
                  ("caltrain", "Caltrain", "http://data.trilliumtransit.com/gtfs/caltrain-ca-us/caltrain-ca-us.zip")]},
    "seattle": {
        "name": "Seattle", "counties": ["53033"],
        "feeds": [("kcm", "King County Metro", "http://metro.kingcounty.gov/GTFS/google_transit.zip"),
                  ("soundtransit", "Sound Transit", "https://feeds.soundtransit.org/schedule.zip")]},
}

TRANSIT = ["transit_departures", "transit_departures_per_hh", "transit_frequent_share"]
FIELDS = TRANSIT + ["flood_zone_share", "tree_canopy", "osm_grocery", "osm_pharmacy", "osm_health", "osm_parks", "eviction_filings"]
WALK = 400.0  # meters
FREQUENT = 64  # departures in the day: about one every 15 minutes over 16 hours
FLOOR = 400  # households: a smaller place is divided by 400 (VisionPitts' floor)
COVER = 0.98  # a town or ZIP needs this share of its area inside the metro's counties (Chicago: 98.9% in Cook County)


def run(places: Places, towns: pd.DataFrame, only: set[str] | None) -> Store:
    s = Store()
    s.partial |= set(FIELDS)
    for slug, m in METROS.items():
        if only is not None and not any(c[:2] in only for c in m["counties"]):
            continue
        log(f"  {m['name']}: {', '.join(m['counties'])}")
        try:
            areas = metro_areas(m, places, towns)
        except Exception as e:  # noqa: BLE001
            say(s, f"{m['name']}: FAILED to build its places ({type(e).__name__}: {e})")
            continue
        for name, fn in (("transit", transit), ("flood", flood), ("canopy", canopy), ("osm", osm)):
            try:
                fn(s, slug, m, areas)
            except Exception as e:  # noqa: BLE001 - one metro's source failing leaves only its fields out
                say(s, f"{m['name']} {name}: FAILED ({type(e).__name__}: {str(e)[:200]})")
    evictions(s, places)
    return s


# ------------------------------------------------------------------ the metro's places
def metro_areas(m: dict, places: Places, towns: pd.DataFrame) -> gpd.GeoDataFrame:
    """tract, county, town and ZIP shapes inside the metro's counties, in a local metric CRS, with land shapes (TIGER
    area water removed) and ACS households."""
    from .geo import shapes, tract_shapes  # noqa: PLC0415

    counties = m["counties"]
    sts = sorted({c[:2] for c in counties})
    tr = pd.concat([tract_shapes(st) for st in sts], ignore_index=True)
    tr = tr[tr["GEOID"].str[:5].isin(counties)]
    parts = [gpd.GeoDataFrame({"token": "tract/" + tr["GEOID"], "level": "tract", "geoid": tr["GEOID"]}, geometry=tr.geometry.values, crs=tr.crs)]
    co = shapes("county")
    co = co[co["GEOID"].isin(counties)]
    parts.append(gpd.GeoDataFrame({"token": "county/" + co["GEOID"], "level": "county", "geoid": co["GEOID"]}, geometry=co.geometry.values, crs=co.crs))
    keep = set(places.towns["token"])
    for kind, acs in (("place", "place"), ("cousub", "county subdivision")):
        sh = shapes(kind)
        sh = sh[sh["STATEFP"].isin(sts)]
        tok = dict(zip(towns.loc[towns["acs"] == acs, "GEOID"], towns.loc[towns["acs"] == acs, "token"]))
        sh = sh[sh["GEOID"].map(lambda g: tok.get(g) in keep)]
        parts.append(gpd.GeoDataFrame({"token": sh["GEOID"].map(tok), "level": "town", "geoid": sh["GEOID"], "acs": acs}, geometry=sh.geometry.values, crs=sh.crs))
    z = shapes("zcta520", year=2020)
    have_z = set(places.zips["GEOID"])
    z = z[z["ZCTA5CE20"].isin(have_z)]
    parts.append(gpd.GeoDataFrame({"token": "zip/" + z["ZCTA5CE20"], "level": "zip", "geoid": z["ZCTA5CE20"]}, geometry=z.geometry.values, crs=z.crs))
    g = pd.concat([p.to_crs("EPSG:4326") for p in parts], ignore_index=True)
    utm = g[g["level"] == "county"].estimate_utm_crs()
    g = g.to_crs(utm)
    union = unary_union(g.loc[g["level"] == "county", "geometry"].values)
    near = g[g.intersects(union.envelope)].copy()
    inside = near.geometry.intersection(union).area / near.geometry.area.where(near.geometry.area > 0)
    g = near[(inside >= COVER) | near["level"].isin(["tract", "county"])].copy()
    g["geometry"] = g.geometry.make_valid()
    water = _water(counties).to_crs(utm)
    g["land"] = _minus(g.geometry.values, water.geometry.make_valid().values)
    g["households"] = _households(g, sts)
    g.attrs["utm"] = utm
    g.attrs["union"] = union
    log(f"    {', '.join(f'{(g.level == lv).sum():,} {lv}s' for lv in ('tract', 'county', 'town', 'zip'))}")
    return g.reset_index(drop=True)


def _water(counties: list[str]) -> gpd.GeoDataFrame:
    frames = []
    for c in counties:
        url = f"https://www2.census.gov/geo/tiger/TIGER2024/AREAWATER/tl_2024_{c}_areawater.zip"
        frames.append(gpd.read_file(f"zip://{download(url, RAW_X / 'areawater' / f'{c}.zip')}")[["geometry"]])
    return pd.concat(frames, ignore_index=True)


def _minus(geoms: np.ndarray, water: np.ndarray) -> list:
    tree = STRtree(water)
    out = []
    for geom in geoms:
        idx = tree.query(geom, predicate="intersects")
        out.append(geom.difference(unary_union(water[idx])) if len(idx) else geom)
    return out


def _households(g: gpd.GeoDataFrame, sts: list[str]) -> list[float | None]:
    y = common.ACS_YEAR
    hh: dict[tuple[str, str], float | None] = {}
    for st in sts:
        for g_, v in ACS.fetch("tract", ["B11001_001"], y, st, moe=False).items():
            hh[("tract", g_)] = v.get("B11001_001E")
        for g_, v in ACS.fetch("county subdivision", ["B11001_001"], y, st, moe=False).items():
            hh[("county subdivision", g_)] = v.get("B11001_001E")
    for lv, key in (("county", "county"), ("place", "place"), ("zcta", "zip")):
        for g_, v in ACS.fetch(lv, ["B11001_001"], y, None, moe=False).items():
            hh[(key, g_)] = v.get("B11001_001E")
    out = []
    for lv, geoid, acs in zip(g["level"], g["geoid"], g.get("acs", pd.Series([None] * len(g)))):
        key = acs if lv == "town" else lv
        out.append(hh.get((key, geoid)))
    return out


# ------------------------------------------------------------------ transit (GTFS)
def transit(s: Store, slug: str, m: dict, areas: gpd.GeoDataFrame) -> None:
    feeds = []
    for fid, name, url in m["feeds"]:
        try:
            path = download(url, RAW_X / "gtfs" / slug / f"{fid}.zip")
            feeds.append((fid, name, _gtfs(path)))
        except Exception as e:  # noqa: BLE001 - a feed that won't download (or isn't GTFS) is skipped and reported
            say(s, f"{m['name']} transit: feed {name} skipped ({type(e).__name__}: {str(e)[:120]})")
    if not feeds:
        raise RuntimeError("no feed loaded")
    day = _service_day([f for _, _, f in feeds])
    stops = []
    used = []
    for fid, name, f in feeds:
        dep = _departures(f, day)
        if dep.empty:
            say(s, f"{m['name']} transit: {name} runs no service on {day:%Y-%m-%d}; left out")
            continue
        st = f["stops"].merge(dep, on="stop_id", how="inner")
        st["feed"] = fid
        stops.append(st)
        used.append(name)
    st = pd.concat(stops, ignore_index=True)
    pts = gpd.GeoDataFrame(st, geometry=gpd.points_from_xy(st["stop_lon"], st["stop_lat"]), crs="EPSG:4326").to_crs(areas.attrs["utm"])
    buf = gpd.GeoDataFrame(areas[["token"]], geometry=areas.geometry.buffer(WALK), crs=areas.crs)
    j = gpd.sjoin(pts[["departures", "geometry"]], buf, how="inner", predicate="within")
    dep_by = j.groupby("token")["departures"].sum()
    freq = pts[pts["departures"] >= FREQUENT]
    share = _frequent_share(m["counties"], areas, freq)
    prov = {"source": "gtfs", "vintage": f"{day:%Y-%m-%d} ({', '.join(used)})"}
    n = 0
    for tok, hh in zip(areas["token"], areas["households"]):
        d = int(dep_by.get(tok, 0))
        s.put(tok, "transit_departures", d, prov=prov)
        if hh is None or hh != hh:  # None or NaN
            s.miss(tok, "transit_departures_per_hh", "no_figure", "No ACS household count here.")
        else:
            note = f"Fewer than {FLOOR} households ({int(hh):,}): divided by {FLOOR}." if hh < FLOOR else None
            s.put(tok, "transit_departures_per_hh", round(d / max(hh, FLOOR), 2), note, prov=prov)
        sh = share.get(tok)
        if sh is None:
            s.miss(tok, "transit_frequent_share", "no_figure", "No households here in the 2020 Census blocks.")
        else:
            s.put(tok, "transit_frequent_share", round(float(sh) * 100, 1), prov=prov)
        n += 1
    s.prov.setdefault("transit_departures", prov)
    s.prov.setdefault("transit_departures_per_hh", prov)
    s.prov.setdefault("transit_frequent_share", prov)
    s.vintages[f"gtfs_{slug}"] = f"{day:%Y-%m-%d}"
    say(s, f"{m['name']} transit: {', '.join(used)}; service day {day:%A %Y-%m-%d}; {len(pts):,} served stops, "
           f"{len(freq):,} with {FREQUENT}+ departures; {n:,} places")


def _gtfs(path: Path) -> dict[str, pd.DataFrame]:
    with zipfile.ZipFile(path) as z:
        names = {Path(n).name: n for n in z.namelist()}

        def read(name: str, cols: list[str] | None = None) -> pd.DataFrame | None:
            if name not in names:
                return None
            with z.open(names[name]) as fh:
                df = pd.read_csv(fh, dtype=str, usecols=lambda c: cols is None or c.strip() in cols, encoding="utf-8-sig", skipinitialspace=True)
            df.columns = [c.strip() for c in df.columns]
            return df

        stops = read("stops.txt", ["stop_id", "stop_lat", "stop_lon", "location_type"])
        if stops is None or "stop_times.txt" not in names:
            raise ValueError("not a GTFS feed")
        stops["stop_lat"] = pd.to_numeric(stops["stop_lat"], errors="coerce")
        stops["stop_lon"] = pd.to_numeric(stops["stop_lon"], errors="coerce")
        stops = stops[stops["stop_lat"].notna() & stops["stop_lon"].notna()][["stop_id", "stop_lat", "stop_lon"]]
        return {
            "stops": stops,
            "trips": read("trips.txt", ["trip_id", "service_id"]),
            "stop_times": read("stop_times.txt", ["trip_id", "stop_id", "pickup_type"]),
            "calendar": read("calendar.txt"),
            "calendar_dates": read("calendar_dates.txt"),
            "frequencies": read("frequencies.txt"),
        }


def _active(f: dict[str, pd.DataFrame], day: dt.date) -> set[str]:
    ds = day.strftime("%Y%m%d")
    wd = day.strftime("%A").lower()
    on: set[str] = set()
    cal = f.get("calendar")
    if cal is not None and len(cal):
        c = cal[(cal["start_date"] <= ds) & (cal["end_date"] >= ds) & (cal[wd].astype(str).str.strip() == "1")]
        on |= set(c["service_id"])
    cd = f.get("calendar_dates")
    if cd is not None and len(cd):
        d = cd[cd["date"] == ds]
        on |= set(d.loc[d["exception_type"].astype(str).str.strip() == "1", "service_id"])
        on -= set(d.loc[d["exception_type"].astype(str).str.strip() == "2", "service_id"])
    return on


def _service_day(feeds: list[dict]) -> dt.date:
    """A representative Wednesday: among the Wednesdays from five weeks back to nine weeks ahead, the one on which the
    most feeds run, then the most trips (holiday weeks run less)."""
    today = dt.date.today()
    first = today - dt.timedelta(days=35)
    first += dt.timedelta(days=(2 - first.weekday()) % 7)
    best, key = None, None
    for k in range(0, 14 * 7, 7):
        d = first + dt.timedelta(days=k)
        counts = [f["trips"]["service_id"].isin(_active(f, d)).sum() for f in feeds]
        score = (sum(1 for c in counts if c), sum(counts))
        if key is None or score > key:
            best, key = d, score
    return best


def _departures(f: dict[str, pd.DataFrame], day: dt.date) -> pd.DataFrame:
    """Departures (stop_times rows of the day's trips, without no-pickup stops) per stop, with frequency-based trips
    counted once per run."""
    trips = f["trips"]
    on = set(trips.loc[trips["service_id"].isin(_active(f, day)), "trip_id"])
    stt = f["stop_times"]
    stt = stt[stt["trip_id"].isin(on)]
    if "pickup_type" in stt:
        stt = stt[stt["pickup_type"].fillna("0").astype(str).str.strip() != "1"]
    runs = pd.Series(1.0, index=stt.index)
    fr = f.get("frequencies")
    if fr is not None and len(fr):
        def secs(t: str) -> int:
            h, mi, se = (int(x) for x in str(t).split(":"))
            return h * 3600 + mi * 60 + se

        fr = fr.copy()
        fr["n"] = [max(0, math.ceil((secs(b) - secs(a)) / int(h))) for a, b, h in zip(fr["start_time"], fr["end_time"], fr["headway_secs"])]
        per_trip = fr.groupby("trip_id")["n"].sum()
        runs = stt["trip_id"].map(per_trip).fillna(1.0)
    out = runs.groupby(stt["stop_id"]).sum().rename("departures").reset_index()
    return out[out["departures"] > 0]


def _blocks(counties: list[str]) -> gpd.GeoDataFrame:
    """2020 Census blocks of the counties (internal points) with their households (DHC H3_002N: occupied homes)."""
    frames = []
    key = ACS._key()
    for c in counties:
        st = c[:2]
        folder = f"{st}_{STATES[st][1].upper().replace(' ', '_')}"
        url = f"https://www2.census.gov/geo/tiger/TIGER2020PL/STATE/{folder}/{c}/tl_2020_{c}_tabblock20.zip"
        b = gpd.read_file(f"zip://{download(url, RAW_X / 'blocks' / f'{c}.zip')}", columns=["GEOID20", "INTPTLAT20", "INTPTLON20"], ignore_geometry=True)
        cache = RAW_X / "blocks" / f"{c}_dhc_h3.json"
        if not cache.exists():
            params = {"get": "H3_002N", "for": "block:*", "in": [f"state:{st}", f"county:{c[2:]}"]}
            if key:
                params["key"] = key
            r = requests.get("https://api.census.gov/data/2020/dec/dhc", params=params, timeout=300)
            if not r.ok:  # never raise_for_status here: its message carries the URL, and the URL the API key
                raise RuntimeError(f"Census DHC blocks {c}: HTTP {r.status_code} {r.text[:120]}")
            cache.write_text(r.text)
        rows = json.loads(cache.read_text())
        h = pd.DataFrame(rows[1:], columns=rows[0])
        h["GEOID20"] = h["state"] + h["county"] + h["tract"] + h["block"]
        b = b.merge(h[["GEOID20", "H3_002N"]], on="GEOID20", how="left")
        b["hh"] = pd.to_numeric(b["H3_002N"], errors="coerce").fillna(0)
        frames.append(b[b["hh"] > 0])
    b = pd.concat(frames, ignore_index=True)
    return gpd.GeoDataFrame(b, geometry=gpd.points_from_xy(pd.to_numeric(b["INTPTLON20"]), pd.to_numeric(b["INTPTLAT20"])), crs="EPSG:4326")


def _frequent_share(counties: list[str], areas: gpd.GeoDataFrame, freq: gpd.GeoDataFrame) -> dict[str, float]:
    b = _blocks(counties).to_crs(areas.attrs["utm"])
    if len(freq):
        near = gpd.sjoin_nearest(b[["geometry"]], freq[["geometry"]], how="left", max_distance=WALK, distance_col="d")
        near = near[~near.index.duplicated()]
        b["near"] = near["d"].notna().reindex(b.index).fillna(False)
    else:
        b["near"] = False
    b["hh_near"] = b["hh"] * b["near"]
    out: dict[str, float] = {}
    # tracts and counties by block GEOID; towns and ZIPs by the block's internal point
    for lv, n in (("tract", 11), ("county", 5)):
        g = b.groupby(b["GEOID20"].str[:n])[["hh", "hh_near"]].sum()
        for k, r in g.iterrows():
            if r["hh"] > 0:
                out[f"{lv}/{k}"] = r["hh_near"] / r["hh"]
    other = areas[areas["level"].isin(["town", "zip"])]
    if len(other):
        j = gpd.sjoin(b[["hh", "hh_near", "geometry"]], other[["token", "geometry"]], how="inner", predicate="within")
        g = j.groupby("token")[["hh", "hh_near"]].sum()
        for k, r in g.iterrows():
            if r["hh"] > 0:
                out[k] = r["hh_near"] / r["hh"]
    return out


# ------------------------------------------------------------------ FEMA flood zones
NFHL = "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28/query"
# Esri's Living Atlas copy of the effective NFHL, read only when FEMA's own service refuses connections (it resets
# them under load); the value's vintage says which one was read.
NFHL_ESRI = "https://services5.arcgis.com/7weheFjxuNkGGiZi/arcgis/rest/services/USA_Flood_Hazard_Areas_view/FeatureServer/0/query"


def flood(s: Store, slug: str, m: dict, areas: gpd.GeoDataFrame) -> None:
    frames, via = [], {}
    for c in m["counties"]:
        g, how = _sfha(c, areas)
        frames.append(g)
        via[c] = how
    z = pd.concat(frames, ignore_index=True).to_crs(areas.attrs["utm"])
    z = z[z.geometry.notna() & ~z.geometry.is_empty].copy()
    z["geometry"] = z.geometry.make_valid()
    z = z[~z.geometry.to_wkb().duplicated()]  # neighboring counties' queries return the same polygons
    polys = z.geometry.values
    days = sorted({d for d, _ in via.values()})
    where = sorted({w for _, w in via.values()})
    prov = {"source": "fema_nfhl", "vintage": f"effective NFHL as served {days[-1]}" + ("" if where == ["FEMA"] else f" ({', '.join(where)})")}
    # NFHL flood hazard areas tile the map without overlapping, so a place's share is the sum of its intersections.
    lands = np.array(list(areas["land"].values), dtype=object)
    i, j = STRtree(polys).query(lands, predicate="intersects")
    inter = np.zeros(len(lands))
    if len(i):
        np.add.at(inter, i, shapely.area(shapely.intersection(lands[i], polys[j])))
    n = 0
    for k, (tok, land) in enumerate(zip(areas["token"], lands)):
        a = land.area
        if not a:
            s.miss(tok, "flood_zone_share", "no_figure", "No land here.")
            continue
        s.put(tok, "flood_zone_share", round(float(min(inter[k] / a, 1.0)) * 100, 1), prov=prov)
        n += 1
    s.prov.setdefault("flood_zone_share", prov)
    s.vintages[f"fema_nfhl_{slug}"] = prov["vintage"]
    say(s, f"{m['name']} flood zones: {len(z):,} SFHA polygons ({', '.join(f'{c} {w}' for c, (_, w) in via.items())}); {n:,} places")


def _sfha(county: str, areas: gpd.GeoDataFrame) -> tuple[gpd.GeoDataFrame, tuple[str, str]]:
    """The county's Special Flood Hazard Area polygons (cached), and (the day they were read, from where)."""
    cache = RAW_X / "nfhl" / f"{county}.geojson"
    meta = cache.with_suffix(".json")
    if cache.exists() and meta.exists():
        d = json.loads(meta.read_text())
        return gpd.read_file(cache), (d["day"], d["from"])
    co = areas[areas["token"] == f"county/{county}"].to_crs("EPSG:4326")
    x0, y0, x1, y1 = co.total_bounds
    base = {"where": "SFHA_TF = 'T'", "geometry": f"{x0},{y0},{x1},{y1}", "geometryType": "esriGeometryEnvelope", "inSR": "4326",
            "spatialRel": "esriSpatialRelIntersects"}
    feats, src = None, ""
    for url, name in ((NFHL, "FEMA"), (NFHL_ESRI, "Esri Living Atlas copy")):
        try:
            ids = _post(url, {**base, "returnIdsOnly": "true", "f": "json"}).get("objectIds") or []
            got = []
            for i in range(0, len(ids), 100):
                d = _post(url, {"objectIds": ",".join(map(str, ids[i : i + 100])), "outFields": "FLD_ZONE,SFHA_TF", "outSR": "4326",
                                "geometryPrecision": "6", "f": "geojson"})
                got += d.get("features", [])
                time.sleep(0.5)  # polite: FEMA's service resets connections when pressed
            feats, src = got, name
            break
        except Exception as e:  # noqa: BLE001
            log(f"    {name} NFHL refused for {county} ({str(e)[:120]}); trying the next")
    if feats is None:
        raise RuntimeError(f"no NFHL service answered for county {county}")
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps({"type": "FeatureCollection", "features": feats}))
    day = dt.date.today().isoformat()
    meta.write_text(json.dumps({"day": day, "from": src}))
    log(f"    NFHL {county}: {len(feats):,} SFHA polygons from {src}")
    return gpd.read_file(cache), (day, src)


_SESSION = requests.Session()  # one kept-alive connection: FEMA's server resets new TLS handshakes when pressed


def _post(url: str, data: dict[str, str], tries: int = 6) -> dict:
    for attempt in range(tries):
        try:
            r = _SESSION.post(url, data=data, timeout=300)
            r.raise_for_status()
            d = r.json()
            if "error" in d:
                raise RuntimeError(str(d["error"])[:200])
            return d
        except Exception as e:  # noqa: BLE001 - the flood map services are slow and drop connections: back off and retry
            if attempt == tries - 1:
                raise
            time.sleep(5 + 10 * attempt)
            if attempt >= 1:
                log(f"    retry {attempt + 1} for NFHL: {str(e)[:100]}")
    return {}


# ------------------------------------------------------------------ tree canopy (USFS/NLCD 2021, MRLC WCS)
WCS = "https://www.mrlc.gov/geoserver/ows"
TCC = "mrlc_download__nlcd_tcc_conus_2021_v2021-4"


def canopy(s: Store, slug: str, m: dict, areas: gpd.GeoDataFrame) -> None:
    import rasterio  # noqa: PLC0415
    from rasterio.features import geometry_mask  # noqa: PLC0415
    from rasterio.windows import from_bounds  # noqa: PLC0415

    path = _tcc_mosaic(slug, areas)
    a5070 = gpd.GeoSeries(areas["land"].values, crs=areas.crs).to_crs("EPSG:5070")
    n = 0
    with rasterio.open(path) as src:
        arr = src.read(1)
        for tok, geom in zip(areas["token"], a5070.values):
            if geom is None or geom.is_empty:
                s.miss(tok, "tree_canopy", "no_figure", "No land here.")
                continue
            win = from_bounds(*geom.bounds, transform=src.transform).round_offsets().round_lengths()
            r0, c0 = max(int(win.row_off), 0), max(int(win.col_off), 0)
            r1, c1 = min(int(win.row_off + win.height) + 1, arr.shape[0]), min(int(win.col_off + win.width) + 1, arr.shape[1])
            if r1 <= r0 or c1 <= c0:
                s.miss(tok, "tree_canopy", "no_figure", "Outside the canopy tiles.")
                continue
            sub = arr[r0:r1, c0:c1]
            t = src.window_transform(rasterio.windows.Window(c0, r0, c1 - c0, r1 - r0))
            mask = geometry_mask([geom], out_shape=sub.shape, transform=t, invert=True)
            vals = sub[mask & (sub <= 100)]
            if vals.size == 0:  # a sliver smaller than a 30 m cell: take the cells it touches
                mask = geometry_mask([geom], out_shape=sub.shape, transform=t, invert=True, all_touched=True)
                vals = sub[mask & (sub <= 100)]
            if vals.size == 0:
                s.miss(tok, "tree_canopy", "no_figure", "No canopy cells on this land.")
                continue
            s.put(tok, "tree_canopy", round(float(vals.mean()), 1))
            n += 1
    s.prov["tree_canopy"] = {"source": "nlcd_tcc", "vintage": "2021"}
    s.vintages["nlcd_tcc"] = "2021"
    say(s, f"{m['name']} tree canopy: {n:,} places")


def _tcc_mosaic(slug: str, areas: gpd.GeoDataFrame) -> Path:
    import rasterio  # noqa: PLC0415
    from affine import Affine  # noqa: PLC0415

    out = RAW_X / "canopy" / f"{slug}_2021.tif"
    if out.exists():
        return out
    x0, y0, x1, y1 = areas[areas["level"] == "county"].to_crs("EPSG:5070").total_bounds
    x0, y0, x1, y1 = (math.floor(x0 / 30) * 30 - 300, math.floor(y0 / 30) * 30 - 300, math.ceil(x1 / 30) * 30 + 300, math.ceil(y1 / 30) * 30 + 300)
    step = 60000  # 2,000 cells of 30 m per tile side
    tiles = []
    folder = RAW_X / "canopy" / slug
    folder.mkdir(parents=True, exist_ok=True)
    for tx in np.arange(x0, x1, step):
        for ty in np.arange(y0, y1, step):
            p = folder / f"{int(tx)}_{int(ty)}.tif"
            if not p.exists():
                params = [("service", "WCS"), ("version", "2.0.1"), ("request", "GetCoverage"), ("coverageId", TCC),
                          ("subset", f"X({tx},{min(tx + step, x1)})"), ("subset", f"Y({ty},{min(ty + step, y1)})"), ("format", "image/geotiff")]
                for attempt in range(5):
                    try:
                        r = requests.get(WCS, params=params, timeout=600)
                        r.raise_for_status()
                        if not r.headers.get("content-type", "").startswith("image/"):
                            raise RuntimeError(r.text[:200])
                        p.write_bytes(r.content)
                        break
                    except Exception as e:  # noqa: BLE001
                        if attempt == 4:
                            raise
                        log(f"    retry {attempt + 1} for canopy tile: {str(e)[:100]}")
                        time.sleep(5 + 5 * attempt)
            tiles.append(p)
    # Tiles are placed by their own bounds on one 30 m grid. Not rasterio.merge: MRLC's service labels 0 as nodata,
    # and 0 here is a real 0% canopy, so masking it would drop treeless land from the averages.
    srcs = [rasterio.open(p) for p in tiles]
    left, top = min(x.bounds.left for x in srcs), max(x.bounds.top for x in srcs)
    right, bottom = max(x.bounds.right for x in srcs), min(x.bounds.bottom for x in srcs)
    arr = np.full((round((top - bottom) / 30), round((right - left) / 30)), 255, dtype="uint8")
    for x in srcs:
        a = x.read(1)
        r0, c0 = round((top - x.bounds.top) / 30), round((x.bounds.left - left) / 30)
        arr[r0 : r0 + a.shape[0], c0 : c0 + a.shape[1]] = a[: arr.shape[0] - r0, : arr.shape[1] - c0]
    meta = srcs[0].meta | {"height": arr.shape[0], "width": arr.shape[1], "transform": Affine(30, 0, left, 0, -30, top), "nodata": 255,
                           "compress": "deflate", "count": 1, "dtype": "uint8"}
    for x in srcs:
        x.close()
    with rasterio.open(out, "w", **meta) as dst:
        dst.write(arr, 1)
    return out


# ------------------------------------------------------------------ OpenStreetMap everyday services
# Public Overpass instances, tried in turn when one is at capacity. Clients name themselves (the main instance answers
# an unnamed client with HTTP 406); the name is generic.
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter",
            "https://overpass.kumi.systems/api/interpreter"]
_OVERPASS_DOWN = False  # once Overpass is at capacity in a build, the rest of the build reads Geofabrik's extracts


def osm(s: Store, slug: str, m: dict, areas: gpd.GeoDataFrame) -> None:
    global _OVERPASS_DOWN
    co = areas[areas["level"] == "county"].to_crs("EPSG:4326")
    seen: set[tuple[str, int]] = set()
    elements, bases = [], []
    via = set()
    got: dict[str, dict] = {}
    for c, geom in zip(co["geoid"], co.geometry):
        if (RAW_X / "osm" / f"{c}.json").exists() or not _OVERPASS_DOWN:
            try:
                got[c] = overpass(c, geom.bounds, tries=2)
            except Exception as e:  # noqa: BLE001 - the public instance asks automated clients to go elsewhere when full
                _OVERPASS_DOWN = True
                log(f"    Overpass unavailable ({str(e)[:80]}); reading Geofabrik's extracts instead for this build")
    rest = {c: geom.bounds for c, geom in zip(co["geoid"], co.geometry) if c not in got}
    if rest:
        got.update(geofabrik(rest))
    for c in co["geoid"]:
        d = got[c]
        via.add("Geofabrik extract" if d.get("source") == "Geofabrik" else "Overpass API")
        bases.append((d.get("osm3s") or {}).get("timestamp_osm_base", "")[:10])
        for e in d.get("elements", []):
            k = (e.get("type"), e.get("id"))
            if k not in seen:  # one element, once, though neighboring counties' boxes overlap
                seen.add(k)
                elements.append(e)
    d = {"elements": elements}
    base = max(bases) if bases else ""
    rows = []
    for e in d.get("elements", []):
        t = e.get("tags", {})
        lat = e.get("lat", (e.get("center") or {}).get("lat"))
        lon = e.get("lon", (e.get("center") or {}).get("lon"))
        kind = _osm_kind(t)
        if kind and lat is not None:
            rows.append((kind, lat, lon))
    df = pd.DataFrame(rows, columns=["kind", "lat", "lon"])
    pts = gpd.GeoDataFrame(df, geometry=gpd.points_from_xy(df["lon"], df["lat"]), crs="EPSG:4326").to_crs(areas.attrs["utm"])
    j = gpd.sjoin(pts, areas[["token", "geometry"]], how="inner", predicate="within")
    counts = j.groupby(["token", "kind"]).size()
    prov = {"source": "osm", "vintage": f"OSM data of {base} ({', '.join(sorted(via))})"}
    for tok in areas["token"]:
        for kind in ("grocery", "pharmacy", "health", "parks"):
            s.put(tok, f"osm_{kind}", int(counts.get((tok, kind), 0)), prov=prov)
    for k in ("grocery", "pharmacy", "health", "parks"):
        s.prov.setdefault(f"osm_{k}", prov)
    s.vintages[f"osm_{slug}"] = base
    say(s, f"{m['name']} OpenStreetMap: {len(df):,} services and parks (OSM data of {base}): "
           + ", ".join(f"{(df.kind == k).sum():,} {k}" for k in ("grocery", "pharmacy", "health", "parks")))


# Geofabrik's daily extracts, read locally with GDAL's OSM driver when Overpass is at capacity (its public instance
# asks automated clients to use their own copy of the data).
GEOFABRIK = {"42": "pennsylvania/pennsylvania", "36": "new-york/new-york", "17": "illinois/illinois", "53": "washington/washington",
             "06037": "california/socal/socal", "06075": "california/norcal/norcal"}
GEOFABRIK_URL = "https://download.geofabrik.de/north-america/us/{p}-latest.osm.pbf"


def fetch_pbf(url: str, dest: Path) -> Path:
    """Download an extract once. Another process already downloading it (its .part file still growing) is waited
    for rather than raced."""
    part = dest.with_suffix(dest.suffix + ".part")
    while not dest.exists() and part.exists() and time.time() - part.stat().st_mtime < 180:
        time.sleep(30)
    return download(url, dest)


def geofabrik(counties: dict[str, tuple[float, float, float, float]]) -> dict[str, dict]:
    """The same elements as overpass() (tags and a point) for each county's bounding box, read from the state's
    Geofabrik extract in one pass over the counties' joint box; cached per county."""
    import re  # noqa: PLC0415

    import pyogrio  # noqa: PLC0415

    out: dict[str, dict] = {}
    todo = {}
    for c, b in counties.items():
        cache = RAW_X / "osm" / f"{c}.json"
        if cache.exists():
            out[c] = json.loads(cache.read_text())
        else:
            todo[c] = b
    by_part: dict[str, dict] = {}
    for c, b in todo.items():
        by_part.setdefault(GEOFABRIK.get(c) or GEOFABRIK[c[:2]], {})[c] = b
    pair = lambda k, v: f"other_tags LIKE '%\"{k}\"=>\"{v}\"%'"  # noqa: E731
    pts_where = " OR ".join([pair("shop", "supermarket"), pair("shop", "grocery"), pair("amenity", "pharmacy"), pair("healthcare", "pharmacy"),
                             *[pair("amenity", v) for v in ("clinic", "doctors", "hospital")], *[pair("healthcare", v) for v in ("clinic", "doctor", "hospital")],
                             pair("leisure", "park")])
    poly_where = ("shop IN ('supermarket','grocery') OR amenity IN ('pharmacy','clinic','doctors','hospital') OR leisure = 'park' OR "
                  + " OR ".join(pair("healthcare", v) for v in ("pharmacy", "clinic", "doctor", "hospital")))
    tags_of = lambda s_: dict(re.findall(r'"([^"]+)"=>"([^"]*)"', s_)) if isinstance(s_, str) else {}  # noqa: E731
    for part, boxes in by_part.items():
        url = GEOFABRIK_URL.format(p=part)
        final = requests.head(url, allow_redirects=True, timeout=60).url  # .../pennsylvania-261214.osm.pbf: the extract's day
        m = re.search(r"-(\d{2})(\d{2})(\d{2})\.osm\.pbf$", final)
        day = f"20{m.group(1)}-{m.group(2)}-{m.group(3)}" if m else dt.date.today().isoformat()
        pbf = fetch_pbf(url, RAW_X / "osm_pbf" / f"{part.rsplit('/', 1)[1]}.osm.pbf")
        pyogrio.set_gdal_config_options({"OSM_MAX_TMPFILE_SIZE": "4000"})
        box = (min(b[0] for b in boxes.values()), min(b[1] for b in boxes.values()), max(b[2] for b in boxes.values()), max(b[3] for b in boxes.values()))
        found = []
        pts = pyogrio.read_dataframe(pbf, layer="points", bbox=box, where=pts_where, columns=["osm_id", "other_tags"])
        for oid, other, geom in zip(pts["osm_id"], pts["other_tags"], pts.geometry):
            if geom is not None and oid is not None:
                found.append({"type": "node", "id": int(oid), "lat": geom.y, "lon": geom.x, "tags": tags_of(other)})
        polys = pyogrio.read_dataframe(pbf, layer="multipolygons", bbox=box, where=poly_where,
                                       columns=["osm_id", "osm_way_id", "shop", "amenity", "leisure", "other_tags"])
        for oid, wid, shop, amen, leis, other, geom in zip(polys["osm_id"], polys["osm_way_id"], polys["shop"], polys["amenity"], polys["leisure"],
                                                           polys["other_tags"], polys.geometry):
            if geom is None or geom.is_empty:
                continue
            tags = tags_of(other)
            tags.update({k: v for k, v in (("shop", shop), ("amenity", amen), ("leisure", leis)) if isinstance(v, str)})
            ctr = geom.representative_point()
            kind, ident = ("way", wid) if isinstance(wid, str) and wid else ("relation", oid)
            if ident is None:
                continue
            found.append({"type": kind, "id": int(ident), "center": {"lat": ctr.y, "lon": ctr.x}, "tags": tags})
        for c, (x0, y0, x1, y1) in boxes.items():
            mine = [e for e in found if x0 <= e.get("lon", (e.get("center") or {}).get("lon")) <= x1
                    and y0 <= e.get("lat", (e.get("center") or {}).get("lat")) <= y1]
            d = {"osm3s": {"timestamp_osm_base": f"{day}T00:00:00Z"}, "source": "Geofabrik", "elements": mine}
            cache = RAW_X / "osm" / f"{c}.json"
            cache.parent.mkdir(parents=True, exist_ok=True)
            cache.write_text(json.dumps(d))
            out[c] = d
            log(f"    OSM {c}: {len(mine):,} elements from Geofabrik's extract of {day}")
    return out


def overpass(county: str, bounds: tuple[float, float, float, float], tries: int = 4) -> dict:
    """Everyday services and parks in a county's bounding box, from the Overpass API (cached per county). Polite: one
    query at a time, a pause after each, and patience when the public instances are at capacity."""
    cache = RAW_X / "osm" / f"{county}.json"
    if cache.exists():
        return json.loads(cache.read_text())
    x0, y0, x1, y1 = bounds
    bb = f"{y0},{x0},{y1},{x1}"
    q = f"""[out:json][timeout:300];
(
  nwr["shop"~"^(supermarket|grocery)$"]({bb});
  nwr["amenity"="pharmacy"]({bb});
  nwr["healthcare"="pharmacy"]({bb});
  nwr["amenity"~"^(clinic|doctors|hospital)$"]({bb});
  nwr["healthcare"~"^(clinic|doctor|hospital)$"]({bb});
  nwr["leisure"="park"]({bb});
);
out center tags;"""
    for attempt in range(tries):
        url = OVERPASS[attempt % len(OVERPASS)]
        try:
            r = requests.post(url, data={"data": q}, headers={"User-Agent": "place-data-pipeline/1.0"}, timeout=400)
            if r.status_code in (429, 502, 503, 504):
                raise RuntimeError(f"HTTP {r.status_code} from {url.split('/')[2]}")
            r.raise_for_status()
            d = r.json()  # an instance in trouble can answer 200 with an HTML page: never cache that
            if "elements" not in d or ("remark" in d and "error" in str(d["remark"]).lower()):
                raise RuntimeError(f"incomplete answer from {url.split('/')[2]}: {str(d.get('remark', ''))[:80]}")
            cache.parent.mkdir(parents=True, exist_ok=True)
            cache.write_text(r.text)
            time.sleep(10)
            return d
        except Exception as e:  # noqa: BLE001 - Overpass asks clients to wait when busy; try the next public instance
            if attempt == tries - 1:
                raise
            log(f"    Overpass busy for {county} ({str(e)[:70]}); waiting")
            time.sleep(min(30 * (attempt + 1), 180))
    return {}


def _osm_kind(t: dict[str, str]) -> str | None:
    """Each element once: grocery, then pharmacy, then health, then parks."""
    if t.get("shop") in ("supermarket", "grocery"):
        return "grocery"
    if t.get("amenity") == "pharmacy" or t.get("healthcare") == "pharmacy":
        return "pharmacy"
    if t.get("amenity") in ("clinic", "doctors", "hospital") or t.get("healthcare") in ("clinic", "doctor", "hospital"):
        return "health"
    if t.get("leisure") == "park":
        return "parks"
    return None


# ------------------------------------------------------------------ Eviction Lab (files placed by hand)
def evictions(s: Store, places: Places) -> None:
    """Yearly eviction filings by tract or ZIP from the Eviction Tracking System's CSV, when someone has placed it in
    pipeline/raw/release/extra/eviction/ (evictionlab.org answers scripts with HTTP 403 from CloudFront). The latest
    full calendar year in the file, as published (no apportioning between tracts and ZIPs)."""
    folder = RAW_X / "eviction"
    files = sorted(folder.glob("*.csv")) if folder.exists() else []
    if not files:
        s.unloaded.add("eviction_filings")
        say(s, "Eviction Lab Eviction Tracking System: not loaded (evictionlab.org answers scripted downloads with HTTP 403 "
               f"from CloudFront); place its CSV in {shown(folder)}/ to load it")
        return
    df = pd.concat([pd.read_csv(p, dtype=str) for p in files], ignore_index=True)
    cols = {c.lower(): c for c in df.columns}
    geo = cols.get("geoid") or cols.get("id")
    kind = cols.get("type")
    month = cols.get("month") or cols.get("week_date") or cols.get("week")
    fil = next(c for lc, c in cols.items() if lc.startswith("filings") and "avg" not in lc and "baseline" not in lc)
    city = cols.get("city") or cols.get("site")
    df["n"] = pd.to_numeric(df[fil], errors="coerce")
    when = pd.to_datetime(df[month], errors="coerce", format="mixed")
    df["year"] = when.dt.year
    full = df.groupby("year")[month].nunique()
    years = [y for y, k in full.items() if k >= (12 if "month" in month.lower() else 52)]
    if not years:
        raise ValueError("no full year in the Eviction Lab file")
    y = int(max(years))
    d = df[df["year"] == y]
    t = d[kind].fillna("").str.lower() if kind else pd.Series([""] * len(d), index=d.index)
    d = d.assign(level=np.where(t.str.contains("zip"), "zip", np.where(t.str.contains("tract"), "tract", "")))
    g = d[d["level"] != ""].groupby(["level", geo])["n"].sum()
    for (lv, gid), n in g.items():
        gid = str(gid).split(".")[0]
        tok = f"zip/{gid.zfill(5)}" if lv == "zip" else f"tract/{gid.zfill(11)}"
        s.put(tok, "eviction_filings", int(n))
    s.prov["eviction_filings"] = {"source": "eviction_lab", "vintage": str(y)}
    s.vintages["eviction_lab"] = str(y)
    sites = sorted(d[city].dropna().unique()) if city else []
    say(s, f"Eviction Lab ETS {y}: {len(g):,} tracts and ZIPs" + (f" in {', '.join(sites)}" if sites else ""))
