"""Shared bits of the Center City 3D model: the box, the local frame, rasters, meshes and a glTF writer.

Local frame (the web contract): metres, origin at the box centre, glTF Y-up, +X east, -Z north,
y = 0 at the lowest ground in the box. Work is done in "ENU" (east, north, up) and turned into glTF
axes only when a mesh is written: gl = (e, u, -n).
"""

from __future__ import annotations

import io
import json
import struct
import sys
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import shapely
from pyproj import Transformer
from shapely.geometry import MultiPolygon, Polygon, box as sbox

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402

RAW = config.DATA / "model-raw"
WORK = config.DATA / "model3d"  # intermediate rasters, raw (uncompressed) glbs for Blender
WEB = config.WEB_DATA / config.SITE / "model"
SITE = json.loads((config.GRID / "site.json").read_text())
X0, Y0, X1, Y1 = SITE["bounds_xy"]
SIZE = SITE["size_m"]
CX, CY = (X0 + X1) / 2, (Y0 + Y1) / 2
BOX = sbox(X0, Y0, X1, Y1)
BOX_LOCAL = sbox(-SIZE / 2, -SIZE / 2, SIZE / 2, SIZE / 2)

_to_utm = Transformer.from_crs(4326, config.CRS, always_xy=True)
SHIFT: tuple[float, float] | None = None  # metres east/north that line the lon/lat layers up with the lidar (align.py)


def vector_shift() -> tuple[float, float]:
    global SHIFT
    if SHIFT is None:
        f = WORK / "frame.json"
        SHIFT = tuple(json.loads(f.read_text())["vector_shift_m"]) if f.exists() else (0.0, 0.0)
    return SHIFT


def lonlat_to_local(lon, lat):
    """lon/lat -> local east/north (m) from the box centre, shifted onto the lidar (align.py)."""
    x, y = _to_utm.transform(np.asarray(lon, float), np.asarray(lat, float))
    dx, dy = vector_shift()
    return np.asarray(x) - CX + dx, np.asarray(y) - CY + dy


def geom_to_local(g):
    """Any shapely geometry in lon/lat -> local east/north."""
    return shapely.transform(g, lambda c: np.c_[lonlat_to_local(c[:, 0], c[:, 1])])


def read_geojson_local(path: Path, clip=BOX_LOCAL, buffer: float = 0.0):
    """GeoJSON (lon/lat) -> list of (local geometry, properties), clipped to the box (+buffer)."""
    from shapely.geometry import shape

    d = json.loads(Path(path).read_text())
    clip_g = clip.buffer(buffer, join_style="mitre") if buffer else clip
    out = []
    for f in d["features"]:
        if not f.get("geometry"):
            continue
        g = geom_to_local(shape(f["geometry"]))
        if not g.is_valid:
            g = g.buffer(0)
        if g.is_empty or not g.intersects(clip_g):
            continue
        out.append((g, f.get("properties") or {}))
    return out


# ---------------------------------------------------------------- rasters on the local frame
@dataclass
class Grid:
    """A north-up raster over the box (+pad): row 0 at the north edge. Coordinates are local e/n."""

    res: float
    pad: float = 0.0
    e0: float = field(init=False)
    n0: float = field(init=False)
    n: int = field(init=False)

    def __post_init__(self):
        self.e0 = -SIZE / 2 - self.pad
        self.n0 = SIZE / 2 + self.pad
        self.n = int(round((SIZE + 2 * self.pad) / self.res))

    def rc(self, e, n):
        return (self.n0 - np.asarray(n)) / self.res - 0.5, (np.asarray(e) - self.e0) / self.res - 0.5

    def centers(self):
        c = self.e0 + (np.arange(self.n) + 0.5) * self.res
        r = self.n0 - (np.arange(self.n) + 0.5) * self.res
        return c, r

    def transform(self):
        from rasterio.transform import Affine

        return Affine(self.res, 0, self.e0, 0, -self.res, self.n0)

    def sample(self, arr: np.ndarray, e, n, order: int = 1) -> np.ndarray:
        from scipy import ndimage

        r, c = self.rc(e, n)
        return ndimage.map_coordinates(arr, [np.atleast_1d(r), np.atleast_1d(c)], order=order, mode="nearest")


def rasterize(geoms, grid: Grid, values=None, all_touched=False, dtype="int32") -> np.ndarray:
    from rasterio import features

    if values is None:
        values = range(1, len(geoms) + 1)
    shapes = [(g, int(v)) for g, v in zip(geoms, values) if g is not None and not g.is_empty]
    if not shapes:
        return np.zeros((grid.n, grid.n), dtype)
    return features.rasterize(shapes, out_shape=(grid.n, grid.n), transform=grid.transform(),
                              all_touched=all_touched, dtype=dtype)


# ---------------------------------------------------------------- meshes
@dataclass
class Mesh:
    """Triangles (or lines) in ENU metres, with optional per-vertex extras."""

    pos: np.ndarray  # (n, 3) float, e/n/u
    idx: np.ndarray  # (m,) uint32, triangles (or line pairs)
    attrs: dict = field(default_factory=dict)  # name -> (n,) or (n, k) arrays: NORMAL, TEXCOORD_0, COLOR_0, _FEATURE_ID

    @staticmethod
    def merge(meshes: list["Mesh"]) -> "Mesh":
        meshes = [m for m in meshes if m is not None and len(m.idx)]
        if not meshes:
            return Mesh(np.zeros((0, 3)), np.zeros(0, np.uint32))
        off = np.cumsum([0] + [len(m.pos) for m in meshes[:-1]])
        pos = np.concatenate([m.pos for m in meshes])
        idx = np.concatenate([m.idx.astype(np.int64) + o for m, o in zip(meshes, off)]).astype(np.uint32)
        keys = set(meshes[0].attrs)
        for m in meshes[1:]:
            keys &= set(m.attrs)
        return Mesh(pos, idx, {k: np.concatenate([m.attrs[k] for m in meshes]) for k in keys})


def triangulate(poly) -> tuple[np.ndarray, np.ndarray]:
    """Polygon(s) with holes -> (xy vertices (n, 2), triangle indices (m, 3)), counter-clockwise."""
    if poly.is_empty:
        return np.zeros((0, 2)), np.zeros((0, 3), np.int64)
    tris = shapely.constrained_delaunay_triangles(poly)
    pts = []
    for t in tris.geoms:
        c = np.asarray(t.exterior.coords)[:3]
        # ccw
        if (c[1, 0] - c[0, 0]) * (c[2, 1] - c[0, 1]) - (c[1, 1] - c[0, 1]) * (c[2, 0] - c[0, 0]) < 0:
            c = c[[0, 2, 1]]
        pts.append(c)
    if not pts:
        return np.zeros((0, 2)), np.zeros((0, 3), np.int64)
    p = np.concatenate(pts)
    key = np.round(p, 4)
    uniq, inv = np.unique(key, axis=0, return_inverse=True)
    return uniq, inv.reshape(-1, 3)


def polygons_of(g) -> list[Polygon]:
    if g is None or g.is_empty:
        return []
    if isinstance(g, Polygon):
        return [g]
    if isinstance(g, MultiPolygon):
        return list(g.geoms)
    return [p for p in getattr(g, "geoms", []) if isinstance(p, Polygon) and not p.is_empty]


def rings_of(poly: Polygon):
    yield np.asarray(poly.exterior.coords)[:-1], True
    for r in poly.interiors:
        yield np.asarray(r.coords)[:-1], False


def prism(poly, z0, z1, top_z=None, bottom: bool = True, top: bool = True, top_poly=None) -> Mesh:
    """Extrude a polygon (with holes) from z0 to z1. z0/z1 may be callables of (x, y) for draped or sloped faces.

    top_poly: the part of the top that shows (the rest is covered by a higher prism). Walls are vertical
    quads, one per ring edge, sharing no vertices with the caps (flat shading needs none).
    """
    f0 = z0 if callable(z0) else (lambda x, y, v=z0: np.full(len(x), v, float))
    f1 = z1 if callable(z1) else (lambda x, y, v=z1: np.full(len(x), v, float))
    parts = []
    for p in polygons_of(poly):
        p = shapely.orient_polygons(p) if hasattr(shapely, "orient_polygons") else shapely.geometry.polygon.orient(p)
        for ring, _outer in rings_of(p):
            a = ring
            b = np.roll(ring, -1, axis=0)
            za0, za1, zb0, zb1 = f0(a[:, 0], a[:, 1]), f1(a[:, 0], a[:, 1]), f0(b[:, 0], b[:, 1]), f1(b[:, 0], b[:, 1])
            k = len(a)
            pos = np.empty((4 * k, 3))
            pos[0::4] = np.c_[a, za0]
            pos[1::4] = np.c_[b, zb0]
            pos[2::4] = np.c_[b, zb1]
            pos[3::4] = np.c_[a, za1]
            base = np.arange(k) * 4
            # exterior ccw, holes cw (orient_polygons): outward normals with (0, 1, 2), (0, 2, 3)
            idx = np.c_[base, base + 1, base + 2, base, base + 2, base + 3].ravel()
            parts.append(Mesh(pos, idx.astype(np.uint32)))
        if top:
            tp = p if top_poly is None else top_poly
            for q in polygons_of(tp):
                xy, tri = triangulate(q)
                if len(tri):
                    parts.append(Mesh(np.c_[xy, f1(xy[:, 0], xy[:, 1])], tri.ravel().astype(np.uint32)))
        if bottom:
            xy, tri = triangulate(p)
            if len(tri):
                parts.append(Mesh(np.c_[xy, f0(xy[:, 0], xy[:, 1])], tri[:, ::-1].ravel().astype(np.uint32)))
    return Mesh.merge(parts)


def box_mesh(e0, n0, u0, e1, n1, u1) -> Mesh:
    return prism(sbox(e0, n0, e1, n1), u0, u1)


def grid_mesh(z: np.ndarray, e: np.ndarray, n: np.ndarray, uv: bool = True) -> Mesh:
    """A heightfield (rows north->south, cols west->east) as triangles, with uv over the box."""
    rows, cols = z.shape
    E, N = np.meshgrid(e, n)
    pos = np.c_[E.ravel(), N.ravel(), z.ravel()]
    i = np.arange(rows * cols).reshape(rows, cols)
    a, b, c, d = i[:-1, :-1], i[:-1, 1:], i[1:, :-1], i[1:, 1:]
    # rows go south: (a, c, b) is ccw seen from above
    idx = np.c_[a.ravel(), c.ravel(), b.ravel(), b.ravel(), c.ravel(), d.ravel()].ravel().astype(np.uint32)
    attrs = {}
    if uv:
        attrs["TEXCOORD_0"] = np.c_[(E.ravel() + SIZE / 2) / SIZE, (SIZE / 2 - N.ravel()) / SIZE].astype(np.float32)
    m = Mesh(pos, idx, attrs)
    m.attrs["NORMAL"] = vertex_normals(m)
    return m


def vertex_normals(m: Mesh) -> np.ndarray:
    t = m.idx.reshape(-1, 3)
    p = m.pos
    fn = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    vn = np.zeros_like(p)
    for k in range(3):
        np.add.at(vn, t[:, k], fn)
    vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)
    return vn.astype(np.float32)


# ---------------------------------------------------------------- glTF 2.0 binary writer
def _enu_to_gl(v: np.ndarray, ground_min: float) -> np.ndarray:
    return np.c_[v[:, 0], v[:, 2] - ground_min, -v[:, 1]].astype(np.float32)


@dataclass
class Material:
    name: str
    color: tuple = (1, 1, 1, 1)  # linear RGBA
    roughness: float = 0.9
    metallic: float = 0.0
    texture: bytes | None = None  # encoded image
    mime: str = "image/jpeg"
    nearest: bool = False
    double_sided: bool = False
    unlit: bool = False
    emissive: tuple | None = None


def srgb_to_linear(hex_color: str, alpha: float = 1.0) -> tuple:
    h = hex_color.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (*lin, alpha)


def write_glb(path: Path, nodes: list[tuple[str, list[tuple[Mesh, Material, int]], dict]], ground_min: float,
              extras: dict | None = None) -> int:
    """nodes: [(name, [(mesh, material, mode)], node_extras)]; mode 4 = triangles, 1 = lines.

    Positions are turned from ENU into glTF axes. Returns the file size.
    """
    bin_chunks: list[bytes] = []
    offset = 0
    buffer_views, accessors, meshes_j, nodes_j, materials_j, textures_j, images_j, samplers_j = [], [], [], [], [], [], [], []
    mat_index: dict[int, int] = {}
    ext_used: set[str] = set()

    def add_view(data: bytes, target: int | None = None) -> int:
        nonlocal offset
        pad = (-offset) % 4
        if pad:
            bin_chunks.append(b"\0" * pad)
            offset += pad
        bv = {"buffer": 0, "byteOffset": offset, "byteLength": len(data)}
        if target:
            bv["target"] = target
        buffer_views.append(bv)
        bin_chunks.append(data)
        offset += len(data)
        return len(buffer_views) - 1

    def add_accessor(arr: np.ndarray, target: int | None, minmax: bool = False, normalized: bool = False) -> int:
        arr = np.ascontiguousarray(arr)
        ctype = {np.dtype("float32"): 5126, np.dtype("uint32"): 5125, np.dtype("uint16"): 5123,
                 np.dtype("uint8"): 5121, np.dtype("int16"): 5122}[arr.dtype]
        ncomp = 1 if arr.ndim == 1 else arr.shape[1]
        acc = {"bufferView": add_view(arr.tobytes(), target), "componentType": ctype, "count": int(arr.shape[0]),
               "type": {1: "SCALAR", 2: "VEC2", 3: "VEC3", 4: "VEC4"}[ncomp]}
        if normalized:
            acc["normalized"] = True
        if minmax:
            a2 = arr.reshape(arr.shape[0], -1)
            acc["min"] = [float(x) for x in a2.min(0)]
            acc["max"] = [float(x) for x in a2.max(0)]
            if ctype != 5126:
                acc["min"] = [int(x) for x in acc["min"]]
                acc["max"] = [int(x) for x in acc["max"]]
        accessors.append(acc)
        return len(accessors) - 1

    def material(m: Material) -> int:
        key = id(m)
        if key in mat_index:
            return mat_index[key]
        pbr = {"baseColorFactor": [float(x) for x in m.color], "metallicFactor": m.metallic, "roughnessFactor": m.roughness}
        mj = {"name": m.name, "pbrMetallicRoughness": pbr}
        if m.color[3] < 1:
            mj["alphaMode"] = "BLEND"
        if m.double_sided:
            mj["doubleSided"] = True
        if m.emissive:
            mj["emissiveFactor"] = list(m.emissive)
        if m.unlit:
            mj["extensions"] = {"KHR_materials_unlit": {}}
            ext_used.add("KHR_materials_unlit")
        if m.texture is not None:
            if not samplers_j or m.nearest:
                samplers_j.append({"magFilter": 9728 if m.nearest else 9729,
                                   "minFilter": 9728 if m.nearest else 9987, "wrapS": 33071, "wrapT": 33071})
            images_j.append({"bufferView": add_view(m.texture), "mimeType": m.mime})
            tex = {"sampler": len(samplers_j) - 1}
            if m.mime == "image/webp":
                tex["extensions"] = {"EXT_texture_webp": {"source": len(images_j) - 1}}
                ext_used.add("EXT_texture_webp")
            else:
                tex["source"] = len(images_j) - 1
            textures_j.append(tex)
            pbr["baseColorTexture"] = {"index": len(textures_j) - 1}
        materials_j.append(mj)
        mat_index[key] = len(materials_j) - 1
        return mat_index[key]

    for name, prims, nextras in nodes:
        pj = []
        for mesh, mat, mode in prims:
            if mesh is None or len(mesh.idx) == 0:
                continue
            attrs = {"POSITION": add_accessor(_enu_to_gl(mesh.pos, ground_min), 34962, minmax=True)}
            for k, v in mesh.attrs.items():
                if k == "NORMAL":
                    v = np.c_[v[:, 0], v[:, 2], -v[:, 1]].astype(np.float32)
                    attrs[k] = add_accessor(v, 34962)
                elif k == "COLOR_0":
                    attrs[k] = add_accessor(np.asarray(v, np.float32), 34962)
                elif k.startswith("_"):
                    attrs[k] = add_accessor(np.asarray(v), 34962, minmax=True)
                else:
                    attrs[k] = add_accessor(np.asarray(v, np.float32), 34962)
            idx = mesh.idx.astype(np.uint32 if len(mesh.pos) > 65535 else np.uint16)
            pj.append({"attributes": attrs, "indices": add_accessor(idx, 34963), "material": material(mat), "mode": mode})
        if not pj:
            continue
        meshes_j.append({"name": name, "primitives": pj})
        nj = {"name": name, "mesh": len(meshes_j) - 1}
        if nextras:
            nj["extras"] = nextras
        nodes_j.append(nj)

    binary = b"".join(bin_chunks)
    binary += b"\0" * ((-len(binary)) % 4)
    gltf = {
        "asset": {"version": "2.0", "generator": "pixel-axon model3d"},
        "scene": 0,
        "scenes": [{"nodes": list(range(len(nodes_j))), **({"extras": extras} if extras else {})}],
        "nodes": nodes_j, "meshes": meshes_j, "accessors": accessors, "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(binary)}], "materials": materials_j,
    }
    if textures_j:
        gltf.update(textures=textures_j, images=images_j, samplers=samplers_j)
    if ext_used:
        gltf["extensionsUsed"] = sorted(ext_used)
        if "EXT_texture_webp" in ext_used:
            gltf["extensionsRequired"] = ["EXT_texture_webp"]
    js = json.dumps(gltf, separators=(",", ":")).encode()
    js += b" " * ((-len(js)) % 4)
    out = io.BytesIO()
    total = 12 + 8 + len(js) + 8 + len(binary)
    out.write(struct.pack("<4sII", b"glTF", 2, total))
    out.write(struct.pack("<I4s", len(js), b"JSON"))
    out.write(js)
    out.write(struct.pack("<I4s", len(binary), b"BIN\0"))
    out.write(binary)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(out.getvalue())
    return total


def save_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, indent=1, ensure_ascii=False))


def write_npz(path: Path, nodes: list[tuple[str, list[tuple[Mesh, Material, int]], dict]], ground_min: float) -> None:
    """The same nodes as write_glb, as plain arrays for Blender (Z-up ENU, z - ground_min). One entry per
    (node, primitive): pos (n, 3) float32, idx (m,) uint32, mode, material name, optional uv and feature id."""
    out: dict[str, np.ndarray] = {}
    names, mats, modes, colors = [], [], [], []
    k = 0
    for name, prims, _ in nodes:
        for mesh, mat, mode in prims:
            if mesh is None or len(mesh.idx) == 0:
                continue
            p = mesh.pos.astype(np.float64).copy()
            p[:, 2] -= ground_min
            out[f"pos{k}"] = p.astype(np.float32)
            out[f"idx{k}"] = mesh.idx.astype(np.uint32)
            if "TEXCOORD_0" in mesh.attrs:
                out[f"uv{k}"] = np.asarray(mesh.attrs["TEXCOORD_0"], np.float32)
            if "_FEATURE_ID" in mesh.attrs:
                out[f"fid{k}"] = np.asarray(mesh.attrs["_FEATURE_ID"], np.int32)
            names.append(name)
            mats.append(mat.name)
            modes.append(mode)
            colors.append(list(mat.color))
            k += 1
    out["names"] = np.array(names)
    out["materials"] = np.array(mats)
    out["modes"] = np.array(modes, np.int32)
    out["colors"] = np.array(colors, np.float32)
    path.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(path, **out)


def weld(m: Mesh, tol: float = 0.002) -> Mesh:
    """Merge vertices closer than tol (keeps the first one's attributes)."""
    key = np.round(m.pos / tol).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    return Mesh(m.pos[first], inv[m.idx].astype(np.uint32), {k: v[first] for k, v in m.attrs.items()})


def feature_edges(m: Mesh, angle_deg: float = 25.0, roof_angle_deg: float = 55.0) -> Mesh:
    """The edges a drawing shows: open borders and folds sharper than angle_deg (as a lines Mesh)."""
    w = weld(m)
    t = w.idx.reshape(-1, 3).astype(np.int64)
    p = w.pos
    fn = np.cross(p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]])
    area = np.linalg.norm(fn, axis=1)
    ok = area > 1e-9
    t, fn = t[ok], fn[ok] / area[ok, None]
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    f = np.tile(np.arange(len(t)), 3)
    e.sort(axis=1)
    order = np.lexsort((e[:, 1], e[:, 0]))
    e, f = e[order], f[order]
    new = np.r_[True, np.any(e[1:] != e[:-1], axis=1)]
    gid = np.cumsum(new) - 1
    starts = np.flatnonzero(new)
    count = np.diff(np.r_[starts, len(e)])
    keep = count != 2  # borders and non-manifold edges
    two = np.flatnonzero(count == 2)
    a, b = f[starts[two]], f[starts[two] + 1]
    cosang = np.einsum("ij,ij->i", fn[a], fn[b])
    wall = (np.abs(fn[a, 2]) < 0.3) | (np.abs(fn[b, 2]) < 0.3)
    # corners and roof outlines (a wall on one side) at angle_deg; inside sloped roofs only sharp ridges
    keep[two] = np.where(wall, cosang < np.cos(np.radians(angle_deg)), cosang < np.cos(np.radians(roof_angle_deg)))
    ue = e[starts[keep]]
    del gid
    return Mesh(p, ue.ravel().astype(np.uint32))


def outline(poly, z0, z1, corner_deg: float = 60.0, base: bool = False) -> Mesh:
    """Drawing lines of an extruded polygon: the top rings, vertical lines at corners sharper than
    corner_deg, and (base=True) the bottom rings. z0/z1 numbers or callables of (x, y)."""
    f0 = z0 if callable(z0) else (lambda x, y, v=z0: np.full(len(x), v, float))
    f1 = z1 if callable(z1) else (lambda x, y, v=z1: np.full(len(x), v, float))
    segs = []
    for p in polygons_of(poly):
        for ring, _ in rings_of(p):
            if len(ring) < 3:
                continue
            nxt = np.roll(ring, -1, axis=0)
            top_a, top_b = f1(ring[:, 0], ring[:, 1]), f1(nxt[:, 0], nxt[:, 1])
            segs.append(np.stack([np.c_[ring, top_a], np.c_[nxt, top_b]], 1))
            if base:
                b_a, b_b = f0(ring[:, 0], ring[:, 1]), f0(nxt[:, 0], nxt[:, 1])
                segs.append(np.stack([np.c_[ring, b_a], np.c_[nxt, b_b]], 1))
            d_in = ring - np.roll(ring, 1, axis=0)
            d_out = nxt - ring
            cosang = np.einsum("ij,ij->i", d_in, d_out) / np.maximum(np.linalg.norm(d_in, axis=1) * np.linalg.norm(d_out, axis=1), 1e-9)
            # real corners: a sharp turn between two edges of at least 2 m (raster stairs are 0.5 m)
            c = (cosang < np.cos(np.radians(corner_deg))) & (np.linalg.norm(d_in, axis=1) >= 2.0) & (np.linalg.norm(d_out, axis=1) >= 2.0)
            if c.any():
                q = ring[c]
                segs.append(np.stack([np.c_[q, f0(q[:, 0], q[:, 1])], np.c_[q, f1(q[:, 0], q[:, 1])]], 1))
    if not segs:
        return Mesh(np.zeros((0, 3)), np.zeros(0, np.uint32))
    a = np.concatenate(segs).reshape(-1, 3)
    return Mesh(a, np.arange(len(a), dtype=np.uint32))
