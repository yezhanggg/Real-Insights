"""The street network of the box + margin as a lane graph, for the browser simulation and the volume model.

    SITE=center-city /opt/anaconda3/envs/geospatial/bin/python model3d/mobility/graph.py

Inputs (model-raw/mobility/, see fetch.py): OSM highways, signals, crossings, footways and turn restrictions;
the City's curbs (drivable pavement), street centreline, intersection controls and bike network; the 2024
lidar ground (model3d/frame.py dtm_at) inside the box and the USGS 3DEP DEM outside it.

Builds, in the local frame (metres, east/north from the box centre; see common.py):
  nodes      graph nodes: OSM nodes where drivable ways meet, way ends, and gateway points where a way
             leaves the extent (box + MARGIN). Control: signal / all-way stop / stop / none, with its source
             (City Intersection_Controls by its centreline node, else OSM within SNAP_CTRL m).
  edges      undirected street pieces between nodes (one OSM way piece each): centreline, kerb-to-kerb width
             and centre offset measured on the City curb polygon, the City centreline seg_id it matches.
  links      directed edges: lanes (OSM lanes, lanes:forward/backward, else a default by class, flagged),
             lane width, speed, class, bike facility; each lane's centreline offset inside the kerbs and
             trimmed back from the intersections; heights per vertex.
  turns      lane-to-lane connectors through each node (OSM turn:lanes where tagged, else rightmost lane turns
             right, leftmost left, all go straight), OSM turn restrictions applied; quadratic curves.
  signals    signalised nodes with two assumed phase groups of approaches (by axis).
  crossings  OSM crossing ways (footway=crossing) with the edge they cross and their control.
  walk       the pedestrian graph: OSM sidewalks, crossings, footways, pedestrian streets, paths and steps
             (OSM maps the Center City sidewalks; the City sidewalk polygon from ground.streets() is the check).
  bike       bike facility per link from the City bike network (type, flow), OSM cycleway tags as second source.
  gateways   where links cross the extent edge (vehicles) and where walkways cross the walk extent.
  polygons   one road polygon per edge (its share of the City curb polygon), for street edits (workstream D).

Writes data/<site>/model3d/mobility/graph.json (full precision) and graph_report.json.
"""

from __future__ import annotations

import json
import math
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely
import shapely.ops
from shapely.geometry import LineString, Point, box as sbox

sys.path.insert(0, str(Path(__file__).resolve().parent))
from _lib import EXT, HALF, MRAW, MWORK, lonlat_to_local, norm_street, save_json  # noqa: E402

DRIVE = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street",
         "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link", "service", "busway"}
WALK = {"footway", "pedestrian", "path", "steps", "living_street"}
DEFAULT_LANES = {"motorway": 2, "trunk": 2, "primary": 2, "secondary": 1, "tertiary": 1, "unclassified": 1,
                 "residential": 1, "living_street": 1, "service": 1, "busway": 1}  # per direction
DEFAULT_SPEED_MPH = {"motorway": 50, "trunk": 40, "motorway_link": 25, "trunk_link": 25, "service": 10,
                     "living_street": 10}
LANE_W = 3.0  # m, nominal lane width (the plan's fit check is lanes x 3 m within the kerbs)
LANE_W_MIN = 2.4
STATION = 8.0  # m between width samples
SNAP_CTRL = 30.0  # m, OSM signal / City control to a graph node
WALK_EXT = HALF + 60.0  # m: pedestrians live in the box and a little beyond it
LIFT_ROAD = 0.03
LIFT_WALK = 0.15  # the sidewalk is raised 15 cm (ground.py CURB)


# ---------------------------------------------------------------- heights
class Heights:
    """Lidar DTM inside the box (+ its 20 m pad); the 3DEP DEM outside, shifted onto the lidar at the box edge."""

    def __init__(self):
        from frame import dtm_at, ground_min

        self.dtm_at = dtm_at
        self.g0 = ground_min()
        self.inner = HALF + 18.0
        import rasterio

        with rasterio.open(MRAW / "dem_3dep_5m.tif") as src:
            self.dem = src.read(1).astype(float)
            self.tr = src.transform
        from _lib import CX, CY
        from common import vector_shift

        self.cx, self.cy = CX - vector_shift()[0], CY - vector_shift()[1]
        # offset DEM -> lidar on a ring just inside the pad
        s = np.linspace(-HALF, HALF, 200)
        e = np.r_[s, s, np.full(200, -HALF), np.full(200, HALF)]
        n = np.r_[np.full(200, -HALF), np.full(200, HALF), s, s]
        self.off = float(np.median(dtm_at(e, n) - self._dem(e, n)))

    def _dem(self, e, n):
        from scipy import ndimage

        x, y = np.asarray(e) + self.cx, np.asarray(n) + self.cy
        col = (x - self.tr.c) / self.tr.a - 0.5
        row = (y - self.tr.f) / self.tr.e - 0.5
        return ndimage.map_coordinates(self.dem, [np.atleast_1d(row), np.atleast_1d(col)], order=1, mode="nearest")

    def __call__(self, e, n) -> np.ndarray:
        e, n = np.atleast_1d(np.asarray(e, float)), np.atleast_1d(np.asarray(n, float))
        z = self._dem(e, n) + self.off
        inside = (np.abs(e) <= self.inner) & (np.abs(n) <= self.inner)
        if inside.any():
            z[inside] = self.dtm_at(e[inside], n[inside])
        return z - self.g0  # y above ground_min, as the web files


# ---------------------------------------------------------------- OSM
def load_osm():
    d = json.loads((MRAW / "osm_mobility.json").read_text())
    nodes, ways, rels = {}, [], []
    for el in d["elements"]:
        if el["type"] == "node":
            nodes[el["id"]] = el
        elif el["type"] == "way":
            ways.append(el)
        elif el["type"] == "relation":
            rels.append(el)
    return d, nodes, ways, rels


def way_local(w) -> np.ndarray:
    g = w["geometry"]
    lon = np.array([p["lon"] for p in g])
    lat = np.array([p["lat"] for p in g])
    e, n = lonlat_to_local(lon, lat)
    return np.c_[e, n]


def parse_int(v):
    try:
        return int(float(str(v).split(";")[0]))
    except (TypeError, ValueError):
        return None


def parse_mph(v):
    if not v:
        return None
    s = str(v).split(";")[0].strip()
    try:
        if "mph" in s:
            return float(s.replace("mph", ""))
        return float(s) / 1.609  # km/h
    except ValueError:
        return None


def direction(tags) -> int:
    """+1 one-way along the way, -1 against it, 0 both."""
    ow = tags.get("oneway")
    if ow in ("yes", "true", "1"):
        return 1
    if ow == "-1":
        return -1
    if ow == "no":
        return 0
    if tags.get("highway") in ("motorway", "motorway_link") or tags.get("junction") in ("roundabout", "circular"):
        return 1
    return 0


# ---------------------------------------------------------------- geometry helpers
def offset_poly(xy: np.ndarray, d) -> np.ndarray:
    """Offset a polyline to its right by d (scalar or per vertex), mitred, limited."""
    d = np.broadcast_to(np.asarray(d, float), (len(xy),))
    seg = np.diff(xy, axis=0)
    L = np.maximum(np.linalg.norm(seg, axis=1, keepdims=True), 1e-9)
    t = seg / L
    rn = np.c_[t[:, 1], -t[:, 0]]  # right normal of each segment
    vn = np.zeros_like(xy)
    vn[0], vn[-1] = rn[0], rn[-1]
    if len(xy) > 2:
        m = rn[:-1] + rn[1:]
        m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9)
        cos = np.maximum(np.einsum("ij,ij->i", m, rn[1:]), 0.5)
        vn[1:-1] = m / cos[:, None]
    return xy + vn * d[:, None]


def substring(xy: np.ndarray, a: float, b: float) -> np.ndarray:
    ls = LineString(xy)
    L = ls.length
    a, b = max(0.0, a), min(L, b)
    if b - a < 0.5:
        m = (a + b) / 2
        a, b = max(0, m - 0.25), min(L, m + 0.25)
    g = shapely.ops.substring(ls, a, b)
    c = np.asarray(g.coords)
    if len(c) < 2:
        c = np.asarray([ls.interpolate(a).coords[0], ls.interpolate(min(L, a + 0.5)).coords[0]])
    return c


def dedupe(xy: np.ndarray) -> np.ndarray:
    keep = np.r_[True, np.linalg.norm(np.diff(xy, axis=0), axis=1) > 0.01]
    xy = xy[keep]
    return xy if len(xy) >= 2 else np.asarray([xy[0], xy[0] + 0.01])


def heading(v) -> float:
    return math.atan2(v[1], v[0])


def angdiff(a, b) -> float:
    """b - a wrapped to (-pi, pi]."""
    d = (b - a + math.pi) % (2 * math.pi) - math.pi
    return d


def bezier(p0, p1, p2, k: int = 6) -> np.ndarray:
    t = np.linspace(0, 1, k + 2)[:, None]
    return (1 - t) ** 2 * p0 + 2 * (1 - t) * t * p1 + t ** 2 * p2


def line_intersect(p, dp, q, dq):
    den = dp[0] * dq[1] - dp[1] * dq[0]
    if abs(den) < 1e-6:
        return None
    s = ((q[0] - p[0]) * dq[1] - (q[1] - p[1]) * dq[0]) / den
    return p + s * dp


# ---------------------------------------------------------------- road polygon
def road_polygon():
    """The City curb polygons of drivable pavement over the extent (as ground.streets(), not clipped to the box).

    Inside the box this is the same polygon ground.py draws (checked in the report)."""
    from common import read_geojson_local

    ext = sbox(-EXT - 30, -EXT - 30, EXT + 30, EXT + 30)
    curbs = read_geojson_local(MRAW / "city_curbs.geojson", clip=ext)
    road = shapely.union_all([g for g, p in curbs if p.get("fcode") != 9999])
    walk_blocks = shapely.union_all([g for g, p in curbs if p.get("fcode") == 9999])
    return road.intersection(ext), walk_blocks


def kerb_profile(xy: np.ndarray, road, road_prep) -> tuple[float | None, float, int]:
    """Kerb-to-kerb width and the road centre's offset to the right of the line, from perpendicular cuts."""
    ls = LineString(xy)
    L = ls.length
    if L < 4:
        return None, 0.0, 0
    ds = np.arange(min(STATION, L / 2), L - min(STATION, L / 2) + 1e-6, STATION) if L > 2 * STATION else np.array([L / 2])
    widths, centres = [], []
    for d in ds:
        p = np.asarray(ls.interpolate(d).coords[0])
        q = np.asarray(ls.interpolate(min(L, d + 1)).coords[0]) - np.asarray(ls.interpolate(max(0, d - 1)).coords[0])
        t = q / max(np.linalg.norm(q), 1e-9)
        rn = np.array([t[1], -t[0]])
        cut = LineString([p - rn * 30, p + rn * 30])
        if not road_prep.intersects(cut):
            continue
        inter = road.intersection(cut)
        best = None
        for g in getattr(inter, "geoms", [inter]):
            if g.is_empty or g.geom_type != "LineString":
                continue
            if g.distance(Point(p)) < 2.5:
                best = g if best is None or g.length > best.length else best
        if best is None:
            continue
        c = np.asarray(best.coords)
        s = (c - p) @ rn
        a, b = float(s.min()), float(s.max())
        if b - a < 2.0 or b - a > 40:
            continue
        widths.append(b - a)
        centres.append((a + b) / 2)
    if not widths:
        return None, 0.0, 0
    return float(np.median(widths)), float(np.median(centres)), len(widths)


# ---------------------------------------------------------------- build
def build():
    from _lib import load_json

    H = Heights()
    osm, onodes, oways, orels = load_osm()
    ext_box = sbox(-EXT, -EXT, EXT, EXT)
    road, walk_blocks = road_polygon()
    shapely.prepare(road)
    # ---- the in-box road polygon from ground.streets() as a check of the wider one
    try:
        from ground import streets

        road_box, walk_poly = streets()
        rb = road.intersection(sbox(-HALF, -HALF, HALF, HALF))
        same = rb.symmetric_difference(road_box).area / max(road_box.area, 1)
    except Exception as ex:  # noqa: BLE001
        print(f"ground.streets() check skipped: {ex}", file=sys.stderr)
        walk_poly, same = None, None


    # ---- drivable ways, split at shared nodes
    dways = [w for w in oways if w.get("tags", {}).get("highway") in DRIVE and w.get("tags", {}).get("area") != "yes"]
    use = defaultdict(int)
    for w in dways:
        for i, nid in enumerate(w["nodes"]):
            use[nid] += 1 if 0 < i < len(w["nodes"]) - 1 else 2
    node_xy: dict = {}
    pieces = []  # (way, [osm node ids], xy)
    for w in dways:
        xy = way_local(w)
        for nid, p in zip(w["nodes"], xy):
            node_xy[nid] = p
        cut = [0] + [i for i in range(1, len(w["nodes"]) - 1) if use[w["nodes"][i]] >= 2] + [len(w["nodes"]) - 1]
        for a, b in zip(cut[:-1], cut[1:]):
            pieces.append((w, w["nodes"][a:b + 1], xy[a:b + 1]))

    # ---- clip to the extent: pieces leaving it end at a gateway node
    nodes: dict = {}  # key -> {xy, osm}
    edges = []
    gw_count = 0

    def node_key_osm(nid):
        if nid not in nodes:
            nodes[nid] = {"xy": node_xy[nid], "osm": nid}
        return nid

    for w, nids, xy in pieces:
        ls = LineString(xy)
        if not ls.intersects(ext_box):
            continue
        inside = np.all(np.abs(xy) <= EXT, axis=1)
        if inside.all():
            parts = [(node_key_osm(nids[0]), node_key_osm(nids[-1]), xy)]
        else:
            parts = []
            clipped = ls.intersection(ext_box)
            for g in getattr(clipped, "geoms", [clipped]):
                if g.geom_type != "LineString" or g.length < 1.0:
                    continue
                c = np.asarray(g.coords)
                ends = []
                for p in (c[0], c[-1]):
                    j = int(np.argmin(np.linalg.norm(xy - p, axis=1)))
                    if np.linalg.norm(xy[j] - p) < 0.05:
                        ends.append(node_key_osm(nids[j]))
                    else:
                        gw_count += 1
                        k = f"g{gw_count}"
                        nodes[k] = {"xy": p, "osm": None, "gateway": True}
                        ends.append(k)
                parts.append((ends[0], ends[1], c))
        for u, v, c in parts:
            edges.append({"way": w, "u": u, "v": v, "xy": dedupe(np.asarray(c, float))})

    # ---- City centreline, for seg_id matching and the one-way check
    from features import load_centreline, to_utm  # noqa: F401
    from common import geom_to_local

    cl = []
    for f in json.loads((MRAW / "city_street_centerline.geojson").read_text())["features"]:
        if not f.get("geometry"):
            continue
        from shapely.geometry import shape

        g = geom_to_local(shape(f["geometry"]))
        if not g.intersects(ext_box.buffer(50)):
            continue
        p = f["properties"]
        cl.append({"seg_id": int(p["seg_id"]), "geom": g, "oneway": (p.get("oneway") or "B").strip() or "B",
                   "fnode": p["fnode_"], "tnode": p["tnode_"], "name": (p.get("stname") or "").strip(),
                   "class": p["class"]})
    cl_tree = shapely.STRtree([c["geom"] for c in cl])

    def match_centreline(xy, name):
        ls = LineString(xy)
        L = ls.length
        votes = defaultdict(float)
        for f in (0.2, 0.5, 0.8):
            p = Point(ls.interpolate(f, normalized=True))
            t = np.asarray(ls.interpolate(min(L, f * L + 1)).coords[0]) - np.asarray(ls.interpolate(max(0, f * L - 1)).coords[0])
            h = heading(t)
            for j in cl_tree.query(p.buffer(15)):
                g = cl[j]["geom"]
                d = g.distance(p)
                if d > 15:
                    continue
                pr = g.project(p)
                q = np.asarray(g.interpolate(min(g.length, pr + 1)).coords[0]) - np.asarray(g.interpolate(max(0, pr - 1)).coords[0])
                a = abs(angdiff(h, heading(q)))
                a = min(a, math.pi - a)
                if a > math.radians(25):
                    continue
                s = 1.0 / (1 + d)
                if name and norm_street(name) == norm_street(cl[j]["name"]):
                    s += 1.0
                votes[j] += s
        if not votes:
            return None, None
        j = max(votes, key=votes.get)
        # direction of the centreline relative to our line: +1 same digitisation direction, -1 opposite
        g = cl[j]["geom"]
        p0, p1 = Point(xy[0]), Point(xy[-1])
        sgn = 1 if g.project(p1) >= g.project(p0) else -1
        return j, sgn

    # ---- edges: kerbs, lanes, links
    links = []
    E = []
    for ei, ed in enumerate(edges):
        tg = ed["way"].get("tags", {})
        hw = tg["highway"]
        xy = ed["xy"]
        dirn = direction(tg)
        lanes_tot = parse_int(tg.get("lanes"))
        lf, lb = parse_int(tg.get("lanes:forward")), parse_int(tg.get("lanes:backward"))
        src = "osm"
        if dirn != 0:
            nf = lanes_tot or DEFAULT_LANES.get(hw.replace("_link", ""), 1)
            if not lanes_tot:
                src = "default"
            nb = 0
            if dirn == -1:
                nf, nb = 0, nf
        else:
            if lf is not None and lb is not None:
                nf, nb = lf, lb
            elif lanes_tot:
                nb = lanes_tot // 2
                nf = max(1, lanes_tot - nb)
                nb = max(1, nb)
            else:
                nf = nb = DEFAULT_LANES.get(hw.replace("_link", ""), 1)
                src = "default"
        bus_lanes = parse_int(tg.get("lanes:bus")) or 0
        width, centre, nst = kerb_profile(xy, road, road)
        # a two-way street of untagged lanes narrower than two lanes: one lane shared by both directions
        shared = bool(dirn == 0 and src == "default" and width is not None and width < 2 * LANE_W - 0.5)
        tot = 1 if shared else nf + nb
        lw = LANE_W
        fits = None
        if width:
            fits = tot * LANE_W <= width + 0.5
            if not fits:
                lw = max(LANE_W_MIN, width / tot)
        else:
            centre = 0.0
        mph = parse_mph(tg.get("maxspeed")) or DEFAULT_SPEED_MPH.get(hw, 25)
        cj, csgn = match_centreline(xy, tg.get("name"))
        seg = cl[cj] if cj is not None else None
        layer = parse_int(tg.get("layer")) or 0
        e = {"id": ei, "u": ed["u"], "v": ed["v"], "way": ed["way"]["id"], "highway": hw, "name": tg.get("name"),
             "service": tg.get("service"), "access": tg.get("access"), "xy": xy, "length": float(LineString(xy).length),
             "dir": dirn, "lanes_f": nf, "lanes_b": nb, "lanes_src": src, "bus_lanes": bus_lanes, "shared": shared,
             "kerb_w": width, "kerb_c": centre, "kerb_n": nst, "fits": fits, "lane_w": lw, "speed_mph": mph,
             "speed_src": "osm" if tg.get("maxspeed") else "default", "bridge": tg.get("bridge") not in (None, "no"),
             "tunnel": tg.get("tunnel") not in (None, "no") or layer < 0, "layer": layer,
             "seg_id": seg["seg_id"] if seg else None, "seg_dir": csgn,
             "city_oneway": seg["oneway"] if seg else None, "city_class": seg["class"] if seg else None,
             "turn_lanes": {"f": tg.get("turn:lanes:forward") or (tg.get("turn:lanes") if dirn == 1 else None),
                            "b": tg.get("turn:lanes:backward") or (tg.get("turn:lanes") if dirn == -1 else None)},
             "cycleway": {k: tg.get(k) for k in ("cycleway", "cycleway:right", "cycleway:left", "cycleway:both") if tg.get(k)}}
        E.append(e)
        for sgn, n_l in ((1, nf), (-1, nb)):
            if n_l <= 0:
                continue
            links.append({"id": len(links), "edge": ei, "sgn": sgn, "from": ed["u"] if sgn == 1 else ed["v"],
                          "to": ed["v"] if sgn == 1 else ed["u"], "lanes": n_l})

    # ---- node degree, trims
    node_edges = defaultdict(list)
    for e in E:
        node_edges[e["u"]].append(e["id"])
        node_edges[e["v"]].append(e["id"])
    trim = {}
    for k, es in node_edges.items():
        if nodes[k].get("gateway") or len(es) <= 2:
            # a shape point between two pieces: lanes run straight on (unless the lane count changes)
            trim[k] = 0.0 if len(es) <= 1 or nodes[k].get("gateway") else 2.0
        else:
            ws = [(E[i]["kerb_w"] or (E[i]["lanes_f"] + E[i]["lanes_b"]) * LANE_W) for i in es]
            trim[k] = float(np.clip(0.5 * max(ws) + 1.0, 4.0, 16.0))

    # ---- lanes
    for L in links:
        e = E[L["edge"]]
        xy = e["xy"] if L["sgn"] == 1 else e["xy"][::-1]
        c = e["kerb_c"] if L["sgn"] == 1 else -e["kerb_c"]
        n = L["lanes"]
        lw = e["lane_w"]
        if e["shared"]:
            offs = [c]  # both directions on the one lane in the middle (they yield to each other)
        elif e["dir"] == 0:
            offs = [c + (n - i - 0.5) * lw for i in range(n)]  # lane 0 = kerb side (rightmost)
        else:
            offs = [c + ((n - 1) / 2 - i) * lw for i in range(n)]
        ln = LineString(xy).length
        t0, t1 = trim[L["from"]], trim[L["to"]]
        if t0 + t1 > ln - 1.0:
            s = (ln - 1.0) / max(t0 + t1, 1e-6)
            t0, t1 = max(0.0, t0 * s), max(0.0, t1 * s)
        lanes = []
        for o in offs:
            p = substring(offset_poly(xy, o), t0, LineString(offset_poly(xy, o)).length - t1)
            p = np.asarray(LineString(p).simplify(0.15).coords)
            lanes.append(p)
        L["lane_xy"] = lanes
        L["offsets"] = offs
        L["trim"] = [t0, t1]
        L["highway"] = e["highway"]
        L["speed"] = e["speed_mph"] * 0.44704

    # heights: bridges interpolate between their ends; tunnels follow the ends too (flagged)
    def hgt(e, pts):
        if e["bridge"] or e["tunnel"]:
            z0, z1 = H(*e["xy"][0]), H(*e["xy"][-1])
            ls = LineString(e["xy"])
            f = np.array([ls.project(Point(p)) for p in pts]) / max(ls.length, 1e-6)
            return z0 + (z1 - z0) * f
        return H(pts[:, 0], pts[:, 1])

    for L in links:
        e = E[L["edge"]]
        L["lane_y"] = [hgt(e, p) + LIFT_ROAD for p in L["lane_xy"]]

    # ---- OSM turn restrictions
    forbid = set()  # (from way, via node, to way)
    only = {}  # (from way, via node) -> to way
    for r in orels:
        tg = r.get("tags", {})
        if tg.get("type") != "restriction":
            continue
        kind = tg.get("restriction") or ""
        fw = [m["ref"] for m in r["members"] if m["role"] == "from" and m["type"] == "way"]
        tw = [m["ref"] for m in r["members"] if m["role"] == "to" and m["type"] == "way"]
        vn = [m["ref"] for m in r["members"] if m["role"] == "via" and m["type"] == "node"]
        if not (fw and tw and vn):
            continue
        if kind.startswith("no_"):
            forbid.add((fw[0], vn[0], tw[0]))
        elif kind.startswith("only_"):
            only[(fw[0], vn[0])] = tw[0]

    # ---- turn connectors
    ins, outs = defaultdict(list), defaultdict(list)
    for L in links:
        outs[L["from"]].append(L["id"])
        ins[L["to"]].append(L["id"])

    def parse_turns(s, n):
        if not s:
            return None
        toks = s.split("|")
        if len(toks) != n:
            return None
        out = []
        for t in toks[::-1]:  # OSM lists lanes left to right; lane 0 here is the rightmost
            k = set()
            for x in t.split(";"):
                x = x.strip()
                if x in ("left", "slight_left", "sharp_left"):
                    k.add("L")
                elif x in ("right", "slight_right", "sharp_right"):
                    k.add("R")
                elif x in ("through", "merge_to_left", "merge_to_right"):
                    k.add("S")
                elif x == "reverse":
                    k.add("U")
            out.append(k if k else {"S", "L", "R"})
        return out

    turns = []
    n_restricted = 0
    for k in nodes:
        for li in ins[k]:
            Li = links[li]
            ei = E[Li["edge"]]
            a_xy = Li["lane_xy"][0]
            hin = heading(a_xy[-1] - a_xy[-2]) if len(a_xy) > 1 else 0
            cand = []
            for lo in outs[k]:
                Lo = links[lo]
                eo = E[Lo["edge"]]
                b_xy = Lo["lane_xy"][0]
                hout = heading(b_xy[1] - b_xy[0]) if len(b_xy) > 1 else 0
                uturn = Lo["edge"] == Li["edge"]
                if uturn and len(outs[k]) > 1:
                    continue
                osm_node = nodes[k].get("osm")
                if osm_node is not None:
                    if (ei["way"], osm_node, eo["way"]) in forbid:
                        n_restricted += 1
                        continue
                    if (ei["way"], osm_node) in only and only[(ei["way"], osm_node)] != eo["way"]:
                        n_restricted += 1
                        continue
                a = angdiff(hin, hout)
                kind = "U" if uturn else ("S" if abs(a) < math.radians(35) else ("L" if a > 0 else "R"))
                cand.append((lo, kind, a))
            if not cand:
                continue
            nin = Li["lanes"]
            tl = parse_turns(ei["turn_lanes"]["f" if Li["sgn"] == 1 else "b"], nin)
            for lo, kind, a in cand:
                Lo = links[lo]
                nout = Lo["lanes"]
                if tl:
                    from_lanes = [i for i in range(nin) if kind in tl[i] or (kind == "U" and "L" in tl[i])]
                    if not from_lanes:
                        from_lanes = [0] if kind == "R" else [nin - 1] if kind in ("L", "U") else list(range(nin))
                    src = "osm"
                elif len(cand) == 1 or (nodes[k].get("gateway")) or len(node_edges[k]) <= 2:
                    from_lanes = list(range(nin))
                    src = "continue"
                else:
                    from_lanes = [0] if kind == "R" else [nin - 1] if kind in ("L", "U") else list(range(nin))
                    src = "default"
                for i in from_lanes:
                    if kind == "R":
                        j = 0
                    elif kind in ("L", "U"):
                        j = nout - 1
                    else:
                        j = int(round(i * (nout - 1) / max(nin - 1, 1))) if nin > 1 else 0
                        if nin < nout and len(from_lanes) == nin and src != "osm":
                            j = min(nout - 1, i)
                    p0 = Li["lane_xy"][i][-1]
                    d0 = p0 - Li["lane_xy"][i][-2]
                    p2 = Lo["lane_xy"][j][0]
                    d2 = Lo["lane_xy"][j][1] - p2
                    c = line_intersect(p0, d0, p2, d2)
                    if c is None or np.linalg.norm(c - p0) > 40 or np.linalg.norm(c - p2) > 40 or kind == "S":
                        c = (p0 + p2) / 2
                    pts = bezier(p0, c, p2, 6 if kind != "S" else 2)
                    y0, y2 = Li["lane_y"][i][-1], Lo["lane_y"][j][0]
                    ys = y0 + (y2 - y0) * np.linspace(0, 1, len(pts))
                    turns.append({"node": k, "from": li, "from_lane": i, "to": lo, "to_lane": j, "kind": kind,
                                  "src": src, "xy": pts, "y": ys,
                                  "length": float(np.sum(np.linalg.norm(np.diff(pts, axis=0), axis=1)))})

    # ---- controls: City Intersection_Controls (by centreline node), then OSM
    ctrl = {}
    cl_node_xy = {}
    for c in cl:
        g = c["geom"]
        cl_node_xy[c["fnode"]] = np.asarray(g.coords[0]) if g.geom_type == "LineString" else None
        cl_node_xy[c["tnode"]] = np.asarray(g.coords[-1]) if g.geom_type == "LineString" else None
    from common import read_geojson_local

    ic = read_geojson_local(MRAW / "city_intersection_controls.geojson", clip=ext_box)
    jkeys = [k for k in nodes if len(node_edges[k]) >= 3 and not nodes[k].get("gateway")]
    jxy = np.array([nodes[k]["xy"] for k in jkeys]) if jkeys else np.zeros((0, 2))
    from scipy.spatial import cKDTree

    jt = cKDTree(jxy)
    city_ctrl = {}
    for g, p in ic:
        d, j = jt.query([g.x, g.y])
        st = {"Signalized": "signal", "All Way": "allway", "Conventional": "stop"}.get(p.get("stoptype"), "other")
        if d <= SNAP_CTRL:
            k = jkeys[j]
            # a junction can hold two City nodes (divided roads); the stronger control wins
            rank = {"signal": 3, "allway": 2, "stop": 1, "other": 0}
            if k not in city_ctrl or rank[st] > rank[city_ctrl[k]]:
                city_ctrl[k] = st
    osm_sig = set()
    osm_stop = set()
    for nid, el in onodes.items():
        hwt = el.get("tags", {}).get("highway")
        if hwt not in ("traffic_signals", "stop"):
            continue
        p = np.array(lonlat_to_local(el["lon"], el["lat"])).ravel()
        if np.any(np.abs(p) > EXT):
            continue
        d, j = jt.query(p)
        if d <= SNAP_CTRL:
            (osm_sig if hwt == "traffic_signals" else osm_stop).add(jkeys[j])
    for k in jkeys:
        c, s = city_ctrl.get(k), None
        if c:
            s = "city"
        elif k in osm_sig:
            c, s = "signal", "osm"
        elif k in osm_stop:
            c, s = "stop", "osm"
        else:
            c, s = "none", "none"
        ctrl[k] = (c, s)

    # signal phase groups (assumed): approaches split by axis
    signals = []
    for k, (c, s) in ctrl.items():
        if c != "signal":
            continue
        hs = []
        for li in ins[k]:
            xyl = links[li]["lane_xy"][0]
            hs.append(heading(xyl[-1] - xyl[-2]) if len(xyl) > 1 else 0.0)
        if not hs:
            continue
        ref = hs[0]
        groups = []
        for h in hs:
            a = abs(angdiff(ref, h)) % math.pi
            a = min(a, math.pi - a)
            groups.append(0 if a < math.pi / 4 else 1)
        signals.append({"node": k, "src": s, "in": ins[k], "group": groups,
                        "osm": k in osm_sig, "city": city_ctrl.get(k) == "signal"})

    # ---- crossings (OSM footway=crossing ways)
    crossings = []
    e_lines = [LineString(e["xy"]) for e in E]
    e_tree = shapely.STRtree(e_lines)
    for w in oways:
        tg = w.get("tags", {})
        if tg.get("footway") != "crossing" and tg.get("highway") != "crossing":
            continue
        xy = way_local(w)
        if np.any(np.abs(xy) > WALK_EXT):
            continue
        ls = LineString(xy)
        hit = [int(j) for j in e_tree.query(ls, predicate="intersects")]
        d, j = jt.query(xy.mean(0)) if len(jkeys) else (1e9, 0)
        crossings.append({"osm": w["id"], "xy": xy, "y": H(xy[:, 0], xy[:, 1]) + LIFT_ROAD, "edges": hit,
                          "node": jkeys[j] if d < 40 else None,
                          "control": tg.get("crossing") or ("traffic_signals" if tg.get("crossing_ref") == "signals" else None),
                          "marked": tg.get("crossing:markings") or tg.get("crossing_ref")})

    # ---- walk graph from OSM pedestrian ways
    wways = []
    for w in oways:
        tg = w.get("tags", {})
        hw = tg.get("highway")
        if hw not in WALK or tg.get("area") == "yes" or tg.get("indoor") == "yes":
            continue
        if (parse_int(tg.get("layer")) or 0) < 0 or (parse_int(tg.get("level")) or 0) < 0 or tg.get("tunnel") == "yes":
            continue
        if tg.get("access") in ("private", "no"):
            continue
        wways.append(w)
    wuse = defaultdict(int)
    for w in wways:
        for i, nid in enumerate(w["nodes"]):
            wuse[nid] += 1 if 0 < i < len(w["nodes"]) - 1 else 2
    wbox = sbox(-WALK_EXT, -WALK_EXT, WALK_EXT, WALK_EXT)
    wnodes, wedges = {}, []
    wgw = 0
    for w in wways:
        xy = way_local(w)
        tg = w["tags"]
        kind = tg.get("footway") if tg.get("highway") == "footway" else tg.get("highway")
        kind = {"sidewalk": "sidewalk", "crossing": "crossing", "traffic_island": "island", "steps": "steps",
                "pedestrian": "plaza", "living_street": "plaza", "path": "path"}.get(kind, "footway")
        cut = [0] + [i for i in range(1, len(w["nodes"]) - 1) if wuse[w["nodes"][i]] >= 2] + [len(w["nodes"]) - 1]
        for a, b in zip(cut[:-1], cut[1:]):
            seg = xy[a:b + 1]
            ids = w["nodes"][a:b + 1]
            ls = LineString(seg)
            if not ls.intersects(wbox):
                continue
            if np.all(np.abs(seg) <= WALK_EXT):
                pts = [(ids[0], seg)]
                ends = [ids[0], ids[-1]]
                for nid, p in ((ids[0], seg[0]), (ids[-1], seg[-1])):
                    wnodes.setdefault(nid, {"xy": p})
                wedges.append({"u": ids[0], "v": ids[-1], "xy": seg, "kind": kind, "osm": w["id"]})
            else:
                cl_ = ls.intersection(wbox)
                for g in getattr(cl_, "geoms", [cl_]):
                    if g.geom_type != "LineString" or g.length < 1:
                        continue
                    c = np.asarray(g.coords)
                    ends = []
                    for p in (c[0], c[-1]):
                        j = int(np.argmin(np.linalg.norm(seg - p, axis=1)))
                        if np.linalg.norm(seg[j] - p) < 0.05:
                            wnodes.setdefault(ids[j], {"xy": p})
                            ends.append(ids[j])
                        else:
                            wgw += 1
                            k = f"wg{wgw}"
                            wnodes[k] = {"xy": p, "gateway": True}
                            ends.append(k)
                    wedges.append({"u": ends[0], "v": ends[1], "xy": c, "kind": kind, "osm": w["id"]})
    # ---- fill the sidewalk gaps from the City sidewalk polygon (inside the box): a line 2 m from the kerb
    n_fill = 0
    if walk_poly is not None:
        osm_walk = shapely.union_all([LineString(e["xy"]) for e in wedges if e["kind"] in ("sidewalk", "footway", "plaza")])
        ring = road.buffer(2.0, join_style="mitre").boundary
        ring = ring.intersection(walk_poly.buffer(0.3)).intersection(sbox(-HALF, -HALF, HALF, HALF))
        gaps = ring.difference(osm_walk.buffer(6.0))
        wn_keys = list(wnodes)
        wn_xy = np.array([wnodes[k]["xy"] for k in wn_keys])
        from scipy.spatial import cKDTree as _T

        wt = _T(wn_xy)
        for g in getattr(shapely.line_merge(gaps) if gaps.geom_type == "MultiLineString" else gaps, "geoms", [gaps]):
            if g.geom_type != "LineString" or g.length < 8.0:
                continue
            c = np.asarray(g.simplify(0.3).coords)
            ends = []
            for p in (c[0], c[-1]):
                n_fill += 1
                k = f"ws{n_fill}"
                wnodes[k] = {"xy": p, "fill": True}
                ends.append(k)
            wedges.append({"u": ends[0], "v": ends[1], "xy": c, "kind": "sidewalk_city", "osm": None})
            for k, p in zip(ends, (c[0], c[-1])):
                d, j = wt.query(p)
                if d <= 10.0:
                    wedges.append({"u": k, "v": wn_keys[j], "xy": np.array([p, wn_xy[j]]), "kind": "sidewalk_city",
                                   "osm": None})
    for e in wedges:
        lift = LIFT_ROAD if e["kind"] == "crossing" else LIFT_WALK
        e["y"] = H(e["xy"][:, 0], e["xy"][:, 1]) + lift
        e["length"] = float(LineString(e["xy"]).length)

    # ---- bike facilities: City bike network (by seg_id, then by geometry), OSM cycleway tags
    bike_seg = defaultdict(list)
    for f in json.loads((MRAW / "city_bike_network.geojson").read_text())["features"]:
        p = f["properties"]
        if p.get("seg_id") is not None:
            bike_seg[int(p["seg_id"])].append({k: p.get(k) for k in ("bikewaytyp", "facityp", "bikeflow", "bikeside",
                                                                      "grouping")})
    rank = {"Sharrow": 1, "Advisory Bike Lane": 1, "Painted Bike Lane": 2, "Bus/Bike Lane": 2,
            "On-Street Separated Bike Lane": 3, "Raised Separated Bike Lane": 3, "Shared Use Sidepath": 3}
    osm_rank = {"shared_lane": 1, "share_busway": 2, "lane": 2, "track": 3, "separate": 3}
    for L in links:
        e = E[L["edge"]]
        best, src, flow = 0, None, None
        for b in bike_seg.get(e["seg_id"], []):
            r = rank.get(b["bikewaytyp"], 1)
            # on a one-way street a contraflow-only lane serves the other direction
            ok = True
            if e["dir"] != 0 and b["bikeflow"] == "Contra":
                ok = False
            if ok and r > best:
                best, src, flow = r, "city", b["bikeflow"]
        cw = e["cycleway"]
        side = "cycleway:right" if L["sgn"] == 1 else "cycleway:left"
        tags = [cw.get(side), cw.get("cycleway:both"), cw.get("cycleway")]
        if e["dir"] != 0:  # one-way: a left-side lane is with the flow too
            tags.append(cw.get("cycleway:left"))
        o = max([osm_rank.get(t, 0) for t in tags if t] or [0])
        if o > best:
            best, src = o, "osm"
        L["bike"] = best
        L["bike_src"] = src
        L["bike_city_osm"] = [max([rank.get(b["bikewaytyp"], 1) for b in bike_seg.get(e["seg_id"], [])] or [0]), o]

    # ---- gateways
    gateways = []
    for k, n in nodes.items():
        if not n.get("gateway"):
            continue
        gateways.append({"node": k, "xy": n["xy"], "in": outs[k], "out": ins[k]})  # in: links entering the graph
    wgateways = [{"node": k, "xy": v["xy"]} for k, v in wnodes.items() if v.get("gateway")]

    # ---- link polygons (per edge): its share of the curb polygon
    polys = []
    for e in E:
        ls = LineString(e["xy"])
        t0, t1 = trim.get(e["u"], 0), trim.get(e["v"], 0)
        if ls.length - t0 - t1 < 1:
            t0 = t1 = 0
        core = shapely.ops.substring(ls, t0, ls.length - t1)
        w = (e["kerb_w"] or (e["lanes_f"] + e["lanes_b"]) * e["lane_w"] + 1.0)
        shifted = LineString(offset_poly(np.asarray(core.coords), e["kerb_c"])) if e["kerb_w"] else core
        buf = shifted.buffer(w / 2 + 0.6, cap_style="flat", join_style="mitre")
        poly = buf.intersection(road) if e["kerb_w"] else buf
        if poly.is_empty:
            poly = buf
        if poly.geom_type == "MultiPolygon":
            poly = max(poly.geoms, key=lambda q: q.area)
        if poly.geom_type != "Polygon":
            poly = buf
        polys.append(np.asarray(poly.simplify(0.3).exterior.coords)[:-1])

    # ---- report
    inbox = lambda xy: np.all(np.abs(np.asarray(xy)) <= HALF, axis=-1)  # noqa: E731
    rep = {
        "osm_base": osm.get("osm3s", {}).get("timestamp_osm_base"),
        "extent_half_m": EXT, "walk_extent_half_m": WALK_EXT,
        "nodes": len(nodes), "junctions": len(jkeys), "gateways": len(gateways), "edges": len(E), "links": len(links),
        "lanes": int(sum(L["lanes"] for L in links)), "turns": len(turns), "turns_restricted_by_osm": n_restricted,
        "turn_src": {s: sum(1 for t in turns if t["src"] == s) for s in ("osm", "default", "continue")},
        "lane_km": round(sum(L["lanes"] * LineString(E[L["edge"]]["xy"]).length for L in links) / 1000, 2),
        "lanes_src": {s: sum(1 for e in E if e["lanes_src"] == s) for s in ("osm", "default")},
        "kerb_measured_edges": sum(1 for e in E if e["kerb_w"]),
        "kerb_fit": {"fits": sum(1 for e in E if e["fits"] is True), "too_narrow": sum(1 for e in E if e["fits"] is False),
                     "unmeasured": sum(1 for e in E if e["fits"] is None),
                     "too_narrow_list": [{"edge": e["id"], "name": e["name"], "highway": e["highway"],
                                          "lanes": e["lanes_f"] + e["lanes_b"], "lanes_src": e["lanes_src"],
                                          "kerb_w": round(e["kerb_w"], 1)} for e in E if e["fits"] is False]},
        "controls": {c: sum(1 for v in ctrl.values() if v[0] == c) for c in ("signal", "allway", "stop", "none", "other")},
        "signals_osm_vs_city": {"both": sum(1 for s in signals if s["osm"] and s["city"]),
                                "city_only": sum(1 for s in signals if s["city"] and not s["osm"]),
                                "osm_only": sum(1 for s in signals if s["osm"] and not s["city"])},
        "shared_single_lane_edges": sum(1 for e in E if e["shared"]),
        "walk_fill_from_city_polygon_km": round(sum(e["length"] for e in wedges if e["kind"] == "sidewalk_city") / 1000, 2),
        "crossings": len(crossings), "walk_edges": len(wedges), "walk_nodes": len(wnodes), "walk_gateways": len(wgateways),
        "walk_km": round(sum(e["length"] for e in wedges) / 1000, 2),
        "walk_kinds": {k: round(sum(e["length"] for e in wedges if e["kind"] == k) / 1000, 2)
                       for k in sorted({e["kind"] for e in wedges})},
        "bike_links": {"city": sum(1 for L in links if L["bike_src"] == "city"), "osm": sum(1 for L in links if L["bike_src"] == "osm"),
                       "city_osm_disagree": sum(1 for L in links if (L["bike_city_osm"][0] > 0) != (L["bike_city_osm"][1] > 0))},
        "edges_with_city_seg": sum(1 for e in E if e["seg_id"] is not None),
        "road_polygon_vs_ground_streets_symdiff_share": None if same is None else round(float(same), 4),
    }
    # walk graph connectivity
    import networkx as nx

    WG = nx.Graph()
    for e in wedges:
        WG.add_edge(e["u"], e["v"], length=e["length"])
    comps = sorted(nx.connected_components(WG), key=len, reverse=True)
    rep["walk_components"] = len(comps)
    rep["walk_largest_component_node_share"] = round(len(comps[0]) / max(WG.number_of_nodes(), 1), 3) if comps else 0
    for e in wedges:
        e["comp"] = 0 if e["u"] in comps[0] else 1
    # sidewalk coverage against the City sidewalk polygon (inside the box)
    if walk_poly is not None:
        side = shapely.union_all([LineString(e["xy"]) for e in wedges if e["kind"] == "sidewalk"])
        side_all = shapely.union_all([LineString(e["xy"]) for e in wedges if e["kind"] in ("sidewalk", "sidewalk_city", "footway", "plaza")])
        kerb_line = shapely.intersection(road.boundary, sbox(-HALF + 5, -HALF + 5, HALF - 5, HALF - 5))
        kerb_line = shapely.intersection(kerb_line, walk_poly.buffer(1.0))
        near = kerb_line.intersection(side.buffer(8.0))
        rep["kerb_with_osm_sidewalk_within_8m_share"] = round(near.length / max(kerb_line.length, 1), 3)
        rep["kerb_with_any_walkway_within_8m_share_after_fill"] = round(
            kerb_line.intersection(side_all.buffer(8.0)).length / max(kerb_line.length, 1), 3)
        rep["osm_sidewalk_inside_city_walk_polygon_share"] = round(
            side.intersection(walk_poly.buffer(2.0)).length / max(side.intersection(sbox(-HALF, -HALF, HALF, HALF)).length, 1), 3)
    # drivable graph connectivity (directed, strongly connected)
    DG = nx.DiGraph()
    for L in links:
        DG.add_edge(L["from"], L["to"])
    sccs = sorted(nx.strongly_connected_components(DG), key=len, reverse=True)
    rep["drive_largest_scc_node_share"] = round(len(sccs[0]) / max(DG.number_of_nodes(), 1), 3)
    rep["links_in_box"] = sum(1 for L in links if inbox(E[L["edge"]]["xy"]).any())

    out = {"nodes": nodes, "edges": E, "links": links, "turns": turns, "ctrl": ctrl, "signals": signals,
           "crossings": crossings, "walk_nodes": wnodes, "walk_edges": wedges, "gateways": gateways,
           "walk_gateways": wgateways, "polygons": polys, "report": rep}
    return out


def to_jsonable(o):
    if isinstance(o, dict):
        return {str(k): to_jsonable(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [to_jsonable(v) for v in o]
    if isinstance(o, np.ndarray):
        return np.round(o.astype(float), 3).tolist()
    if isinstance(o, (np.floating,)):
        return round(float(o), 3)
    if isinstance(o, (np.integer,)):
        return int(o)
    return o


def main() -> None:
    g = build()
    MWORK.mkdir(parents=True, exist_ok=True)
    save_json(MWORK / "graph.json", to_jsonable(g))
    save_json(MWORK / "graph_report.json", to_jsonable(g["report"]), indent=1)
    print(json.dumps(to_jsonable({k: v for k, v in g["report"].items() if k != "kerb_fit"}), indent=1))
    kf = g["report"]["kerb_fit"]
    print("kerb fit:", {k: v for k, v in kf.items() if k != "too_narrow_list"})


if __name__ == "__main__":
    main()
