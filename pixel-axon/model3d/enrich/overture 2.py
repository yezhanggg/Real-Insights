"""Overture Maps per building: the places (businesses and other points of interest) inside each footprint, and the
Overture building outline that matches it (height, floors, which source drew it) as a cross-check on the model.

    SITE=center-city .venv/bin/python model3d/enrich/overture.py           # writes overture_places.json and
                                                                          # overture_buildings.json in <work>/enrich/
    ... overture.py --release 2026-11-18.0                                # a given release (default: the latest)

Reads Overture's GeoParquet from its public S3 bucket with DuckDB (no key), only the rows whose bbox is in the box;
the answers are cached in <work>/enrich/_cache/overture_<theme>_<release>.json.

Places: a place counts when it is open (operating_status) and its point is inside the footprint (1 m buffer; the
nearest footprint if several). Counted by Overture's basic category. Names are listed only for places in
NAMED_KINDS (shops, food, hotels, offices of firms, culture...), never for categories that are often one person
(doctors, dentists, lawyers, agents, therapists, ...), which are counted only. Licence per record: Overture places
are recorded with each record's own licence (CDLA Permissive 2.0, Apache 2.0, CC0...), counted in the source entry.

Buildings: the Overture building that overlaps the footprint most (at least 50 % of the smaller of the two). Its
height and floors come from its own sources (mostly OpenStreetMap in Philadelphia; Microsoft or Google ML outlines
where OSM has none). Overture buildings are ODbL. Compared with the model's lidar height (difference in metres).
"""

from __future__ import annotations

import argparse
import json
from collections import Counter, defaultdict

import requests
import shapely
from shapely import wkb
from shapely.geometry import Point

from _lib import CACHE, UA, Index, to_m, write

BUCKET = "s3://overturemaps-us-west-2/release"
STAC = "https://stac.overturemaps.org/catalog.json"
MIN_CONF = 0.5
NAMES_MAX = 12
# basic_category values whose names are listed (businesses and institutions); anything else is counted only
PERSONAL = ("doctor", "dentist", "physician", "lawyer", "attorney", "agent", "therapist", "counsel", "psycholog",
            "chiropract", "optometr", "nurse", "midwife", "tutor", "coach", "trainer", "photographer", "consultant",
            "accountant", "notary", "real_estate", "financial_advis", "insurance_agent", "health_and_medical",
            "personal", "professional_services", "home_service", "religious_organization")
GROUP = [  # (group, substrings of basic_category / taxonomy primary)
    ("food_drink", ("restaurant", "cafe", "coffee", "bar", "pub", "bakery", "food", "eat", "drink", "pizza", "deli")),
    ("shops", ("shop", "store", "retail", "boutique", "market", "clothing", "pharmacy", "grocery", "salon", "beauty", "spa")),
    ("lodging", ("hotel", "hostel", "lodging", "inn", "accommodation", "motel")),
    ("health", ("health", "medical", "doctor", "dentist", "clinic", "hospital", "therap", "physician", "optometr", "chiropract")),
    ("culture", ("museum", "theater", "theatre", "gallery", "library", "church", "religious", "art", "music", "landmark", "attraction")),
    ("services", ("bank", "atm", "financ", "lawyer", "attorney", "legal", "insurance", "real_estate", "agent", "account", "consult", "professional", "service")),
    ("offices", ("office", "corporate", "company", "business", "organization", "government", "non_profit", "school", "college", "university", "education")),
]


def group_of(cat: str) -> str:
    c = (cat or "").lower()
    return next((g for g, keys in GROUP if any(k in c for k in keys)), "other")


# names are listed only for these kinds of place (shops, food, hotels, banks, venues, public places)
NAMED_KINDS = ("restaurant", "eatery", "bar", "pub", "cafe", "coffee", "bakery", "food", "store", "shop", "market",
               "hotel", "lodging", "hostel", "bank", "atm", "gym", "fitness", "historic", "museum", "gallery", "theat",
               "music_venue", "cinema", "library", "school", "college", "university", "government", "worship",
               "parking", "plaza", "park", "hospital", "pharmacy", "post_office", "station", "event_venue", "landmark",
               "attraction", "corporate_or_business_office")


def personal(cat: str) -> bool:
    c = (cat or "").lower()
    return any(k in c for k in PERSONAL)


def nameable(*cats) -> bool:
    """Only businesses and institutions are named: a kind in NAMED_KINDS, and no category of one that is often a
    single person (a service, a practitioner)."""
    cs = [(c or "").lower() for c in cats if c]
    return bool(cs) and any(any(k in c for k in NAMED_KINDS) for c in cs) and not any(personal(c) or "service" in c for c in cs)


def latest_release() -> str:
    links = requests.get(STAC, headers=UA, timeout=60).json()["links"]
    rel = sorted(l["href"].split("/")[-2] for l in links if l["rel"] == "child")
    return rel[-1]


def query(theme: str, sql_cols: str, bounds, release: str) -> list[dict]:
    CACHE.mkdir(parents=True, exist_ok=True)
    f = CACHE / f"overture_{theme.split('/')[0]}_{release}.json"
    if f.exists():
        print(f"  {theme}: from cache {f.name}")
        return json.loads(f.read_text())
    import duckdb

    x0, y0, x1, y1 = bounds
    c = duckdb.connect()
    c.execute("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2'")
    q = (f"SELECT {sql_cols}, ST_AsWKB(geometry) AS wkb FROM read_parquet('{BUCKET}/{release}/theme={theme}/*', "
         f"hive_partitioning=1) WHERE bbox.xmax >= {x0} AND bbox.xmin <= {x1} AND bbox.ymax >= {y0} AND bbox.ymin <= {y1}")
    cur = c.execute(q)
    cols = [d[0] for d in cur.description]
    rows = []
    for r in cur.fetchall():
        d = dict(zip(cols, r))
        d["wkb"] = bytes(d["wkb"]).hex()
        rows.append(d)
    f.write_text(json.dumps(rows, default=str))
    print(f"  {theme}: {len(rows)} rows from {release}")
    return rows


PLACE_FIELDS = {
    "places": {"label": "Places inside (Overture)", "note": f"Open places (operating_status) with confidence of at least {MIN_CONF} whose point is inside the footprint (1 m)."},
    "by_group": {"label": "Places by kind", "note": "Overture basic_category grouped: food_drink, shops, lodging, health, culture, services, offices, other."},
    "names": {"label": "Named places", "note": f"[name, Overture category], up to {NAMES_MAX}, highest confidence first; only shops, food and drink, hotels, banks, venues and public places are named: services and practitioners (often one person: lawyers, doctors, agents, therapists...) are counted, never named."},
    "brands": {"label": "Brands", "note": "Distinct Overture brand names (chains) among the places."},
    "sources": {"label": "Contributing datasets", "note": "Overture's per-record source datasets (e.g. meta, Microsoft, Foursquare, OpenStreetMap) and record counts."},
    "low_confidence": {"label": "Low-confidence places left out", "note": f"Places inside with confidence below {MIN_CONF}."},
}
BUILDING_FIELDS = {
    "overture_id": {"label": "Overture building id (GERS)"},
    "overlap": {"label": "Overlap with the model's footprint", "note": "Intersection over the smaller of the two outlines."},
    "height": {"label": "Height (Overture)", "unit": "m"},
    "height_diff": {"label": "Overture height minus the lidar height", "unit": "m", "note": "Derived: positive = Overture says taller than the 2024 lidar measures."},
    "num_floors": {"label": "Floors (Overture)"},
    "num_floors_underground": {"label": "Floors below ground (Overture)"},
    "subtype": {"label": "Building type (Overture)"},
    "class": {"label": "Building class (Overture)"},
    "facade_material": {"label": "Facade material (Overture)"},
    "roof_shape": {"label": "Roof shape (Overture)"},
    "source": {"label": "Outline drawn by", "note": "The dataset Overture took the outline from (OpenStreetMap, Microsoft ML Buildings, Google Open Buildings, Esri Community Maps)."},
    "height_source": {"label": "Height from", "note": "The dataset Overture took the height from, when it says."},
    "outlines": {"label": "Overture outlines overlapping", "note": "Overture buildings that overlap the footprint by at least 10 % of the smaller outline."},
}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--release", default=None)
    a = ap.parse_args()
    release = a.release or latest_release()
    idx = Index()
    print(f"{idx.n} buildings; Overture release {release}")

    # ---- places
    rows = query("places/type=place", "id, names.primary AS name, basic_category, taxonomy.primary AS cat, confidence, "
                 "operating_status, brand.names.primary AS brand, [s.dataset FOR s IN sources] AS ds, "
                 "[s.license FOR s IN sources] AS lic", idx.bounds, release)
    per, low = defaultdict(list), Counter()
    licences = Counter()
    for r in rows:
        if (r.get("operating_status") or "open") != "open":
            continue
        g = wkb.loads(bytes.fromhex(r["wkb"]))
        b = idx.point_building(g.x, g.y, buffer_m=1.0) if isinstance(g, Point) else None
        if b is None:
            continue
        if (r.get("confidence") or 0) < MIN_CONF:
            low[b] += 1
            continue
        per[b].append(r)
        for lic in r.get("lic") or []:
            licences[lic] += 1
    buildings, missing = {}, {}
    for i in range(idx.n):
        ps = sorted(per.get(i, []), key=lambda r: -(r.get("confidence") or 0))
        if not ps:
            missing[str(i)] = ("no open Overture place inside the footprint" +
                               (f" ({low[i]} below the confidence cut)" if low.get(i) else ""))
            continue
        rec: dict = {"places": len(ps)}
        rec["by_group"] = dict(Counter(group_of(r.get("basic_category") or r.get("cat")) for r in ps).most_common())
        named = [[r["name"], r.get("basic_category") or r.get("cat")] for r in ps
                 if r.get("name") and nameable(r.get("basic_category"), r.get("cat"))]
        if named:
            rec["names"] = named[:NAMES_MAX]
        brands = sorted({r["brand"] for r in ps if r.get("brand")})
        if brands:
            rec["brands"] = brands
        rec["sources"] = dict(Counter(d for r in ps for d in set(r.get("ds") or [])).most_common())
        if low.get(i):
            rec["low_confidence"] = low[i]
        buildings[str(i)] = rec
    write("overture_places", "Places inside (Overture Maps)", {
        "name": f"Overture Maps Foundation, places theme, release {release}",
        "url": "https://docs.overturemaps.org/guides/places/",
        "licence": "Overture places: licences of the source records behind the places kept, " + ", ".join(f"{k} ({v})" for k, v in licences.most_common())
                   + "; Overture distributes the theme under CDLA Permissive 2.0",
        "vintage": f"Overture release {release}",
    }, PLACE_FIELDS, buildings, missing, idx.n)

    # ---- buildings
    rows = query("buildings/type=building", "id, height, num_floors, num_floors_underground, subtype, class, "
                 "facade_material, roof_shape, [s.dataset FOR s IN sources] AS ds, [s.property FOR s IN sources] AS prop",
                 idx.bounds, release)
    geoms = [to_m(wkb.loads(bytes.fromhex(r["wkb"]))) for r in rows]
    tree = shapely.STRtree(geoms)
    buildings, missing = {}, {}
    for i in range(idx.n):
        fp = idx.geoms[i]
        cand = []
        for j in tree.query(fp, predicate="intersects"):
            j = int(j)
            ov = fp.intersection(geoms[j]).area / max(min(fp.area, geoms[j].area), 1e-6)
            if ov >= 0.1:
                cand.append((ov * min(fp.area, geoms[j].area), ov, j))
        good = [c for c in cand if c[1] >= 0.5]
        if not good:
            missing[str(i)] = "no Overture building outline matches this footprint (50 % overlap)"
            continue
        _, ov, j = max(good)
        r = rows[j]
        ds = r.get("ds") or []
        props = r.get("prop") or []
        rec = {"overture_id": r["id"], "overlap": round(min(ov, 1.0), 2)}
        for k in ("height", "num_floors", "num_floors_underground", "subtype", "class", "facade_material", "roof_shape"):
            if r.get(k) not in (None, ""):
                rec[k] = round(r[k], 1) if k == "height" else r[k]
        if rec.get("height") is not None and idx.props[i].get("height_m"):
            rec["height_diff"] = round(rec["height"] - idx.props[i]["height_m"], 1)
        whole = [d for d, p in zip(ds, props + [None] * len(ds)) if not p]
        rec["source"] = (whole or ds or ["unknown"])[0]
        hs = [d for d, p in zip(ds, props) if p and "height" in p]
        if hs:
            rec["height_source"] = hs[0]
        if len(cand) > 1:
            rec["outlines"] = len(cand)
        buildings[str(i)] = rec
    write("overture_buildings", "Building outline (Overture Maps)", {
        "name": f"Overture Maps Foundation, buildings theme, release {release} (OpenStreetMap, Microsoft ML Buildings, Google Open Buildings, Esri Community Maps)",
        "url": "https://docs.overturemaps.org/guides/buildings/",
        "licence": "ODbL 1.0 (Overture buildings theme)",
        "vintage": f"Overture release {release}",
    }, BUILDING_FIELDS, buildings, missing, idx.n)


if __name__ == "__main__":
    main()
