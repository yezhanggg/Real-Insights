"""Shared pieces for the place data added in December 2026 (hud.py, risk.py, access.py, metros.py):

- `arcgis()` pages through a public ArcGIS feature layer (HUD's and FEMA's open data) and caches the rows
- `Store` holds values by place token with their missing reasons, notes and provenance
- `Places` says which county, town, ZIP, state, region, nation (and metro) each tract rolls up to
- `rollup()` adds per-tract parts up to those places

extras.py runs the modules and writes their values into the release files.
"""
from __future__ import annotations

import functools
import json
import time
from collections import defaultdict
from pathlib import Path
from typing import Any, Callable, Iterable

import geopandas as gpd
import pandas as pd
import requests

from . import acs as ACS
from . import common
from .common import RAW, STATES, log

RAW_X = RAW / "extra"  # raw downloads of these sources (git-ignored, under pipeline/raw/)


# ------------------------------------------------------------------ ArcGIS feature layers
def arcgis(layer: str, cache: Path, *, fields: str = "*", where: str = "1=1", page: int = 2000, refresh: bool = False) -> list[dict[str, Any]]:
    """Every row (attributes only) of a public ArcGIS feature layer, paged by object id; cached as JSON."""
    if cache.exists() and not refresh:
        return json.loads(cache.read_text())
    ids = _get(f"{layer}/query", {"where": where, "returnIdsOnly": "true", "f": "json"})
    oids = sorted(ids.get("objectIds") or [])
    oid_field = ids.get("objectIdFieldName", "OBJECTID")
    rows: list[dict[str, Any]] = []
    for i in range(0, len(oids), page):
        chunk = oids[i : i + page]
        d = _get(f"{layer}/query", {"where": f"{oid_field} >= {chunk[0]} AND {oid_field} <= {chunk[-1]} AND ({where})",
                                     "outFields": fields, "returnGeometry": "false", "f": "json", "resultRecordCount": str(page)})
        rows += [f["attributes"] for f in d.get("features", [])]
    cache.parent.mkdir(parents=True, exist_ok=True)
    cache.write_text(json.dumps(rows))
    log(f"    {len(rows):,} rows from {layer.split('/services/')[-1]}")
    return rows


def _get(url: str, params: dict[str, str], tries: int = 5) -> dict[str, Any]:
    for attempt in range(tries):
        try:
            r = requests.post(url, data=params, timeout=300)
            r.raise_for_status()
            d = r.json()
            if "error" in d:
                raise RuntimeError(str(d["error"])[:300])
            return d
        except Exception as e:  # noqa: BLE001 - services hiccup: back off and retry
            if attempt == tries - 1:
                raise
            log(f"    retry {attempt + 1} for {url.split('/services/')[-1]}: {str(e)[:120]}")
            time.sleep(3 + 5 * attempt)
    return {}


# ------------------------------------------------------------------ values with provenance
class Store:
    """Values for the release by place token. `prov` is each field's source and vintage; `rowprov` overrides it for a
    place (a metro's own GTFS service day); `partial` fields exist only where loaded (every other row leaves them out,
    so they read as not loaded); `unloaded` fields are not in this release at all."""

    def __init__(self) -> None:
        self.v: dict[str, dict[str, Any]] = defaultdict(dict)
        self.m: dict[str, dict[str, str]] = defaultdict(dict)
        self.x: dict[str, dict[str, str]] = defaultdict(dict)
        self.rowprov: dict[str, dict[str, dict[str, str]]] = defaultdict(dict)
        self.prov: dict[str, dict[str, str]] = {}
        self.partial: set[str] = set()
        self.unloaded: set[str] = set()
        self.vintages: dict[str, str] = {}  # source id -> vintage, for the release file
        self.report: list[str] = []  # one line per source, for the build log and the hand-off

    def put(self, tok: str, f: str, val: Any, note: str | None = None, prov: dict[str, str] | None = None) -> None:
        if val is None:
            self.miss(tok, f, "no_figure", note)
            return
        self.v[tok][f] = val
        self.m[tok].pop(f, None)
        if note:
            self.x[tok][f] = note
        if prov:
            self.rowprov[tok][f] = prov

    def miss(self, tok: str, f: str, reason: str, note: str | None = None) -> None:
        self.v[tok][f] = None
        self.m[tok][f] = reason
        if note:
            self.x[tok][f] = note

    def has(self, tok: str, f: str) -> bool:
        return f in self.v.get(tok, {})

    def fields(self) -> set[str]:
        out = set(self.prov) | self.unloaded
        return out

    def merge(self, other: "Store") -> None:
        for d, o in ((self.v, other.v), (self.m, other.m), (self.x, other.x), (self.rowprov, other.rowprov)):
            for k, vals in o.items():
                d[k].update(vals)
        self.prov.update(other.prov)
        self.partial |= other.partial
        self.unloaded |= other.unloaded
        self.vintages.update(other.vintages)
        self.report += other.report


def shown(path: Path) -> str:
    """A path as the build log shows it: relative to the repository when it is inside it."""
    from ..paths import ROOT  # noqa: PLC0415

    try:
        return str(path.relative_to(ROOT))
    except ValueError:
        return str(path)


def scrub(text: str) -> str:
    """An error message fit for the build log: API keys in URLs are blanked (a failed request's message carries its URL)."""
    import re  # noqa: PLC0415

    return re.sub(r"(key|token|api_key)=[^&\s'\"]+", r"\1=…", str(text), flags=re.I)


def say(store: Store, line: str) -> None:
    line = scrub(line)
    store.report.append(line)
    log(f"  {line}")


# ------------------------------------------------------------------ where each tract rolls up
class Places:
    """The parents of each tract: its county (GEOID), state, region and the nation for every tract in the source's
    file; its town (the release's own rule: the town its interior point sits in) and ZIP (the ZIP holding most of its
    land, 2020 ZCTA-tract file) for the states in this build; its metro once the metro level supplies counties."""

    def __init__(self, towns: pd.DataFrame, zips: pd.DataFrame, tracts: pd.DataFrame, only: set[str] | None):
        self.only = only
        self.tract_town = {g: t for g, t in zip(tracts["GEOID"], tracts["town"]) if isinstance(t, str)}
        self.tract_zip: dict[str, str] = {}
        from .geo import _zcta_rel  # noqa: PLC0415 - the same file geo.within() reads

        rel = _zcta_rel("tract")
        rel = rel[rel["AREALAND_PART"] > 0].sort_values("AREALAND_PART", ascending=False).drop_duplicates("GEOID_TRACT_20")
        have_zip = set(zips["GEOID"])
        have = set(tracts["GEOID"])
        for z, t in zip(rel["GEOID_ZCTA5_20"], rel["GEOID_TRACT_20"]):
            if t in have and z in have_zip:
                self.tract_zip[t] = f"zip/{z}"
        self.tracts = tracts
        self.towns = towns
        self.zips = zips
        self.metro_of_county: dict[str, str] = {}  # "county/42003" -> "metro/<slug>", set by extras.py when available

    def parents(self, geoid: str, levels: Iterable[str]) -> list[str]:
        st = geoid[:2]
        if st not in STATES:
            return []
        out = []
        for lv in levels:
            if lv == "county":
                out.append(f"county/{geoid[:5]}")
            elif lv == "state":
                out.append(STATES[st][0])
            elif lv == "region" and STATES[st][2]:
                out.append(f"region/{STATES[st][2]}")
            elif lv == "us" and st != "72":
                out.append("us")
            elif lv == "town" and geoid in self.tract_town:
                out.append(self.tract_town[geoid])
            elif lv == "zip" and geoid in self.tract_zip:
                out.append(self.tract_zip[geoid])
            elif lv == "metro":
                m = self.metro_of_county.get(f"county/{geoid[:5]}")
                if m:
                    out.append(m)
        return out


def rollup(parts: dict[str, dict[str, float]], places: Places, levels: Iterable[str]) -> dict[str, dict[str, float]]:
    """Adds each tract's parts (GEOID -> {name: number}) up to the places it belongs to; also counts tracts ("_n")."""
    out: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    levels = list(levels)
    for g, p in parts.items():
        for tok in places.parents(g, levels):
            o = out[tok]
            o["_n"] += 1
            for k, val in p.items():
                if val is not None and val == val:
                    o[k] += val
    return out


def weighted(parts: dict[str, dict[str, float]], places: Places, levels: Iterable[str], value: str, weight: str,
             finish: Callable[[float], float] = lambda x: x) -> dict[str, float]:
    """A weighted mean rolled up from tracts: sum(weight × value) ÷ sum(weight) over member tracts with a value."""
    prep = {g: {"wx": p[weight] * p[value], "w": p[weight]} for g, p in parts.items() if p.get(value) is not None and p.get(weight)}
    tot = rollup(prep, places, levels)
    return {t: finish(o["wx"] / o["w"]) for t, o in tot.items() if o.get("w")}


def tract_token(geoid: str) -> str:
    return f"tract/{geoid}"


def num(v: Any) -> float | None:
    try:
        x = float(v)
    except (TypeError, ValueError):
        return None
    return x if x == x else None


# ------------------------------------------------------------------ national tract lists, ACS and shapes
def tract_acs(variables: list[str]) -> dict[str, dict[str, float | None]]:
    """ACS 5-year tract estimates for every state (cached by acs.py), GEOID -> {variable: value}."""
    out: dict[str, dict[str, float | None]] = {}
    for st in STATES:
        got = ACS.fetch("tract", variables, common.ACS_YEAR, st, moe=False)
        for g, vals in got.items():
            out[g] = {v: vals.get(f"{v}E") for v in variables}
    return out


def all_tracts() -> list[str]:
    from .geo import gazetteer  # noqa: PLC0415

    t = gazetteer("tracts")
    return [g for g in t["GEOID"] if g[:2] in STATES]


@functools.lru_cache(maxsize=1)
def tract_shapes_all() -> gpd.GeoDataFrame:
    """Every state's 2024 cartographic tract shapes (cached by geo.py), in WGS84."""
    from .geo import tract_shapes  # noqa: PLC0415

    return pd.concat([tract_shapes(st)[["GEOID", "geometry"]].to_crs("EPSG:4326") for st in STATES], ignore_index=True)


def town_and_zip_tokens(places: Places) -> list[str]:
    return list(places.towns["token"]) + list(places.zips["token"])


def points_in(pts: gpd.GeoDataFrame, towns: pd.DataFrame, value: str | None) -> dict[str, tuple[int, int]]:
    """Points (with an optional number to add up) in each town's and ZIP's shape: token -> (count, total)."""
    from .geo import shapes  # noqa: PLC0415

    out: dict[str, list[float]] = defaultdict(lambda: [0, 0])
    layers = [
        ("place", shapes("place"), dict(zip(towns.loc[towns["acs"] == "place", "GEOID"], towns.loc[towns["acs"] == "place", "token"]))),
        ("cousub", shapes("cousub"), dict(zip(towns.loc[towns["acs"] != "place", "GEOID"], towns.loc[towns["acs"] != "place", "token"]))),
        ("zcta", shapes("zcta520", year=2020), None),
    ]
    for kind, shp, tok in layers:
        key = "ZCTA5CE20" if kind == "zcta" else "GEOID"
        j = gpd.sjoin(pts, shp[[key, "geometry"]].to_crs("EPSG:4326"), how="inner", predicate="within")
        for k, x in zip(j[key], j[value] if value else [0] * len(j)):
            t = f"zip/{k}" if tok is None else tok.get(k)
            if t:
                out[t][0] += 1
                out[t][1] += x if (x is not None and x == x) else 0
    return {t: (int(a), int(b)) for t, (a, b) in out.items()}
