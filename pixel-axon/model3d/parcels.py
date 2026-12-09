"""Parcels: City Department of Records lot lines, draped 25 cm above the terrain, as glTF lines.

    SITE=center-city .venv/bin/python model3d/parcels.py
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import shapely

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BOX_LOCAL, RAW, WORK, Material, Mesh, polygons_of, read_geojson_local, save_json, srgb_to_linear, write_glb, write_npz  # noqa: E402
from frame import dtm_at, ground_min  # noqa: E402

LIFT = 0.25
STEP = 4.0


def main() -> None:
    gmin = ground_min()
    rows = read_geojson_local(RAW / "city_parcels.geojson")
    lots = [(g, p) for g, p in rows if p.get("status") in (1, 3)]
    # one line per shared edge: the union of all lot boundaries, clipped to the box
    lines = shapely.union_all([g.boundary for g, _ in lots]).intersection(BOX_LOCAL)
    lines = shapely.segmentize(shapely.line_merge(lines), STEP)
    segs = []
    for ln in getattr(lines, "geoms", [lines]):
        c = shapely.get_coordinates(ln)
        if len(c) >= 2:
            segs.append(np.stack([c[:-1], c[1:]], 1))
    seg = np.concatenate(segs)  # (k, 2, 2)
    pts = seg.reshape(-1, 2)
    z = dtm_at(pts[:, 0], pts[:, 1]) + LIFT
    mesh = Mesh(np.c_[pts, z], np.arange(len(pts), dtype=np.uint32))
    m = Material("parcel-line", srgb_to_linear("#7c3aed"), roughness=1.0, unlit=True)
    n_in = sum(1 for g, _ in lots if g.intersection(BOX_LOCAL).area > 0.5 * g.area)
    nodes = [("parcels", [(mesh, m, 1)], {"what": "DOR parcel lines", "lots": n_in})]
    size = write_glb(WORK / "parcels_web.glb", nodes, gmin)
    write_npz(WORK / "parcels.npz", nodes, gmin)
    save_json(WORK / "parcels_stats.json", {"lots": n_in, "segments": int(len(seg)), "length_km": round(float(lines.length) / 1000, 1)})
    print(f"parcels: {n_in} lots, {len(seg):,} segments, {lines.length / 1000:.1f} km of line, {size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
