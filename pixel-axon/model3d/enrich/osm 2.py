"""OpenStreetMap per building: OSM's own tags for the building, and the points of interest inside it.

    .venv/bin/python model3d/enrich/osm.py                    # reads/writes data/center-city/model3d/enrich/
    .venv/bin/python model3d/enrich/osm.py --cache DIR        # keep (and reuse) the raw Overpass answers in DIR
    .venv/bin/python model3d/enrich/osm.py --cached-buildings # buildings from model-raw/osm.json, POIs fresh

Input: <work>/enrich/_index.geojson (model3d/enrich_index.py). Output: <work>/enrich/osm.json, keyed by building
index, in the shared enrichment shape (key, title, source, fields, buildings, missing, coverage).

Licence: the output is derived from OpenStreetMap, (c) OpenStreetMap contributors, ODbL 1.0. It is a separate
database: keep these fields in this file (do not fold them into the City-derived files) so they stay separable.

Two Overpass queries over the box of the footprints + 50 m:
  1. ways/relations with building or building:part (full geometry);
  2. nodes/ways/relations with amenity, shop, office, tourism, leisure, healthcare or craft (POIs).

Join, in metres (UTM):
  - outlines and parts: an OSM polygon matches a footprint when they overlap by more than half of the smaller of
    the two. The primary match is the outline (building=*) covering most of the footprint, else the best part.
    Identity fields (name, ids, website, heritage...) come from the primary only. Look fields come from the
    primary and the matched parts: height/levels the tallest of them all (an outline often carries only the
    podium's floors); min_height the primary's, else the lowest part's when every matched part has one;
    material/colour/roof the primary's, else the part covering most of the footprint. `from_parts` lists the
    fields a part supplied.
  - POI points: inside the footprint, or within 2 m of it (nearest wins; a point inside two overlapping footprints
    goes to the smaller). POI areas: to the footprint holding more than half of the area; an area that is itself a
    building outline spanning several footprints goes to the footprint under its representative point. Large
    non-building areas (campuses, parks, surface lots) are not "inside" any building and are left out.
  - Street furniture (benches, bins, ATMs, bike racks...), parks and pitches, artworks and vacant shops are not
    counted. Names that read as a person's (Dr ..., ... MD/DDS/Esq, or a bare "First Last" on a solo-practice
    type such as a doctor or lawyer; never a brand) are dropped from the name list; the POI still counts.

Absence is not zero: OSM maps only some businesses, so a building with no POI fields has none *mapped*.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import requests
import shapely
from pyproj import Transformer
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.ops import polygonize, unary_union
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[2]  # pixel-axon/
SITE = os.environ.get("SITE", "center-city")
ENRICH = ROOT / "data" / SITE / "model3d" / "enrich"
INDEX = ENRICH / "_index.geojson"
OUT = ENRICH / "osm.json"
CACHED_OSM = ROOT / "data" / SITE / "model-raw" / "osm.json"  # model3d/fetch.py: buildings, parts, transit

OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
UA = {"User-Agent": "clm-enrich/1.0"}
MARGIN_M = 50.0  # query box = footprints' box + this
MATCH_SHARE = 0.5  # polygon overlap > this share of the smaller polygon
POI_BUFFER_M = 2.0  # a POI point this close to a footprint counts as inside it
MAX_NAMES = 8
MAX_STOREY_M = 8.0  # floors that would be taller than this each are not reported with a height

Q_BUILDINGS = """[out:json][timeout:180];
(
  way["building"]({bbox});
  relation["building"]({bbox});
  way["building:part"]({bbox});
  relation["building:part"]({bbox});
);
out body geom;
"""
POI_KEYS = ("amenity", "shop", "office", "tourism", "leisure", "healthcare", "craft")
Q_POIS = "[out:json][timeout:180];\n(\n" + "".join(f'  nwr["{k}"]({{bbox}});\n' for k in POI_KEYS) + ");\nout body geom;\n"

# ------------------------------------------------------------------ POI categories
CATEGORIES = {  # field -> label
    "poi_food_drink": "Food and drink places",
    "poi_shops": "Shops and crafts",
    "poi_offices": "Offices, banks and public services",
    "poi_lodging": "Hotels and other lodging",
    "poi_health": "Health care",
    "poi_culture": "Culture, worship and entertainment",
    "poi_other": "Other (schools, gyms, parking, ...)",
}
FOOD = {"restaurant", "cafe", "fast_food", "bar", "pub", "biergarten", "food_court", "ice_cream", "nightclub",
        "juice_bar", "canteen"}
CULTURE = {"theatre", "cinema", "arts_centre", "library", "events_venue", "concert_hall", "community_centre",
           "place_of_worship", "conference_centre", "exhibition_centre", "music_venue", "studio", "planetarium",
           "casino", "social_centre", "monastery"}
HEALTH = {"hospital", "clinic", "doctors", "dentist", "pharmacy", "veterinary", "nursing_home", "blood_donation"}
OFFICE_LIKE = {"bank", "bureau_de_change", "coworking_space", "post_office", "townhall", "courthouse", "embassy",
               "money_transfer", "payment_centre", "police", "fire_station", "prison", "public_building", "ranger_station"}
LODGING = {"hotel", "hostel", "motel", "guest_house", "apartment", "bed_and_breakfast", "chalet"}
TOURISM_CULTURE = {"museum", "gallery", "attraction", "theme_park", "zoo", "aquarium"}
# not an establishment inside a building
SKIP = {
    "amenity": {"bench", "waste_basket", "waste_disposal", "recycling", "bicycle_parking", "bicycle_rental",
                "bicycle_repair_station", "motorcycle_parking", "parking_entrance", "parking_space", "post_box",
                "letter_box", "parcel_locker", "telephone", "vending_machine", "drinking_water", "fountain", "clock",
                "charging_station", "taxi", "shelter", "grit_bin", "atm", "toilets", "loading_dock",
                "ticket_validator", "compressed_air", "water_point", "smoking_area", "kick-scooter_rental",
                "car_sharing", "emergency_phone", "public_bookcase", "hydrant", "lounger", "table", "trolley_bay",
                "dog_toilet", "give_box", "photo_booth", "street_lamp", "payment_terminal", "bus_station",
                "bicycle_wash", "device_charging_station", "food_sharing", "watering_place", "ferry_terminal",
                "boat_rental", "bbq", "seat", "piano", "binoculars", "baking_oven", "feeding_place", "lockers",
                "luggage_locker", "dressing_room", "check_in", "security_booth", "sanitary_dump_station"},
    "leisure": {"park", "pitch", "playground", "picnic_table", "garden", "track", "outdoor_seating", "common",
                "dog_park", "firepit", "bleachers", "bandstand", "schoolyard", "slipway", "marina", "nature_reserve",
                "fitness_station", "swimming_area", "sports_hall_outdoor", "golf_course", "miniature_golf",
                "recreation_ground", "trampoline_park_outdoor", "bench"},
    "tourism": {"artwork", "viewpoint", "picnic_site", "camp_site", "caravan_site", "yes"},
    "shop": {"vacant", "no", "disused", "closed", "empty"},
    "office": {"vacant", "no", "disused", "closed", "empty"},
    "craft": {"no"},
    "healthcare": {"no"},
}
KEY_ORDER = ("amenity", "shop", "tourism", "healthcare", "office", "craft", "leisure")


def classify(t: dict) -> tuple[str, str] | None:
    """POI tags -> (category field, plain type), or None when it is not an establishment inside a building."""
    for k in KEY_ORDER:
        v = t.get(k)
        if not v:
            continue
        v = v.split(";")[0].strip()
        if v in SKIP.get(k, ()):
            continue
        if k == "tourism" and v == "information" and t.get("information") != "office":
            continue
        if k == "amenity" and v == "parking" and t.get("parking") not in ("multi-storey", "underground", "rooftop") \
                and "building" not in t:
            continue  # surface lots
        word = v.replace("_", " ")
        if k == "amenity":
            if v in FOOD:
                return "poi_food_drink", word
            if v in CULTURE:
                return "poi_culture", word
            if v in HEALTH:
                return "poi_health", word
            if v in OFFICE_LIKE:
                return "poi_offices", word
            if v == "marketplace":
                return "poi_shops", word
            return "poi_other", word
        if k == "shop":
            return "poi_shops", "shop" if v == "yes" else f"shop: {word}"
        if k == "craft":
            return "poi_shops", "craft" if v == "yes" else f"craft: {word}"
        if k == "office":
            return "poi_offices", "office" if v == "yes" else f"office: {word}"
        if k == "healthcare":
            return "poi_health", word
        if k == "tourism":
            if v in LODGING:
                return "poi_lodging", word
            if v in TOURISM_CULTURE:
                return "poi_culture", word
            if v == "information":
                return "poi_offices", "visitor centre"
            return "poi_other", word
        if k == "leisure":
            if v in ("dance", "escape_game", "amusement_arcade", "bowling_alley", "adult_gaming_centre", "hackerspace"):
                return "poi_culture", word
            return "poi_other", word
    return None


# a name that reads as a private person's (no personal names in the output). Brands (brand / brand:wikidata) are
# never personal, so Dr. Martens and Charles Schwab stay; firms of several surnames ("A, B & C") stay.
PERSONAL_TYPES = {"doctors", "dentist", "doctor", "psychotherapist", "counselling", "physiotherapist", "therapist",
                  "chiropractor", "optometrist", "podiatrist", "psychologist", "midwife", "speech therapist",
                  "occupational therapist", "office: lawyer", "office: therapist", "office: psychologist",
                  "office: accountant", "office: tax advisor", "office: notary", "office: financial advisor",
                  "office: consulting", "office: physician", "office: counselling", "craft: photographer"}
TITLE = re.compile(r"\b(Dr|Doctor)\.?\s+[A-Z]")
CREDENTIAL = re.compile(r"(,\s*|\s)(M\.?D|D\.?D\.?S|D\.?M\.?D|Ph\.?D|Esq|LCSW|LPC|CPA|Psy\.?D|PA-C|LMFT|DPM)\.?"
                        r"(?=[\s,|]|$)")
PERSON_SHAPE = re.compile(r"[A-Z][a-z'\-]+(\s+[A-Z]\.?)?(\s+[A-Z][a-z'\-]+){1,2}")  # First [M.] Last [Last]
BUSINESS_WORD = re.compile(
    r"\b(the|law|legal|group|firm|associates?|partners|llc|llp|pc|inc|co|center|centre|clinic|care|health|medical|"
    r"dental|dentistry|endodontics|orthodontics|periodontics|vision|eyes?|optical|therapy|wellness|spa|studio|"
    r"practice|office|services?|tax|accounting|advisors?|financial|capital|consulting|insurance|realty|properties|"
    r"agency|institute|physicians|pediatrics|dermatology|smiles?|family|philadelphia|philly|rittenhouse|level)\b",
    re.I)


def personal_name(name: str, typ: str, tags: dict) -> bool:
    if tags.get("brand") or tags.get("brand:wikidata"):
        return False
    if TITLE.search(name) or CREDENTIAL.search(name):
        return True
    return (typ in PERSONAL_TYPES and PERSON_SHAPE.fullmatch(name.strip()) is not None
            and not BUSINESS_WORD.search(name))


# ------------------------------------------------------------------ geometry
class Proj:
    """lon/lat <-> metres in the UTM zone of the box."""

    def __init__(self, lon: float, lat: float):
        zone = int((lon + 180) // 6) + 1
        epsg = (32600 if lat >= 0 else 32700) + zone
        self.fwd = Transformer.from_crs(4326, epsg, always_xy=True)

    def xy(self, pts):
        a = np.asarray(pts, float)
        x, y = self.fwd.transform(a[:, 0], a[:, 1])
        return np.c_[x, y]

    def geom(self, g):
        return shapely.transform(g, lambda c: self.xy(c))


def clean(g):
    if g is None or g.is_empty:
        return None
    if not g.is_valid:
        g = shapely.make_valid(g)
        g = unary_union([p for p in getattr(g, "geoms", [g]) if p.geom_type in ("Polygon", "MultiPolygon")]) \
            if g.geom_type == "GeometryCollection" else g
    return g if (not g.is_empty and g.area > 0) else None


def element_polygon(el: dict, P: Proj):
    """A way (closed ring) or multipolygon relation from `out geom` -> shapely polygon in metres, or None."""
    if el["type"] == "way":
        pts = [(p["lon"], p["lat"]) for p in el.get("geometry") or [] if p]
        if len(pts) < 4 or pts[0] != pts[-1]:
            return None
        return clean(Polygon(P.xy(pts)))
    if el["type"] == "relation":
        outer, inner = [], []
        for m in el.get("members", []):
            if m.get("type") != "way" or not m.get("geometry"):
                continue
            pts = [(p["lon"], p["lat"]) for p in m["geometry"] if p]
            if len(pts) < 2:
                continue
            role = m.get("role") or "outer"
            if el.get("tags", {}).get("type") == "building" and role != "outline":
                continue  # type=building relation: only its outline
            (inner if role == "inner" else outer).append(LineString(P.xy(pts)))
        if not outer:
            return None
        g = unary_union(list(polygonize(unary_union(outer))))
        if inner:
            g = g.difference(unary_union(list(polygonize(unary_union(inner)))))
        return clean(g)
    return None


def element_center(el: dict, P: Proj):
    """A node's point, or a way/relation's centroid (for POIs that do not close into an area)."""
    if el["type"] == "node":
        return Point(P.xy([(el["lon"], el["lat"])])[0])
    pts = [(p["lon"], p["lat"]) for p in el.get("geometry") or [] if p]
    for m in el.get("members", []) if not pts else []:
        pts += [(p["lon"], p["lat"]) for p in m.get("geometry") or [] if p]
    if not pts:
        return None
    return Point(P.xy(pts).mean(axis=0))


# ------------------------------------------------------------------ tag parsing
NUM = re.compile(r"-?\d+(?:\.\d+)?")


def parse_length(v: str | None) -> float | None:
    """OSM height-like value -> metres. '45', '45 m', '150 ft', "150'", "12'6\"" ."""
    if not v:
        return None
    s = v.strip().lower().replace(",", ".")
    m = re.fullmatch(r"(\d+(?:\.\d+)?)\s*'\s*(?:(\d+(?:\.\d+)?)\s*\"?)?", s)
    if m:
        return round(float(m.group(1)) * 0.3048 + float(m.group(2) or 0) * 0.0254, 1)
    m = NUM.search(s)
    if not m:
        return None
    x = float(m.group())
    if re.search(r"(ft|feet|foot)\b", s):
        x *= 0.3048
    elif re.search(r"\bmi\b|km", s):
        return None  # nonsense for a building
    return round(x, 1) if 0 < x < 1000 else None  # height=0 is a placeholder, not a fact


def parse_levels(v: str | None) -> float | None:
    if not v:
        return None
    nums = [float(n) for n in NUM.findall(v.replace(",", "."))]
    if not nums:
        return None
    x = max(nums)
    return int(x) if x == int(x) else x


def split_names(*vals) -> list[str]:
    out = []
    for v in vals:
        for s in (v or "").split(";"):
            s = s.strip()
            if s and s not in out:
                out.append(s)
    return out


# ------------------------------------------------------------------ Overpass
def overpass(query: str, cache: Path | None, name: str, tries: int = 7) -> dict:
    """POST one Overpass query, alternating servers, with exponential backoff. Cached in `cache` if given."""
    if cache:
        f = cache / f"{name}.json"
        if f.exists():
            print(f"  {name}: from cache {f}")
            return json.loads(f.read_text())
    wait = 15
    for k in range(tries):
        url = OVERPASS[k % len(OVERPASS)]
        try:
            r = requests.post(url, data={"data": query}, headers=UA, timeout=300)
            if r.status_code == 200:
                d = r.json()
                remark = d.get("remark") or ""
                if "error" in remark.lower():
                    raise RuntimeError(f"Overpass remark: {remark[:200]}")
                if cache:
                    cache.mkdir(parents=True, exist_ok=True)
                    (cache / f"{name}.json").write_text(json.dumps(d))
                print(f"  {name}: {len(d['elements'])} elements from {url}, base {d['osm3s']['timestamp_osm_base']}")
                return d
            err = f"HTTP {r.status_code}"
            if r.status_code == 400:
                raise RuntimeError(f"{err}: {r.text[:300]}")  # a bad query will not get better
        except (requests.RequestException, ValueError, RuntimeError) as e:
            if "HTTP 400" in str(e):
                raise
            err = repr(e)[:200]
        print(f"  {name}: retry in {wait}s ({url}: {err})", file=sys.stderr)
        time.sleep(wait)
        wait = min(wait * 2, 300)
    raise RuntimeError(f"Overpass failed for {name}")


def when(ts: str) -> dt.datetime:
    return dt.datetime.fromisoformat(ts.replace("Z", "+00:00"))


# ------------------------------------------------------------------ main
FIELDS = {
    "osm_id": {"label": "OSM element of this building", "note": "type/id at openstreetmap.org; the outline "
               "(building=*) covering most of the footprint, else a building part. OSM values describe that "
               "OSM building, which may span several model footprints (a tower's low wing gets the tower's "
               "height)"},
    "osm_overlap": {"label": "Share of the footprint inside that OSM outline", "unit": "0-1"},
    "osm_name": {"label": "Name in OSM"},
    "alt_names": {"label": "Other names in use", "note": "alt_name, official_name, short_name, loc_name, name:en"},
    "old_names": {"label": "Former names", "note": "old_name"},
    "building": {"label": "OSM building type", "note": "building=* (\"yes\" = not specified); building:part=* "
                 "when only a part matched"},
    "building_levels": {"label": "Floors above ground", "unit": "floors", "note": "building:levels of the "
                        "element giving the height, else the most of the outline and its parts (left out when "
                        "that would make floors over 8 m each)"},
    "height": {"label": "Height", "unit": "m", "note": "OSM height (top of roof), feet converted; the tallest of "
               "the outline and its matched parts (see from_parts)"},
    "min_height": {"label": "Height of the bottom of the building", "unit": "m", "note": "min_height (overhangs, "
                   "bridges)"},
    "building_material": {"label": "Facade material", "note": "building:material"},
    "building_colour": {"label": "Facade colour", "note": "building:colour (name or #hex, as mapped)"},
    "roof_shape": {"label": "Roof shape", "note": "roof:shape"},
    "roof_material": {"label": "Roof material", "note": "roof:material"},
    "roof_colour": {"label": "Roof colour", "note": "roof:colour"},
    "architect": {"label": "Architect"},
    "start_date": {"label": "Built (OSM start_date)", "note": "as mapped: a year, a date or e.g. C19"},
    "wikidata": {"label": "Wikidata item"},
    "wikipedia": {"label": "Wikipedia article", "note": "lang:Title"},
    "website": {"label": "Building's own website", "note": "website / contact:website on the building outline, "
                "not its tenants'"},
    "heritage": {"label": "Heritage level", "note": "heritage=* (2 = national register in the US)"},
    "heritage_operator": {"label": "Heritage register", "note": "heritage:operator"},
    "nrhp_ref": {"label": "National Register of Historic Places reference", "note": "ref:nrhp"},
    "historic": {"label": "Historic feature type", "note": "historic=*"},
    "osm_parts": {"label": "OSM building parts on this footprint", "unit": "parts"},
    "from_parts": {"label": "Fields taken from building parts", "note": "fields filled from matched building:part "
                   "ways: height/levels when a part is taller than the outline, others when the outline lacks them"},
    "poi_total": {"label": "Points of interest mapped inside", "unit": "places",
                  "note": "OSM amenity/shop/office/tourism/leisure/healthcare/craft inside the footprint (2 m "
                  "buffer), street furniture, parks, artworks and vacant shops left out. Absent = none mapped, "
                  "which is not proof of none"},
    **{k: {"label": v, "unit": "places", "note": "absent = 0 of the mapped places"} for k, v in CATEGORIES.items()},
    "pois": {"label": "Places inside (up to 8)", "note": "named OSM points of interest with their type; names "
             "that read as a private person's are left out"},
}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--cache", type=Path, help="keep raw Overpass answers here and reuse them")
    ap.add_argument("--cached-buildings", action="store_true",
                    help=f"take buildings and parts from {CACHED_OSM.relative_to(ROOT)} instead of a fresh query")
    a = ap.parse_args()

    idx = json.loads(INDEX.read_text())["features"]
    n = len(idx)
    assert [f["properties"]["index"] for f in idx] == list(range(n)), "index must be 0..n-1 in order"
    lon0 = float(np.mean([f["properties"]["lon"] for f in idx]))
    lat0 = float(np.mean([f["properties"]["lat"] for f in idx]))
    P = Proj(lon0, lat0)
    fps = [clean(P.geom(shape(f["geometry"]))) for f in idx]
    assert all(g is not None for g in fps)
    fp_area = np.array([g.area for g in fps])
    tree = STRtree(fps)

    # query box: footprints' box + margin, back to lon/lat
    x0, y0, x1, y1 = unary_union(fps).bounds
    inv = Transformer.from_crs(P.fwd.target_crs, 4326, always_xy=True)
    lons, lats = inv.transform([x0 - MARGIN_M, x1 + MARGIN_M, x0 - MARGIN_M, x1 + MARGIN_M],
                               [y0 - MARGIN_M, y0 - MARGIN_M, y1 + MARGIN_M, y1 + MARGIN_M])
    bbox = f"{min(lats):.6f},{min(lons):.6f},{max(lats):.6f},{max(lons):.6f}"  # s,w,n,e
    print(f"{n} buildings; query box {bbox}")

    if a.cached_buildings:
        bd = json.loads(CACHED_OSM.read_text())
        print(f"  buildings: from {CACHED_OSM}, base {bd['osm3s']['timestamp_osm_base']}")
    else:
        bd = overpass(Q_BUILDINGS.format(bbox=bbox), a.cache, "osm_buildings")
        time.sleep(5)  # be polite between the two queries
    pd_ = overpass(Q_POIS.format(bbox=bbox), a.cache, "osm_pois")

    # ---- outlines and parts -> footprints
    osm = []  # (key, tags, polygon, is_part)
    seen = set()
    for el in bd["elements"]:
        t = el.get("tags") or {}
        if el["type"] not in ("way", "relation") or not ("building" in t or "building:part" in t):
            continue
        if t.get("building") == "no" and "building:part" not in t:
            continue
        key = f"{el['type']}/{el['id']}"
        if key in seen:
            continue
        seen.add(key)
        g = element_polygon(el, P)
        if g is not None:
            is_part = "building" not in t or t.get("building") == "no"
            osm.append((key, t, g, is_part))
    print(f"  {sum(not o[3] for o in osm)} outlines, {sum(o[3] for o in osm)} parts as polygons")

    matches = defaultdict(list)  # footprint -> [(inter/fp_area, inter, key, tags, is_part)]
    best_partial = np.zeros(n)  # best overlap share (of the smaller) among non-matches, for the missing reason
    for key, t, g, is_part in osm:
        for i in tree.query(g, predicate="intersects"):
            inter = fps[i].intersection(g).area
            share = inter / min(fp_area[i], g.area)
            if share > MATCH_SHARE:
                matches[i].append((inter / fp_area[i], inter, key, t, is_part))
            else:
                best_partial[i] = max(best_partial[i], share)

    # ---- POIs -> footprints
    pois = defaultdict(list)  # footprint -> [(category, type, name)]
    poi_seen, n_poi, n_in, n_skip_cls = set(), 0, 0, 0
    for el in pd_["elements"]:
        t = el.get("tags") or {}
        key = f"{el['type']}/{el['id']}"
        if key in poi_seen or not any(k in t for k in POI_KEYS):
            continue
        poi_seen.add(key)
        c = classify(t)
        if c is None:
            n_skip_cls += 1
            continue
        n_poi += 1
        target = None
        area = element_polygon(el, P) if el["type"] != "node" else None
        if area is not None:
            cand = tree.query(area, predicate="intersects")
            inter = {int(i): fps[i].intersection(area).area for i in cand}
            mostly = [i for i, v in inter.items() if v > MATCH_SHARE * area.area]
            if mostly:
                target = max(mostly, key=lambda i: inter[i])
            elif "building" in t or "building:part" in t:
                rp = area.representative_point()
                inside = [i for i in cand if fps[i].contains(rp)]
                if inside:
                    target = min(inside, key=lambda i: fp_area[i])
        else:
            pt = element_center(el, P)
            if pt is None:
                continue
            cand = tree.query(pt, predicate="dwithin", distance=POI_BUFFER_M)
            if len(cand):
                inside = [int(i) for i in cand if fps[i].contains(pt)]
                target = min(inside, key=lambda i: fp_area[i]) if inside else \
                    int(min(cand, key=lambda i: fps[i].distance(pt)))
        if target is None:
            continue
        n_in += 1
        name = (t.get("name") or t.get("brand") or "").strip() or None
        if name and personal_name(name, c[1], t):
            name = "__personal__"
        pois[int(target)].append((c[0], c[1], name))

    # ---- per building
    buildings, missing = {}, {}
    n_personal = 0
    for i in range(n):
        out = {}
        ms = sorted(matches.get(i, []), key=lambda m: (m[4], -m[1]))  # outlines first, then by overlap
        if ms:
            share, _, key, t, is_part = ms[0]
            parts = [m for m in ms if m[4]]
            out["osm_id"] = key
            out["osm_overlap"] = round(min(share, 1.0), 2)
            if t.get("name"):
                out["osm_name"] = t["name"].strip()
            alt = [s for s in split_names(t.get("alt_name"), t.get("official_name"), t.get("short_name"),
                                          t.get("loc_name"), t.get("name:en")) if s != out.get("osm_name")]
            if alt:
                out["alt_names"] = alt
            old = split_names(t.get("old_name"))
            if old:
                out["old_names"] = old
            out["building"] = t.get("building") if not is_part else t.get("building:part")
            for f, tag in (("architect", "architect"), ("start_date", "start_date"), ("wikidata", "wikidata"),
                           ("wikipedia", "wikipedia"), ("heritage", "heritage"),
                           ("heritage_operator", "heritage:operator"), ("nrhp_ref", "ref:nrhp"),
                           ("historic", "historic")):
                if t.get(tag):
                    out[f] = t[tag].strip()
            web = t.get("website") or t.get("contact:website")
            if web:
                out["website"] = web.strip()

            # look fields: the primary, else the parts
            from_parts = []
            mh = parse_length(t.get("min_height"))
            other_parts = [m for m in parts if m[2] != key]
            # height and floors: the tallest of the outline and its parts (an outline often carries only the
            # podium's floors while a tower part carries the tower's). Floors come with the tallest element;
            # when it has none, the most floors of the others, unless that gives > MAX_STOREY_M a floor (a
            # 3-floor podium count on a 288 m tower).
            els = [(parse_length(t.get("height")), parse_levels(t.get("building:levels")), False)] + \
                  [(parse_length(m[3].get("height")), parse_levels(m[3].get("building:levels")), True)
                   for m in other_parts]
            tall = [e for e in els if e[0] is not None]
            h = lv = None
            hp = False
            if tall:
                h, lv, hp = max(tall, key=lambda e: (e[0], not e[2]))  # ties: the primary
                if hp:
                    from_parts.append("height")
            if lv is None:
                withl = [e for e in els if e[1] is not None]
                if withl:
                    _, lv, lp = max(withl, key=lambda e: (e[1], not e[2]))
                    if h is not None and h / max(lv, 1) > MAX_STOREY_M:
                        lv = None
                    elif lp:
                        from_parts.append("building_levels")
            elif hp:
                from_parts.append("building_levels")
            if mh is None and other_parts:
                ms_ = [parse_length(m[3].get("min_height")) for m in other_parts]
                if all(x is not None for x in ms_):
                    mh = min(ms_)
                    from_parts.append("min_height")
            if lv is not None:
                out["building_levels"] = lv
            if h is not None:
                out["height"] = h
            if mh is not None and mh > 0:
                out["min_height"] = mh
            for f, tag in (("building_material", "building:material"), ("building_colour", "building:colour"),
                           ("roof_shape", "roof:shape"), ("roof_material", "roof:material"),
                           ("roof_colour", "roof:colour")):
                v = t.get(tag)
                if not v:
                    for m in other_parts:  # already ordered by overlap
                        if m[3].get(tag):
                            v = m[3][tag]
                            from_parts.append(f)
                            break
                if v:
                    out[f] = v.strip()
            if parts:
                out["osm_parts"] = len(parts)
            if from_parts:
                out["from_parts"] = from_parts

        ps = pois.get(i, [])
        if ps:
            # same name + type twice (a node and an area for one place): count once
            uniq, keyset = [], set()
            for c, typ, name in ps:
                k = (typ, name) if name and name != "__personal__" else None
                if k and k in keyset:
                    continue
                if k:
                    keyset.add(k)
                uniq.append((c, typ, name))
            cnt = Counter(c for c, _, _ in uniq)
            out["poi_total"] = len(uniq)
            for f in CATEGORIES:
                if cnt[f]:
                    out[f] = cnt[f]
            order = list(("poi_lodging", "poi_culture", "poi_food_drink", "poi_shops", "poi_health", "poi_offices",
                          "poi_other"))
            named = sorted([(order.index(c), name, typ) for c, typ, name in uniq if name and name != "__personal__"])
            n_personal += sum(1 for _, _, name in uniq if name == "__personal__")
            if named:
                out["pois"] = [{"name": name, "type": typ} for _, name, typ in named[:MAX_NAMES]]

        if out:
            buildings[str(i)] = out
        else:
            missing[str(i)] = (
                f"no OSM building outline or part overlaps this footprint by more than half (best "
                f"{best_partial[i]:.0%}), and no OSM point of interest lies in it" if best_partial[i] > 0 else
                "no OSM building outline or part on this footprint, and no OSM point of interest in it")

    coverage = {f: sum(1 for b in buildings.values() if f in b) for f in FIELDS}
    vint = pd_["osm3s"]["timestamp_osm_base"]
    bvint = bd["osm3s"]["timestamp_osm_base"]
    doc = {
        "key": "osm",
        "title": "OpenStreetMap",
        "source": {
            "name": "OpenStreetMap contributors",
            "url": "https://www.openstreetmap.org",
            "licence": "ODbL 1.0",
            "vintage": vint if abs(when(bvint) - when(vint)) < dt.timedelta(hours=6) else
            f"{vint} (points of interest); {bvint} (buildings)",
            "fetched": dt.datetime.now(dt.timezone.utc).date().isoformat(),
        },
        "fields": FIELDS,
        "buildings": buildings,
        "missing": missing,
        "coverage": coverage,
    }
    assert len(buildings) + len(missing) == n and not set(buildings) & set(missing)
    OUT.write_text(json.dumps(doc, ensure_ascii=False, indent=1))
    print(f"wrote {OUT}: {len(buildings)} buildings, {len(missing)} missing")
    print(f"  POIs: {n_poi} establishments in the box ({n_skip_cls} street furniture etc. left out), "
          f"{n_in} inside a building; {n_personal} personal-looking names dropped")
    for f, c in coverage.items():
        print(f"  {f:18s} {c}")


if __name__ == "__main__":
    main()
