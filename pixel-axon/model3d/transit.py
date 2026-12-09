"""Underground transit: SEPTA's subways, the trolley tunnel, the Regional Rail tunnel, PATCO, platforms,
concourses and entrances, from OpenStreetMap.

    SITE=center-city .venv/bin/python model3d/transit.py

Open data gives the routes and their stacking (OSM `layer`), not their depths. Depths here are
approximate and stated: the top of rail sits DEPTH_PER_LAYER m below the street for each layer below
ground (layer -2: 10 m, -3: 14.5 m, -4: 19 m), which keeps the real order where lines cross (the
Broad Street Line passes under the Market-Frankford Line and the trolley tunnel at City Hall).
Concourses (OSM corridors and footways at layer or level -1) are 3.5 m tall slabs 1 m below the street.

- tunnels: the tracks of one line and layer, buffered TUNNEL_HALF_WIDTH m and merged, as a box section
  5 m tall: one closed volume per line;
- tracks: the track centrelines as lines, 0.3 m above top of rail;
- platforms: OSM platform areas (or lines buffered 1.5 m), 1.1 m above top of rail;
- concourses and entrances (shafts from the concourse up to the street, 3 x 3 m).

Writes data/<site>/model3d/transit_web.glb, transit.npz and transit.json (lines and stations).
"""

from __future__ import annotations

import json
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BOX_LOCAL, RAW, WORK, Material, Mesh, geom_to_local, polygons_of, prism, save_json, srgb_to_linear, write_glb, write_npz  # noqa: E402
from frame import dtm_at, ground_min  # noqa: E402

DEPTH_PER_LAYER = 4.5
DEPTH_OFFSET = 1.0
TUNNEL_HALF_WIDTH = 2.4
TUNNEL_HEIGHT = 5.0
CONCOURSE = (-4.5, -1.0)  # m below street: floor, ceiling
LINES = {  # (railway, name test) -> display name; first match wins
    "Broad Street Line": "Broad Street Line (SEPTA subway)",
    "Market-Frankford Line": "Market-Frankford Line (SEPTA subway)",
    "PATCO": "PATCO Speedline",
    "tram": "Subway-surface trolley tunnel (SEPTA)",
    "rail": "Regional Rail: Center City Commuter Connection (SEPTA)",
}
COLORS = {  # violet family: the transit layer is violet in the Vision REAL look
    "Broad Street Line (SEPTA subway)": "#6d28d9",
    "Market-Frankford Line (SEPTA subway)": "#7c3aed",
    "Subway-surface trolley tunnel (SEPTA)": "#8b5cf6",
    "Regional Rail: Center City Commuter Connection (SEPTA)": "#a78bfa",
    "PATCO Speedline": "#5b21b6",
}


def layer_of(t: dict) -> int:
    for k in ("layer", "level"):
        v = str(t.get(k, "")).split(";")[0].strip()
        try:
            return int(float(v))
        except ValueError:
            continue
    return 0


def line_name(t: dict) -> str | None:
    rw = t.get("railway")
    name = (t.get("name") or "") + " " + (t.get("operator") or "")
    if rw == "subway":
        for key in ("Broad Street Line", "Market-Frankford Line", "PATCO"):
            if key in name:
                return LINES[key]
        return LINES["Broad Street Line"] if "Southeastern" in name else LINES["PATCO"]  # crossovers
    if rw in ("tram", "light_rail"):
        return LINES["tram"]
    if rw == "rail":
        return LINES["rail"]
    return None


def depth(layer: int) -> float:
    return DEPTH_OFFSET + DEPTH_PER_LAYER * abs(layer)


def main() -> None:
    gmin = ground_min()
    d = json.loads((RAW / "osm.json").read_text())
    els = d["elements"]
    tracks = defaultdict(list)  # (line, layer) -> [LineString]
    platforms, corridors, entrances, stations = [], [], [], []
    for e in els:
        t = e.get("tags", {})
        if e["type"] == "way" and "geometry" in e:
            coords = [(q["lon"], q["lat"]) for q in e["geometry"]]
            if len(coords) < 2:
                continue
            g = geom_to_local(LineString(coords))
            if not g.intersects(BOX_LOCAL.buffer(30)):
                continue
            lay = layer_of(t)
            rw = t.get("railway")
            if rw in ("subway", "tram", "light_rail", "rail") and (t.get("tunnel") == "yes" or lay < 0):
                name = line_name(t)
                if name:
                    tracks[(name, lay)].append(g)
            elif (rw == "platform" or t.get("public_transport") == "platform") and lay < 0:
                closed = coords[0] == coords[-1] and len(coords) >= 4
                poly = geom_to_local(Polygon(coords)) if closed else g.buffer(1.5, cap_style="flat")
                platforms.append((poly.buffer(0), lay))
            elif t.get("highway") in ("corridor", "footway", "steps", "pedestrian") and (lay < 0 or t.get("indoor") == "yes"):
                corridors.append(g.buffer(2.5 if t.get("highway") != "steps" else 1.5, cap_style="flat"))
            elif t.get("indoor") in ("corridor", "area", "room") and lay < 0 and coords[0] == coords[-1]:
                corridors.append(geom_to_local(Polygon(coords)).buffer(0))
        elif e["type"] == "node":
            p = geom_to_local(Point(e["lon"], e["lat"]))
            if not BOX_LOCAL.contains(p):
                continue
            if t.get("railway") == "subway_entrance":
                entrances.append(p)
            elif t.get("railway") in ("station", "halt") or t.get("public_transport") == "station":
                if t.get("name"):
                    stations.append({"name": t["name"], "e": round(p.x, 1), "n": round(p.y, 1),
                                     "kind": "subway" if t.get("subway") == "yes" or t.get("station") == "subway" else
                                     ("trolley" if t.get("tram") == "yes" or t.get("railway") == "halt" else "rail")})

    nodes, meta_lines = [], []
    track_mesh, n_ways = [], 0
    for (name, lay), geoms in sorted(tracks.items()):
        lines = shapely.union_all(geoms).intersection(BOX_LOCAL)
        if lines.is_empty:
            continue
        n_ways += len(geoms)
        dz = depth(lay)
        vol = lines.buffer(TUNNEL_HALF_WIDTH, cap_style="flat", join_style="mitre").intersection(BOX_LOCAL)
        vol = shapely.segmentize(vol, 8.0)
        tunnel = prism(vol, lambda x, y, dz=dz: dtm_at(x, y) - dz - 0.6, lambda x, y, dz=dz: dtm_at(x, y) - dz + TUNNEL_HEIGHT - 0.6)
        mat = Material(f"tunnel {name}", srgb_to_linear(COLORS[name], 0.55), roughness=0.6)
        nodes.append((f"tunnel: {name} (layer {lay})", [(tunnel, mat, 4)], {"line": name, "depth_m": dz}))
        seg = shapely.segmentize(lines, 6.0)
        for ln in getattr(seg, "geoms", [seg]):
            c = shapely.get_coordinates(ln)
            if len(c) < 2:
                continue
            p = np.repeat(c, 2, axis=0)[1:-1]
            z = dtm_at(p[:, 0], p[:, 1]) - dz + 0.3
            track_mesh.append(Mesh(np.c_[p, z], np.arange(len(p), dtype=np.uint32)))
        meta_lines.append({"line": name, "osm_layer": lay, "top_of_rail_below_street_m": dz,
                           "length_m": round(float(lines.length))})
    rails = Mesh.merge(track_mesh)
    nodes.append(("tracks", [(rails, Material("track", srgb_to_linear("#4c1d95"), unlit=True), 1)], {}))

    plat = []
    for poly, lay in platforms:
        poly = poly.intersection(BOX_LOCAL)
        if poly.is_empty or poly.area < 2:
            continue
        dz = depth(lay)
        plat.append(prism(poly, lambda x, y, dz=dz: dtm_at(x, y) - dz, lambda x, y, dz=dz: dtm_at(x, y) - dz + 1.1))
    nodes.append(("platforms", [(Mesh.merge(plat), Material("platform", srgb_to_linear("#ddd6fe"), roughness=0.8), 4)], {}))

    conc = shapely.union_all(corridors).intersection(BOX_LOCAL) if corridors else Polygon()
    conc = shapely.union_all([q for q in polygons_of(conc) if q.area > 4])
    conc_m = prism(shapely.segmentize(conc, 8.0), lambda x, y: dtm_at(x, y) + CONCOURSE[0], lambda x, y: dtm_at(x, y) + CONCOURSE[1]) if not conc.is_empty else None
    shafts = [prism(Point(p.x, p.y).buffer(1.5, cap_style="square"), float(dtm_at(p.x, p.y)[0]) + CONCOURSE[0],
                    float(dtm_at(p.x, p.y)[0]) + 0.3) for p in entrances]
    m_conc = Material("concourse", srgb_to_linear("#c4b5fd", 0.7), roughness=0.8)
    nodes.append(("concourses", [(conc_m, m_conc, 4)], {}))
    nodes.append(("entrances", [(Mesh.merge(shafts), Material("entrance", srgb_to_linear("#7c3aed")), 4)], {}))

    size = write_glb(WORK / "transit_web.glb", nodes, gmin)
    write_npz(WORK / "transit.npz", nodes, gmin)
    info = {"lines": meta_lines, "stations": stations, "entrances": len(entrances), "track_ways": n_ways,
            "platform_m2": round(sum(p.area for p, _ in platforms)), "concourse_m2": round(conc.area),
            "depth_rule": f"top of rail = street - ({DEPTH_OFFSET} + {DEPTH_PER_LAYER} x |OSM layer|) m; approximate",
            "source": "OpenStreetMap (ODbL)"}
    save_json(WORK / "transit.json", info)
    print(f"transit: {len(meta_lines)} line/layer tunnels from {n_ways} track ways, {len(platforms)} platforms, "
          f"{len(entrances)} entrances, {len(stations)} stations, concourse {conc.area:.0f} m², {size / 1e6:.1f} MB")
    for m in meta_lines:
        print("  ", m)


if __name__ == "__main__":
    main()
