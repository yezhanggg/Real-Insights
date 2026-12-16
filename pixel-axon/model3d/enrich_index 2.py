"""The building index the enrichment fetchers work from: one feature per building in buildings.json, in its order.

    SITE=center-city .venv/bin/python model3d/enrich_index.py      # writes <work>/enrich/_index.geojson

Each feature: the footprint (lon/lat, EPSG:4326, clipped to the box) and properties: index (into buildings.json),
id (City BIN, objectid fallback; an added footprint's own id, model3d/footprints.py), footprint (where an added
footprint came from: overture, osm or lidar; absent for City footprints), address, opa (OPA parcel numbers matched to the footprint, as buildings.py does),
lon/lat of the centroid, x/y (metres east/north of the box centre) and ground_m. The fetchers (model3d/enrich/*)
write <work>/enrich/<source>.json keyed by index; model3d/enrich.py merges them.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import shapely
from pyproj import Transformer
from shapely.ops import transform

sys.path.insert(0, str(Path(__file__).resolve().parent))
from buildings import fp_id, load_footprints, opa_by_footprint  # noqa: E402
from common import CX, CY, WORK, vector_shift  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402


def main() -> None:
    feats = json.loads((WORK / "buildings.json").read_text())
    fps = load_footprints()
    opa = opa_by_footprint(fps)
    dx, dy = vector_shift()
    to_ll = Transformer.from_crs(config.CRS, "EPSG:4326", always_xy=True)

    def to_lonlat(g):
        return transform(lambda x, y, z=None: to_ll.transform(x + CX - dx, y + CY - dy), g)

    out, j = [], 0
    for i, f in enumerate(fps):
        if j >= len(feats):
            break
        p = f["props"]
        fid = fp_id(p)
        if fid != feats[j]["id"]:
            continue  # a footprint buildings.py dropped (no mesh)
        g = f["geom"]
        c = g.representative_point()
        ll = to_lonlat(g)
        cl = to_lonlat(c)
        recs = opa.get(i, [])
        out.append({"type": "Feature", "geometry": shapely.geometry.mapping(ll), "properties": {
            "index": j, "id": fid, "bin": p.get("bin"), "address": feats[j]["address"], "name": feats[j]["name"],
            "opa": sorted({str(r["parcel_number"]) for r in recs if r.get("parcel_number")}),
            "lon": round(cl.x, 7), "lat": round(cl.y, 7), "x": round(c.x, 1), "y": round(c.y, 1),
            "ground_m": feats[j]["ground_m"], "height_m": feats[j]["height_m"], "area_m2": round(g.area, 1),
            **({"footprint": p["footprint"]} if p.get("footprint") else {})}})
        j += 1
    assert j == len(feats), f"matched {j} of {len(feats)} buildings"
    d = WORK / "enrich"
    d.mkdir(exist_ok=True)
    (d / "_index.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": out}))
    n_opa = sum(bool(f["properties"]["opa"]) for f in out)
    print(f"wrote {d / '_index.geojson'}: {len(out)} buildings, {n_opa} with OPA parcel numbers")


if __name__ == "__main__":
    main()
