"""Schematic floor plates per building (update plan B9) -> web/public/data/<site>/model/floors.json.

    SITE=center-city /opt/anaconda3/envs/geospatial/bin/python model3d/floors.py

Methods: content/methods/floor-plates.md and content/methods/floor-core-estimate.md (both approved: false, so the
viewer labels everything here "modelled, not yet approved"). Not real floor plans.

Reads   data/<site>/model3d/buildings.npz (the building mesh: east, north, up; z above ground_min; feature ids),
        web/public/data/<site>/model/buildings.json and buildings_detail.json (storeys and the checks' fixes),
        data/<site>/research/packets/<id>.json (the reported areas: OPA livable area, benchmarking floor area).

Per building:
- storeys: the display fix of the cross-source checks when there is one, else buildings.json, else estimated as
  height / 3.6 m (rounded, at least 1) and marked "estimated";
- floor-to-floor = height / storeys;
- the plate of storey k (0 = ground floor) is the union of the mesh's upward faces (the level prisms' roofs) that sit
  above the storey's mid-height, seen from above: the levels the model has, stacked. Consecutive storeys with the
  same plate share one entry;
- gross floor area estimate = the sum of the plate areas over the storeys; beside it the reported areas and the
  difference (reported first);
- for 6+ storeys only, an estimated core: a rectangle at the typical plate's centre, turned to the plate's minimum
  rotated rectangle, sized as a share of the plate by use (floor-core-estimate.md). Estimated, not surveyed.

Coordinates are the viewer's: glTF x = east, z = -north, metres from the box centre, written as integers in
decimetres (divide by 10). Heights are metres above the building's ground (ground_m in buildings.json).
"""

from __future__ import annotations

import json
import os
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import MultiPolygon, Polygon
from shapely import affinity

SITE = os.environ.get("SITE", "center-city")
ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web" / "public" / "data" / SITE / "model"
DATA = ROOT / "data" / SITE
DEFAULT_FTF = 3.6  # m, the same rough storey height as research_packets.py's gfa_m2_rough
SQFT_M2 = 0.09290304
SIMPLIFY_M = 0.25
GRID = 0.01  # m, precision grid for the unions (the mesh has slivers that break exact unions)
CORE_MIN_STOREYS = 6
# core share of the plate by use (floor-core-estimate.md; rule of thumb, not yet cited or approved)
CORE_SHARE = {"office": 0.18, "residential": 0.12, "hotel": 0.14, "other": 0.15}
CORE_TALL = 30  # storeys; taller buildings get CORE_TALL_ADD more
CORE_TALL_ADD = 0.03


def use_class(use: str | None, packet: dict | None) -> str:
    u = " ".join(filter(None, [use, ((packet or {}).get("facts", {}).get("opa") or {}).get("category"),
                                ((packet or {}).get("facts", {}).get("energy") or {}).get("property_type")])).lower()
    if any(k in u for k in ("hotel", "motel")):
        return "hotel"
    if any(k in u for k in ("apart", "condo", "resid", "dwelling", "multi family", "multifamily", "row")):
        return "residential"
    if any(k in u for k in ("office", "commercial", "bank", "gov't", "government")):
        return "office"
    return "other"


def ring_out(coords) -> list[int]:
    """A ring in viewer coordinates (x east, z = -north), decimetres, without the closing point."""
    a = np.asarray(coords)[:-1]
    return [int(v) for xy in a for v in (round(xy[0] * 10), round(-xy[1] * 10))]


def poly_out(g) -> list[list[list[int]]]:
    polys = [g] if isinstance(g, Polygon) else list(getattr(g, "geoms", []))
    out = []
    for p in polys:
        if p.is_empty or p.area < 1.0:
            continue
        p = shapely.geometry.polygon.orient(p, 1.0)
        out.append([ring_out(p.exterior.coords)] + [ring_out(r.coords) for r in p.interiors])
    return out


def core_for(plate, share: float):
    """A rectangle of share x plate area at the plate's centre, turned like the plate's minimum rotated rectangle."""
    mrr = plate.minimum_rotated_rectangle
    c = np.asarray(mrr.exterior.coords)[:4]
    e1, e2 = c[1] - c[0], c[2] - c[1]
    l1, l2 = np.hypot(*e1), np.hypot(*e2)
    if min(l1, l2) < 1e-6:
        return None
    ang = np.degrees(np.arctan2(*(e1 if l1 >= l2 else e2)[::-1]))
    long_, short = max(l1, l2), min(l1, l2)
    ratio = min(2.5, max(1.0, long_ / short))
    area = share * plate.area
    w = np.sqrt(area / ratio)
    h = w * ratio
    ctr = plate.centroid if plate.contains(plate.centroid) else plate.representative_point()
    rect = shapely.box(-h / 2, -w / 2, h / 2, w / 2)
    rect = affinity.translate(affinity.rotate(rect, ang, origin=(0, 0)), ctr.x, ctr.y)
    core = shapely.intersection(rect, plate, grid_size=GRID)
    return core if not core.is_empty else None


def main() -> None:
    rows = json.loads((WEB / "buildings.json").read_text())
    detail = json.loads((WEB / "buildings_detail.json").read_text())["buildings"]
    z = np.load(DATA / "model3d" / "buildings.npz")
    pos, idx, fid = z["pos0"].astype(np.float64), z["idx0"].reshape(-1, 3), z["fid0"]
    tri = pos[idx]  # (m, 3, 3)
    n = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    up = n[:, 2] > 1e-6 * np.linalg.norm(n, axis=1).clip(1e-12)
    up &= np.abs(n[:, 2]) > 0.2 * np.linalg.norm(n, axis=1)  # roofs, not near-vertical slivers
    tri, tfid = tri[up], fid[idx[up, 0]]
    order = np.argsort(tfid, kind="stable")
    tri, tfid = tri[order], tfid[order]
    bounds = np.searchsorted(tfid, np.arange(len(rows) + 1))

    out, n_levels, n_plates, n_core = [], 0, 0, 0
    for i, b in enumerate(rows):
        t = tri[bounds[i]:bounds[i + 1]]
        rec = {"id": b["id"], "i": i}
        H = b.get("height_m") or 0.0
        if len(t) == 0 or H <= 0:
            out.append({**rec, "plates": [], "note": "no roof faces in the model"})
            continue
        fix = ((detail[i].get("checks") or {}).get("fix") or {}).get("stories") if i < len(detail) else None
        if fix:
            storeys, s_src = int(fix[0]), f"cross-source fix ({fix[1]})"
        elif b.get("stories"):
            storeys, s_src = int(b["stories"]), "pipeline (OPA / OSM)"
        else:
            storeys, s_src = max(1, int(round(H / DEFAULT_FTF))), f"estimated: height / {DEFAULT_FTF} m"
        ftf = H / storeys
        g = b.get("ground_m") or 0.0
        zr = t[:, :, 2].mean(axis=1) - g  # each roof face's height above the building's ground
        polys = shapely.polygons(t[:, :, :2])
        ok = shapely.area(polys) > 1e-4
        polys, zr = polys[ok], zr[ok]
        desc = np.argsort(-zr)
        polys, zr = polys[desc], zr[desc]
        n_levels += len(np.unique(np.round(zr, 0)))
        plates, cur, taken = [], None, 0
        for k in range(storeys - 1, -1, -1):  # top down: each storey adds the roofs above its mid-height
            mid = (k + 0.5) * ftf
            j = int(np.searchsorted(-zr, -mid, side="left"))
            if j > taken:
                add = shapely.union_all(polys[taken:j], grid_size=GRID).buffer(0.05).buffer(-0.05)
                cur = add if cur is None else shapely.union(cur, add, grid_size=GRID)
                cur = shapely.make_valid(cur.simplify(SIMPLIFY_M))
                cur = shapely.union_all([g for g in getattr(cur, "geoms", [cur]) if g.geom_type in ("Polygon", "MultiPolygon")],
                                        grid_size=GRID)
                taken = j
                plates.append({"from": k, "to": k, "geom": cur})
            elif plates:
                plates[-1]["from"] = k
        plates.reverse()
        gfa = sum(p["geom"].area * (p["to"] - p["from"] + 1) for p in plates)
        pkt = DATA / "research" / "packets" / f"{b['id']}.json"
        packet = json.loads(pkt.read_text()) if pkt.exists() else None
        f = (packet or {}).get("facts", {})
        reported = []
        opa, en = f.get("opa") or {}, f.get("energy") or {}
        if opa.get("livable_area_sqft"):
            reported.append({"what": "OPA livable area", "sqft": opa["livable_area_sqft"],
                             **({"shared_parcels": opa.get("parcels_shared")} if (opa.get("parcels_shared") or 1) > 1 else {})})
        if en.get("floor_area_ft2"):
            reported.append({"what": f"Building benchmarking floor area ({en.get('year')})", "sqft": en["floor_area_ft2"],
                             **({"shared_property": True} if en.get("shares_property_with") else {})})
        for r in reported:
            r["m2"] = round(r["sqft"] * SQFT_M2)
            r["diff_pct"] = round(100 * (gfa - r["m2"]) / r["m2"], 1) if r["m2"] else None
        flags = []
        if not 2.4 <= ftf <= 6.5:
            flags.append(f"floor-to-floor {ftf:.1f} m is outside 2.4-6.5 m: storeys or height may be off")
        if not plates:
            flags.append("no plate: the roofs sit below the first storey's mid-height")
        rec.update({"storeys": storeys, "storeys_source": s_src, "height_m": round(H, 1), "ftf_m": round(ftf, 2),
                    "gfa_est_m2": round(gfa), "gfa_est_sqft": round(gfa / SQFT_M2), "reported": reported,
                    "plates": [{"from": p["from"], "to": p["to"], "area_m2": round(p["geom"].area, 1),
                                "poly": poly_out(p["geom"])} for p in plates]})
        n_plates += len(plates)
        if storeys >= CORE_MIN_STOREYS and plates:
            typ = max(plates, key=lambda p: (p["to"] - p["from"], -p["from"]))
            uc = use_class(b.get("use"), packet)
            share = CORE_SHARE[uc] + (CORE_TALL_ADD if storeys >= CORE_TALL else 0)
            plate_poly = max(getattr(typ["geom"], "geoms", [typ["geom"]]), key=lambda p: p.area)
            core = core_for(plate_poly, share)
            if core is not None:
                rec["core"] = {"estimated": True, "label": "estimated, not surveyed", "use": uc, "share": share,
                               "area_m2": round(core.area, 1), "storeys": [typ["from"], typ["to"]], "poly": poly_out(core)}
                n_core += 1
        if flags:
            rec["flags"] = flags
        out.append(rec)

    doc = {"schema": "clm.floors.v1", "site": SITE,
           "method": ["floor-plates", "floor-core-estimate"], "approved": False,
           "label": "modelled schematic floor plates, not real plans",
           "axes": "x east, z = -north (glTF), decimetres from the box centre; storey k spans k*ftf_m to (k+1)*ftf_m "
                   "above the building's ground_m",
           "default_ftf_m": DEFAULT_FTF, "core_share": CORE_SHARE, "core_tall": [CORE_TALL, CORE_TALL_ADD],
           "buildings": out}
    path = WEB / "floors.json"
    path.write_text(json.dumps(doc, separators=(",", ":")))
    est = sum(1 for r in out if str(r.get("storeys_source", "")).startswith("estimated"))
    flagged = sum(1 for r in out if r.get("flags"))
    print(f"{len(out)} buildings, {n_plates} distinct plates, {n_core} estimated cores, storeys estimated for {est}, "
          f"flagged {flagged}; floors.json {path.stat().st_size / 1e6:.2f} MB")
    diffs = [r["reported"][0]["diff_pct"] for r in out if r.get("reported") and r["reported"][0].get("diff_pct") is not None]
    if diffs:
        print(f"estimate vs first reported area: median {np.median(diffs):+.0f}%, "
              f"within 25% for {np.mean(np.abs(diffs) <= 25):.0%} of {len(diffs)}")


if __name__ == "__main__":
    main()
