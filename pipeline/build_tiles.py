"""Map shapes for the boundary layers: states, metro areas, counties, cities and towns, ZIPs and tracts as PMTiles, beside a release.

    python pipeline/build_tiles.py                          # every level and state, into the newest data/out/<release>/tiles/
    python pipeline/build_tiles.py --states pa,nj           # some states (states and counties are always national)
    python pipeline/build_tiles.py --levels state,town      # some levels

Writes:
    tiles/state.pmtiles           every state (zoom 0-8), layer "state"
    tiles/metro.pmtiles           every metro area, OMB July 2023 (zoom 2-10), layer "metro"
    tiles/county.pmtiles          every county (zoom 2-10), layer "county"
    tiles/town/<st>.pmtiles       a state's cities and towns (zoom 5-13), layer "town"
    tiles/zip/<st>.pmtiles        a state's ZIPs, filed under their main county's state (zoom 5-12), layer "zip"
    tiles/tract/<st>.pmtiles      a state's tracts (zoom 6-13), layer "tract"
    tiles/index.json              each state's bounding box and which files it has, so the map loads only what is in view

Each shape carries its place token, `t` (pa, metro/pittsburgh, county/42101, pa/philadelphia, zip/19104,
tract/42101000500), and for states, metros, counties and towns its name, `n` (ZIP and tract names are read off the token). The values are not in the
tiles: clicking a shape opens its datasheet from /api/data, so the numbers always come with their source and vintage
and the tiles don't change when the numbers do.

Towns are the release's: every incorporated place, the townships and towns of the states where those govern (PA, NJ,
New England, NY, MI, MN, WI), and census-designated places elsewhere. In those township states, census-designated
places are left off the map because they lie inside townships; they still have datasheets. Files stay under 50 MB,
the Supabase Storage limit on the free plan. Needs tippecanoe (brew install tippecanoe).
"""
from __future__ import annotations

import argparse
import gzip
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import geopandas as gpd  # noqa: E402
import pandas as pd  # noqa: E402

from realinsights.release.common import OUT, STATES, STRONG_MCD, log, set_acs_year  # noqa: E402
from realinsights.release.geo import ZCTA_COUNTY, RAW, Geo, download, metros, shapes  # noqa: E402

ABBR = {f: a for f, (a, _, _) in STATES.items()}
LEVELS = ("state", "metro", "county", "town", "zip", "tract")


def tippecanoe(src: Path, dest: Path, layer: str, minz: int, maxz: int) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "tippecanoe", "-o", str(dest), "--force", "-q", "-l", layer, f"-Z{minz}", f"-z{maxz}",
        "--detect-shared-borders", "--coalesce-densest-as-needed", "--extend-zooms-if-still-dropping",
        "--no-tile-size-limit" if maxz >= 12 else "--drop-densest-as-needed", "-y", "t", "-y", "n", str(src),
    ]
    subprocess.run(cmd, check=True)


def write(g: gpd.GeoDataFrame, path: Path) -> Path:
    cols = ["t", "n"] if "n" in g.columns else ["t"]
    g = g[[*cols, "geometry"]].to_crs("EPSG:4326")
    path.write_text(g.to_json(drop_id=True))
    return path


def town_shapes(fips: list[str]) -> gpd.GeoDataFrame:
    """The release's towns as shapes: places, plus county subdivisions in the township states, with their tokens."""
    geo = Geo(set(fips))
    towns = geo.towns(geo.counties())
    p = shapes("place")
    p = p[p["STATEFP"].isin(fips)].copy()
    mine = towns["acs"] == "place"
    tok = dict(zip(towns.loc[mine, "GEOID"], towns.loc[mine, "token"]))
    name = dict(zip(towns.loc[mine, "GEOID"], towns.loc[mine, "name"]))
    inc = set(towns.loc[mine & towns["incorporated"], "GEOID"])
    # In township states a CDP lies inside a township: keep the township's shape, not both.
    p = p[~p["STATEFP"].isin(STRONG_MCD) | p["GEOID"].isin(inc)]
    p["t"], p["n"] = p["GEOID"].map(tok), p["GEOID"].map(name)
    frames = []
    mcd = [f for f in fips if f in STRONG_MCD]
    if mcd:
        c = shapes("cousub")
        c = c[c["STATEFP"].isin(mcd)].copy()
        mine = towns["acs"] == "county subdivision"
        c["t"] = c["GEOID"].map(dict(zip(towns.loc[mine, "GEOID"], towns.loc[mine, "token"])))
        c["n"] = c["GEOID"].map(dict(zip(towns.loc[mine, "GEOID"], towns.loc[mine, "name"])))
        frames.append(c)
    # Townships first, places after: where a village lies inside a town (NY, MI, VT), the village is drawn on top.
    frames.append(p)
    g = pd.concat([f[f["t"].notna()][["STATEFP", "t", "n", "geometry"]] for f in frames], ignore_index=True)
    return gpd.GeoDataFrame(g, geometry="geometry", crs=frames[0].crs)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--states", help="comma-separated state abbreviations (default: all)")
    ap.add_argument("--levels", help=f"comma-separated levels (default: {','.join(LEVELS)})")
    ap.add_argument("--release", help="release folder under data/out (default: the newest)")
    a = ap.parse_args()
    if not shutil.which("tippecanoe"):
        sys.exit("tippecanoe is not installed (brew install tippecanoe).")
    levels = [x.strip() for x in a.levels.split(",")] if a.levels else list(LEVELS)
    if bad := [x for x in levels if x not in LEVELS]:
        sys.exit(f"Unknown level(s): {', '.join(bad)}. Use {', '.join(LEVELS)}.")
    rel = a.release or sorted(p.name for p in OUT.iterdir() if p.is_dir())[-1]
    out = OUT / rel / "tiles"
    # Shapes of the same year as the release's ACS geography.
    try:
        v = json.load(gzip.open(OUT / rel / "release.json.gz"))["vintages"]["acs5"]
        set_acs_year(int(v[-4:]))
    except (OSError, KeyError, ValueError):
        pass
    only = {s.strip().lower() for s in a.states.split(",")} if a.states else None
    fips = [f for f, ab in ABBR.items() if only is None or ab in only]
    tmp = Path(tempfile.mkdtemp(prefix="tiles-"))
    index_path = out / "index.json"
    index: dict = json.loads(index_path.read_text()) if index_path.exists() else {"states": {}}
    index.setdefault("levels", {})

    if "state" in levels:
        log("states")
        s = shapes("state")
        s = s[s["STATEFP"].isin(ABBR)].copy()
        s["t"], s["n"] = s["STATEFP"].map(ABBR), s["NAME"]
        tippecanoe(write(s, tmp / "state.geojson"), out / "state.pmtiles", "state", 0, 8)
        index["levels"]["state"] = True

    if "metro" in levels:
        log("metro areas")
        m = metros()
        cb = shapes("cbsa")
        cb = cb[cb["GEOID"].isin(m.by_cbsa)].copy()  # metropolitan areas only (LSAD M1), as the release lists them
        cb["t"] = cb["GEOID"].map(m.by_cbsa)
        cb["n"] = cb["GEOID"].map(dict(zip(m.rows["cbsa"], m.rows["name"])))
        tippecanoe(write(cb, tmp / "metro.geojson"), out / "metro.pmtiles", "metro", 2, 10)
        index["levels"]["metro"] = True
        log(f"  {len(cb):,} of {len(m):,} metros drawn")

    c = shapes("county")
    for f, g in c.to_crs("EPSG:4326").groupby("STATEFP"):
        if f in ABBR:
            index["states"].setdefault(ABBR[f], {})["bbox"] = [round(x, 4) for x in g.total_bounds]
    if "county" in levels:
        log("counties")
        c["t"], c["n"] = "county/" + c["GEOID"], c["NAMELSAD"]
        tippecanoe(write(c, tmp / "county.geojson"), out / "county.pmtiles", "county", 2, 10)
        index["levels"]["county"] = True

    if "town" in levels:
        log("cities and towns")
        t = town_shapes(fips)
        for f in fips:
            ts = t[t["STATEFP"] == f]
            if len(ts):
                tippecanoe(write(ts, tmp / f"town-{ABBR[f]}.geojson"), out / "town" / f"{ABBR[f]}.pmtiles", "town", 5, 13)
            index["states"].setdefault(ABBR[f], {})["town"] = bool(len(ts))
        log(f"  {len(t):,} shapes")

    if "zip" in levels:
        log("ZIP shapes")
        z = shapes("zcta520", year=2020)
        rel_ = pd.read_csv(download(ZCTA_COUNTY, RAW / "rel" / "zcta_county.txt"), sep="|", dtype=str)
        rel_ = rel_[rel_["GEOID_ZCTA5_20"].notna()].copy()
        rel_["AREALAND_PART"] = pd.to_numeric(rel_["AREALAND_PART"], errors="coerce")
        main_ = rel_.sort_values("AREALAND_PART", ascending=False).drop_duplicates("GEOID_ZCTA5_20")
        st_of = dict(zip(main_["GEOID_ZCTA5_20"], main_["GEOID_COUNTY_20"].str[:2]))
        z["st"] = z["ZCTA5CE20"].map(st_of)
        z["t"] = "zip/" + z["ZCTA5CE20"]
        for f in fips:
            zs = z[z["st"] == f]
            if len(zs):
                tippecanoe(write(zs, tmp / f"zip-{ABBR[f]}.geojson"), out / "zip" / f"{ABBR[f]}.pmtiles", "zip", 5, 12)
            index["states"].setdefault(ABBR[f], {})["zip"] = bool(len(zs))

    if "tract" in levels:
        for f in fips:
            ab = ABBR[f]
            log(f"{ab}: tracts")
            t = shapes("tract", area=f)
            t = t[~t["GEOID"].str[5:].str.startswith("99")]  # water
            t["t"] = "tract/" + t["GEOID"]
            tippecanoe(write(t, tmp / f"tract-{ab}.geojson"), out / "tract" / f"{ab}.pmtiles", "tract", 6, 13)
            index["states"].setdefault(ab, {})["tract"] = True

    # Older indexes knew only zip and tract files; anything on disk counts.
    if (out / "county.pmtiles").exists():
        index["levels"]["county"] = True
    if (out / "state.pmtiles").exists():
        index["levels"]["state"] = True
    if (out / "metro.pmtiles").exists():
        index["levels"]["metro"] = True
    index_path.write_text(json.dumps(index, separators=(",", ":")))
    shutil.rmtree(tmp, ignore_errors=True)
    big = [(p, p.stat().st_size) for p in out.rglob("*.pmtiles") if p.stat().st_size > 50e6]
    for p, n in big:
        log(f"warning: {p.relative_to(out)} is {n / 1e6:.0f} MB, over the 50 MB Storage limit")
    log(f"done: {sum(p.stat().st_size for p in out.rglob('*.pmtiles')) / 1e6:.1f} MB in {out}")


if __name__ == "__main__":
    main()
