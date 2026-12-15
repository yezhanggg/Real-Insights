"""Footprints on top of the City's: tower strips given back to the tower, and the buildings the City data misses.

    SITE=center-city .venv/bin/python model3d/footprints.py      # writes <work>/footprints.json

Run after lidar.py and align.py, before buildings.py: buildings.load_footprints() applies <work>/footprints.json to
the City of Philadelphia L&I footprints, so buildings.py, its --attributes refresh, enrich_index.py and accuracy.py
all read the same outlines. Without the file they read the City footprints as they are.

1. Strips. Where the 2024 lidar shows a taller neighbour's roof inside a low building's City footprint, along their
   shared edge, the strip goes to the neighbour: pixels of the footprint more than STRIP_RISE above its own median
   roof (on the robust surface and on the surface two flight lines confirm, as buildings.py reads them), whose
   neighbourhood across the edge is the neighbour's footprint at the same height (STRIP_SHARE of it), no deeper than
   STRIP_DEPTH from the neighbour. Otherwise buildings.py drops these strips (spires are read 1 m in from the
   footprint's edge) and the tower loses them (Boyd Theater, 1702 Walnut, 1837 Chestnut, 1617 Walnut St).
2. Missing buildings. Raised areas no City footprint covers (accuracy.py's gap rule), each checked in
   model3d/footprints_reviewed.json. Outline from the best source: Overture's building (2026-11-18 release,
   model-raw/overture/), else OSM's, minus the City footprints; else, for the areas listed under "lidar" there,
   vectorised from the lidar (labelled so). Appended after the City buildings in a fixed order, so the City
   buildings keep their ids and order. Every added outline records its source, id and vintage.
"""

from __future__ import annotations

import json
import re
import sys
import time
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely
from rasterio import features
from scipy import ndimage
from shapely.geometry import Point, shape

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BOX_LOCAL, RAW, SIZE, WORK, polygons_of, save_json  # noqa: E402
from frame import LIDAR_SOURCE, lidar  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402

REVIEWED = Path(__file__).resolve().parent / "footprints_reviewed.json"
OVERTURE = RAW / "overture" / "buildings.geojson"
RAISED = 2.5  # m above the lidar ground: standing structure (accuracy.py)
NDVI_MIN = 0.12  # as trees.py and accuracy.py
GAP_MIN = 25.0  # m², smallest gap (accuracy.py)
MATCH_M = 6.0  # a reviewed position matches the gap whose centroid is within this
COVER = 0.5  # an Overture or OSM building is the gap's source if it covers this share of it
PIECE_MIN = 8.0  # m², smallest piece of an outline kept
PIECE_RAISED = 0.5  # a piece of an outline is kept if this share of it stands up in the lidar
STRIP_RISE = 8.0  # m above the footprint's own median roof
STRIP_DEPTH = 4.0  # m, deepest strip from the neighbour's footprint
STRIP_SHARE = 0.8  # share of the raised ring across the edge that is the neighbour's footprint
STRIP_MIN = 4.0  # m², smallest strip (all of one footprint's strips towards one neighbour)
STRIP_PART_MIN = 2.0  # m², smallest piece of one
PARCEL_PAD = 0.5  # m: added outlines stay inside the DOR parcels and City footprints grown by this (not in the street)
NOT_BUILDINGS = {"roof", "bridge", "carport", "canopy"}  # OSM building=* values that are not buildings with walls


def vectorise(mask: np.ndarray, transform) -> shapely.Geometry:
    polys = [shape(g) for g, v in features.shapes(mask.astype("uint8"), mask=mask, transform=transform) if v == 1]
    return shapely.union_all(polys) if polys else shapely.Polygon()


def opened(g, r: float = 0.4):
    """g without parts narrower than 2 r (slivers between two datasets' outlines of the same edge)."""
    o = g.buffer(-r, join_style="mitre").buffer(r, join_style="mitre").intersection(g)
    return shapely.union_all([q for q in polygons_of(o) if q.area >= PIECE_MIN]) if polygons_of(o) else shapely.Polygon()


def surfaces(L):
    """The roof surface as buildings.py reads it (absolute m, 3 x 3 median) and the one two flight lines confirm."""
    bld = L["bld"]
    roof = np.where(np.isfinite(bld), bld, L["dsm"]) if np.isfinite(bld).mean() > 0.05 else L["dsm"]
    roof = ndimage.median_filter(np.nan_to_num(roof, nan=-999), 3)
    roof = np.where(roof > -100, roof, np.nan)
    tip = L.get("top2")
    if tip is None:
        return roof, roof
    conf = ndimage.maximum_filter(np.nan_to_num(tip, nan=-999), 3)
    return roof, np.where(conf > -100, np.minimum(conf, roof), np.nan)


# ---------------------------------------------------------------- 1. strips
def strips(fps, L, lab):
    g = L["fine"]
    roof, conf = surfaces(L)
    st = np.ones((3, 3), bool)
    objs = ndimage.find_objects(lab)
    med = np.full(len(fps) + 1, np.nan)
    for j, sl in enumerate(objs):
        if sl is None:
            continue
        m = lab[sl] == j + 1
        core = ndimage.binary_erosion(m, st, iterations=2)
        v = roof[sl][core if core.sum() >= 8 else m]
        v = v[np.isfinite(v)]
        if v.size:
            med[j + 1] = np.median(v)
    found = defaultdict(lambda: {"mask": None, "win": None, "parts": []})
    for j, sl in enumerate(objs):
        if sl is None or not np.isfinite(med[j + 1]):
            continue
        r0, r1 = max(sl[0].start - 12, 0), min(sl[0].stop + 12, g.n)
        c0, c1 = max(sl[1].start - 12, 0), min(sl[1].stop + 12, g.n)
        W = (slice(r0, r1), slice(c0, c1))
        A = lab[W] == j + 1
        hA = med[j + 1]
        R, C, Lw = roof[W], conf[W], lab[W]
        H = A & (R > hA + STRIP_RISE) & (C > hA + STRIP_RISE)
        H = ndimage.binary_opening(H, np.ones((2, 2), bool))  # a 0.5 m rim is the 3 x 3 median, not a strip
        kl, nk = ndimage.label(H, st)
        for k in range(1, nk + 1):
            K = kl == k
            if K.sum() * g.res ** 2 < STRIP_PART_MIN:
                continue
            hk = float(np.median(R[K]))
            ring = ndimage.binary_dilation(K, st, iterations=2) & ~A
            hi = ring & (np.abs(R - hk) < max(3.0, 0.1 * (hk - hA)))
            nb = Lw[hi]
            nb = nb[nb > 0]
            if nb.size < 4:
                continue
            B, cnt = np.unique(nb, return_counts=True)
            b = int(B[np.argmax(cnt)])
            share = cnt.max() / hi.sum()
            depth = float((ndimage.distance_transform_edt(Lw != b) * g.res)[K].max())
            if share < STRIP_SHARE or depth > STRIP_DEPTH:
                continue
            f = found[(j, b - 1)]
            if f["mask"] is None:
                f["mask"], f["win"] = np.zeros_like(A), W
            f["mask"] |= K
            f["parts"].append((float(K.sum() * g.res ** 2), hk - hA, depth, share))
    out = []
    for (a, b), f in found.items():
        area = sum(p[0] for p in f["parts"])
        if area < STRIP_MIN or (b, a) in found:  # strips both ways between two footprints: which is whose is unclear
            continue
        W = f["win"]
        from rasterio.transform import Affine

        tr = Affine(g.res, 0, g.e0 + W[1].start * g.res, 0, -g.res, g.n0 - W[0].start * g.res)
        poly = vectorise(f["mask"], tr)
        out.append({"from": a, "to": b, "poly": poly, "area_m2": round(area, 1),
                    "rise_m": round(max(p[1] for p in f["parts"]), 1), "depth_m": round(max(p[2] for p in f["parts"]), 1),
                    "share": round(min(p[3] for p in f["parts"]), 2)})
    return out


def apply_strips(geoms: list, found: list) -> list[dict]:
    """Move each strip from its footprint to the neighbour's (in place); returns what was moved."""
    done = []
    for s in sorted(found, key=lambda s: (s["from"], s["to"])):
        a, b = geoms[s["from"]], geoms[s["to"]]
        piece = s["poly"].simplify(0.25).buffer(0.3, join_style="mitre").intersection(a)  # the vectorised edge is half a pixel in
        if piece.area < STRIP_MIN:
            continue
        nb = shapely.union_all([b, piece])
        # close the hairline between the strip and the neighbour (two outlines of one edge), only inside the two
        nb = nb.buffer(0.3, join_style="mitre").buffer(-0.3, join_style="mitre").intersection(shapely.union_all([a, b]))
        na = a.difference(nb)
        na = shapely.union_all([q for q in polygons_of(na) if q.area >= 2.0]) if polygons_of(na) else na
        nb = shapely.union_all([q for q in polygons_of(nb) if q.area >= 0.5])
        moved = a.area - na.area
        geoms[s["from"]], geoms[s["to"]] = na, nb
        done.append({**{k: v for k, v in s.items() if k != "poly"}, "moved_m2": round(moved, 1),
                     "wkt": shapely.to_wkt(shapely.set_precision(piece, 0.01), rounding_precision=2)})
    return done


# ---------------------------------------------------------------- 2. missing buildings
def blobs(L, lab):
    """accuracy.py's gaps: raised, not green, more than 1.5 m from any City footprint, at least GAP_MIN, in the box."""
    import rasterio  # noqa: PLC0415

    g = L["fine"]
    dtm_f = ndimage.zoom(L["dtm"], L["coarse"].res / g.res, order=1)[: g.n, : g.n]
    hag = L["dsm"] - dtm_f
    raised = hag > RAISED
    with rasterio.open(config.GRID / "naip.tif") as src:
        r_, nir = src.read(1).astype(np.float32), src.read(4).astype(np.float32)
    ndvi = (nir - r_) / np.maximum(nir + r_, 1)
    ce, cn = g.centers()
    nr = np.clip(((SIZE / 2 - cn) / config.RES).astype(int), 0, ndvi.shape[0] - 1)
    nc = np.clip(((ce + SIZE / 2) / config.RES).astype(int), 0, ndvi.shape[1] - 1)
    green = ndvi[nr[:, None], nc[None, :]] > NDVI_MIN
    inbox = (np.abs(cn)[:, None] < SIZE / 2) & (np.abs(ce)[None, :] < SIZE / 2)
    anyfp = ndimage.binary_dilation(lab > 0, iterations=3)
    blob = ndimage.binary_opening(raised & ~green & ~anyfp & inbox, np.ones((3, 3), bool))
    bl, nb = ndimage.label(blob)
    tip = L.get("top2")
    out = []
    if not nb:
        return out, hag, raised & ~green & inbox
    sizes = ndimage.sum(blob, bl, range(1, nb + 1)) * g.res ** 2
    for q in np.flatnonzero(sizes >= GAP_MIN) + 1:
        m = bl == q
        rr, cc = np.nonzero(m)
        h = hag[m]
        out.append({"label": int(q), "e": round(float(ce[cc].mean()), 1), "n": round(float(cn[rr].mean()), 1),
                    "area_m2": round(float(sizes[q - 1])), "height_m": round(float(np.median(h)), 1),
                    "one_flight_share": round(float(1 - np.isfinite(tip[m]).mean()), 2) if tip is not None else None,
                    "mask": m, "poly": vectorise(m, g.transform())})
    out.sort(key=lambda b: -b["area_m2"])
    return out, hag, raised & ~green & inbox


def overture_buildings():
    """Overture 2026-11-18 buildings in the box: (local geometry, GERS id, properties, OSM way id or None)."""
    from common import geom_to_local  # noqa: PLC0415

    if not OVERTURE.exists():
        return [], None
    state = OVERTURE.with_name(OVERTURE.name + ".state")
    release = json.loads(state.read_text()).get("last_release") if state.exists() else None
    out = []
    for f in json.loads(OVERTURE.read_text())["features"]:
        if not f.get("geometry"):
            continue
        gm = geom_to_local(shape(f["geometry"]))
        gm = gm if gm.is_valid else gm.buffer(0)
        if gm.is_empty or not gm.intersects(BOX_LOCAL):
            continue
        p = f.get("properties") or {}
        rec = ((p.get("sources") or [{}])[0].get("record_id") or "")
        m = re.match(r"^w(\d+)@", rec)
        out.append((gm, f.get("id"), p, int(m.group(1)) if m else None))
    return out, release


def kind_of(b) -> str:
    if b["one_flight_share"] is not None and b["one_flight_share"] > 0.7:
        return "seen by one flight line only (a crane, a bird or a moving vehicle)"
    if b["height_m"] < 4.5:
        return "under 4.5 m in a street, lot or plaza (vehicles, kiosks, sheds, street furniture)"
    return "not a building in the 2025 photo (leaf-off trees, most of them, and street furniture)"


def main() -> None:
    from buildings import fp_id, load_footprints, osm_buildings, tidy_address  # noqa: PLC0415

    t0 = time.time()
    L = lidar()
    g = L["fine"]
    fps = load_footprints(edits=False)
    n_city = len(fps)
    ids = [fp_id(f["props"]) for f in fps]
    lab = features.rasterize([(f["geom"], j + 1) for j, f in enumerate(fps)], out_shape=(g.n, g.n),
                             transform=g.transform(), dtype="int32")
    # ---- 1. strips
    found = strips(fps, L, lab)
    geoms = [f["geom"] for f in fps]
    moved = apply_strips(geoms, found)
    for s in moved:
        s["from_id"], s["to_id"] = ids[s["from"]], ids[s["to"]]
        s["from_address"], s["to_address"] = (tidy_address(fps[s["from"]]["props"].get("address")),
                                              tidy_address(fps[s["to"]]["props"].get("address")))
    notes = defaultdict(list)
    for x in moved:
        notes[x["from"]].append(f"a {x['moved_m2']:.0f} m² strip of {x['to_address'] or x['to_id']} (lidar: {x['rise_m']:.0f} m above this roof) given to it")
        notes[x["to"]].append(f"a {x['moved_m2']:.0f} m² strip of its roof inside {x['from_address'] or x['from_id']}'s City footprint added")
    print(f"strips: {len(moved)} moved to a taller neighbour, {sum(s['moved_m2'] for s in moved):.0f} m²; {time.time() - t0:.0f} s")
    # ---- 2. missing buildings
    rev = json.loads(REVIEWED.read_text())
    gaps, hag, standing = blobs(L, lab)
    _, conf = surfaces(L)
    dtm_f = L["dsm"] - hag
    print(f"gaps: {len(gaps)} raised areas no City footprint covers, {sum(b['area_m2'] for b in gaps):,} m²")

    def match(lst):
        out = {}
        for r in lst:
            d = [(np.hypot(b["e"] - r["e"], b["n"] - r["n"]), k) for k, b in enumerate(gaps)]
            dist, k = min(d)
            if dist > MATCH_M:
                print(f"  reviewed position ({r['e']}, {r['n']}) matches no gap (nearest {dist:.1f} m)")
                continue
            out[k] = r
        return out

    want_lidar, excluded = match(rev.get("lidar", [])), match(rev.get("exclude", []))
    ov, release = overture_buildings()
    ov_tree = shapely.STRtree([x[0] for x in ov]) if ov else None
    osm = osm_buildings()
    osm_by_id = {o["id"]: o for o in osm}
    osm_whole = [o for o in osm if not o["part"]]
    osm_tree = shapely.STRtree([o["geom"] for o in osm_whole])
    city_u = shapely.union_all(geoms)
    city_tree = shapely.STRtree(geoms)
    # the blocks: DOR parcels (and the City footprints), so an outline does not run into the street
    from common import read_geojson_local  # noqa: PLC0415

    blocks = shapely.union_all([gm for gm, _ in read_geojson_local(RAW / "city_parcels.geojson", buffer=60)] + [city_u])
    blocks = blocks.buffer(PARCEL_PAD, join_style="mitre")
    by_source: dict[tuple, dict] = {}
    left = []
    for k, b in enumerate(gaps):
        poly = b["poly"]
        if k in excluded:
            left.append({**{x: b[x] for x in ("e", "n", "area_m2", "height_m")}, "kind": excluded[k]["kind"], "why": excluded[k]["note"]})
            continue
        src = None
        if ov:
            hits = []
            for i in ov_tree.query(poly, predicate="intersects"):
                gm, gid, p, way = ov[int(i)]
                tags = osm_by_id.get(way, {}).get("tags", {}) if way else {}
                if tags.get("building") in NOT_BUILDINGS or p.get("class") in NOT_BUILDINGS or p.get("is_underground"):
                    continue
                cov = gm.intersection(poly).area / poly.area
                if cov >= COVER:
                    hits.append((cov, ("overture", gid)))
            if hits:
                src = max(hits)[1]
        if src is None:
            hits = []
            for i in osm_tree.query(poly, predicate="intersects"):
                o = osm_whole[int(i)]
                if o["tags"].get("building") in NOT_BUILDINGS:
                    continue
                cov = o["geom"].intersection(poly).area / poly.area
                if cov >= COVER:
                    hits.append((cov, ("osm", o["id"])))
            if hits:
                src = max(hits)[1]
        if src is None and k in want_lidar:
            src = ("lidar", k)
        if src is None:
            left.append({**{x: b[x] for x in ("e", "n", "area_m2", "height_m")}, "kind": "left out", "why": kind_of(b)})
            continue
        by_source.setdefault(src, {"gaps": []})["gaps"].append(k)
    # outlines: Overture and OSM minus the City footprints; lidar vectorised; none overlaps another
    added, taken = [], city_u
    order = sorted(by_source, key=lambda s: ({"overture": 0, "osm": 1, "lidar": 2}[s[0]], -sum(gaps[k]["area_m2"] for k in by_source[s]["gaps"])))
    from rasterio.transform import Affine  # noqa: PLC0415

    for src in order:
        ks = by_source[src]["gaps"]
        kind, ref = src
        if kind in ("overture", "osm"):
            if kind == "overture":
                gm, gid, p, way = next(x for x in ov if x[1] == ref)
            else:
                o = osm_by_id[ref]
                gm, gid, p, way = o["geom"], None, {}, ref
            raw = gm.intersection(BOX_LOCAL)
            rest = opened(raw.intersection(blocks).difference(taken))
            keep = []
            for q in polygons_of(rest):
                m = features.rasterize([(q, 1)], out_shape=(g.n, g.n), transform=g.transform(), dtype="uint8") > 0
                if m.sum() and standing[m].mean() >= PIECE_RAISED:
                    keep.append(q)
            geom = shapely.union_all(keep) if keep else shapely.Polygon()
            tags = osm_by_id.get(way, {}).get("tags", {}) if way else {}
            # the City building it is part of: one Overture/OSM outline that also covers most of a City footprint
            part = None
            best = 0.0
            for i in city_tree.query(raw, predicate="intersects"):
                ov_share = geoms[int(i)].intersection(raw).area / geoms[int(i)].area
                if ov_share > 0.5 and ov_share > best:
                    best, part = ov_share, int(i)
            if kind == "overture":
                srcs = p.get("sources") or []
                ds = ", ".join(sorted({s.get("dataset") for s in srcs if s.get("dataset")}))
                fref = f"Overture Maps buildings {release} release, building {gid} (outline from {srcs[0].get('dataset') if srcs else '?'}"
                fref += f" {srcs[0].get('record_id')})" if srcs and srcs[0].get("record_id") else ")"
                rec = {"footprint": "overture", "footprint_ref": fref, "footprint_datasets": ds,
                       "footprint_vintage": f"Overture {release}" + (f"; OSM edit {srcs[0].get('update_time', '')[:10]}" if srcs and srcs[0].get("update_time") else "")}
                fid = f"overture:{gid}"
            else:
                rec = {"footprint": "osm", "footprint_ref": f"OpenStreetMap way {way}", "footprint_datasets": "OpenStreetMap",
                       "footprint_vintage": f"OSM extract {json.loads((RAW / 'osm.json').read_text()).get('osm3s', {}).get('timestamp_osm_base', '')[:10]}"}
                fid = f"osm:w{way}"
        else:
            b = gaps[ref]
            # the gap grown back over the 1.5 m it was kept from the City footprints, standing and not green
            near = ndimage.binary_dilation(b["mask"], iterations=4) & standing & (lab == 0)
            lb, _ = ndimage.label(near)
            keep_l = np.unique(lb[b["mask"] & near])
            m = np.isin(lb, keep_l[keep_l > 0])
            m = ndimage.binary_fill_holes(ndimage.binary_opening(m, np.ones((2, 2), bool)))
            geom = vectorise(m, g.transform()).buffer(0.5, join_style="mitre").buffer(-0.5, join_style="mitre")
            geom = geom.simplify(0.5, preserve_topology=True)
            geom = opened(geom.intersection(BOX_LOCAL).intersection(blocks).difference(taken))
            tags = {}
            part = None
            court = None
            # the City building it is part of: the footprint whose open court it roofs (the outline is then the
            # court's, the footprint's inner ring), else the footprint it touches longest whose roof is at the same height
            best = 0.0
            for i in city_tree.query(geom, predicate="intersects"):
                for q in polygons_of(geoms[int(i)]):
                    holes = [shapely.Polygon(r) for r in q.interiors]
                    hit = [h for h in holes if h.intersection(geom).area > 0.5 * geom.area]
                    if hit:
                        part, best, court = int(i), np.inf, hit[0]
            if court is not None:
                geom = opened(court.difference(taken))
            hb = b["height_m"]
            for i in city_tree.query(geom.buffer(1.0), predicate="intersects"):
                edge = geoms[int(i)].buffer(1.0).intersection(geom.boundary).length
                mm = features.rasterize([(geoms[int(i)], 1)], out_shape=(g.n, g.n), transform=g.transform(), dtype="uint8") > 0
                hv = hag[mm & ndimage.binary_dilation(m, iterations=4)]
                hv = hv[np.isfinite(hv)]
                if edge > best and hv.size and abs(float(np.median(hv)) - hb) < max(3.0, 0.1 * hb):
                    best, part = edge, int(i)
            # what stands well above the reviewed roof and continues a City footprint's roof at its height is that
            # building's (a tower's edge the City outline leaves out): it goes to it, as the strips above
            Bm = b["mask"]
            M = features.rasterize([(geom, 1)], out_shape=(g.n, g.n), transform=g.transform(), dtype="uint8") > 0
            main = b["height_m"]
            gone = np.zeros_like(M)
            if court is None:
                T = M & (hag > main + STRIP_RISE) & (conf - dtm_f > main + STRIP_RISE)
                T = ndimage.binary_opening(T, np.ones((2, 2), bool))
                kl, nk = ndimage.label(T, np.ones((3, 3), bool))
                for c in range(1, nk + 1):
                    K = kl == c
                    if K.sum() * g.res ** 2 < STRIP_PART_MIN:
                        continue
                    hk = float(np.median(hag[K]))
                    ring = ndimage.binary_dilation(K, iterations=2) & ~M
                    hi = ring & (np.abs(hag - hk) < max(3.0, 0.1 * (hk - main)))
                    nb = lab[hi]
                    nb = nb[nb > 0]
                    if nb.size < 4:
                        continue
                    vals, cnt = np.unique(nb, return_counts=True)
                    j = int(vals[np.argmax(cnt)]) - 1
                    if cnt.max() / hi.sum() < STRIP_SHARE:
                        continue
                    piece = vectorise(K, g.transform()).buffer(0.3, join_style="mitre").intersection(geom)
                    if piece.area < STRIP_PART_MIN:
                        continue
                    nbg = shapely.union_all([geoms[j], piece]).buffer(0.3, join_style="mitre").buffer(-0.3, join_style="mitre")
                    nbg = nbg.intersection(shapely.union_all([geoms[j], geom]))
                    geom = opened(geom.difference(nbg))
                    geoms[j] = shapely.union_all([q for q in polygons_of(nbg) if q.area >= 0.5])
                    taken = shapely.union_all([taken, geoms[j]])
                    gone |= K
                    notes[j].append(f"a {piece.area:.0f} m² edge of its roof outside the City footprint added (2024 lidar: {hk:.0f} m, "
                                    f"continuous with this roof)")
                    print(f"  {ids[j]}: {piece.area:.0f} m² of its roof at {hk:.0f} m from the lidar outline at ({b['e']}, {b['n']})")
            rest = hag[Bm & ~gone]
            rest = rest[np.isfinite(rest)]
            cap_m = round(float(np.percentile(rest, 95)) + 1.0, 1) if rest.size else None
            how = (f"the open court (inner ring) of City footprint {ids[part]}, roofed at about {b['height_m']:.0f} m in the 2024 USGS 3DEP lidar ({LIDAR_SOURCE})"
                   if court is not None else
                   f"vectorised from the 2024 USGS 3DEP lidar ({LIDAR_SOURCE}): standing more than {RAISED} m above the lidar ground, "
                   "not green in NAIP, outside the City footprints, inside the DOR parcels")
            rec = {"footprint": "lidar", "footprint_ref": f"Outline: {how}; reviewed against the City's April 2025 aerial photo",
                   "footprint_datasets": "USGS 3DEP lidar", "footprint_vintage": "lidar flown 2024-12-17 to 2025-04-02",
                   "review": want_lidar[ref]["note"], "cap_m": cap_m}
            fid = f"lidar:{b['e']:.0f},{b['n']:.0f}"
        if geom.is_empty or geom.area < PIECE_MIN:
            for k in ks:
                left.append({**{x: gaps[k][x] for x in ("e", "n", "area_m2", "height_m")}, "kind": "left out",
                             "why": f"{kind} outline has nothing standing outside the City footprints"})
            continue
        taken = shapely.union_all([taken, geom])
        addr = None
        if tags.get("addr:housenumber") and tags.get("addr:street"):
            addr = f"{tags['addr:housenumber']} {tags['addr:street']}"
        added.append({"id": fid, **rec, "name": tags.get("name"), "address": addr,
                      "osm_building": tags.get("building"), "part_of": ids[part] if part is not None else None,
                      "area_m2": round(geom.area, 1),
                      "gaps": [[gaps[k]["e"], gaps[k]["n"], gaps[k]["area_m2"], gaps[k]["height_m"]] for k in ks],
                      "wkt": shapely.to_wkt(shapely.set_precision(geom, 0.01), rounding_precision=2)})
    edited = [{"index": j, "id": ids[j], "wkt": shapely.to_wkt(shapely.set_precision(geoms[j], 0.01), rounding_precision=2),
               "note": "; ".join(notes[j])} for j in sorted(notes)]
    cover = sum(1 for a in added for _ in a["gaps"])
    print(f"added {len(added)} buildings ({dict((k, sum(a['footprint'] == k for a in added)) for k in ('overture', 'osm', 'lidar'))}), "
          f"{sum(a['area_m2'] for a in added):,.0f} m², from {cover} gaps; {len(left)} gaps left out, "
          f"{sum(x['area_m2'] for x in left):,} m²; {time.time() - t0:.0f} s")
    for a in added:
        print(f"  {a['id']:<52} {a['footprint']:<8} {a['area_m2']:>7.0f} m²  {a['name'] or a['address'] or ''}"
              f"{' (part of ' + a['part_of'] + ')' if a['part_of'] else ''}")
    save_json(WORK / "footprints.json", {
        "about": "Edits to the City of Philadelphia L&I footprints, applied by buildings.load_footprints(): strips of a taller "
                 "neighbour inside a low building's footprint moved to the neighbour's, and buildings the City data misses, "
                 "appended after the City buildings. Geometry in WKT, metres east/north of the box centre (the model's local "
                 "frame, on the lidar). Written by model3d/footprints.py; reviewed in model3d/footprints_reviewed.json.",
        "generated": time.strftime("%Y-%m-%d"),
        "city_footprints": n_city,
        "rules": {"strip_rise_m": STRIP_RISE, "strip_depth_m": STRIP_DEPTH, "strip_share": STRIP_SHARE, "strip_min_m2": STRIP_MIN,
                  "gap_min_m2": GAP_MIN, "raised_m": RAISED, "cover": COVER, "piece_raised": PIECE_RAISED},
        "strips": moved,
        "city_edited": edited,
        "added": added,
        "left_out": left,
    })
    print(f"wrote {WORK / 'footprints.json'}")


if __name__ == "__main__":
    main()
