"""Fetch the open sources of the Center City 3D model into data/<site>/model-raw/.

    SITE=center-city .venv/bin/python model3d/fetch.py [--only city,osm,lidar] [--force]

Everything is clipped to the site box plus a margin and kept as GeoJSON (lon/lat) or LAZ.
Nothing here needs a key. Each file's source, URL and licence is written to model-raw/sources.json,
and model.json's credits are built from it.

- lidar: USGS 3DEP PA_17County_D24 (flown 2024), the four 1 km LAZ tiles over the box (about 1.2 GB),
  found through the TNM products API. Public domain.
- city:  City of Philadelphia open data (ArcGIS feature services behind OpenDataPhilly): L&I building
  footprints, OPA properties, DOR parcels, the Streets Department's curb (cartway) polygons and the PPR tree
  inventory. City of Philadelphia open data terms (public use, "as is").
- osm:   OpenStreetMap through the Overpass API: building / building:part (heights, levels, roof shapes),
  underground railways, platforms, stations, entrances and concourse corridors. ODbL 1.0.
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))
from download import download  # noqa: E402

RAW = config.DATA / "model-raw"
UA = {"User-Agent": "pixel-axon-model3d/1.0 (open-data 3D model build)"}
MARGIN_M = 60.0  # fetch a little beyond the box so lines and footprints clip cleanly

ARCGIS = "https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services"
CITY_LAYERS = {
    # file stem: (service, fields, licence note, description)
    "city_buildings": ("LI_BUILDING_FOOTPRINTS", "*", "Building footprints (L&I / CityGeo), with lidar-derived heights"),
    "city_opa": (
        "OPA_PROPERTIES_PUBLIC",
        # no owner or mailing fields: only what the model shows
        "parcel_number,location,unit,year_built,year_built_estimate,number_stories,category_code_description,"
        "building_code_description,building_code_description_new,market_value,total_livable_area,zoning",
        "Office of Property Assessment properties (year built, stories, category, market value)",
    ),
    "city_parcels": ("DOR_Parcel", "objectid,parcel,status,mapreg,house,stnam,stdes,addr_std,condoflag",
                     "Department of Records parcels"),
    "city_pwd_parcels": ("PWD_PARCELS", "objectid,parcelid,address,bldg_desc,gross_area",
                         "Water Department parcels (used to place OPA points on their lots)"),
    "city_curbs": ("Curbs", "*", "Streets Department curbs: polygons of drivable pavement (cartways)"),
    "city_trees": ("ppr_tree_inventory_2026", "*", "Parks & Recreation tree inventory, 2026 snapshot"),
    "city_septa_stations": ("SEPTA_Rail_Station", "*", "SEPTA rail stations (City copy of SEPTA open data)"),
}

OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]


def box(margin: float = MARGIN_M) -> tuple[float, float, float, float]:
    site = json.loads((config.GRID / "site.json").read_text())
    x0, y0, x1, y1 = site["bounds_xy"]
    return x0 - margin, y0 - margin, x1 + margin, y1 + margin


def box_lonlat(margin: float = MARGIN_M) -> tuple[float, float, float, float]:
    from pyproj import Transformer

    x0, y0, x1, y1 = box(margin)
    t = Transformer.from_crs(config.CRS, 4326, always_xy=True)
    xs, ys = t.transform([x0, x1, x0, x1], [y0, y0, y1, y1])
    return min(xs), min(ys), max(xs), max(ys)


def get_json(url: str, params: dict, tries: int = 5) -> dict:
    for i in range(tries):
        try:
            r = requests.get(url, params=params, headers=UA, timeout=180)
            r.raise_for_status()
            return r.json()
        except Exception as e:  # noqa: BLE001
            print(f"  retry {url}: {e}", file=sys.stderr)
            time.sleep(3 + 5 * i)
    raise RuntimeError(url)


def fetch_city(force: bool) -> dict:
    x0, y0, x1, y1 = box()
    out = {}
    for stem, (service, fields, what) in CITY_LAYERS.items():
        path = RAW / f"{stem}.geojson"
        url = f"{ARCGIS}/{service}/FeatureServer/0/query"
        out[stem] = {"url": f"{ARCGIS}/{service}/FeatureServer/0", "what": what,
                     "licence": "City of Philadelphia open data (OpenDataPhilly; public use, provided as is)",
                     "credit": "City of Philadelphia"}
        if path.exists() and not force:
            continue
        feats, offset = [], 0
        while True:
            d = get_json(url, {
                "where": "1=1", "geometry": f"{x0},{y0},{x1},{y1}", "geometryType": "esriGeometryEnvelope",
                "inSR": config.CRS.split(":")[1], "spatialRel": "esriSpatialRelIntersects", "outFields": fields,
                "outSR": 4326, "f": "geojson", "resultOffset": offset, "resultRecordCount": 2000,
                "orderByFields": "objectid",
            })
            batch = d.get("features", [])
            feats += batch
            if not batch or not (d.get("exceededTransferLimit") or d.get("properties", {}).get("exceededTransferLimit")):
                break
            offset += len(batch)
        path.write_text(json.dumps({"type": "FeatureCollection", "features": feats}))
        print(f"{stem}: {len(feats)} features from {service}")
    return out


OSM_QUERY = """
[out:json][timeout:180];
(
  way["building"]({s},{w},{n},{e});
  relation["building"]({s},{w},{n},{e});
  way["building:part"]({s},{w},{n},{e});
  relation["building:part"]({s},{w},{n},{e});
  way["railway"]({s},{w},{n},{e});
  way["public_transport"="platform"]({s},{w},{n},{e});
  relation["public_transport"="platform"]({s},{w},{n},{e});
  node["railway"~"station|subway_entrance|stop|halt|tram_stop"]({s},{w},{n},{e});
  node["public_transport"~"station|stop_position|platform"]({s},{w},{n},{e});
  way["public_transport"="station"]({s},{w},{n},{e});
  way["highway"]["layer"~"^-"]({s},{w},{n},{e});
  way["highway"]["level"~"^-"]({s},{w},{n},{e});
  way["highway"="corridor"]({s},{w},{n},{e});
  way["indoor"]({s},{w},{n},{e});
  way["tunnel"]({s},{w},{n},{e});
  relation["route"~"subway|light_rail|train|tram"]({s},{w},{n},{e});
);
out body geom;
"""


def fetch_osm(force: bool) -> dict:
    path = RAW / "osm.json"
    info = {"url": "https://overpass-api.de/api/interpreter", "what": "OpenStreetMap: buildings and building parts "
            "(height, levels, roof shape), underground railways, platforms, stations, entrances, concourses",
            "licence": "ODbL 1.0", "credit": "© OpenStreetMap contributors (ODbL)"}
    if path.exists() and not force:
        return {"osm": info}
    w, s, e, n = box_lonlat()
    q = OSM_QUERY.format(s=s, w=w, n=n, e=e)
    for i in range(6):
        url = OVERPASS[i % len(OVERPASS)]
        try:
            r = requests.post(url, data={"data": q}, headers=UA, timeout=240)
            r.raise_for_status()
            d = r.json()
            break
        except Exception as ex:  # noqa: BLE001
            print(f"  overpass retry ({url}): {ex}", file=sys.stderr)
            time.sleep(10 + 10 * i)
    else:
        raise RuntimeError("Overpass failed")
    d["fetched"] = time.strftime("%Y-%m-%d")
    path.write_text(json.dumps(d))
    print(f"osm: {len(d['elements'])} elements, base {d.get('osm3s', {}).get('timestamp_osm_base')}")
    return {"osm": info}


TNM = "https://tnmaccess.nationalmap.gov/api/v1/products"
LIDAR_PROJECT = "PA_17County_D24"


def fetch_lidar(force: bool) -> dict:
    w, s, e, n = box_lonlat(0)
    d = get_json(TNM, {"datasets": "Lidar Point Cloud (LPC)", "bbox": f"{w},{s},{e},{n}", "max": 50,
                       "outputFormat": "JSON"})
    urls = sorted(it["downloadURL"] for it in d["items"] if LIDAR_PROJECT in it["downloadURL"])
    if not urls:
        raise SystemExit(f"no {LIDAR_PROJECT} tiles over the box in TNM")
    (RAW / "lidar2024").mkdir(parents=True, exist_ok=True)
    for u in urls:
        p = RAW / "lidar2024" / u.rsplit("/", 1)[1]
        if p.exists() and not force:
            continue
        download(u, p, parts=10)
        print(f"lidar: {p.name} {p.stat().st_size / 1e6:.0f} MB")
    return {"lidar2024": {"url": urls[0].rsplit("/", 1)[0], "tiles": [u.rsplit("/", 1)[1] for u in urls],
                          "what": "USGS 3DEP lidar PA_17County_D24 (flown 2024), classified LAZ",
                          "licence": "Public domain (USGS)", "credit": "USGS 3D Elevation Program"}}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="lidar,city,osm")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    RAW.mkdir(parents=True, exist_ok=True)
    src_path = RAW / "sources.json"
    sources = json.loads(src_path.read_text()) if src_path.exists() else {}
    only = a.only.split(",")
    if "city" in only:
        sources.update(fetch_city(a.force))
    if "osm" in only:
        sources.update(fetch_osm(a.force))
    if "lidar" in only:
        sources.update(fetch_lidar(a.force))
    sources["_fetched"] = time.strftime("%Y-%m-%d")
    src_path.write_text(json.dumps(sources, indent=1))


if __name__ == "__main__":
    main()
