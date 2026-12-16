"""Shared bits of the round-3 enrichment fetchers (licences, certificates, city, pwd, overture, census, structures).

Each fetcher reads <work>/enrich/_index.geojson (model3d/enrich_index.py) and writes <work>/enrich/<key>.json in the
shared shape model3d/enrich.py merges: {key, title, source{name,url,licence,vintage,fetched}, fields{f:{label,unit,
note}}, buildings{"<i>": {...}}, missing{"<i>": reason}, coverage{f: n}} (+ optional top-level tables).

Rules kept here: only the columns a fetcher names are requested (never owner, applicant, legal or mailing names);
OUT refuses to write a record with a personal-name field.
"""

from __future__ import annotations

import datetime as dt
import json
import sys
import time
from collections import defaultdict
from pathlib import Path

import numpy as np
import requests
import shapely
from pyproj import Transformer
from shapely.geometry import Point, shape
from shapely.strtree import STRtree

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import config  # noqa: E402

WORK = config.DATA / "model3d"
ENRICH = WORK / "enrich"
INDEX = ENRICH / "_index.geojson"
CACHE = ENRICH / "_cache"
TODAY = dt.date.today()
UA = {"User-Agent": "clm-enrich/1.0"}
CARTO = "https://phl.carto.com/api/v2/sql"
CITY_LICENCE = "City of Philadelphia open data (OpenDataPhilly; public use, provided as is)"
NAME_KEYS = {"owner", "owner1", "owner2", "opa_owner", "legalname", "legalfirstname", "legallastname", "business_name",
             "grantor", "grantee", "mailing_address", "applicant", "contractor"}

_to_m = Transformer.from_crs("EPSG:4326", "EPSG:32618", always_xy=True)  # UTM 18N, metres


def to_m(g):
    return shapely.transform(g, lambda xy: np.column_stack(_to_m.transform(xy[:, 0], xy[:, 1])))


class Index:
    """The buildings: lon/lat and metric footprints, OPA numbers, an STRtree on the metric footprints."""

    def __init__(self) -> None:
        feats = json.loads(INDEX.read_text())["features"]
        feats.sort(key=lambda f: f["properties"]["index"])
        self.props = [f["properties"] for f in feats]
        self.ll = [shape(f["geometry"]) for f in feats]
        self.geoms = [to_m(g) for g in self.ll]
        self.area = [g.area for g in self.geoms]
        self.tree = STRtree(self.geoms)
        self.n = len(feats)
        self.by_opa: dict[str, list[int]] = defaultdict(list)
        for i, p in enumerate(self.props):
            for o in p.get("opa") or []:
                self.by_opa[str(o)].append(i)
        x0, y0, x1, y1 = shapely.union_all(self.ll).bounds
        self.bounds = (x0, y0, x1, y1)

    def opas(self) -> list[str]:
        return sorted(self.by_opa)

    def point_building(self, lon, lat, buffer_m: float = 2.0) -> int | None:
        """The footprint a lon/lat point falls in (within buffer_m; the nearest if several)."""
        if lon is None or lat is None:
            return None
        p = to_m(Point(float(lon), float(lat)))
        hits = [int(i) for i in self.tree.query(p.buffer(buffer_m), predicate="intersects")]
        if not hits:
            return None
        inside = [i for i in hits if self.geoms[i].contains(p)]
        if inside:
            return max(inside, key=lambda i: self.area[i])
        return min(hits, key=lambda i: self.geoms[i].distance(p))

    def assign(self, opa, lon, lat, buffer_m: float = 2.0) -> tuple[int | None, str | None]:
        """A record's building: by OPA account (the footprint its point falls in when the parcel spans several,
        else the largest), else by its point. Returns (index, how)."""
        bs = self.by_opa.get(str(opa)) if opa else None
        if bs:
            if len(bs) == 1:
                return bs[0], "opa"
            b = self.point_building(lon, lat, buffer_m)
            return (b, "opa+point") if b in bs else (max(bs, key=lambda i: self.area[i]), "opa")
        return self.point_building(lon, lat, buffer_m), "point"


def carto(sql: str, tries: int = 6) -> list[dict]:
    """One Carto SQL query (POST, so long IN lists fit), with retries and backoff."""
    err = ""
    for attempt in range(tries):
        try:
            r = requests.post(CARTO, data={"q": sql, "format": "json"}, headers=UA, timeout=180)
            if r.status_code == 200:
                return r.json()["rows"]
            if r.status_code < 500 and r.status_code != 429:
                raise SystemExit(f"Carto {r.status_code}: {r.text[:300]}")
            err = f"HTTP {r.status_code}"
        except (requests.RequestException, ValueError) as e:
            err = str(e)
        time.sleep(2 ** attempt)
        print(f"  retry ({err})", file=sys.stderr)
    raise SystemExit(f"Carto: gave up ({err})")


def carto_box_and_opa(table: str, cols: str, idx: Index, opa_col: str = "opa_account_num", where: str = "TRUE",
                      pad: float = 0.0004, chunk: int = 700) -> list[dict]:
    """Rows whose point is in the buildings' box (+pad degrees), plus rows filed under one of their OPA numbers."""
    x0, y0, x1, y1 = idx.bounds
    env = f"ST_MakeEnvelope({x0 - pad},{y0 - pad},{x1 + pad},{y1 + pad},4326)"
    sel = f"cartodb_id, {cols}, ST_X(the_geom) AS lon, ST_Y(the_geom) AS lat"
    rows = {r["cartodb_id"]: r for r in carto(f"SELECT {sel} FROM {table} WHERE the_geom && {env} AND ({where})")}
    n_box = len(rows)
    opas = idx.opas()
    for i in range(0, len(opas), chunk):
        lst = ",".join(f"'{o}'" for o in opas[i:i + chunk])
        rows.update((r["cartodb_id"], r) for r in carto(f"SELECT {sel} FROM {table} WHERE {opa_col} IN ({lst}) AND ({where})"))
    print(f"  {table}: {n_box} rows in the box, {len(rows) - n_box} more by OPA number")
    return list(rows.values())


def arcgis(url: str, params: dict, page: int = 1000, tries: int = 6) -> list[dict]:
    """Every feature of an ArcGIS REST query (GeoJSON), paged with resultOffset."""
    out, off = [], 0
    while True:
        q = {"f": "geojson", "outSR": 4326, "resultOffset": off, "resultRecordCount": page, **params}
        for attempt in range(tries):
            try:
                r = requests.post(url, data=q, headers=UA, timeout=180)
                if r.status_code == 200 and "error" not in r.text[:200]:
                    break
                err = r.text[:200]
            except requests.RequestException as e:
                err = str(e)
            time.sleep(2 ** attempt)
            print(f"  retry ({err})", file=sys.stderr)
        else:
            raise SystemExit(f"ArcGIS: gave up on {url}")
        fs = r.json().get("features", [])
        out += fs
        if len(fs) < page:
            return out
        off += len(fs)


def envelope(idx: Index, pad: float = 0.0004) -> dict:
    x0, y0, x1, y1 = idx.bounds
    return {"geometry": f"{x0 - pad},{y0 - pad},{x1 + pad},{y1 + pad}", "geometryType": "esriGeometryEnvelope",
            "inSR": 4326, "spatialRel": "esriSpatialRelIntersects"}


def write(key: str, title: str, source: dict, fields: dict, buildings: dict, missing: dict, n: int, **extra) -> Path:
    for i, rec in buildings.items():
        bad = NAME_KEYS & set(rec)
        if bad:
            raise SystemExit(f"{key}: personal-name field(s) {sorted(bad)} in building {i}; refusing to write")
    used = [k for k in fields if any(k in b for b in buildings.values())]
    out = {
        "key": key, "title": title, "source": {"fetched": TODAY.isoformat(), **source},
        "fields": {k: fields[k] for k in used}, "buildings": buildings,
        "missing": {k: v for k, v in missing.items() if k not in buildings},
        "coverage": {k: sum(1 for b in buildings.values() if k in b) for k in used}, **extra,
    }
    p = ENRICH / f"{key}.json"
    p.write_text(json.dumps(out, indent=1, ensure_ascii=False))
    print(f"wrote {p}: {len(buildings)} of {n} buildings with a record, {len(out['missing'])} missing with a reason")
    return p


def day(s) -> str | None:
    """An ISO date (or Carto/ArcGIS timestamp in ms) -> YYYY-MM-DD."""
    if s is None or s == "":
        return None
    if isinstance(s, (int, float)):
        return dt.datetime.fromtimestamp(s / 1000, dt.timezone.utc).date().isoformat()
    return str(s)[:10]
