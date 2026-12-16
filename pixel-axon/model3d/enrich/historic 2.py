"""Historic designations per building: the Philadelphia Register, local historic districts and the National Register.

    .venv/bin/python model3d/enrich/historic.py            # reads/writes data/center-city/model3d/enrich/

Input: <work>/enrich/_index.geojson (model3d/enrich_index.py). Output: <work>/enrich/historic.json, keyed by building
index, in the shared enrichment shape (key, title, source, fields, buildings, missing, coverage).

Sources (all public, no key), each queried with the footprints' envelope plus 200 m (outSR=4326, f=geojson, paged):
  - Philadelphia Historical Commission, on the City's ArcGIS Online (org fLeGjb7u4uXqeF9q):
      Historic_sites_PhilReg   one parcel polygon per property on the Philadelphia Register, individually designated
                               (IDesigDate1/2) or as part of a local historic district (District, DistrictDate)
      HistoricDistricts_Local  the local historic district boundaries and designation dates
  - National Park Service, NRHP spatial data (mapservices.nps.gov cultural_resources/nrhp_locations):
      layer 0 points, layer 1 polygons: individual listings (name, NRIS reference number, certification date, NHL flag)
      and the district records (used for district reference numbers and dates only, see below).
  - Pennsylvania SHPO, PA-SHARE public map (PASHAREMAPGUEST, via its ArcGIS Online item):
      layer 4 District Resource   National Register district boundaries (Eligibility = Listed)
      layer 2 Above Ground Resource the state's record for each surveyed building, with its National Register status

Why PA-SHARE for district boundaries: the NPS district polygons in Center City are 4-10 vertex "circumscribed"
shapes derived from the nominations' UTM points, and several are plainly wrong (the Center City West Commercial
Historic District polygon runs south to Washington Avenue; the Washington Square West one runs west to 20th Street;
the Rittenhouse one is a sliver). PA-SHARE carries the SHPO's digitized boundaries, including the boundary
increases NPS maps only as points. NPS still supplies each district's reference number and listing date by name.

Join (in metres, EPSG:26918):
  - Philadelphia Register parcels: a parcel counts for a footprint when it holds the footprint's representative point,
    covers half the footprint, or is itself half covered by the footprint (and that share is at least a tenth of the
    footprint, so a subway-entrance sliver inside a big building does not count).
  - Local, NRHP and PA-SHARE districts: the polygon covers the footprint's representative point. When no local
    district polygon does but the matched Register parcel names one, the parcel's district is used.
  - NRHP individual listings (identity, number, date, NHL flag always from NPS). NPS points are +/- 12 m at best and
    some in Center City are hundreds of metres off (WCAU Studios' sits on Arch Street), so each listing is placed by
    evidence, strong first:
      strong  the NPS polygon covers half the footprint; the PA-SHARE record of the same name (within NAME_M of the
              NPS location, or at the same street address) holds the footprint's representative point or half of it;
              the listing's street address matches the footprint's (same street, overlapping number range of the same
              parity: '1811 Chestnut St.' ~ '1811-19 Chestnut St'); the footprint's own name in the building index is
              the listing's (symmetric word match, within INDEX_NAME_M).
      weak    the NPS point inside the footprint, or within SNAP_M of it (buildings only); a point-like PA-SHARE
              record (< PA_POINTLIKE_M2) likewise; a building-sized PA-SHARE record lying mostly inside a footprint.
    With any strong evidence the listing takes exactly those footprints (weak evidence on them is noted as
    corroboration, weak-only footprints are dropped). Without, a weak footprint is kept when its street is the
    listing's, the listing has no street number, or NPS and PA-SHARE both put the listing there. For NPS polygon
    listings address and name only corroborate, so a same-named annex outside the drawn boundary is not counted.
  - PA-SHARE above-ground resources: the record holding the footprint's representative point or half of it, else a
    building-sized record lying mostly inside it; buildings before structures (subway stations), then by overlap;
    failing all, the record the footprint's NRHP listing was matched through. Demolished records are skipped.

Neither the City's nor NPS's layers say whether a building inside a district is contributing / significant (the
PHC district inventories and the NRHP nominations do, on paper). PA-SHARE's resource status is the nearest proxy
and is reported as is (pa_shpo_status), not turned into a contributing flag.
"""

from __future__ import annotations

import datetime as dt
import json
import math
import os
import re
import time
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np
import requests
import shapely
from pyproj import Transformer
from shapely.geometry import Point, shape
from shapely.strtree import STRtree

ROOT = Path(__file__).resolve().parents[2]  # pixel-axon/
SITE = os.environ.get("SITE", "center-city")
ENRICH = ROOT / "data" / SITE / "model3d" / "enrich"
INDEX = ENRICH / "_index.geojson"
OUT = ENRICH / "historic.json"

ORG = "https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services"
PHC_SITES = f"{ORG}/Historic_sites_PhilReg/FeatureServer/0"
PHC_DISTRICTS = f"{ORG}/HistoricDistricts_Local/FeatureServer/0"
NPS = "https://mapservices.nps.gov/arcgis/rest/services/cultural_resources/nrhp_locations/MapServer"
NPS_POINTS, NPS_POLYS = f"{NPS}/0", f"{NPS}/1"
PASHARE = ("https://utility.arcgis.com/usrsvcs/servers/e2b4a014dcae4d01b291ac828920aca9/rest/services/"
           "PASHAREMAPGUEST/MapServer")
PA_DISTRICTS, PA_RESOURCES = f"{PASHARE}/4", f"{PASHARE}/2"

UA = {"User-Agent": "clm-enrich/1.0"}
METRIC = "EPSG:26918"  # UTM 18N, the model's CRS
MARGIN_M = 200  # added around the footprints' bounds for the envelope queries
SNAP_M = 10.0  # a point this close to a building footprint (and inside none) counts as weak evidence for it
NAME_M = 150.0  # a PA-SHARE record of the same name must lie this close to the NPS location (or share its address)
INDEX_NAME_M = 300.0  # a footprint whose index name is the listing's must lie this close to the NPS / PA-SHARE location
NAME_MIN = 0.75  # share of the shorter name's words found in the other, to call two names the same property
PA_POINTLIKE_M2 = 50.0  # PA-SHARE polygons smaller than this are geocoded points drawn as squares
PA_STATUS_RANK = {"NHL": 6, "Listed": 5, "Keeper DOE - E": 4, "Eligible": 3, "Undetermined": 2, "Keeper DOE - N": 1,
                  "Not Eligible": 0}  # breaks ties between PA-SHARE records standing equally for one footprint
TZ = ZoneInfo("America/New_York")

session = requests.Session()
session.headers.update(UA)


# ---------------------------------------------------------------- fetching

def get_json(url: str, params: dict, tries: int = 6) -> dict:
    for k in range(tries):
        try:
            r = session.get(url, params=params, timeout=120)
            r.raise_for_status()
            j = r.json()
            if isinstance(j, dict) and "error" in j:
                raise RuntimeError(f"{url}: {j['error']}")
            return j
        except (requests.RequestException, ValueError, RuntimeError) as e:
            if k == tries - 1:
                raise
            wait = 2 ** k
            print(f"  retry {k + 1} in {wait}s: {e}")
            time.sleep(wait)
    raise AssertionError


def query_all(layer: str, env: tuple, fields: str = "*", oid: str = "OBJECTID", page: int = 1000) -> list[dict]:
    """Every feature of the layer intersecting the envelope, as GeoJSON features (EPSG:4326), paged."""
    out, offset = [], 0
    while True:
        j = get_json(f"{layer}/query", {
            "where": "1=1", "geometry": ",".join(f"{v:.6f}" for v in env), "geometryType": "esriGeometryEnvelope",
            "inSR": 4326, "spatialRel": "esriSpatialRelIntersects", "outFields": fields, "outSR": 4326,
            "orderByFields": oid, "resultOffset": offset, "resultRecordCount": page, "f": "geojson"})
        feats = j.get("features", [])
        out += feats
        more = (j.get("properties") or {}).get("exceededTransferLimit") or j.get("exceededTransferLimit")
        if not feats or (len(feats) < page and not more):
            return out
        offset += len(feats)


def layer_info(layer: str) -> dict:
    return get_json(layer, {"f": "json"})


def iso_from_ms(ms) -> str | None:
    if ms is None:
        return None
    return dt.datetime.fromtimestamp(ms / 1000, tz=TZ).date().isoformat()


def iso_from_mdy(s) -> str | None:
    """'4/28/1970' -> '1970-04-28'."""
    if not s:
        return None
    m = re.match(r"\s*(\d{1,2})/(\d{1,2})/(\d{4})", str(s))
    if not m:
        return str(s).strip() or None
    mo, d, y = map(int, m.groups())
    return f"{y:04d}-{mo:02d}-{d:02d}"


def nps_date(s) -> str | None:
    """NPS CertDate is 'YYYY-MM-' (day withheld): keep year and month."""
    if not s:
        return None
    m = re.match(r"(\d{4})-(\d{2})", s)
    return f"{m.group(1)}-{m.group(2)}" if m else s


# ---------------------------------------------------------------- addresses

DIRS = {"NORTH": "N", "SOUTH": "S", "EAST": "E", "WEST": "W", "N": "N", "S": "S", "E": "E", "W": "W"}
SUFFIX = {"STREET": "ST", "ST": "ST", "STS": "ST", "AVENUE": "AVE", "AVE": "AVE", "BOULEVARD": "BLVD", "BLVD": "BLVD",
          "PLACE": "PL", "PL": "PL", "SQUARE": "SQ", "SQ": "SQ", "PARKWAY": "PKWY", "PKWY": "PKWY", "LANE": "LN",
          "LN": "LN", "ROAD": "RD", "RD": "RD", "TERRACE": "TER", "TER": "TER", "COURT": "CT", "CT": "CT"}
NUM_RE = re.compile(r"^(\d+)[A-Z]?(?:\s*(?:-+|\s|&)\s*(\d+)[A-Z]?)?\s+([A-Z].*)$")


def norm_street(s: str) -> tuple[str | None, str] | None:
    toks = re.sub(r"[^A-Z0-9 ]", " ", s.upper()).split()
    toks = [t for t in toks if t not in ("OF", "THE")]
    if not toks:
        return None
    d = None
    if len(toks) > 1 and toks[0] in DIRS:
        d, toks = DIRS[toks[0]], toks[1:]
    if toks and toks[-1] in SUFFIX:
        toks[-1] = SUFFIX[toks[-1]]
    return d, " ".join(toks)


def parse_address(text: str | None) -> list[tuple[int, int, str | None, str]]:
    """'237-241 S. 21st St., 2049 Locust St.' -> [(237, 241, 'S', '21ST ST'), (2049, 2049, None, 'LOCUST ST')]."""
    if not text:
        return []
    out = []
    t = text.upper().replace("–", "-").replace("—", "-")
    t = re.sub(r"\s*(#|UNIT|APT|STE|SUITE)\b.*$", "", t)
    for part in re.split(r"[,;]", t):
        part = part.strip().rstrip(".")
        m = NUM_RE.match(part)
        if not m:
            continue
        lo_s, hi_s, street = m.groups()
        lo = int(lo_s)
        hi = lo
        if hi_s:
            if len(hi_s) < len(lo_s):  # '123-51' means 123-151
                hi = int(lo_s[: len(lo_s) - len(hi_s)] + hi_s)
                if hi < lo:
                    hi += 10 ** len(hi_s)
            else:
                hi = int(hi_s)
            if hi < lo or hi - lo > 400:
                hi = lo
        st = norm_street(street)
        if st:
            out.append((lo, hi, st[0], st[1]))
    return out


def address_match(a: list, b: list) -> bool:
    for lo1, hi1, d1, s1 in a:
        for lo2, hi2, d2, s2 in b:
            if s1 != s2 or (d1 and d2 and d1 != d2):
                continue
            if lo1 % 2 != lo2 % 2:
                continue
            x, y = max(lo1, lo2), min(hi1, hi2)
            if x % 2 != lo1 % 2:
                x += 1
            if x <= y:
                return True
    return False


# ---------------------------------------------------------------- geometry

to_m = Transformer.from_crs("EPSG:4326", METRIC, always_xy=True)


def project(g):
    return shapely.transform(g, lambda xy: np.column_stack(to_m.transform(xy[:, 0], xy[:, 1])))


def geom_m(feat):
    if not feat.get("geometry"):
        return None
    g = project(shape(feat["geometry"]))
    if not g.is_valid:
        g = shapely.make_valid(g)
    return None if g.is_empty else g


def clean_district(name: str) -> str:
    """'Rittenhouse Historic District Boundary Increase' -> 'Rittenhouse Historic District'."""
    n = re.sub(r"\s*\(?\b(Additional Information|Boundary Increase|Boundary Decrease)\b.*$", "", name).strip()
    return n or name


def name_key(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", name.lower()).strip()


NAME_STOP = {"the", "of", "and", "philadelphia", "inc", "co"}


def name_tokens(name: str) -> set[str]:
    s = name.lower().replace("&", " and ")
    s = re.sub(r"\b((?:[a-z]\.\s?){2,})", lambda m: re.sub(r"[.\s]", "", m.group(1)) + " ", s)  # W.C.A.U. -> wcau
    toks = re.sub(r"[^a-z0-9]+", " ", s).split()
    return {t for t in toks if len(t) > 1 and t not in NAME_STOP}


def best_named(toks: set[str], cands, key, symmetric: bool = False) -> list:
    """The candidates whose name is the same property's: most of the shorter name's words appear in the other
    ('Land Title Building' ~ 'Land Title Building & Annex'; with symmetric, most of each name's words appear in the
    other, so 'Two Logan Square' is not 'Logan Square'), at least two words shared unless the names are equal, and
    among those only the closest (by Jaccard), so 'Rittenhouse Square' loses to '1900 Rittenhouse Square Apartments'
    when the listing is the apartments."""
    scored = []
    for c in cands:
        t = key(c)
        inter = toks & t
        share = len(inter) / (max if symmetric else min)(len(toks), len(t)) if inter else 0
        if share < NAME_MIN or (len(inter) < 2 and toks != t):
            continue
        scored.append((len(inter) / len(toks | t), c))
    best = max((s for s, _ in scored), default=None)
    return [c for s, c in scored if s == best]


def joined(values) -> str | None:
    vs = list(dict.fromkeys(v for v in values if v))
    return "; ".join(vs) if vs else None


# ---------------------------------------------------------------- main

def main() -> None:
    fc = json.loads(INDEX.read_text())
    feats = sorted(fc["features"], key=lambda f: f["properties"]["index"])
    n = len(feats)
    assert [f["properties"]["index"] for f in feats] == list(range(n)), "index must run 0..n-1"
    fps_ll = [shape(f["geometry"]) for f in feats]
    x0, y0, x1, y1 = shapely.total_bounds(np.array(fps_ll, dtype=object))
    lat = (y0 + y1) / 2
    dlat = MARGIN_M / 111_320
    dlon = MARGIN_M / (111_320 * math.cos(math.radians(lat)))
    env = (x0 - dlon, y0 - dlat, x1 + dlon, y1 + dlat)
    print(f"{n} buildings; envelope {tuple(round(v, 5) for v in env)}")

    fps = []
    for g in fps_ll:
        g = project(g)
        fps.append(g if g.is_valid else shapely.make_valid(g))
    reps = [g.representative_point() for g in fps]
    addrs = [parse_address(f["properties"].get("address")) for f in feats]
    fp_tree = STRtree(fps)

    # ---- fetch
    print("fetching Philadelphia Register sites ...")
    phc_sites = query_all(PHC_SITES, env, "loc,idesigdate1,idesigdate2,district,ddesigdate,districtdesdate,objectid",
                          oid="objectid", page=2000)
    print(f"  {len(phc_sites)} parcels")
    print("fetching local historic districts ...")
    phc_dists = query_all(PHC_DISTRICTS, env, "name,designated,designated1,objectid", oid="objectid", page=2000)
    print(f"  {len(phc_dists)} districts: {', '.join(f['properties']['name'] for f in phc_dists)}")
    nps_fields = ("OBJECTID,NRIS_Refnum,RESNAME,ResType,Address,CertDate,Is_NHL,STATUS,IS_EXTANT,EDIT_DATE,NARA_URL,"
                  "CONSTRANT")
    print("fetching NRHP points and polygons (NPS) ...")
    nps_pts = query_all(NPS_POINTS, env, nps_fields, page=1000)
    nps_polys = query_all(NPS_POLYS, env, nps_fields, page=1000)
    print(f"  {len(nps_pts)} points, {len(nps_polys)} polygons")
    print("fetching PA-SHARE districts and above-ground resources ...")
    pa_dists = query_all(PA_DISTRICTS, env, "OBJECTID,EntityNum,EntityName,Eligibility,ViewDetails", page=1000)
    pa_res = query_all(PA_RESOURCES, env, "OBJECTID,EntityNum,EntityName,ResourceAddress,ResourceClassification,"
                                          "Eligibility,ViewDetails", page=1000)
    print(f"  {len(pa_dists)} districts, {len(pa_res)} above-ground resources")

    info_sites, info_dists = layer_info(PHC_SITES), layer_info(PHC_DISTRICTS)
    phc_edit = max(filter(None, [(info_sites.get("editingInfo") or {}).get("lastEditDate"),
                                 (info_dists.get("editingInfo") or {}).get("lastEditDate")]), default=None)

    out: dict[int, dict] = {i: {} for i in range(n)}

    # ---- Philadelphia Register parcels
    sites = [(geom_m(f), f["properties"]) for f in phc_sites]
    sites = [(g, p) for g, p in sites if g is not None]
    s_tree = STRtree([g for g, _ in sites])
    site_hits: dict[int, list] = {}
    for i, fp in enumerate(fps):
        hits = []
        for k in s_tree.query(fp, predicate="intersects"):
            g, p = sites[k]
            ov = fp.intersection(g).area
            f_fp = ov / fp.area if fp.area else 0
            f_p = ov / g.area if g.area else 0
            if g.covers(reps[i]) or f_fp >= 0.5 or (f_p >= 0.5 and f_fp >= 0.1):
                hits.append((ov, p))
        hits.sort(key=lambda h: -h[0])
        site_hits[i] = [p for _, p in hits]

    # ---- local historic districts
    ldists = [(geom_m(f), f["properties"]) for f in phc_dists]
    ldists = [(g, p) for g, p in ldists if g is not None]
    l_tree = STRtree([g for g, _ in ldists])
    n_local_from_parcel = 0
    for i, fp in enumerate(fps):
        hits = out[i]
        ps = site_hits[i]
        hits["on_philadelphia_register"] = bool(ps)
        indiv = [p for p in ps if p.get("idesigdate1") or p.get("idesigdate2")]
        hits["phila_register_individual"] = bool(indiv)
        if ps:
            hits["phila_register_address"] = joined((p.get("loc") or "").strip() for p in ps)
        if indiv:
            d1 = sorted(filter(None, (iso_from_mdy(p.get("idesigdate1")) for p in indiv)))
            d2 = sorted(filter(None, (iso_from_mdy(p.get("idesigdate2")) for p in indiv)))
            if d1:
                hits["phila_register_designated"] = d1[0]
            if d2:
                hits["phila_register_designated_2"] = d2[-1]
        names, dates = [], []
        for k in l_tree.query(reps[i], predicate="intersects"):
            g, p = ldists[k]
            if g.covers(reps[i]):
                names.append(p["name"])
                date = iso_from_mdy(p.get("designated1")) or iso_from_ms(p.get("designated"))
                if not date:  # the polygon has none: the parcel record of the same district may (Automobile Row)
                    date = next((iso_from_mdy(q.get("districtdesdate")) or iso_from_ms(q.get("ddesigdate"))
                                 for q in ps if q.get("district") and p["name"].startswith(q["district"])), None)
                dates.append(date)
        if not names:  # the parcel record names a district the polygons miss (edge of a boundary)
            for p in ps:
                if p.get("district"):
                    names.append(p["district"])
                    dates.append(iso_from_mdy(p.get("districtdesdate")) or iso_from_ms(p.get("ddesigdate")))
            n_local_from_parcel += bool(names)
        hits["in_local_historic_district"] = bool(names)
        if names:
            hits["local_historic_district"] = joined(names)
            if any(dates):
                hits["local_historic_district_designated"] = joined(dates)

    # ---- NRHP: NPS records
    def listed(p):
        return (p.get("STATUS") or "Listed").lower() == "listed" and (p.get("IS_EXTANT") or "").lower() != "false"

    def is_district(p):
        return (p.get("ResType") or "").lower() == "district" or "historic district" in (p.get("RESNAME") or "").lower()

    nps_district_by_key: dict[str, dict] = {}
    for f in nps_pts + nps_polys:
        p = f["properties"]
        if is_district(p) and listed(p):
            nps_district_by_key.setdefault(name_key(p["RESNAME"]), p)
    poly_refs = set()
    indiv: list[tuple[str, object, dict]] = []  # (kind, metric geometry, props)
    for f in nps_polys:
        p = f["properties"]
        if is_district(p) or not listed(p):
            continue
        g = geom_m(f)
        if g is not None:
            indiv.append(("polygon", g, p))
            poly_refs.add(p["NRIS_Refnum"])
    for f in nps_pts:
        p = f["properties"]
        if is_district(p) or not listed(p) or p["NRIS_Refnum"] in poly_refs:
            continue
        g = geom_m(f)
        if g is not None:
            indiv.append(("point", g, p))

    # PA-SHARE's own records for listed resources, to locate NPS listings by name
    pa_named = []
    for f in pa_res:
        p = f["properties"]
        if (p.get("Eligibility") or "") in ("Listed", "NHL") and p.get("EntityName"):
            g = geom_m(f)
            if g is not None:
                pa_named.append((g, p, name_tokens(p["EntityName"])))
    fp_names = [name_tokens(f["properties"].get("name") or "") for f in feats]

    def near_footprint(g) -> tuple[int, str] | None:
        """The footprint holding a point-like geometry, or the nearest within SNAP_M."""
        inside = [int(i) for i in fp_tree.query(g, predicate="intersects")]
        if inside:
            return inside[0], "inside footprint"
        i = int(fp_tree.nearest(g))
        d = fps[i].distance(g)
        return (i, f"{d:.0f} m from footprint") if d <= SNAP_M else None

    nr_hits: dict[int, list] = {i: [] for i in range(n)}  # (props, method)
    listing_pa: dict[int, dict] = {}  # footprint -> the PA-SHARE record its NRHP listing was found through
    listing_log = []
    for kind, g, p in indiv:
        strong: dict[int, list[str]] = {}
        weak: dict[int, list[str]] = {}

        def add(d, i, how):
            d.setdefault(int(i), [])
            if how not in d[int(i)]:
                d[int(i)].append(how)

        la = parse_address(p.get("Address"))
        toks = name_tokens(p["RESNAME"])
        # 1. NPS polygon
        if kind == "polygon":
            for i in fp_tree.query(g, predicate="intersects"):
                if fps[i].area and fps[i].intersection(g).area / fps[i].area >= 0.5:
                    add(strong, i, "NPS polygon")
        # 2. the PA-SHARE record of the same name, near the NPS location or at the same street address
        cands = [(pg, pp, t) for pg, pp, t in pa_named
                 if pg.distance(g) <= NAME_M or address_match(parse_address(pp.get("ResourceAddress")), la)]
        pa_recs = [(pg, pp) for pg, pp, _ in best_named(toks, cands, lambda c: c[2])]
        for pg, pp in pa_recs:
            if pg.area < PA_POINTLIKE_M2:  # a geocoded point drawn as a small square
                hit = near_footprint(pg)
                if hit:
                    add(weak, hit[0], f"PA-SHARE point {hit[1]}")
                continue
            for i in fp_tree.query(pg, predicate="intersects"):
                ov = fps[i].intersection(pg).area
                if ov >= 0.5 * fps[i].area or pg.covers(reps[i]):
                    add(strong, i, "PA-SHARE record")
                elif ov >= 0.5 * pg.area:
                    add(weak, i, "PA-SHARE record inside footprint")
        # 3. the listing's street address(es); 4. the footprint's own name in the building index. Where NPS drew
        # the boundary (polygon listings) these only corroborate: a same-named annex outside it is not listed.
        bounded = kind == "polygon"
        if la:
            for i in range(n):
                if addrs[i] and address_match(addrs[i], la):
                    add(weak if bounded else strong, i, "address")
        anchors = [g] + [pg for pg, _ in pa_recs]
        near_named = [i for i in range(n) if fp_names[i] and min(fps[i].distance(a) for a in anchors) <= INDEX_NAME_M]
        for i in best_named(toks, near_named, lambda i: fp_names[i], symmetric=True):
            add(weak if bounded else strong, i, "building name")
        # 5. the bare NPS point (snapped from the street only for buildings, not squares or sites)
        if kind == "point":
            hit = near_footprint(g)
            if hit and (hit[1] == "inside footprint" or (p.get("ResType") or "").lower() == "building"):
                add(weak, hit[0], f"NPS point {hit[1]}")
        # strong evidence wins; weak evidence alone only when the footprint's street is the listing's, the listing
        # gives no street number to check against, or NPS and PA-SHARE independently put it in the same footprint
        dropped = []
        matched = {i: list(h) for i, h in strong.items()}
        for i, hows in weak.items():
            if strong:
                if i in matched:  # corroboration
                    matched[i] += [re.sub(r" (inside footprint|\d+ m from footprint)$", "", h) for h in hows]
                else:
                    dropped.append(i)
            elif (not la or any(s[3] in {t[3] for t in la} for s in addrs[i])
                  or len({h.split(" ")[0] for h in hows} & {"NPS", "PA-SHARE"}) == 2):
                matched[i] = hows
            else:
                dropped.append(i)
        for i, hows in matched.items():
            nr_hits[i].append((p, " + ".join(dict.fromkeys(hows))))
            if pa_recs:
                listing_pa.setdefault(i, pa_recs[0][1])
        listing_log.append((p["NRIS_Refnum"], p["RESNAME"], p.get("Address"), kind,
                            sorted((i, feats[i]["properties"]["address"], "+".join(h)) for i, h in matched.items()),
                            [(i, feats[i]["properties"]["address"]) for i in dropped],
                            [pp["EntityName"] for _, pp in pa_recs]))

    for i in range(n):
        hs = sorted(nr_hits[i], key=lambda h: h[0].get("CertDate") or "")
        out[i]["nrhp_listed"] = bool(hs)
        out[i]["nrhp_nhl"] = any((p.get("Is_NHL") or "").upper() == "X" for p, _ in hs)
        if hs:
            out[i]["nrhp_name"] = joined(p["RESNAME"] for p, _ in hs)
            out[i]["nrhp_refnum"] = joined(p["NRIS_Refnum"] for p, _ in hs)
            out[i]["nrhp_listed_date"] = joined(nps_date(p.get("CertDate")) for p, _ in hs)
            out[i]["nrhp_match"] = joined(how for _, how in hs)

    # ---- NRHP districts: PA-SHARE boundaries, NPS reference numbers
    pdists = []
    for f in pa_dists:
        p = f["properties"]
        nm = p.get("EntityName") or ""
        if (p.get("Eligibility") or "") != "Listed" or "historic district" not in nm.lower():
            continue
        g = geom_m(f)
        if g is not None:
            pdists.append((g, p))
    pd_tree = STRtree([g for g, _ in pdists])
    unmatched_refs = set()
    for i in range(n):
        names, refs, dates = [], [], []
        for k in pd_tree.query(reps[i], predicate="intersects"):
            g, p = pdists[k]
            if not g.covers(reps[i]):
                continue
            raw = p["EntityName"]
            base = clean_district(raw)
            names.append(base)
            rec = nps_district_by_key.get(name_key(raw)) or nps_district_by_key.get(name_key(base))
            if rec:
                refs.append(rec["NRIS_Refnum"])
                dates.append(nps_date(rec.get("CertDate")))
            else:
                unmatched_refs.add(raw)
        out[i]["in_nrhp_district"] = bool(names)
        if names:
            out[i]["nrhp_district"] = joined(names)
            if refs:
                out[i]["nrhp_district_refnum"] = joined(refs)
                out[i]["nrhp_district_listed"] = joined(dates)

    # ---- PA-SHARE above-ground resource status: the record standing for the footprint (holding its representative
    # point or half of it, else a building-sized record lying mostly inside it), buildings before structures, then by
    # share of the footprint covered (in tenths), then the stronger status (City Hall's NHL record over the
    # same-shaped City Hall subway station record); failing that, the record the NRHP listing was matched through
    pres = [(geom_m(f), f["properties"]) for f in pa_res if (f["properties"].get("Eligibility") or "") != "Demolished"]
    pres = [(g, p) for g, p in pres if g is not None]
    pr_tree = STRtree([g for g, _ in pres])
    n_pa_from_listing = 0
    for i, fp in enumerate(fps):
        cands = []
        for k in pr_tree.query(fp, predicate="intersects"):
            g, p = pres[k]
            ov = fp.intersection(g).area
            holds = g.covers(reps[i]) or ov >= 0.5 * fp.area
            if holds or (g.area >= PA_POINTLIKE_M2 and ov >= 0.5 * g.area):
                share = round(ov / fp.area, 1) if fp.area else 0  # near-equal overlaps tie, then status decides
                cands.append(((holds, (p.get("ResourceClassification") or "") == "Building", share,
                               PA_STATUS_RANK.get(p.get("Eligibility") or "", -1), ov), p))
        best = max(cands, key=lambda c: c[0])[1] if cands else listing_pa.get(i)
        if best is not None and not cands:
            n_pa_from_listing += 1
        if best:
            out[i]["pa_shpo_status"] = best.get("Eligibility")
            out[i]["pa_shpo_resource"] = best.get("EntityNum")
            if best.get("ViewDetails"):
                out[i]["pa_shpo_url"] = best["ViewDetails"]

    # ---- write
    fields = {
        "on_philadelphia_register": {
            "label": "On the Philadelphia Register of Historic Places",
            "note": "True when the footprint sits on a parcel the Historical Commission lists on the Register, either "
                    "individually designated or as part of a local historic district. Match: the Register parcel holds "
                    "the footprint's representative point, covers half the footprint, or is half covered by it (that "
                    "half being at least a tenth of the footprint, so a subway-entrance sliver inside a big building "
                    "does not count)."},
        "phila_register_individual": {
            "label": "Individually designated (Philadelphia Register)",
            "note": "The matched Register parcel carries an individual designation date (IDesigDate1/2)."},
        "phila_register_address": {"label": "Register listing address",
                                   "note": "The Register's own address (Loc) for each matched parcel."},
        "phila_register_designated": {"label": "Individual designation date", "unit": "date"},
        "phila_register_designated_2": {
            "label": "Later designation date", "unit": "date",
            "note": "The layer's second individual date (IDesigDate2); the layer does not say what it covers "
                    "(often an interior or an amended nomination)."},
        "in_local_historic_district": {"label": "In a local historic district (Philadelphia Historical Commission)"},
        "local_historic_district": {
            "label": "Local historic district",
            "note": "The HistoricDistricts_Local polygon covering the footprint's representative point; where none "
                    "does but the matched Register parcel names a district, that name. Absent = none."},
        "local_historic_district_designated": {"label": "District designation date", "unit": "date"},
        "nrhp_listed": {
            "label": "Individually listed on the National Register of Historic Places",
            "note": "Listing identity from the NPS NRHP spatial data; location by evidence, because NPS points are "
                    "+/- 12 m at best and some here are hundreds of metres off. Strong: the NPS polygon covers half "
                    "the footprint; PA-SHARE's record of the same name holds it; the listing's street address matches "
                    "the footprint's (same street, overlapping number range); the footprint's own index name is the "
                    f"listing's. Weak (NPS point inside or within {SNAP_M:.0f} m, point-like PA-SHARE record) counts "
                    "only when nothing strong exists and the street agrees or NPS and PA-SHARE agree. See nrhp_match. "
                    "Includes buildings inside a listed site (the Rittenhouse Square maintenance building). District "
                    "membership is in_nrhp_district, not this."},
        "nrhp_name": {"label": "National Register listing name"},
        "nrhp_refnum": {"label": "NRHP reference number"},
        "nrhp_listed_date": {"label": "NRHP listing date", "unit": "year-month",
                             "note": "NPS certification date; the day is withheld in the data."},
        "nrhp_nhl": {"label": "National Historic Landmark",
                     "note": "The matched individual NRHP listing is flagged as an NHL (Is_NHL)."},
        "nrhp_match": {"label": "How the NRHP listing was matched"},
        "in_nrhp_district": {"label": "In a National Register historic district"},
        "nrhp_district": {
            "label": "National Register historic district",
            "note": "PA-SHARE (PA SHPO) district boundaries with status Listed, covering the footprint's "
                    "representative point; boundary increases are folded into their parent district's name. NPS's own "
                    "district polygons here are crude circumscribed shapes and were not used. Absent = none."},
        "nrhp_district_refnum": {"label": "District NRHP reference number",
                                 "note": "From the NPS district record of the same name (the boundary increase's own "
                                         "number where it has one)."},
        "nrhp_district_listed": {"label": "District NRHP listing date", "unit": "year-month"},
        "pa_shpo_status": {
            "label": "PA SHPO resource status",
            "note": "Eligibility of the PA-SHARE above-ground resource record standing for the footprint (holding "
                    "its representative point or half of it, else a building-sized record mostly inside it, buildings "
                    "before structures; failing that, the record its NRHP listing was matched through): Listed, NHL, "
                    "Eligible, Keeper DOE, Not Eligible, Undetermined. Inside a listed district a building recorded "
                    "as Listed was usually inventoried as contributing, but PA-SHARE's public layer does not say "
                    "contributing / non-contributing, so this is not a contributing flag. Neither the City nor NPS "
                    "layers carry a contributing / significant classification. Absent = no PA-SHARE record."},
        "pa_shpo_resource": {"label": "PA-SHARE resource number"},
        "pa_shpo_url": {"label": "PA-SHARE record"},
    }
    buildings = {str(i): {k: v for k, v in out[i].items() if v is not None} for i in range(n)}
    missing: dict[str, str] = {}
    coverage = {k: sum(1 for b in buildings.values() if b.get(k) is not None) for k in fields}

    nps_edit = max((f["properties"].get("EDIT_DATE") or 0) for f in nps_pts + nps_polys) or None
    constraint = next((f["properties"].get("CONSTRANT") for f in nps_pts + nps_polys
                       if f["properties"].get("CONSTRANT")), None)
    today = dt.datetime.now(TZ).date().isoformat()
    doc = {
        "key": "historic",
        "title": "Historic designations",
        "source": {
            "name": "Philadelphia Historical Commission: Philadelphia Register of Historic Places and local historic "
                    "districts (City of Philadelphia ArcGIS Online: Historic_sites_PhilReg, HistoricDistricts_Local); "
                    "National Park Service: National Register of Historic Places spatial data (nrhp_locations); "
                    "Pennsylvania SHPO (PHMC) PA-SHARE: National Register district boundaries and resource status",
            "url": " ; ".join([PHC_SITES, PHC_DISTRICTS, NPS, PASHARE]),
            "licence": "City of Philadelphia open data, provided as is; NPS NRHP spatial data, U.S. federal public "
                       f"domain{f' (use constraint: {constraint})' if constraint else ''}; PA-SHARE public guest map "
                       "(PHMC), public information, provided as is",
            "vintage": f"Philadelphia Register layers last edited {iso_from_ms(phc_edit) or 'unknown'}; NPS NRHP "
                       f"records edited through {iso_from_ms(nps_edit) or 'unknown'}; PA-SHARE live as fetched",
            "fetched": today,
        },
        "fields": fields,
        "buildings": buildings,
        "missing": missing,
        "coverage": coverage,
    }
    OUT.write_text(json.dumps(doc, indent=1, ensure_ascii=False))

    # ---- report
    def cnt(k):
        return sum(1 for b in buildings.values() if b.get(k) is True)
    print(f"wrote {OUT}")
    print(f"  on Philadelphia Register {cnt('on_philadelphia_register')}"
          f" (individual {cnt('phila_register_individual')}),"
          f" local district {cnt('in_local_historic_district')} ({n_local_from_parcel} via parcel record),"
          f" NRHP individual {cnt('nrhp_listed')} (NHL {cnt('nrhp_nhl')}), NRHP district {cnt('in_nrhp_district')},"
          f" PA-SHARE record {coverage['pa_shpo_status']} ({n_pa_from_listing} via the NRHP listing)")
    for k in ("local_historic_district", "nrhp_district", "pa_shpo_status"):
        vals: dict[str, int] = {}
        for b in buildings.values():
            if b.get(k):
                vals[b[k]] = vals.get(b[k], 0) + 1
        print(f"  {k}: {vals}")
    if unmatched_refs:
        print(f"  PA-SHARE districts with no NPS record by name: {sorted(unmatched_refs)}")
    print("  NRHP individual listings -> buildings:")
    for ref, nm, ad, kind, ms, dropped, pa in sorted(listing_log, key=lambda r: r[1]):
        print(f"    {ref} {nm} [{ad}] ({kind}; PA-SHARE {pa or '-'}): {ms if ms else '-- none in the model'}"
              + (f"  dropped point match {dropped}" if dropped else ""))


if __name__ == "__main__":
    main()
