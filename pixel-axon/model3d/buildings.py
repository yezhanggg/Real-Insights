"""Buildings: City footprints with roofs from the 2024 lidar, attributes from OPA and OpenStreetMap.

    SITE=center-city .venv/bin/python model3d/buildings.py
    SITE=center-city .venv/bin/python model3d/buildings.py --attributes   # attribute fields only, no lidar or GLB

Each City of Philadelphia footprint (L&I, current), as model3d/footprints.py edits them (a taller neighbour's strip
inside a low footprint given to the neighbour; the buildings the City data misses appended after them, outlined by
Overture, OSM or the lidar), gets a roof from the 0.5 m lidar surface inside it:

1. Roof heights per pixel: highest return classed building where there is one, else the highest return.
2. Levels: the sorted heights are split where they jump (> 0.6 m) and long continuous runs (pitched roofs,
   domes, spires) are kept together as one sloped level. Each level k is the set of pixels at or above
   its lowest height (a superlevel set), cleaned (opening, small parts and holes) and nested inside the
   level below, so the stack is a set of nested prisms: towers on podiums, setbacks, penthouses.
3. Each level is vectorised, simplified (0.45 m), snapped to the footprint where it is within 0.75 m
   of it, and extruded from the top of the level below to its own top. Flat levels get a flat cap at
   their median height; sloped levels get a cap that follows the smoothed lidar surface on a 1.5 m mesh.
   A level only counts as sloped if it keeps its slope through a 3 m grey opening (rooftop plant on a
   flat roof does not); its cap then follows a 1.5 m opening, and a level that loses its slope sits at the
   median of its lower envelope.
   Spires (what rises above the highest roof cluster, in 2.5 m slices) are read 1 m in from the footprint's
   edge and from the surface two flight lines confirm (lidar.py top2), so a neighbour's facade on the rim or a
   bird or helicopter one flight line saw does not become a spire; the topmost slice reaches the highest
   confirmed return on it (the tip of a needle is narrower than a slice).
4. Newest source per building: if the lidar shows nothing standing in the footprint (under 3 m) and OSM has a
   building with a height (finished after the flight), OSM building parts with heights are used, else the
   OSM or City height. A lidar lower than OSM is not taken as older: with the 2024-25 flight it is the newer.

Writes data/<site>/model3d/buildings_raw.glb (one node per building, for Blender),
buildings_web.glb (one mesh, _FEATURE_ID per vertex, for model3d/pack.mjs) and buildings.json.
"""

from __future__ import annotations

import json
import math
import re
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import shapely
from rasterio import features
from scipy import ndimage
from shapely.geometry import Polygon, box as sbox, shape
from shapely.strtree import STRtree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BOX_LOCAL, vector_shift, RAW, WORK, Material, Mesh, geom_to_local, polygons_of, prism, read_geojson_local, save_json, srgb_to_linear, triangulate, write_glb, write_npz, outline  # noqa: E402
from frame import LIDAR_SOURCE, ground_min, lidar  # noqa: E402

FT = 0.3048
GAP = 0.6  # m: a jump in the sorted roof heights that starts a new level
MIN_AREA = 2.0  # m², smallest level kept
MIN_RISE = 0.5  # m, smallest step between levels
SIMPLIFY = 0.35  # m
SNAP = 0.75  # m
SLOPE_SPREAD = 1.2  # m: p10..p90 of a level's exposed pixels above which its cap follows the lidar
CAP_STEP = 1.5  # m, mesh of sloped caps
EDGE_RANGE = 1.5  # m: a pixel whose 3 x 3 neighbourhood spans more is a facade or an edge, not roof
SPIRE_STEP = 2.5  # m, slices of what rises above the highest roof
SPIRE_EDGE = 2  # px (1 m): spires are read this far in from the footprint edge
NOISE_GAP = 15.0  # m: a small top level this far above the one below is dropped
NOISE_AREA = 60.0  # m²
MIN_EXPOSED = 6.0  # m²
ENV_TEST = 3.0  # m: radius of the opening that tells a sloped roof from plant on a flat one
ENV_SLOPE = 0.12  # a level stays sloped if its opened surface's median slope is above this...
ENV_FLAT = 0.38  # ...and less than this share of it is flat (slope < 0.08)
ENV_CAP = 1.5  # m: radius of the opening a sloped cap is built from (vents and finials off, ridges kept)
DEBUG = False


# ---------------------------------------------------------------- inputs
def fp_id(p: dict) -> str:
    """A footprint's id in buildings.json: the City BIN (objectid fallback); an added footprint's own id
    (overture:<GERS id>, osm:w<way>, lidar:<e>,<n>)."""
    return str(p.get("id") or p.get("bin") or p.get("objectid"))


def load_footprints(edits: bool = True):
    """The City L&I footprints clipped to the box; with edits, as <work>/footprints.json (model3d/footprints.py) edits
    them: strips moved to a taller neighbour, then the buildings the City data misses, appended in a fixed order."""
    fps = []
    for g, p in read_geojson_local(RAW / "city_buildings.geojson"):
        g = g.intersection(BOX_LOCAL)
        polys = [q for q in polygons_of(g) if q.area >= 4.0]
        if not polys:
            continue
        g = shapely.union_all(polys) if len(polys) > 1 else polys[0]
        fps.append({"geom": g, "props": p})
    fx_path = WORK / "footprints.json"
    if not edits or not fx_path.exists():
        return fps
    fx = json.loads(fx_path.read_text())
    if fx.get("city_footprints") != len(fps):
        raise SystemExit(f"{fx_path} was made from {fx.get('city_footprints')} City footprints, not {len(fps)}: run model3d/footprints.py")
    for e in fx.get("city_edited", []):
        f = fps[e["index"]]
        assert fp_id(f["props"]) == e["id"], f"footprints.json: footprint {e['index']} is not {e['id']}"
        f["geom_city"] = f["geom"]  # as the City drew it: OPA records are matched to this (a strip carries no parcel)
        f["geom"] = shapely.from_wkt(e["wkt"])
        f["props"] = {**f["props"], "footprint_note": e.get("note")}
    for a in fx.get("added", []):
        fps.append({"geom": shapely.from_wkt(a["wkt"]), "props": {
            "id": a["id"], "address": a.get("address"), "building_name": a.get("name"), "approx_hgt": None,
            **{k: a.get(k) for k in ("footprint", "footprint_ref", "footprint_datasets", "footprint_vintage", "part_of", "review", "cap_m")}}})
    return fps


def osm_buildings():
    d = json.loads((RAW / "osm.json").read_text())
    out = []
    for e in d["elements"]:
        t = e.get("tags", {})
        if e["type"] != "way" or not ("building" in t or "building:part" in t) or "geometry" not in e:
            continue
        coords = [(q["lon"], q["lat"]) for q in e["geometry"]]
        if len(coords) < 4:
            continue
        try:
            g = geom_to_local(Polygon(coords))
            if not g.is_valid:
                g = g.buffer(0)
        except Exception:  # noqa: BLE001
            continue
        if g.is_empty or not g.intersects(BOX_LOCAL):
            continue
        out.append({"geom": g, "tags": t, "part": "building:part" in t and "building" not in t, "id": e["id"]})
    return out


def num(v):
    try:
        f = float(str(v).replace("m", "").strip().split(";")[0])
        return f if math.isfinite(f) else None
    except (TypeError, ValueError):
        return None


# ---------------------------------------------------------------- roofs
def vectorise(mask: np.ndarray, transform) -> shapely.Geometry:
    polys = [shape(geom) for geom, v in features.shapes(mask.astype("uint8"), mask=mask, transform=transform) if v == 1]
    if not polys:
        return Polygon()
    return shapely.union_all(polys)


def clean_level(m: np.ndarray, px_area: float) -> np.ndarray:
    st = np.ones((3, 3), bool)
    m = ndimage.binary_opening(m, st)
    lab, k = ndimage.label(m)
    if k:
        sizes = ndimage.sum(m, lab, range(1, k + 1))
        m = np.isin(lab, 1 + np.flatnonzero(sizes * px_area >= MIN_AREA))
    m = ndimage.binary_closing(m, st, border_value=0) | m
    holes = ndimage.binary_fill_holes(m) & ~m
    lab, k = ndimage.label(holes)
    if k:
        sizes = ndimage.sum(holes, lab, range(1, k + 1))
        m |= np.isin(lab, 1 + np.flatnonzero(sizes * px_area < 4.0))
    return m


def split_levels(z: np.ndarray) -> list[tuple[float, float, int]]:
    """Height clusters of a building's roof pixels: (low, high, pixels), split where sorted heights jump."""
    zs = np.sort(z)
    cut = np.flatnonzero(np.diff(zs) > GAP)
    starts, ends = np.r_[0, cut + 1], np.r_[cut + 1, len(zs)]
    return [(float(zs[a]), float(zs[b - 1]), int(b - a)) for a, b in zip(starts, ends)]


def roof_of(fp_geom, roof: np.ndarray, valid: np.ndarray, grid, r0: int, c0: int, base: float, conf=None, tip=None):
    """Nested levels of one footprint, from the lidar surface in a window around it.

    conf: the surface confirmed by two flight lines (lidar.py top2, 1 px dilated, never above roof), absolute m;
    what rises above the highest roof (spires) is read from it, so a return only one flight line saw (a bird, a
    helicopter, a crane hook in passing) does not become a spire. tip: lidar top2 (absolute m), the height the
    topmost spire slice reaches (a slice is at least 1.5 m wide; the tip of a needle is narrower)."""
    res = grid.res
    px = res * res
    from rasterio.transform import Affine

    tr = Affine(res, 0, grid.e0 + c0 * res, 0, -res, grid.n0 - r0 * res)
    inside = features.rasterize([(fp_geom, 1)], out_shape=roof.shape, transform=tr, dtype="uint8") > 0
    if inside.sum() < 4:
        inside = features.rasterize([(fp_geom, 1)], out_shape=roof.shape, transform=tr, dtype="uint8", all_touched=True) > 0
    ok = inside & valid
    if ok.sum() < 3:
        return None, tr
    h = np.where(ok, roof - base, np.nan)
    st = np.ones((3, 3), bool)
    core = ndimage.binary_erosion(inside, st) & valid
    if core.sum() < max(8, 0.3 * ok.sum()):
        core = ok
    zc = h[core]
    # the rim mixes street and roof: low rim pixels take the nearest core height
    hf = h.copy()
    bad = ~np.isfinite(hf) | (inside & ~core & (hf < np.nanpercentile(zc, 5) - GAP))
    if bad.any() and (~bad).any():
        idx = ndimage.distance_transform_edt(bad, return_distances=False, return_indices=True)
        hf = hf[tuple(idx)]
    # levels are found on roof pixels only: next to a tower, facade returns fill every height between
    # the podium and the top, so pixels whose 3 x 3 neighbourhood spans more than EDGE_RANGE are left out
    big = np.where(np.isfinite(hf), hf, -1e3)
    rng = ndimage.maximum_filter(big, 3) - ndimage.minimum_filter(np.where(np.isfinite(hf), hf, 1e4), 3)
    flat = core & (rng <= EDGE_RANGE)
    zstat = hf[flat] if flat.sum() >= max(8, 0.2 * core.sum()) else hf[core]
    zstat = zstat[np.isfinite(zstat)]
    if len(zstat) < 3:
        return None, tr
    clusters = split_levels(zstat)
    clusters = [c for i, c in enumerate(clusters) if i == 0 or c[2] * px >= MIN_AREA]
    lows = [c[0] for c in clusters]
    # spires, statues, steep crowns: what rises above the highest roof cluster, in SPIRE_STEP slices
    # (only the run that is continuous with the roof: a cluster floating NOISE_GAP above it is stray returns)
    top_high = clusters[-1][1]
    # spires are read 1 m in from the footprint's edge (the 3 x 3 median carries a taller neighbour's facade onto
    # the rim) and from the surface two flight lines confirm
    core2 = ndimage.binary_erosion(inside, st, iterations=SPIRE_EDGE)
    hs = hf if conf is None else np.minimum(hf, np.where(np.isfinite(conf), conf - base, hf))
    n_roof = len(lows)
    above = np.sort(hs[core2 & (hs > top_high + SPIRE_STEP)])
    if above.size:
        jump = np.flatnonzero(np.diff(np.r_[top_high, above]) > NOISE_GAP)
        above = above[: jump[0]] if len(jump) else above
    if above.size * px >= MIN_AREA:
        lows += [float(x) for x in np.arange(top_high + SPIRE_STEP, float(above.max()), SPIRE_STEP)]
    masks, kept = [inside], [lows[0]]
    for k_low, low in enumerate(lows[1:], 1):
        spire = k_low >= n_roof
        m = clean_level(((hs >= low - 0.05) & core2 if spire else (hf >= low - 0.05)) & masks[-1], px)
        if m.sum() * px < MIN_AREA:
            break
        masks.append(m)
        kept.append(low)
    lows = kept
    # a small level far above the one below is stray returns (birds, ghosts), not a structure
    if DEBUG: print("lows", [round(x, 1) for x in lows], [round(m.sum() * px, 1) for m in masks])
    while len(masks) > 1:
        below = hf[masks[-2] & ~masks[-1] & (hf >= lows[-2])]
        top_below = float(np.median(below)) if below.size else lows[-2]
        if masks[-1].sum() * px < NOISE_AREA and lows[-1] - top_below > NOISE_GAP:
            masks.pop()
            lows.pop()
        else:
            break
    # levels that show less than MIN_EXPOSED (fully stacked over) are dropped: the next one starts lower
    k = 1
    while k < len(masks) - 1:
        if (masks[k] & ~masks[k + 1]).sum() * px < MIN_EXPOSED:
            masks.pop(k)
            lows.pop(k)
        else:
            k += 1
    sm = ndimage.gaussian_filter(np.nan_to_num(hf), 1.0)
    gy, gx = np.gradient(sm, res)
    slope = np.hypot(gx, gy)
    out = []
    for k, m in enumerate(masks):
        nxt = masks[k + 1] if k + 1 < len(masks) else np.zeros_like(m)
        exposed = m & ~nxt
        hi = lows[k + 1] if k + 1 < len(lows) else np.inf
        own = exposed & (hf >= lows[k]) & (hf < hi)
        vals = hf[own] if own.sum() >= 3 else np.clip(hf[exposed & np.isfinite(hf)], lows[k], hi)
        if vals.size == 0:
            vals = np.array([lows[k]])
        p10, p50, p90 = np.percentile(vals, [10, 50, 90])
        top = float(min(max(p50, lows[k]), hi - 0.1))
        if k == 0:
            top = max(top, 2.0)  # sunken courts and ramps inside a footprint do not make it negative
        if tip is not None and k == len(masks) - 1 and k and lows[k] >= top_high + SPIRE_STEP - 1e-6:
            # the topmost spire slice reaches the spire's tip: the highest return two flight lines saw on it
            tv = tip[ndimage.binary_dilation(m) & core2] - base
            tv = tv[np.isfinite(tv)]
            if tv.size and lows[k] < tv.max() <= lows[k] + NOISE_GAP:
                top = max(top, float(tv.max()))
        inner = ndimage.binary_erosion(exposed, st) & core & (rng <= 2 * EDGE_RANGE)
        sl = slope[inner]
        sloped = bool((p90 - p10) > SLOPE_SPREAD and inner.sum() * px >= 10 and len(sl)
                      and 0.15 < np.median(sl) < 2.5 and np.mean((sl > 0.12) & (sl < 3.0)) > 0.6)
        env = None
        if sloped:
            # Rooftop plant (fans, cooling towers, bulkheads) on a flat roof also reads as slope. The roof is the
            # lower envelope: an opening narrower plant does not survive. A real pitched roof, dome or mansard
            # keeps its slope through it; a flat roof with plant comes out mostly flat.
            e3 = smooth_fill(lower_envelope(hf, exposed, ENV_TEST / res), exposed)
            gy3, gx3 = np.gradient(e3, res)
            s3 = np.hypot(gx3, gy3)
            inn = ndimage.binary_erosion(exposed, np.ones((5, 5), bool))
            inn = inn if inn.sum() >= 10 else exposed
            if np.median(s3[inn]) > ENV_SLOPE and np.mean(s3[inn] < 0.08) < ENV_FLAT:
                env = smooth_fill(lower_envelope(hf, exposed, ENV_CAP / res), exposed)
            else:
                sloped = False
                ev = e3[own] if own.sum() >= 3 else e3[exposed]
                top = float(min(max(float(np.median(ev)), lows[k]), hi - 0.1))
                if k == 0:
                    top = max(top, 2.0)
        out.append({"mask": m, "exposed": exposed, "top": top, "p10": float(p10), "p90": float(p90), "sloped": sloped, "env": env})
    # merge levels that do not rise enough above the one below
    merged = [out[0]]
    for lv in out[1:]:
        if lv["top"] - merged[-1]["top"] < MIN_RISE and not lv["sloped"]:
            merged[-1]["exposed"] = merged[-1]["exposed"] | lv["exposed"]
            continue
        merged.append(lv)
    return {"levels": merged, "hf": hf, "inside": inside}, tr


def reviewed_caps() -> dict:
    """model3d/heights_reviewed.json: tall buildings whose lidar top is a crane or a transient, capped at the published
    height (each entry cites its source and what the lidar shows above the cap)."""
    p = Path(__file__).resolve().parent / "heights_reviewed.json"
    return {k: v for k, v in json.loads(p.read_text())["buildings"].items()} if p.exists() else {}


def cap_levels(info, limit: float) -> None:
    """Drop the levels that start above limit (m above base) and hold the rest, flat or sloped, at or under it."""
    lv = info["levels"]
    keep = [lv[0]] + [x for x in lv[1:] if x["top"] - 0.05 <= limit or x["p10"] <= limit - 0.5]
    for x in keep:
        x["top"] = min(x["top"], limit)
        if x.get("env") is not None:
            x["env"] = np.minimum(x["env"], limit)
    if len(keep) < len(lv):  # the new top level shows what the dropped ones covered
        keep[-1]["exposed"] = keep[-1]["mask"].copy()
    info["levels"] = keep
    info["hf"] = np.minimum(info["hf"], limit)


def level_polys(fp_geom, info, tr):
    """Vector polygons for each level, nested, snapped to the footprint near its edge."""
    polys = [fp_geom]
    rim = fp_geom.difference(fp_geom.buffer(-SNAP))
    for lv in info["levels"][1:]:
        v = vectorise(lv["mask"], tr)
        if v.is_empty:
            polys.append(None)
            continue
        v = v.simplify(SIMPLIFY, preserve_topology=True)
        v = v.union(v.buffer(SNAP, join_style="mitre").intersection(rim)).buffer(0)
        parent = next(p for p in reversed(polys) if p is not None)
        v = v.intersection(parent)
        v = shapely.union_all([q for q in polygons_of(v) if q.area >= MIN_AREA]) if polygons_of(v) else Polygon()
        polys.append(v if not v.is_empty else None)
    return polys


def lower_envelope(hf: np.ndarray, region: np.ndarray, r_px: float) -> np.ndarray:
    """Grey opening of hf inside region with a disk of radius r_px: what stands up narrower than the disk goes."""
    r = max(1, int(round(r_px)))
    yy, xx = np.ogrid[-r:r + 1, -r:r + 1]
    fp = xx * xx + yy * yy <= r * r
    big = float(np.nanmax(hf)) + 100.0
    e = ndimage.grey_erosion(np.where(region, hf, big), footprint=fp)
    o = ndimage.grey_dilation(np.where(region, e, -big), footprint=fp)
    return np.where(region, o, np.nan)


def smooth_fill(a: np.ndarray, region: np.ndarray, sigma: float = 1.0) -> np.ndarray:
    """a inside region, inpainted outward from it (nearest), blurred."""
    idx = ndimage.distance_transform_edt(~region, return_distances=False, return_indices=True)
    return ndimage.gaussian_filter(np.nan_to_num(a[tuple(idx)]), sigma)


def cap_surface(info, k, tr, base):
    """A smooth height function for a sloped level: its lower envelope (or the level's exposed pixels),
    inpainted outward, blurred."""
    lv = info["levels"][k]
    hf = info["hf"]
    m = lv["exposed"] & np.isfinite(hf)
    if m.sum() < 4:
        return None
    if lv.get("env") is not None:
        s = lv["env"]
    else:
        idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
        s = ndimage.gaussian_filter(hf[tuple(idx)], 1.0)
    inv = ~tr

    def f(x, y):
        c, r = inv * (np.asarray(x), np.asarray(y))
        v = ndimage.map_coordinates(s, [np.asarray(r) - 0.5, np.asarray(c) - 0.5], order=1, mode="nearest")
        return base + v

    return f


def dense_cap(poly, f, lo: float):
    """Triangulate poly on a CAP_STEP grid and lift it with f (never below lo)."""
    x0, y0, x1, y1 = poly.bounds
    parts = []
    for gx in np.arange(math.floor(x0 / CAP_STEP) * CAP_STEP, x1, CAP_STEP):
        for gy in np.arange(math.floor(y0 / CAP_STEP) * CAP_STEP, y1, CAP_STEP):
            piece = poly.intersection(sbox(gx, gy, gx + CAP_STEP, gy + CAP_STEP))
            for q in polygons_of(piece):
                if q.area < 1e-3:
                    continue
                xy, tri = triangulate(q)
                if len(tri):
                    parts.append(Mesh(np.c_[xy, np.maximum(f(xy[:, 0], xy[:, 1]), lo)], tri.ravel().astype(np.uint32)))
    return Mesh.merge(parts)


def building_mesh(fp_geom, polys, levels, base, caps) -> tuple[Mesh, Mesh]:
    parts, lines = [], []
    tops = [base + lv["top"] for lv in levels]
    below = None  # the last level with geometry
    for k, poly in enumerate(polys):
        if poly is None:
            continue
        if below is None:
            z0 = base
        elif caps[below] is not None:
            lo_b = tops[below - 1] + 0.3 if below else base + 1.0
            z0 = (lambda x, y, f=caps[below], lo=lo_b: np.maximum(f(x, y), lo))
        else:
            z0 = tops[below]
        below_top = tops[below] if below is not None else base
        below = k
        upper = next((p for p in polys[k + 1:] if p is not None), None)
        top_poly = poly if upper is None else poly.difference(upper)
        f = caps[k]
        if f is not None:
            lo = below_top + 0.3 if k else base + 1.0
            g = (lambda x, y, f=f, lo=lo: np.maximum(f(x, y), lo))
            ring_poly = shapely.segmentize(poly, CAP_STEP)
            walls = prism(ring_poly, z0, g, top=False, bottom=(k == 0))
            cap = dense_cap(top_poly, f, lo) if not top_poly.is_empty else None
            parts += [walls, cap]
            lines.append(outline(ring_poly, z0, g, base=(k == 0)))
        else:
            if callable(z0):
                poly = shapely.segmentize(poly, CAP_STEP)
            parts.append(prism(poly, z0, tops[k], top=not top_poly.is_empty, bottom=(k == 0), top_poly=top_poly))
            lines.append(outline(poly, z0, tops[k], base=(k == 0)))
    return Mesh.merge(parts), Mesh.merge(lines)


# ---------------------------------------------------------------- attributes
def opa_by_footprint(fps):
    """OPA records per footprint: the point inside the footprint, else via its PWD parcel."""
    opa = read_geojson_local(RAW / "city_opa.geojson", buffer=60)
    pwd = read_geojson_local(RAW / "city_pwd_parcels.geojson", buffer=60)
    fp_tree = STRtree([f.get("geom_city", f["geom"]) for f in fps])
    pwd_tree = STRtree([g for g, _ in pwd])
    by_parcel = defaultdict(list)
    for i, f in enumerate(fps):
        pid = f["props"].get("parcel_id_num")
        if pid and f["props"].get("parcel_id_source") == "PWD":
            by_parcel[str(pid)].append(i)
    out = defaultdict(list)
    pts = [g for g, _ in opa]
    hits = fp_tree.query(pts, predicate="within")
    direct = defaultdict(list)
    for pi, fi in zip(*hits):
        direct[pi].append(fi)
    phits = pwd_tree.query(pts, predicate="within")
    via = defaultdict(list)
    for pi, qi in zip(*phits):
        via[pi] += by_parcel.get(str(pwd[qi][1].get("parcelid")), [])
    # added footprints (footprints.py) that are part of a City building or only a lidar outline (a court's roof, a
    # strip between footprints) take no OPA records: a point in one is matched as if it were not there (by its PWD
    # parcel, as before they were added), so the City buildings keep the records they had
    no_opa = {i for i, f in enumerate(fps) if f["props"].get("part_of") or f["props"].get("footprint") == "lidar"}
    for pi, (_, p) in enumerate(opa):
        fis = [fi for fi in direct.get(pi, []) if fi not in no_opa] or via.get(pi) or []
        for fi in set(fis):
            out[fi].append(p)
    return out


def tidy(s):
    if not s or not str(s).strip():
        return None
    s = " ".join(str(s).split())
    small = {"of", "and", "the", "at", "on", "in"}
    words = []
    for i, w in enumerate(s.lower().split(" ")):
        words.append(w if (i and w in small) else w[:1].upper() + w[1:])
    return " ".join(words).replace("Bldng", "Building").replace("Blt As", "Built as").replace("Apts", "Apartments")


USE_WORDS = [  # OPA building-code shorthand -> words
    ("mixed-com/res", "mixed commercial/residential"), ("blt as com", "built as commercial"),
    ("blt as resid", "built as residential"), ("blt as res", "built as residential"), ("bldng", "building"),
    ("bldg", "building"), ("apts", "apartments"), ("sngl occp", "single occupancy"), ("sty", "storey"),
    ("res condo", "residential condo"), ("type-*", "type"), (" - ", ", "), ("*", ""), ("  ", " "),
]


def tidy_use(s):
    if not s or not str(s).strip():
        return None
    t = " ".join(str(s).lower().split())
    for a, b in USE_WORDS:
        t = re.sub(r"(?<![a-z])" + re.escape(a) + r"(?![a-z])", b, t) if a[:1].isalpha() else t.replace(a, b)
    t = t.replace("-built as", ", built as").strip(" ,-")
    return t[:1].upper() + t[1:]


def tidy_address(s):
    if not s or not str(s).strip():
        return None
    keep = {"N", "S", "E", "W", "#"}
    words = [w if (w in keep or any(ch.isdigit() for ch in w)) else w.capitalize() for w in str(s).split()]
    return re.sub(r"(\d)(ST|ND|RD|TH)\b", lambda m: m.group(1) + m.group(2).lower(), " ".join(words))


def main_use(recs, *cols):
    """The first non-empty of cols per record; the value carrying the most market value (count breaks ties)."""
    val, cnt = defaultdict(float), Counter()
    for r in recs:
        d = next((str(r[c]).strip() for c in cols if r.get(c) and str(r[c]).strip()), None)
        if d:
            val[d] += max(num(r.get("market_value")) or 0.0, 0.0)
            cnt[d] += 1
    return max(cnt, key=lambda d: (val[d], cnt[d])) if cnt else None


def attributes(f, recs, osm_hit, height_m):
    p = f["props"]
    name = p.get("building_name") or (osm_hit or {}).get("name")
    years = [int(r["year_built"]) for r in recs if str(r.get("year_built") or "").isdigit() and int(r["year_built"]) > 1600]
    year = Counter(years).most_common(1)[0][0] if years else None
    stories_osm = num((osm_hit or {}).get("building:levels"))
    st_opa = max([int(r["number_stories"]) for r in recs if r.get("number_stories")] or [0]) or None
    stories = None
    for cand in (stories_osm, st_opa):
        if cand and 2.2 <= height_m / cand <= 7.5:
            stories = int(cand)
            break
    if stories is None and height_m < 6 and (stories_osm or st_opa):
        stories = int(stories_osm or st_opa)
    locs = Counter(r.get("location") for r in recs)
    condo = len(recs) >= 4 and locs.most_common(1)[0][1] >= 4
    # the use that carries the most market value, not the commonest code: a tower on one big record and a few
    # vacant-land lots (Comcast Center) is an office tower (same rule as model3d/enrich/opa.py's "use")
    use = main_use(recs, "building_code_description_new", "building_code_description") or main_use(recs, "category_code_description")
    use = tidy_use(use)
    if condo and use and "condo" not in use.lower():
        use = f"Condominium ({use[:1].lower() + use[1:]})"
    mv = sum(float(r["market_value"]) for r in recs if r.get("market_value")) or None
    return {
        "name": tidy(name) if name and name.isupper() else name,
        "address": tidy_address(p.get("address")),
        "stories": stories,
        "year_built": year,
        "use": use,
        "market_value": int(mv) if mv else None,
        "opa_records": len(recs),
    }


def part_names(feats: list[dict]) -> None:
    """part_of_name: the name (else address) of the City building an added outline is part of, for the viewer's title."""
    for f in feats:
        if f.get("part_of") is not None:
            par = feats[f["part_of"]]
            f["part_of_name"] = par.get("name") or par.get("address")


def footprint_fields(p: dict) -> dict:
    """Where the footprint came from, on the buildings that are not a City footprint as it is (absent: City L&I)."""
    if p.get("footprint"):
        return {"footprint": p["footprint"], "footprint_ref": p.get("footprint_ref"), "footprint_vintage": p.get("footprint_vintage"),
                **({"part_of": p["part_of"]} if p.get("part_of") else {})}
    return {"footprint_note": p["footprint_note"]} if p.get("footprint_note") else {}


# ---------------------------------------------------------------- attributes only
def osm_hit_of(geom, osm_whole, ow_tree):
    hits = [osm_whole[j] for j in ow_tree.query(geom, predicate="intersects")
            if osm_whole[j]["geom"].intersection(geom).area > 0.5 * min(osm_whole[j]["geom"].area, geom.area)]
    return max(hits, key=lambda o: o["geom"].intersection(geom).area)["tags"] if hits else None


ATTR_FIELDS = ("name", "address", "stories", "year_built", "use", "market_value")


def refresh_attributes() -> None:
    """Recompute the attribute fields of buildings.json (name, address, stories, year built, use, market value)
    from the footprints, OPA and OSM, without the lidar or the meshes: ids, order, heights, ground and the GLB
    stay as they are. Then copies buildings.json to the viewer (as manifest.py does)."""
    from common import WEB

    feats = json.loads((WORK / "buildings.json").read_text())
    fps = load_footprints()
    osm_whole = [o for o in osm_buildings() if not o["part"]]
    ow_tree = STRtree([o["geom"] for o in osm_whole])
    opa = opa_by_footprint(fps)
    changed, j = Counter(), 0
    examples = []
    for i, f in enumerate(fps):
        if j >= len(feats):
            break
        p = f["props"]
        if fp_id(p) != feats[j]["id"]:
            continue  # a footprint the full build dropped (no mesh)
        a = attributes(f, opa.get(i, []), osm_hit_of(f["geom"], osm_whole, ow_tree), feats[j]["height_m"])
        for k in ATTR_FIELDS:
            if feats[j].get(k) != a[k]:
                changed[k] += 1
                if k == "use" and len(examples) < 12:
                    examples.append((j, feats[j].get("name") or feats[j].get("address"), feats[j].get(k), a[k]))
                feats[j][k] = a[k]
        j += 1
    assert j == len(feats), f"matched {j} of {len(feats)} buildings: the footprints changed, run the full build"
    part_names(feats)
    save_json(WORK / "buildings.json", feats)
    WEB.mkdir(parents=True, exist_ok=True)
    (WEB / "buildings.json").write_text((WORK / "buildings.json").read_text())
    print(f"buildings.json attributes refreshed for {j} buildings; changed: {dict(changed)}")
    for e in examples:
        print(f"  #{e[0]} {e[1]}: use {e[2]!r} -> {e[3]!r}")


# ---------------------------------------------------------------- main
def main() -> None:
    if "--attributes" in sys.argv:
        refresh_attributes()
        return
    t0 = time.time()
    L = lidar()
    g = L["fine"]
    gmin = ground_min()
    fps = load_footprints()
    print(f"{len(fps)} City footprints in the box; ground_min {gmin:.2f} m; lidar {LIDAR_SOURCE}")
    bld = L["bld"]
    has_bld = np.isfinite(bld).mean() > 0.05
    roof = np.where(np.isfinite(bld), bld, L["dsm"]) if has_bld else L["dsm"]
    roof = ndimage.median_filter(np.nan_to_num(roof, nan=-999), 3)
    valid = roof > -100
    # spires: the surface two flight lines confirm (lidar.py top2; within 0.5 m), never above the roof surface
    tip = L.get("top2")
    conf = ndimage.maximum_filter(np.nan_to_num(tip, nan=-999), 3) if tip is not None else None
    if conf is not None:
        conf = np.where(conf > -100, np.minimum(conf, roof), np.nan)
    dtm = L["dtm"]
    cg = L["coarse"]
    osm = osm_buildings()
    osm_whole = [o for o in osm if not o["part"]]
    osm_parts = [o for o in osm if o["part"]]
    ow_tree = STRtree([o["geom"] for o in osm_whole])
    op_tree = STRtree([o["geom"] for o in osm_parts])
    opa = opa_by_footprint(fps)
    caps_rev = reviewed_caps()

    clay = Material("building", srgb_to_linear("#f4f2ee"), roughness=0.85)
    nodes, feats, meshes, edge_meshes = [], [], [], []
    stats = Counter()
    for i, f in enumerate(fps):
        geom = f["geom"]
        p = f["props"]
        ring = shapely.segmentize(geom.boundary, 1.0)
        rc = shapely.get_coordinates(ring)
        gz = cg.sample(dtm, rc[:, 0], rc[:, 1])
        base = float(gz.min()) - 0.3
        ground = float(np.median(gz))
        x0, y0, x1, y1 = geom.bounds
        r0 = max(0, int((g.n0 - y1) / g.res) - 3)
        r1 = min(g.n, int((g.n0 - y0) / g.res) + 4)
        c0 = max(0, int((x0 - g.e0) / g.res) - 3)
        c1 = min(g.n, int((x1 - g.e0) / g.res) + 4)
        info, tr = roof_of(geom, roof[r0:r1, c0:c1], valid[r0:r1, c0:c1], g, r0, c0, base,
                           conf=conf[r0:r1, c0:c1] if conf is not None else None,
                           tip=tip[r0:r1, c0:c1] if tip is not None else None)
        cap = caps_rev.get(fp_id(p)) or ({"cap_m": p["cap_m"]} if p.get("cap_m") else None)
        if info is not None and cap:
            cap_levels(info, cap["cap_m"] + (ground - base))
            stats["capped" if "source" in cap else "capped_added"] += 1  # reviewed caps cite a source; an added lidar
            # outline is held to its own roof (footprints.py cap_m: its gap's 95th percentile + 1 m), not a neighbour's wall
        lid_h = (max(lv["top"] for lv in info["levels"]) - (ground - base)) if info else 0.0
        osm_hits = [osm_whole[j] for j in ow_tree.query(geom, predicate="intersects")
                    if osm_whole[j]["geom"].intersection(geom).area > 0.5 * min(osm_whole[j]["geom"].area, geom.area)]
        osm_hit = max(osm_hits, key=lambda o: o["geom"].intersection(geom).area)["tags"] if osm_hits else None
        source = "lidar"
        mesh = None
        # newer than the lidar: nothing stands in the footprint in the lidar (under 3 m) but OSM has a building with
        # a height (the City's max_hgt is not used for this: next to a tower it often holds the tower's height).
        # With the 2024-25 lidar a lower lidar height is the newer value, not a building finished after the flight:
        # OSM heights on footprints that also hold a garage or a lower wing put Parc Rittenhouse's garage at 62 m
        # (lidar 25 m) and both Icon Apartments footprints at 27.5 m (accuracy.py)
        osm_h = max([num(o["tags"].get("height")) or 0 for o in osm_hits] + [0])
        if info is None or (osm_h > 6 and lid_h < 3.0):
            # newer than the lidar: OSM parts with heights, else the City's own height
            parts = [osm_parts[j] for j in op_tree.query(geom, predicate="intersects")]
            parts = [o for o in parts if num(o["tags"].get("height")) and o["geom"].intersection(geom).area > 0.5 * o["geom"].area]
            if parts:
                ms = []
                for o in parts:
                    h = num(o["tags"]["height"])
                    mh = num(o["tags"].get("min_height")) or 0.0
                    ms.append(prism(o["geom"].intersection(geom), ground + mh if mh else base, ground + h))
                    edge_meshes.append(outline(o["geom"].intersection(geom), ground + mh if mh else base, ground + h, base=True))
                rest = geom.difference(shapely.union_all([o["geom"] for o in parts]))
                if rest.area > 0.05 * geom.area:  # what the parts leave uncovered: the City's height
                    ms.append(prism(rest, base, ground + (p.get("approx_hgt") or 10) * FT))
                mesh = Mesh.merge(ms)
                source, height = "osm", max(num(o["tags"]["height"]) for o in parts)
            else:
                h, source = (osm_h, "osm") if osm_h > 0 else ((p.get("approx_hgt") or 10) * FT, "city")
                mesh = prism(geom, base, ground + h)
                edge_meshes.append(outline(geom, base, ground + h, base=True))
                height = h
        else:
            polys = level_polys(geom, info, tr)
            levels = info["levels"]
            caps = [cap_surface(info, k, tr, base) if lv["sloped"] else None for k, lv in enumerate(levels)]
            mesh, lines = building_mesh(geom, polys, levels, base, caps)
            edge_meshes.append(lines)
            height = lid_h
            stats["levels"] += len([q for q in polys if q is not None])
            stats["sloped"] += sum(c is not None for c in caps)
        stats[source] += 1
        if mesh is None or len(mesh.idx) == 0:
            continue
        idx = len(feats)
        a = attributes(f, opa.get(i, []), osm_hit, height)
        feats.append({"id": fp_id(p), "name": a["name"], "address": a["address"],
                      "height_m": round(float(height), 1), "stories": a["stories"], "year_built": a["year_built"],
                      "use": a["use"], "source": source, "market_value": a["market_value"],
                      "ground_m": round(ground - gmin, 2), **footprint_fields(p)})
        mesh.attrs["_FEATURE_ID"] = np.full(len(mesh.pos), idx, np.uint16)
        meshes.append(mesh)
        nodes.append((f"b{idx:04d}", [(mesh, clay, 4)], {"feature": idx, "name": a["name"] or a["address"]}))
        if i % 200 == 0:
            print(f"  {i}/{len(fps)} {time.time() - t0:.0f} s")
    index = {f["id"]: k for k, f in enumerate(feats)}
    for f in feats:  # part_of: the City building's index in buildings.json
        if f.get("part_of") is not None:
            f["part_of"] = index.get(f["part_of"])
    part_names(feats)
    stats["added"] = sum(1 for f in feats if f.get("footprint"))
    WORK.mkdir(parents=True, exist_ok=True)
    s_raw = write_glb(WORK / "buildings_raw.glb", nodes, gmin)
    merged = Mesh.merge(meshes)
    s_web = write_glb(WORK / "buildings_web.glb", [("buildings", [(merged, clay, 4)], {})], gmin)
    write_npz(WORK / "buildings.npz", [("buildings", [(merged, clay, 4)], {})], gmin)
    edges = Mesh.merge(edge_meshes)  # the linework of the renders (Blender draws them as thin curves)
    write_npz(WORK / "buildings_edges.npz", [("edges", [(edges, Material("building-edge", srgb_to_linear("#7c3aed")), 1)], {})], gmin)
    print(f"  {len(edges.idx) // 2:,} feature edges")
    save_json(WORK / "buildings.json", feats)
    top = max(m.pos[:, 2].max() for m in meshes) - gmin
    save_json(WORK / "buildings_stats.json", {"count": len(feats), "sources": {k: stats[k] for k in ("lidar", "osm", "city")},
                                              "added_footprints": stats["added"],
                                              "levels": stats["levels"], "sloped_levels": stats["sloped"], "capped_reviewed": stats["capped"],
                                              "vertices": int(len(merged.pos)), "triangles": int(len(merged.idx) // 3),
                                              "max_height_m": round(float(top), 1), "ground_min_m": gmin,
                                              "vector_shift_m": list(vector_shift())})
    print(f"{len(feats)} buildings ({dict(stats)}), {len(merged.pos):,} vertices, {len(merged.idx) // 3:,} triangles; "
          f"raw {s_raw / 1e6:.1f} MB, web {s_web / 1e6:.1f} MB; top {top:.1f} m above ground_min; {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
