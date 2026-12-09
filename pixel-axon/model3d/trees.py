"""Trees: the Parks & Recreation inventory (species, trunk size) with heights from the 2024 lidar, plus
the crowns the lidar sees that the inventory does not hold (park and private trees).

    SITE=center-city .venv/bin/python model3d/trees.py

Each tree is a low-poly crown (an icosphere stretched to its crown radius and depth) on a trunk.
- Inventory trees: height = highest vegetation return within the crown radius (lidar 2024); where the
  lidar sees none (a young or newer tree), height from trunk size: 3 m + 0.45 m per inch of DBH, at most 20 m.
  Crown radius from trunk size: 1.2 m + 0.2 m per inch, 1.5..8 m.
- Lidar trees: peaks of the canopy height model (highest return minus ground, 1 m blur; the 2024
  survey classes only ground), at least 5 m high and 5 m apart, more than 2 m from a building, more
  than 4 m from an inventory tree, and green in the NAIP 2022 near-infrared (NDVI > 0.12), so poles,
  wires and facade returns do not count. Crown radius 0.3 x height, 2..7 m.

Writes data/<site>/model3d/trees_web.glb, trees.npz and trees.json ([{species, dbh_in, height_m, source}]).
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import rasterio
from rasterio import features
from scipy import ndimage
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BOX_LOCAL, RAW, SIZE, WORK, Material, Mesh, read_geojson_local, save_json, srgb_to_linear, write_glb, write_npz  # noqa: E402
from frame import dtm_at, ground_min, lidar  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402

NDVI_MIN = 0.12


def icosphere(sub: int = 1):
    t = (1 + 5 ** 0.5) / 2
    v = np.array([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
                  [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]], float)
    f = np.array([[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2],
                  [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5],
                  [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]])
    v /= np.linalg.norm(v, axis=1, keepdims=True)
    for _ in range(sub):
        verts = list(map(tuple, v))
        cache = {}

        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in cache:
                m = (np.array(verts[a]) + np.array(verts[b])) / 2
                m /= np.linalg.norm(m)
                verts.append(tuple(m))
                cache[k] = len(verts) - 1
            return cache[k]

        nf = []
        for a, b, c in f:
            ab, bc, ca = mid(a, b), mid(b, c), mid(c, a)
            nf += [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]
        v, f = np.array(verts), np.array(nf)
    return v, f


def trunk_geom(sides: int = 6):
    a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
    ring = np.c_[np.cos(a), np.sin(a)]
    v = np.r_[np.c_[ring, np.zeros(sides)], np.c_[ring, np.ones(sides)]]
    i = np.arange(sides)
    j = (i + 1) % sides
    f = np.c_[i, j, sides + j, i, sides + j, sides + i].reshape(-1, 3)
    return v, f


def main() -> None:
    gmin = ground_min()
    L = lidar()
    g = L["fine"]
    dtm_f = ndimage.zoom(L["dtm"], L["coarse"].res / g.res, order=1)[: g.n, : g.n]
    veg = L["veg"]
    has_veg = np.isfinite(veg).mean() > 0.01
    fps = read_geojson_local(RAW / "city_buildings.geojson", buffer=30)
    bmask = features.rasterize([(gm, 1) for gm, _ in fps], out_shape=(g.n, g.n), transform=g.transform(), dtype="uint8") > 0
    if has_veg:
        chm = np.where(np.isfinite(veg), veg - dtm_f, 0.0)
    else:  # no vegetation class: the surface outside buildings
        chm = np.where(~bmask, np.nan_to_num(L["dsmax"], nan=0.0) - dtm_f, 0.0)
    bmask = ndimage.binary_dilation(bmask, iterations=4)  # facade returns spill about a metre past footprints
    chm = np.where(bmask, 0.0, np.clip(chm, 0, 45))
    # leaves: NAIP 2022 (May) near-infrared; a lidar crown must be green to count as a tree
    with rasterio.open(config.GRID / "naip.tif") as src:
        r_, nir = src.read(1).astype(np.float32), src.read(4).astype(np.float32)
    ndvi = ndimage.maximum_filter((nir - r_) / np.maximum(nir + r_, 1), 5)

    inv = [(gm, p) for gm, p in read_geojson_local(RAW / "city_trees.geojson") if BOX_LOCAL.contains(gm)]
    trees = []
    for gm, p in inv:
        dbh = float(p.get("tree_dbh") or 6)
        r = float(np.clip(1.2 + 0.2 * dbh, 1.5, 8.0))
        rr, cc = g.rc(gm.x, gm.y)
        k = int(np.ceil(min(r, 3.5) / g.res))
        r0, c0 = int(round(float(rr))), int(round(float(cc)))
        win = chm[max(0, r0 - k): r0 + k + 1, max(0, c0 - k): c0 + k + 1]
        h_l = float(win.max()) if win.size else 0.0
        h_a = float(np.clip(3 + 0.45 * dbh, 3, 20))
        h = h_l if h_l >= 2.5 else h_a
        name = str(p.get("tree_name") or "").strip()
        trees.append({"e": gm.x, "n": gm.y, "h": h, "r": r, "species": name.title() if name else None, "dbh_in": dbh,
                      "height_m": round(h, 1), "source": "inventory+lidar" if h_l >= 2.5 else "inventory"})
    # lidar crowns the inventory misses
    sm = ndimage.gaussian_filter(chm, 2.0)
    peak = (sm == ndimage.maximum_filter(sm, size=11)) & (sm >= 5.0)
    pr, pc = np.nonzero(peak)
    ce, cn = g.e0 + (pc + 0.5) * g.res, g.n0 - (pr + 0.5) * g.res
    keep = (np.abs(ce) < SIZE / 2 - 1) & (np.abs(cn) < SIZE / 2 - 1)
    ce, cn, pr, pc = ce[keep], cn[keep], pr[keep], pc[keep]
    if trees:
        d, _ = cKDTree(np.c_[[t["e"] for t in trees], [t["n"] for t in trees]]).query(np.c_[ce, cn])
        far = d > 4.0
    else:
        far = np.ones(len(ce), bool)
    nr = np.clip(((SIZE / 2 - cn) / config.RES).astype(int), 0, ndvi.shape[0] - 1)
    nc = np.clip(((ce + SIZE / 2) / config.RES).astype(int), 0, ndvi.shape[1] - 1)
    far &= ndvi[nr, nc] > NDVI_MIN
    n_lidar = 0
    for e, nn, r_, c_ in zip(ce[far], cn[far], pr[far], pc[far]):
        h = float(chm[max(0, r_ - 2): r_ + 3, max(0, c_ - 2): c_ + 3].max())
        trees.append({"e": float(e), "n": float(nn), "h": h, "r": float(np.clip(0.3 * h, 2.0, 7.0)), "species": None,
                      "dbh_in": None, "height_m": round(h, 1), "source": "lidar"})
        n_lidar += 1

    sv, sf = icosphere(1)
    tv, tf = trunk_geom(6)
    crowns, trunks = [], []
    pos_e = np.array([t["e"] for t in trees])
    pos_n = np.array([t["n"] for t in trees])
    base = dtm_at(pos_e, pos_n)
    rng = np.random.default_rng(7)
    for i, t in enumerate(trees):
        h, r = t["h"], t["r"]
        depth = min(0.6 * h, max(1.6 * r, 2.0))  # crown height
        cz = base[i] + h - depth / 2
        sq = 1 + 0.08 * rng.standard_normal(3)
        v = sv * np.array([r * sq[0], r * sq[1], depth / 2 * sq[2]]) + np.array([t["e"], t["n"], cz])
        crowns.append(Mesh(v, sf.ravel().astype(np.uint32), {"_FEATURE_ID": np.full(len(v), i, np.uint16)}))
        tr_r = 0.12 + 0.012 * (t["dbh_in"] or 8)
        th = h - depth * 0.7
        v2 = tv * np.array([tr_r, tr_r, max(th, 1.0)]) + np.array([t["e"], t["n"], base[i] - 0.2])
        trunks.append(Mesh(v2, tf.ravel().astype(np.uint32), {"_FEATURE_ID": np.full(len(v2), i, np.uint16)}))
    crown = Mesh.merge(crowns)
    trunk = Mesh.merge(trunks)
    m_c = Material("tree-crown", srgb_to_linear("#8fbf9a"), roughness=0.9)
    m_t = Material("tree-trunk", srgb_to_linear("#8a7e74"), roughness=0.9)
    nodes = [("trees", [(crown, m_c, 4), (trunk, m_t, 4)], {"inventory": len(inv), "lidar": n_lidar})]
    size = write_glb(WORK / "trees_web.glb", nodes, gmin)
    write_npz(WORK / "trees.npz", nodes, gmin)
    save_json(WORK / "trees.json", [{k: t[k] for k in ("species", "dbh_in", "height_m", "source")} for t in trees])
    save_json(WORK / "trees_stats.json", {"count": len(trees), "inventory": len(inv), "lidar": n_lidar,
                                          "with_lidar_height": sum(t["source"] == "inventory+lidar" for t in trees),
                                          "max_height_m": round(max(t["h"] for t in trees), 1), "veg_class": bool(has_veg)})
    print(f"trees: {len(inv)} inventory + {n_lidar} lidar = {len(trees)}; {len(crown.idx) // 3 + len(trunk.idx) // 3:,} triangles, {size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
