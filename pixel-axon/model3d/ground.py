"""Ground and land cover: the lidar terrain with the NAIP photo, streets and sidewalks; the CNN class slab.

    SITE=center-city .venv/bin/python model3d/ground.py

ground: a slab whose top is the 2024 lidar ground (2 m mesh) with NAIP 2022 draped on it, plus
  - roadway: the City's curb polygons of drivable pavement (cartways), 3 cm above the terrain,
  - sidewalk: the public sidewalk, i.e. the blocks inside the curbs minus the DOR parcels, raised 15 cm
    with a curb face along the cartway.
landcover: the same terrain as a 1 m slab coloured by the CNN 2022 classes (palette from the voxel meta).

Writes data/<site>/model3d/{ground,landcover}_raw.glb (Blender) and _web.glb (model3d/pack.mjs).
"""

from __future__ import annotations

import io
import json
import math
import sys
from pathlib import Path

import numpy as np
import rasterio
import shapely
from PIL import Image
from shapely.geometry import box as sbox

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BOX_LOCAL, RAW, SIZE, WORK, Material, Mesh, grid_mesh, polygons_of, prism, read_geojson_local, save_json, srgb_to_linear, triangulate, write_glb, write_npz  # noqa: E402
from frame import dtm_at, ground_min  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402

STEP = 2.0  # m, terrain mesh
SLAB = 2.0  # m below the lowest ground: the bottom of the ground slab
DRAPE_STEP = 6.0  # m, the grid that slabs are cut on so they follow the terrain
CURB = 0.15  # m
ROAD_LIFT = 0.03


def terrain_mesh(lift: float = 0.0) -> Mesh:
    n = int(round(SIZE / STEP)) + 1
    e = np.linspace(-SIZE / 2, SIZE / 2, n)
    nn = np.linspace(SIZE / 2, -SIZE / 2, n)
    E, N = np.meshgrid(e, nn)
    z = dtm_at(E.ravel(), N.ravel()).reshape(E.shape) + lift
    return grid_mesh(z, e, nn)


def skirt(bottom: float, lift: float = 0.0) -> Mesh:
    """The four sides of the slab, from the terrain edge down to `bottom`, and the bottom face."""
    n = int(round(SIZE / STEP)) + 1
    s = np.linspace(-SIZE / 2, SIZE / 2, n)
    h = SIZE / 2
    edges = [(s, np.full(n, -h)), (np.full(n, h), s), (s[::-1], np.full(n, h)), (np.full(n, -h), s[::-1])]  # ccw
    parts = []
    for ex, ny in edges:
        top = dtm_at(ex, ny) + lift
        k = len(ex)
        pos = np.r_[np.c_[ex, ny, np.full(k, bottom)], np.c_[ex, ny, top]]
        i = np.arange(k - 1)
        idx = np.c_[i, i + 1, k + i + 1, i, k + i + 1, k + i].ravel()
        parts.append(Mesh(pos, idx.astype(np.uint32)))
    parts.append(Mesh(np.array([[-h, -h, bottom], [h, -h, bottom], [h, h, bottom], [-h, h, bottom]]),
                      np.array([0, 2, 1, 0, 3, 2], np.uint32)))
    return Mesh.merge(parts)


def drape(poly, lift: float) -> Mesh:
    """A polygon cut on a DRAPE_STEP grid, each vertex at terrain + lift."""
    parts = []
    x0, y0, x1, y1 = poly.bounds
    cells = [sbox(gx, gy, gx + DRAPE_STEP, gy + DRAPE_STEP)
             for gx in np.arange(math.floor(x0 / DRAPE_STEP) * DRAPE_STEP, x1, DRAPE_STEP)
             for gy in np.arange(math.floor(y0 / DRAPE_STEP) * DRAPE_STEP, y1, DRAPE_STEP)]
    tree = shapely.STRtree(cells)
    for ci in tree.query(poly, predicate="intersects"):
        piece = poly.intersection(cells[ci])
        for q in polygons_of(piece):
            if q.area < 1e-3:
                continue
            xy, tri = triangulate(q)
            if len(tri):
                parts.append(Mesh(np.c_[xy, dtm_at(xy[:, 0], xy[:, 1]) + lift], tri.ravel().astype(np.uint32)))
    return Mesh.merge(parts)


def curb_faces(poly, z_lo: float, z_hi: float) -> Mesh:
    """Vertical faces along a polygon's rings, from terrain + z_lo to terrain + z_hi (no caps)."""
    poly = shapely.segmentize(poly, DRAPE_STEP)
    return prism(poly, lambda x, y: dtm_at(x, y) + z_lo, lambda x, y: dtm_at(x, y) + z_hi, top=False, bottom=False)


def streets():
    curbs = read_geojson_local(RAW / "city_curbs.geojson", buffer=5)
    road = shapely.union_all([g for g, p in curbs if p.get("fcode") != 9999]).intersection(BOX_LOCAL)
    blocks = shapely.union_all([g for g, p in curbs if p.get("fcode") == 9999]).intersection(BOX_LOCAL)
    parcels = read_geojson_local(RAW / "city_parcels.geojson", buffer=5)
    lots = shapely.union_all([g for g, p in parcels if p.get("status") in (1, 3)]).buffer(0.05)
    walk = blocks.difference(lots).difference(road)
    walk = shapely.union_all([q for q in polygons_of(walk.buffer(-0.2).buffer(0.2)) if q.area > 2.0])
    road = shapely.union_all([q for q in polygons_of(road) if q.area > 2.0])
    return road, walk


def naip_texture() -> bytes:
    with rasterio.open(config.GRID / "naip.tif") as src:
        rgb = src.read([1, 2, 3])
    img = Image.fromarray(np.transpose(rgb, (1, 2, 0))).resize((2048, 2048), Image.LANCZOS)
    b = io.BytesIO()
    img.save(b, "JPEG", quality=86, optimize=True, progressive=False)
    return b.getvalue()


def landcover_texture() -> tuple[bytes, bytes, dict]:
    meta = json.loads((config.OUT / "meta.json").read_text())
    pal = {ly["key"]: ly["palette"][2] for ly in meta["layers"] if ly.get("key") in config.CLASSES}
    with rasterio.open(config.GRID / "model_class.tif") as src:
        cls = src.read(1)
    lut = np.zeros((256, 3), np.uint8)
    lut[:] = (200, 200, 200)
    for i, k in enumerate(config.CLASSES):
        h = pal[k].lstrip("#")
        lut[i] = [int(h[j:j + 2], 16) for j in (0, 2, 4)]
    img = Image.fromarray(lut[cls])
    b = io.BytesIO()
    img.save(b, "WEBP", lossless=True, quality=100, method=6)
    p = io.BytesIO()
    img.save(p, "PNG", optimize=True)
    share = {k: round(float((cls == i).mean()), 4) for i, k in enumerate(config.CLASSES)}
    return b.getvalue(), p.getvalue(), {"palette": pal, "share": share}


def main() -> None:
    gmin = ground_min()
    bottom = gmin - SLAB
    top = terrain_mesh()
    side = skirt(bottom)
    road, walk = streets()
    road_m = drape(road, ROAD_LIFT)
    walk_m = Mesh.merge([drape(walk, CURB), curb_faces(walk, ROAD_LIFT, CURB)])
    naip = naip_texture()
    photo = Material("naip-2022", (1, 1, 1, 1), roughness=1.0, texture=naip, mime="image/jpeg")
    sides = Material("ground-side", srgb_to_linear("#e7e5e4"), roughness=1.0)
    m_road = Material("roadway", srgb_to_linear("#d6d3d1"), roughness=0.95)
    m_walk = Material("sidewalk", srgb_to_linear("#f5f5f4"), roughness=0.95)
    nodes = [("terrain", [(top, photo, 4)], {"what": "2024 lidar ground, NAIP 2022 photo"}),
             ("ground-sides", [(side, sides, 4)], {}),
             ("roadway", [(road_m, m_road, 4)], {"what": "City curbs: drivable pavement"}),
             ("sidewalk", [(walk_m, m_walk, 4)], {"what": "Blocks inside the curbs minus DOR parcels, +0.15 m"})]
    s1 = write_glb(WORK / "ground_web.glb", nodes, gmin)
    write_npz(WORK / "ground.npz", nodes, gmin)
    (WORK / "naip_2048.jpg").write_bytes(naip)

    webp, png, lc = landcover_texture()
    (WORK / "landcover.png").write_bytes(png)
    lift = -0.3  # just under the ground: assembled, the photo shows; with the ground hidden, the classes do
    lc_top = terrain_mesh(lift)
    lc_side = skirt(gmin - 1.0, lift)
    m_lc = Material("cnn-2022-classes", (1, 1, 1, 1), roughness=1.0, texture=webp, mime="image/webp", nearest=True)
    m_lc_png = Material("cnn-2022-classes", (1, 1, 1, 1), roughness=1.0, texture=png, mime="image/png", nearest=True)
    s2 = write_glb(WORK / "landcover_web.glb", [("landcover", [(lc_top, m_lc, 4)], {}), ("landcover-sides", [(lc_side, sides, 4)], {})], gmin)
    write_npz(WORK / "landcover.npz", [("landcover", [(lc_top, m_lc_png, 4)], {}), ("landcover-sides", [(lc_side, sides, 4)], {})], gmin)
    stats = {"terrain_vertices": int(len(top.pos)), "roadway_m2": round(road.area), "sidewalk_m2": round(walk.area),
             "roadway_triangles": int(len(road_m.idx) // 3), "sidewalk_triangles": int(len(walk_m.idx) // 3),
             "ground_min_m": gmin, "landcover": lc}
    save_json(WORK / "ground_stats.json", stats)
    print(f"ground {s1 / 1e6:.1f} MB, landcover {s2 / 1e6:.1f} MB; {json.dumps(stats)}")


if __name__ == "__main__":
    main()
