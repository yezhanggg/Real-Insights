"""Wikidata (CC0) and Wikipedia facts for the notable buildings in the box: name, architects, dates, height, floors,
style, heritage, website, Wikipedia link and its first sentence.

    .venv/bin/python model3d/enrich/wikidata.py            # reads/writes data/center-city/model3d/enrich/

Input: <work>/enrich/_index.geojson (model3d/enrich_index.py) and the cached OSM buildings
<data>/model-raw/osm.json (only their `wikidata` tags and outlines, used to match items to footprints).
Output: <work>/enrich/wikidata.json, keyed by building index, in the shared enrichment shape
(key, title, source, fields, buildings, missing, coverage).

1. Candidates: every Wikidata item with coordinates (P625) in the box padded by PAD_DEG (Query Service,
   wikibase:box), plus every QID tagged `wikidata` / `building:wikidata` on an OSM building in the box.
2. Details from the Wikidata API (wbgetentities): labels, aliases, claims, sitelinks; the English Wikipedia lead
   of every item with an article (action API, TextExtracts, 20 per request). Each item's classes (P31) are tested
   with the Query Service: a "building" class is a subclass (P279*) of building (Q41176) that is not a railway /
   metro station or tram stop, so an underground station below a tower never matches the tower; a subclass of
   organisation (Q43229) marks a club, school or company, whose inception is a founding date, not a build date.
   Dropped: stations only; demolished items (instance of Q19860854, a P576 statement, P5816 demolished);
   closed venues (P3999). For items no OSM building is tagged with, also those whose description starts
   "former / demolished / cancelled / proposed / planned / unbuilt / defunct", or whose Wikipedia lead says
   "was" before any "is" (Wikipedia's convention for things that no longer stand).
3. Matching. An item tagged on an OSM building (`wikidata` / `building:wikidata`) goes to every footprint the OSM
   outline covers >= OSM_SHARE of (method `osm`), plus footprints of exactly its name <= NEAR_M from those (an
   institution's second building); if the outline covers none of the model's footprints, nowhere. Any other
   item goes to ONE footprint: the best of those that pass
     point          its coordinates fall inside (a building item, or any item whose name agrees);
     name/address   <= NEAR_M away and the name or address agrees; or <= NAME_M and the name agrees; or
                    <= ADDR_M and the street address (P6375, or P669 + P670) agrees: same street, overlapping
                    number range, same side (odd / even);
   scored by address agrees (2) + name agrees (1.5) + inside (1) - distance / 100 m.
   Names agree when their words (minus 'the', 'building', 'hotel', ...) match, overlap by >= 60 %, or one holds
   the other (>= 2 words, >= half); house numbers in either must be the same. A footprint's names are its own
   and those of the OSM buildings covering most of it.
   One footprint can collect several items: the first by (osm, building class, name agrees, method, not a
   building complex, has an English article, more sitelinks, nearer) is the building's item; the others are
   listed in `also` (except, under an OSM-matched building, other building items placed there by coordinates
   alone: misplaced or duplicates). Last, a footprint with no item that touches (<= PART_M) a matched one with the same address
   (and no other name) inherits that building's item (method `part of #i`).
4. Wikipedia: only the first sentence of the lead is kept (CC BY-SA 4.0).
"""

from __future__ import annotations

import datetime as dt
import hashlib
import json
import os
import re
import sys
import time
import unicodedata
from pathlib import Path
from urllib.parse import quote

import numpy as np
import requests
import shapely
from pyproj import Transformer
from shapely.geometry import LineString, Point, Polygon, shape
from shapely.ops import polygonize, unary_union
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[2]  # pixel-axon/
SITE = os.environ.get("SITE", "center-city")
DATA = ROOT / "data" / SITE
ENRICH = DATA / "model3d" / "enrich"
INDEX = ENRICH / "_index.geojson"
OSM = DATA / "model-raw" / "osm.json"
OUT = ENRICH / "wikidata.json"
CACHE = Path(os.environ["WIKIDATA_CACHE"]) if os.environ.get("WIKIDATA_CACHE") else None  # dev only

SPARQL = "https://query.wikidata.org/sparql"
API = "https://www.wikidata.org/w/api.php"
WIKI_API = "https://en.wikipedia.org/w/api.php"
UA = {"User-Agent": "clm-enrich/1.0 (open-data city model)"}
CRS_M = "EPSG:26918"  # UTM 18N, metres (config.py's center-city CRS)

PAD_DEG = 0.001  # ~100 m around the footprints' bounds for the box query
NEAR_M = 25.0
NAME_M = 50.0
ADDR_M = 100.0
PART_M = 1.0
OSM_SHARE = 0.5

BUILDING = "Q41176"
STATIONS = ("Q55488", "Q928830", "Q2175765")  # railway station, metro station, tram stop
DESTROYED = "Q19860854"  # destroyed building or structure
GONE = {"Q56556915", "Q60539160"}  # state of conservation (P5816): demolished or destroyed, partially destroyed
COMPLEX = "Q1497364"  # building complex
ORGANISATION = "Q43229"
UNITS_M = {"Q11573": 1.0, "Q3710": 0.3048, "Q174728": 0.01, "Q218593": 0.0254}  # metre, foot, cm, inch

FIELDS = {
    "qid": {"label": "Wikidata item"},
    "label": {"label": "Name on Wikidata"},
    "description": {"label": "Wikidata description"},
    "kind": {"label": "What it is", "note": "Wikidata 'instance of' (P31)"},
    "architects": {"label": "Architects", "note": "Wikidata P84"},
    "built_year": {"label": "Built", "unit": "year",
                   "note": "Wikidata inception (P571); left out for items that are organisations (their inception "
                           "is a founding date) and when it falls after the opening year"},
    "opened_year": {"label": "Opened", "unit": "year", "note": "Wikidata date of official opening (P1619)"},
    "height_m": {"label": "Height (Wikidata)", "unit": "m",
                 "note": "Wikidata P2048 converted to metres; the model's own height comes from lidar"},
    "floors": {"label": "Floors above ground", "note": "Wikidata P1101"},
    "style": {"label": "Architectural style", "note": "Wikidata P149"},
    "heritage": {"label": "Heritage designations", "note": "Wikidata P1435, with the year listed when given"},
    "nrhp_ref": {"label": "NRHP reference number", "note": "Wikidata P649"},
    "website": {"label": "Official website", "note": "Wikidata P856"},
    "wikipedia": {"label": "English Wikipedia article"},
    "extract": {"label": "Wikipedia summary", "note": "First sentence of the English Wikipedia article's summary. "
                "Licence CC BY-SA 4.0; attribute to the article linked in 'wikipedia'."},
    "emporis_id": {"label": "Emporis building ID", "note": "Wikidata P455 (Emporis closed in 2022)"},
    "ctbuh_id": {"label": "CTBUH Skyscraper Center ID", "note": "Wikidata P1305"},
    "match": {"label": "How the item was matched",
              "note": "osm: an OpenStreetMap building tagged with this item covers the footprint (OSM, ODbL; used "
                      "only to match); point: the item's coordinates fall inside the footprint; name / address N m: "
                      "the coordinates are N m away and the footprint's name or street address agrees; part of #i: "
                      "same address as, and touching, matched building i"},
    "also": {"label": "Other Wikidata items here", "note": "Further items matched to this footprint (QID and name)"},
}


# ---------------------------------------------------------------- HTTP


def get_json(url: str, params: dict, tries: int = 7, timeout: int = 120) -> dict:
    """GET with retries and exponential backoff; honours Retry-After and Wikidata's maxlag."""
    key = None
    if CACHE:
        CACHE.mkdir(parents=True, exist_ok=True)
        key = CACHE / (hashlib.sha1((url + json.dumps(params, sort_keys=True)).encode()).hexdigest() + ".json")
        if key.exists():
            return json.loads(key.read_text())
    err = ""
    for k in range(tries):
        wait = 2 ** k
        try:
            r = requests.get(url, params=params, headers={**UA, "Accept": "application/json"}, timeout=timeout)
            if r.status_code == 200:
                d = r.json()
                if isinstance(d, dict) and d.get("error", {}).get("code") == "maxlag":
                    err = "maxlag"
                    wait = max(wait, int(r.headers.get("Retry-After", 5)))
                else:
                    if key:
                        key.write_text(json.dumps(d))
                    return d
            elif r.status_code == 404:
                return {}
            else:
                err = f"HTTP {r.status_code}: {r.text[:160]}"
                if r.status_code == 429 or r.status_code >= 500:
                    wait = max(wait, int(r.headers.get("Retry-After", wait)) if r.headers.get(
                        "Retry-After", "").isdigit() else wait)
                elif r.status_code == 400:
                    raise RuntimeError(err)  # a bad query will not get better
        except (requests.RequestException, ValueError) as e:
            err = repr(e)
        print(f"  retry {k + 1}/{tries} in {wait}s ({err})", file=sys.stderr)
        time.sleep(wait)
    raise RuntimeError(f"request failed after {tries} tries: {url} {err}")


def sparql(q: str) -> list[dict]:
    d = get_json(SPARQL, {"query": q, "format": "json"}, timeout=180)
    return d["results"]["bindings"]


def qid_of(uri: str) -> str:
    return uri.rsplit("/", 1)[-1]


def entities(ids: list[str], props: str) -> dict:
    out = {}
    ids = sorted(set(ids))
    for i in range(0, len(ids), 50):
        d = get_json(API, {"action": "wbgetentities", "ids": "|".join(ids[i:i + 50]), "props": props,
                           "languages": "en", "format": "json", "maxlag": 5})
        out.update(d.get("entities", {}))
        time.sleep(0.2)
    return out


# ---------------------------------------------------------------- claims


def best(e: dict, p: str) -> list[dict]:
    """Statements of the best rank (preferred if any, else normal); never deprecated."""
    cs = [c for c in e.get("claims", {}).get(p, []) if c.get("rank") != "deprecated"
          and c["mainsnak"].get("snaktype") == "value"]
    pref = [c for c in cs if c["rank"] == "preferred"]
    return pref or cs


def val(c: dict):
    return c["mainsnak"]["datavalue"]["value"]


def item_ids(e: dict, p: str) -> list[str]:
    return [val(c)["id"] for c in best(e, p) if isinstance(val(c), dict) and "id" in val(c)]


def year_of(v: dict) -> int | None:
    if not isinstance(v, dict) or v.get("precision", 0) < 9:
        return None  # decade or coarser: not a year
    m = re.match(r"([+-])(\d+)-", v["time"])
    return int(m.group(2)) * (1 if m.group(1) == "+" else -1) if m else None


def qual_year(c: dict, p: str) -> int | None:
    for q in c.get("qualifiers", {}).get(p, []):
        if q.get("snaktype") == "value":
            return year_of(q["datavalue"]["value"])
    return None


def metres(c: dict) -> float | None:
    v = val(c)
    f = UNITS_M.get(qid_of(v.get("unit", "")))
    return round(float(v["amount"]) * f, 1) if f else None


def label(e: dict | None) -> str | None:
    return (e or {}).get("labels", {}).get("en", {}).get("value")


# ---------------------------------------------------------------- names and addresses


def norm_words(s: str) -> list[str]:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower()
    s = s.replace("&", " and ").replace("centre", "center").replace("saint ", "st ")
    s = re.sub(r"[^a-z0-9 ]+", " ", s)
    drop = {"the", "building", "bldg", "philadelphia", "of", "at", "a", "and", "pa", "hotel", "tower"}
    return [w for w in s.split() if w not in drop]


def same_name(a: str | None, bs: list[str]) -> bool:
    return bool(a) and any(set(norm_words(a)) == set(norm_words(b)) and norm_words(b) for b in bs)


def names_agree(a: str | None, bs: list[str]) -> bool:
    if not a:
        return False
    A = set(norm_words(a))
    for b in bs:
        B = set(norm_words(b))
        if not A or not B or {w for w in A if w.isdigit()} != {w for w in B if w.isdigit()}:
            continue  # '1515 Market Street' is not 'Market Street'; '1900 Rittenhouse' needs its 1900
        small, big = (A, B) if len(A) <= len(B) else (B, A)
        if A == B or len(A & B) / len(A | B) >= 0.6 or (len(small) >= 2 and small <= big
                                                         and len(small) / len(big) >= 0.5):
            return True
    return False


STREET_WORDS = {"street": "st", "avenue": "ave", "boulevard": "blvd", "south": "s", "north": "n", "west": "w",
                "east": "e", "square": "sq", "place": "pl", "road": "rd", "parkway": "pkwy", "benjamin": "",
                "franklin": "", "pky": "pkwy", "jfk": "john f kennedy"}


def parse_addr(s: str | None) -> tuple[int, int, str] | None:
    """'1901-45 John F Kennedy Blvd # 1' -> (1901, 1945, 'john f kennedy blvd')."""
    if not s:
        return None
    s = s.split(",")[0].split("#")[0].lower().replace(".", " ")
    m = re.match(r"\s*(\d+)[a-z]?(?:\s*-\s*(\d+)[a-z]?)?\s+(.+)", s)
    if not m:
        return None
    a = int(m.group(1))
    b = m.group(2)
    if b:
        b = int(m.group(1)[: len(m.group(1)) - len(b)] + b) if len(b) < len(m.group(1)) else int(b)
    else:
        b = a
    words = [STREET_WORDS.get(w, w) for w in re.sub(r"[^a-z0-9 ]+", " ", m.group(3)).split()]
    street = " ".join(" ".join(words).split())
    return min(a, b), max(a, b), street


def addrs_agree(a: str | None, bs: list[str]) -> bool:
    pa = parse_addr(a)
    if not pa:
        return False
    for b in bs:
        pb = parse_addr(b)
        if not pb or pb[0] % 2 != pa[0] % 2 or not (pb[0] <= pa[1] and pa[0] <= pb[1]):
            continue  # odd and even numbers are on opposite sides of the street
        if pb[2] == pa[2] or undirected(pb[2]) == undirected(pa[2]) and (pb[2] == undirected(pb[2])
                                                                          or pa[2] == undirected(pa[2])):
            return True  # '1900 South Rittenhouse Square' = '1900 Rittenhouse Sq' (one side lacks the direction)
    return False


def undirected(street: str) -> str:
    return re.sub(r"^[nsew] ", "", street)


# ---------------------------------------------------------------- Wikipedia


ABBR = {"st", "mr", "mrs", "ms", "dr", "jr", "sr", "inc", "co", "corp", "ltd", "no", "ave", "blvd", "mt", "ft",
        "ca", "c", "approx", "vs", "gen", "col", "rev", "hon", "u.s", "e.g", "i.e", "bros", "messrs"}


def first_sentence(text: str) -> str:
    text = " ".join(text.strip().split("\n")[0].split())  # first paragraph
    for m in re.finditer(r"[.!?](?=\s+[A-Z0-9\"“(])", text):
        prev = re.search(r"([A-Za-z.]+)$", text[: m.start()])
        w = (prev.group(1) if prev else "").lower()
        if w in ABBR or (prev and len(prev.group(1).rstrip(".")) == 1) or w.count(".") >= 1:
            continue  # an abbreviation or an initial, not the end of a sentence
        return text[: m.end()]
    return text


def wiki_extracts(titles: list[str]) -> dict[str, str]:
    """title -> first sentence of the article's lead, 20 articles per request (the API's limit for intros)."""
    out: dict[str, str] = {}
    titles = sorted(set(titles))
    for i in range(0, len(titles), 20):
        batch = titles[i:i + 20]
        d = get_json(WIKI_API, {"action": "query", "prop": "extracts", "exintro": 1, "explaintext": 1,
                                "exlimit": 20, "redirects": 1, "format": "json", "formatversion": 2,
                                "titles": "|".join(batch)})
        q = d.get("query", {})
        alias = {}
        for step in ("normalized", "redirects"):
            for r in q.get(step, []):
                alias[r["from"]] = r["to"]
        text = {p["title"]: p.get("extract") for p in q.get("pages", []) if not p.get("missing")}
        for t in batch:
            u = t
            while u in alias and u not in text:
                u = alias[u]
            if text.get(u):
                out[t] = first_sentence(text[u])
        time.sleep(0.5)
    return out


# ---------------------------------------------------------------- OSM outlines


def osm_buildings(to_m) -> list[tuple[str | None, str | None, object]]:
    """(QID or None, name or None, outline in metres) for every OSM building with a QID or a name."""
    out = []
    for el in json.loads(OSM.read_text())["elements"]:
        t = el.get("tags", {})
        q = t.get("building:wikidata") or t.get("wikidata")
        q = q if q and re.fullmatch(r"Q\d+", q) else None
        if not (q or t.get("name")) or not ("building" in t or "building:part" in t):
            continue
        if el["type"] == "way" and el.get("geometry"):
            ring = [(p["lon"], p["lat"]) for p in el["geometry"]]
            if len(ring) >= 4 and ring[0] == ring[-1] and (g := Polygon(ring)).is_valid:
                out.append((q, t.get("name"), to_m(g)))
        elif el["type"] == "relation":
            parts = {"outer": [], "inner": []}
            for mem in el.get("members", []):
                if mem.get("type") == "way" and mem.get("geometry") and mem.get("role") in parts:
                    parts[mem["role"]].append(LineString([(p["lon"], p["lat"]) for p in mem["geometry"]]))
            outer = unary_union(list(polygonize(parts["outer"])))
            inner = unary_union(list(polygonize(parts["inner"])))
            g = outer.difference(inner) if not inner.is_empty else outer
            if not g.is_empty:
                out.append((q, t.get("name"), to_m(g)))
    return out


# ---------------------------------------------------------------- main


def main() -> None:
    t0 = time.time()
    now = dt.datetime.now(dt.timezone.utc)
    feats = json.loads(INDEX.read_text())["features"]
    n_b = len(feats)
    props = [f["properties"] for f in feats]
    assert sorted(p["index"] for p in props) == list(range(n_b)), "index must run 0..n-1"
    tr = Transformer.from_crs("EPSG:4326", CRS_M, always_xy=True)

    def to_m(g):
        return shapely.transform(g, lambda c: np.c_[tr.transform(c[:, 0], c[:, 1])])

    geoms_ll = [shape(f["geometry"]) for f in feats]
    geoms = [to_m(g) for g in geoms_ll]
    by_i = {p["index"]: k for k, p in enumerate(props)}
    tree = STRtree(geoms)
    x0, y0, x1, y1 = shapely.total_bounds(geoms_ll)
    print(f"{n_b} footprints, box lon {x0:.5f}..{x1:.5f} lat {y0:.5f}..{y1:.5f}")

    # 1. candidates: items with coordinates in the padded box, and OSM building tags
    rows = sparql(f"""
SELECT ?item ?coord WHERE {{
  SERVICE wikibase:box {{
    ?item wdt:P625 ?coord .
    bd:serviceParam wikibase:cornerSouthWest "Point({x0 - PAD_DEG} {y0 - PAD_DEG})"^^geo:wktLiteral .
    bd:serviceParam wikibase:cornerNorthEast "Point({x1 + PAD_DEG} {y1 + PAD_DEG})"^^geo:wktLiteral .
  }}
}}""")
    pts: dict[str, list] = {}
    for r in rows:
        m = re.match(r"Point\(([-\d.eE]+) ([-\d.eE]+)\)", r["coord"]["value"])
        if m:
            pts.setdefault(qid_of(r["item"]["value"]), []).append((float(m.group(1)), float(m.group(2))))
    osm = osm_buildings(to_m)
    osm_q = {q for q, _n, _g in osm if q}
    # a footprint's names: its own, plus those of OSM buildings covering most of it (the city's can be stale)
    fp_names: list[list[str]] = [[p["name"]] if p["name"] else [] for p in props]
    for _q, nm, g in osm:
        for k in tree.query(g) if nm else []:
            if geoms[k].area and geoms[k].intersection(g).area / geoms[k].area >= OSM_SHARE:
                fp_names[k].append(nm)
    print(f"query service: {len(pts)} items with coordinates in the box; OSM: "
          f"{sum(1 for q, _n, _g in osm if q)} buildings tagged with {len(osm_q)} items")

    # 2. details and classes
    ents = entities(list(pts) + list(osm_q), "labels|descriptions|aliases|claims|sitelinks")
    ents = {q: e for q, e in ents.items() if "missing" not in e}
    for q, e in list(ents.items()):  # a redirected QID comes back under its target id
        if e.get("id") and e["id"] != q:
            ents[e["id"]] = e
    classes = sorted({c for e in ents.values() for c in item_ids(e, "P31")})
    supers: dict[str, set[str]] = {c: {c} for c in classes}  # class -> itself and all its superclasses (P279*)
    for i in range(0, len(classes), 40):
        vals = " ".join(f"wd:{c}" for c in classes[i:i + 40])
        for r in sparql(f"""
SELECT ?c ?sup WHERE {{
  VALUES ?c {{ {vals} }}
  ?c wdt:P279* ?sup . hint:Prior hint:gearing "forward" .
}}"""):
            supers[qid_of(r["c"]["value"])].add(qid_of(r["sup"]["value"]))
    cls_flags = {c: (BUILDING in sup, bool(sup & set(STATIONS)), ORGANISATION in sup) for c, sup in supers.items()}

    ref_ids = set()
    for e in ents.values():
        for p in ("P31", "P84", "P149", "P1435", "P669"):
            ref_ids.update(item_ids(e, p))
    refs = entities([r for r in ref_ids if r not in ents], "labels")
    refs.update(ents)

    def lab(q: str) -> str:
        return label(refs.get(q)) or q

    def flags(c: str) -> tuple[bool, bool, bool]:
        return cls_flags.get(c, (False, False, False))

    def is_org(e) -> bool:
        return any(flags(c)[2] for c in item_ids(e, "P31"))

    def is_building(e) -> bool:
        return any(flags(c)[0] and not flags(c)[1] for c in item_ids(e, "P31"))

    def station_only(e) -> bool:
        cs = item_ids(e, "P31")
        return bool(cs) and all(flags(c)[1] for c in cs)

    def fp_agree(k: int, nms: list[str]) -> bool:
        return any(names_agree(n, nms) for n in fp_names[k])

    def enwiki(e) -> str | None:
        return e.get("sitelinks", {}).get("enwiki", {}).get("title")

    def names(e) -> list[str]:
        return [label(e) or ""] + [a["value"] for a in e.get("aliases", {}).get("en", [])]

    def addresses(e) -> list[str]:
        out = [v["text"] for v in (val(c) for c in best(e, "P6375")) if isinstance(v, dict) and "text" in v]
        for c in best(e, "P669"):  # located on street + street number qualifier
            for q in c.get("qualifiers", {}).get("P670", []):
                if q.get("snaktype") == "value":
                    out.append(f"{q['datavalue']['value']} {lab(val(c)['id'])}")
        return out

    # Wikipedia leads now: they are kept for the output and their tense tells a former building
    extracts = wiki_extracts([t for e in ents.values() if (t := enwiki(e))])

    def past(e, soft: bool) -> str | None:
        """Why the item is not a standing building, or None. soft: also trust the description and the lead."""
        cs = e.get("claims", {})
        if DESTROYED in item_ids(e, "P31") or any(c.get("rank") != "deprecated" for c in cs.get("P576", [])):
            return "demolished"
        if any(v.get("id") in GONE for v in (val(c) for c in best(e, "P5816")) if isinstance(v, dict)):
            return "demolished"
        if any(c.get("rank") != "deprecated" for c in cs.get("P3999", [])):
            return "closed"
        if not soft:
            return None
        desc = e.get("descriptions", {}).get("en", {}).get("value", "").lower()
        if m := re.match(r"(former|demolished|cancell?ed|proposed|planned|unbuilt|defunct|destroyed)\b", desc):
            return m.group(1)
        lead = extracts.get(enwiki(e) or "", "")
        if (m := re.search(r"\b(is|are|was|were)\b", lead)) and m.group(1) in ("was", "were"):
            return "described in the past tense on Wikipedia"
        return None

    # 3. matching: footprint -> qid -> (method rank, method text, distance m)
    cand: dict[int, dict[str, tuple]] = {}
    seen_here: dict[int, list[str]] = {}  # items whose coordinates fall in a footprint they did not match

    osm_hits: dict[str, set[int]] = {}
    for q, _nm, g in osm:
        e = ents.get(q) if q else None
        if e is None or past(e, soft=False):
            continue
        hits = set()
        for k in tree.query(g):
            if geoms[k].area and geoms[k].intersection(g).area / geoms[k].area >= OSM_SHARE:
                hits.add(int(k))
        if not hits:  # the OSM outline is much smaller than the footprints: take the one holding most of it
            k = max(tree.query(g), key=lambda k: geoms[k].intersection(g).area, default=None)
            if k is not None and geoms[k].intersection(g).area >= 0.5 * g.area:
                hits.add(int(k))
        osm_hits.setdefault(q, set()).update(hits)  # may stay empty: that building is not in the model

    for q in set(pts) | set(osm_hits):
        e = ents.get(q)
        if e is None:
            continue
        bldg, nms, ads = is_building(e), names(e), addresses(e)
        why = past(e, soft=False) or ("station" if station_only(e) else None) or past(e, soft=q not in osm_q)
        ev: dict[int, tuple] = {}  # footprint -> (inside, distance, name agrees, address agrees)
        for lon, lat in pts.get(q, []):
            p = to_m(Point(lon, lat))
            for k in tree.query(p.buffer(ADDR_M)):
                k = int(k)
                d = 0.0 if geoms[k].contains(p) else geoms[k].distance(p)
                if d <= ADDR_M and (k not in ev or d < ev[k][1]):
                    ev[k] = (d == 0.0, d, fp_agree(k, nms), addrs_agree(props[k]["address"], ads))
        if why:
            for k, (ins, *_r) in ev.items():
                if ins:
                    shown = why if bldg or past(e, soft=False) else "not a building item"
                    seen_here.setdefault(k, []).append(f"{label(e)} ({q}, {shown})")
            continue

        def ok(k: int) -> bool:
            ins, d, nm, ad = ev[k]
            return ((ins and (bldg or nm)) or (d <= NEAR_M and (nm or (ad and bldg)))
                    or (d <= NAME_M and nm and bldg) or (ad and (bldg or nm)))

        def how(k: int) -> str:
            ins, d, nm, ad = ev[k]
            return "point" if ins else " + ".join(w for w, f in (("name", nm), ("address", ad)) if f) + f" {d:.0f} m"

        good = [k for k in ev if ok(k)]
        if q in osm_hits:  # OSM places it: its outline's footprints, plus touching ones with the same name
            for k in osm_hits[q]:
                cand.setdefault(k, {})[q] = (5, "osm", 0.0)
            chosen = [k for k in good if k not in osm_hits[q] and any(same_name(n, nms) for n in fp_names[k])
                      and any(geoms[k].distance(geoms[j]) <= NEAR_M for j in osm_hits[q])]
        else:
            chosen = sorted(good, key=lambda k: 2 * ev[k][3] + 1.5 * ev[k][2] + ev[k][0] - ev[k][1] / 100)[-1:]
        for k in chosen:
            cand.setdefault(k, {})[q] = (4 if ev[k][0] else 3 if ev[k][2] else 2, how(k), ev[k][1])
        taken = set(chosen) | osm_hits.get(q, set())
        for k, (ins, *_r) in ev.items():
            if ins and k not in taken:
                if taken:
                    why = "matched to " + ", ".join(f"#{props[j]['index']}" for j in sorted(taken))
                elif q in osm_hits:
                    why = "OpenStreetMap puts this building outside the model's footprints"
                else:
                    why = "not a building item"
                seen_here.setdefault(k, []).append(f"{label(e)} ({q}, {why})")

    # 4. pick each footprint's item; parts of a matched building (same address, touching) inherit it
    def rank_key(k: int, q: str):
        e = ents[q]
        rank, _how, d = cand[k][q]
        return (rank == 5, is_building(e), fp_agree(k, names(e)), rank,
                COMPLEX not in item_ids(e, "P31"), enwiki(e) is not None, len(e.get("sitelinks", {})), -d)

    order = {k: sorted(qs, key=lambda q: rank_key(k, q), reverse=True) for k, qs in cand.items()}
    for k, qs in order.items():  # OSM fixed this building: another building item placed here by coordinates alone
        if cand[k][qs[0]][0] == 5:  # is misplaced or a duplicate (a hotel record of the same tower)
            order[k] = [qs[0]] + [q for q in qs[1:] if not (cand[k][q][1] == "point" and is_building(ents[q])
                                                            and not fp_agree(k, names(ents[q])))]
    norm_addr = [parse_addr(p["address"]) for p in props]
    for k in list(order):
        for j in tree.query(geoms[k].buffer(PART_M)):
            j = int(j)
            if j == k or j in order or not norm_addr[j] or norm_addr[j] != norm_addr[k]:
                continue
            if geoms[j].distance(geoms[k]) > PART_M:
                continue
            if props[j]["name"] and props[k]["name"] and props[j]["name"] != props[k]["name"]:
                continue
            q = order[k][0]
            cand.setdefault(j, {})[q] = (1, f"part of #{props[k]['index']}", 0.0)
            order[j] = [q]

    buildings, missing = {}, {}
    for p in props:
        k = by_i[p["index"]]
        if k not in order:
            here = sorted(set(seen_here.get(k, [])))
            missing[str(p["index"])] = ("no Wikidata item matched; items placed here: " + "; ".join(here[:3])
                                        if here else "no Wikidata item matched")
            continue
        q = order[k][0]
        e = ents[q]
        rec = {"qid": q, "label": label(e)}
        if e.get("descriptions", {}).get("en"):
            rec["description"] = e["descriptions"]["en"]["value"]
        if kinds := [lab(c) for c in item_ids(e, "P31")]:
            rec["kind"] = kinds
        if arch := [lab(c) for c in item_ids(e, "P84")]:
            rec["architects"] = arch
        ys = [year_of(val(c)) for c in best(e, "P1619")]
        if ys := [y for y in ys if y]:
            rec["opened_year"] = min(ys)
        ys = [year_of(val(c)) for c in best(e, "P571")]
        if (ys := [y for y in ys if y]) and not is_org(e) and min(ys) <= rec.get("opened_year", 9999):
            rec["built_year"] = min(ys)  # an organisation's inception is its founding, not its building
        hs = best(e, "P2048")
        plain = [metres(c) for c in hs if "P518" not in c.get("qualifiers", {})]
        hv = [h for h in (plain if any(plain) else [metres(c) for c in hs]) if h]
        if hv:
            rec["height_m"] = max(hv)
        fl = [float(val(c)["amount"]) for c in best(e, "P1101")]
        if fl:
            rec["floors"] = int(max(fl))
        if st := [lab(c) for c in item_ids(e, "P149")]:
            rec["style"] = st
        her = []
        for c in best(e, "P1435"):
            if not isinstance(val(c), dict) or qual_year(c, "P582"):
                continue  # ended (delisted)
            y = qual_year(c, "P580")
            her.append(f"{lab(val(c)['id'])} ({y})" if y else lab(val(c)["id"]))
        if her:
            rec["heritage"] = sorted(set(her), key=her.index)
        if nr := [val(c) for c in best(e, "P649")]:
            rec["nrhp_ref"] = nr[0]
        if ws := [val(c) for c in best(e, "P856")]:
            rec["website"] = ws[0]
        if t := enwiki(e):
            rec["wikipedia"] = "https://en.wikipedia.org/wiki/" + quote(t.replace(" ", "_"), safe="()_,'-.")
            if extracts.get(t):
                rec["extract"] = extracts[t]
        if em := [val(c) for c in best(e, "P455")]:
            rec["emporis_id"] = em[0]
        if ct := [val(c) for c in best(e, "P1305")]:
            rec["ctbuh_id"] = ct[0]
        rec["match"] = cand[k][q][1]
        if order[k][1:]:
            rec["also"] = [f"{o} {label(ents[o]) or ''}".strip() for o in order[k][1:]]
        buildings[str(p["index"])] = rec

    # keep the fields in FIELDS order
    buildings = {i: {f: r[f] for f in FIELDS if f in r} for i, r in buildings.items()}
    coverage = {f: sum(f in r for r in buildings.values()) for f in FIELDS}
    out = {
        "key": "wikidata",
        "title": "Wikidata and Wikipedia",
        "source": {"name": "Wikidata (Query Service and API); English Wikipedia article leads",
                   "url": "https://www.wikidata.org/",
                   "licence": "Wikidata CC0; Wikipedia extracts CC BY-SA 4.0",
                   "vintage": now.date().isoformat(),
                   "fetched": now.isoformat(timespec="seconds")},
        "fields": FIELDS,
        "buildings": dict(sorted(buildings.items(), key=lambda kv: int(kv[0]))),
        "missing": dict(sorted(missing.items(), key=lambda kv: int(kv[0]))),
        "coverage": coverage,
    }
    assert len(out["buildings"]) + len(out["missing"]) == n_b
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1))
    items = {r["qid"] for r in buildings.values()}
    print(f"wrote {OUT}: {len(buildings)} buildings matched ({len(items)} distinct items), "
          f"{len(missing)} missing, {time.time() - t0:.0f}s")
    print("coverage:", ", ".join(f"{f} {n}" for f, n in coverage.items()))


if __name__ == "__main__":
    main()
