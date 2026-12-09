"""Build the Pixel Axon scene in Blender from data/<site>/out/voxels_06.npz, render the hero still,
export the glTF parts.

    blender -b -P blender/build_scene.py -- --render blender/renders/hero.png
    python blender/build_scene.py --render ...        (with the bpy module, Blender 4.2+)

Options (after --):
    --npz PATH            default data/$SITE/out/voxels_06.npz (0.6 m voxels, from prep/07_bake.py)
    --explode 0.8         the geometry nodes' Explode input (keyframe it for an explode film)
    --res 3840 2560       render size
    --samples 128         Cycles samples (denoised)
    --photo 0             0 = palette colours, 1 = NAIP true colour
    --render PATH         render a still to PATH
    --export DIR          write base.glb (terrain + NAIP photo) and frames.glb (frames, leaders,
                          landmarks, river surface) to DIR
    --save PATH           save the .blend
    --stride N            keep every Nth voxel row and column (quick look-dev; 1 = all)

Blender is z-up: column -> x (east), row -> -y (north is +y), height -> z.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
CORE, EDGE = "#FF3CAC", "#7A2E5C"
CLASS_LABELS = ["Water", "Hard surface", "Open ground", "Trees", "Buildings"]


def args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
    ap = argparse.ArgumentParser()
    site = os.environ.get("SITE") or "mt-washington"  # the bake writes data/<site>/out/
    ap.add_argument("--npz", default=str(ROOT / "data" / site / "out/voxels_06.npz"))
    ap.add_argument("--explode", type=float, default=0.8)
    ap.add_argument("--res", type=int, nargs=2, default=[3840, 2560])
    ap.add_argument("--samples", type=int, default=128)
    ap.add_argument("--photo", type=float, default=0.0)
    ap.add_argument("--render")
    ap.add_argument("--export")
    ap.add_argument("--save")
    ap.add_argument("--stride", type=int, default=1)
    ap.add_argument("--shape", choices=["dots", "cubes"], default="dots")
    ap.add_argument("--labels", action=argparse.BooleanOptionalAction, default=True)
    return ap.parse_args(argv)


def srgb_to_linear(c: np.ndarray) -> np.ndarray:
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def hex_rgb(h: str) -> tuple[float, float, float]:
    return tuple(int(h[i : i + 2], 16) / 255 for i in (1, 3, 5))  # type: ignore[return-value]


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------- points
def point_object(name: str, co: np.ndarray, attrs: dict[str, np.ndarray], colors: dict[str, np.ndarray]) -> bpy.types.Object:
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(len(co))
    mesh.vertices.foreach_set("co", co.astype("float32").ravel())
    for k, a in attrs.items():
        at = mesh.attributes.new(k, "FLOAT", "POINT")
        at.data.foreach_set("value", a.astype("float32"))
    for k, c in colors.items():
        at = mesh.attributes.new(k, "FLOAT_COLOR", "POINT")
        at.data.foreach_set("color", np.c_[c, np.ones(len(c))].astype("float32").ravel())
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj


# ---------------------------------------------------------------- geometry nodes
def voxel_nodes(name: str, explode: float, gap: float, k: float, v: float, mat: bpy.types.Material, xy_scale: float = 1.0, dots: bool = True) -> bpy.types.NodeTree:
    """Points -> instanced dots (a sphere at the top of each column, as in the web viewer) or columns. Explode lifts each point to its layer and flattens the terrain:
    z = ground * mix(1, K, Explode) + layer * Gap * Explode. Instances are not realized."""
    ng = bpy.data.node_groups.new(name, "GeometryNodeTree")
    io = ng.interface
    io.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    for nm, val in [("Explode", explode), ("Gap", gap), ("Terrain K", k), ("Voxel", v)]:
        s = io.new_socket(nm, in_out="INPUT", socket_type="NodeSocketFloat")
        s.default_value = val
    io.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    N, L = ng.nodes, ng.links
    gi, go = N.new("NodeGroupInput"), N.new("NodeGroupOutput")

    def math_node(op: str, a, b=None):
        m = N.new("ShaderNodeMath")
        m.operation = op
        for i, x in enumerate((a, b)):
            if x is None:
                continue
            if isinstance(x, (int, float)):
                m.inputs[i].default_value = x
            else:
                L.new(x, m.inputs[i])
        return m.outputs[0]

    def attr(nm: str):
        n = N.new("GeometryNodeInputNamedAttribute")
        n.data_type = "FLOAT"
        n.inputs["Name"].default_value = nm
        return n.outputs["Attribute"]

    pos = N.new("GeometryNodeInputPosition")
    sep = N.new("ShaderNodeSeparateXYZ")
    L.new(pos.outputs[0], sep.inputs[0])
    e = gi.outputs["Explode"]
    mixk = math_node("ADD", 1.0, math_node("MULTIPLY", math_node("SUBTRACT", gi.outputs["Terrain K"], 1.0), e))
    z = math_node("ADD", math_node("MULTIPLY", sep.outputs["Z"], mixk), math_node("MULTIPLY", attr("layer"), math_node("MULTIPLY", gi.outputs["Gap"], e)))
    comb = N.new("ShaderNodeCombineXYZ")
    L.new(sep.outputs["X"], comb.inputs["X"])
    L.new(sep.outputs["Y"], comb.inputs["Y"])
    if dots:  # the dot sits on top of the column: + max(h, radius)
        z = math_node("ADD", z, math_node("MAXIMUM", attr("h"), math_node("MULTIPLY", gi.outputs["Voxel"], 0.45 * xy_scale)))
    L.new(z, comb.inputs["Z"])
    setp = N.new("GeometryNodeSetPosition")
    L.new(gi.outputs["Geometry"], setp.inputs["Geometry"])
    L.new(comb.outputs[0], setp.inputs["Position"])

    sc = N.new("ShaderNodeCombineXYZ")
    if dots:
        ico = N.new("GeometryNodeMeshIcoSphere")
        ico.inputs["Radius"].default_value = 0.5
        ico.inputs["Subdivisions"].default_value = 2
        tr = N.new("GeometryNodeSetShadeSmooth")
        L.new(ico.outputs["Mesh"], tr.inputs["Geometry"])
        d = math_node("MULTIPLY", gi.outputs["Voxel"], 0.9 * xy_scale)
        for ax in "XYZ":
            L.new(d, sc.inputs[ax])
    else:
        cube = N.new("GeometryNodeMeshCube")
        cube.inputs["Size"].default_value = (1, 1, 1)
        tr = N.new("GeometryNodeTransform")
        tr.inputs["Translation"].default_value = (0, 0, 0.5)  # base on the point
        L.new(cube.outputs["Mesh"], tr.inputs["Geometry"])
        vxy = math_node("MULTIPLY", gi.outputs["Voxel"], xy_scale)
        L.new(vxy, sc.inputs["X"])
        L.new(vxy, sc.inputs["Y"])
        L.new(attr("h"), sc.inputs["Z"])
    inst = N.new("GeometryNodeInstanceOnPoints")
    L.new(setp.outputs["Geometry"], inst.inputs["Points"])
    L.new(tr.outputs[0], inst.inputs["Instance"])
    L.new(sc.outputs[0], inst.inputs["Scale"])
    setm = N.new("GeometryNodeSetMaterial")  # the cube made here has no material of its own
    setm.inputs["Material"].default_value = mat
    L.new(inst.outputs["Instances"], setm.inputs["Geometry"])
    L.new(setm.outputs["Geometry"], go.inputs["Geometry"])
    return ng


def add_modifier(obj: bpy.types.Object, ng: bpy.types.NodeTree) -> None:
    mod = obj.modifiers.new("PixelAxon", "NODES")
    mod.node_group = ng


# ---------------------------------------------------------------- materials
def palette_image(palette: np.ndarray) -> bpy.types.Image:
    """5 classes x 4 shades as a 4 x 5 image, sampled with Closest."""
    img = bpy.data.images.new("palette", 4, 5, alpha=False)
    px = np.zeros((5, 4, 4), "float32")
    for c in range(5):
        for s in range(4):
            h = int(palette[c, s])
            px[c, s] = [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255, 1]
    img.pixels.foreach_set(px.ravel())
    img.pack()
    return img


def voxel_material(palette: bpy.types.Image, photo: float) -> bpy.types.Material:
    m = bpy.data.materials.new("voxels")
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    bsdf = N["Principled BSDF"]
    bsdf.inputs["Roughness"].default_value = 0.8
    bsdf.inputs["Metallic"].default_value = 0.0

    def inst(name: str, out: str = "Fac"):
        a = N.new("ShaderNodeAttribute")
        a.attribute_type = "INSTANCER"
        a.attribute_name = name
        return a.outputs[out]

    def lin(x, add: float, div: float):
        m1 = N.new("ShaderNodeMath")
        m1.operation = "MULTIPLY_ADD"
        L.new(x, m1.inputs[0])
        m1.inputs[1].default_value = 1 / div
        m1.inputs[2].default_value = add / div
        return m1.outputs[0]

    uv = N.new("ShaderNodeCombineXYZ")
    L.new(lin(inst("shade"), 0.5, 4), uv.inputs["X"])
    L.new(lin(inst("cls"), 0.5, 5), uv.inputs["Y"])
    tex = N.new("ShaderNodeTexImage")
    tex.image = palette
    tex.interpolation = "Closest"
    tex.extension = "EXTEND"
    L.new(uv.outputs[0], tex.inputs["Vector"])
    mix = N.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["Factor"].default_value = photo
    L.new(tex.outputs["Color"], mix.inputs["A"])
    L.new(inst("photo", "Color"), mix.inputs["B"])
    L.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    return m


def flat_material(name: str, hex_color: str, emission: float = 0.0, rough: float = 0.6) -> bpy.types.Material:
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    col = (*srgb_to_linear(np.array(hex_rgb(hex_color))), 1.0)
    b.inputs["Base Color"].default_value = col
    b.inputs["Roughness"].default_value = rough
    if emission:
        b.inputs["Emission Color"].default_value = col
        b.inputs["Emission Strength"].default_value = emission
    return m


def ghost_material() -> bpy.types.Material:
    """Core disagreements glow #FF3CAC, edge ones a dimmer #7A2E5C (the point attribute 'core')."""
    m = bpy.data.materials.new("disagreement")
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    b = N["Principled BSDF"]
    a = N.new("ShaderNodeAttribute")
    a.attribute_type = "INSTANCER"
    a.attribute_name = "core"
    mix = N.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = (*srgb_to_linear(np.array(hex_rgb(EDGE))), 1)
    mix.inputs["B"].default_value = (*srgb_to_linear(np.array(hex_rgb(CORE))), 1)
    L.new(a.outputs["Fac"], mix.inputs["Factor"])
    L.new(mix.outputs["Result"], b.inputs["Base Color"])
    L.new(mix.outputs["Result"], b.inputs["Emission Color"])
    b.inputs["Emission Strength"].default_value = 0.6
    b.inputs["Roughness"].default_value = 0.7
    return m


# ---------------------------------------------------------------- drawing language
def polyline(name: str, pts: list[tuple[float, float, float]], radius: float, mat: bpy.types.Material, closed=False):
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radius
    cu.bevel_resolution = 1
    sp = cu.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for p, (x, y, z) in zip(sp.points, pts):
        p.co = (x, y, z, 1)
    sp.use_cyclic_u = closed
    obj = bpy.data.objects.new(name, cu)
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def text(name: str, body: str, loc: Vector, rot, size: float, mat: bpy.types.Material):
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = body
    cu.size = size
    cu.align_y = "CENTER"
    obj = bpy.data.objects.new(name, cu)
    obj.location = loc
    obj.rotation_euler = rot
    obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def main() -> None:
    a = args()
    d = np.load(a.npz)
    clear_scene()
    sc = bpy.context.scene
    V = float(d["voxel_m"])
    gap, k = float(d["gap"]), float(d["terrain_exploded"])
    col, row = d["col"].astype("int64"), d["row"].astype("int64")
    keep = (col % a.stride == 0) & (row % a.stride == 0)
    Vs = V * a.stride
    cls, shade, flags = d["cls"][keep], d["shade"][keep], d["flags"][keep]
    ground, height, jit = d["ground"][keep], d["height"][keep], d["jit"][keep].astype("float32") / 127
    tall = (cls >= 3) & ((flags & 8) == 0)
    h = np.where(tall, np.maximum(height + 0.35 * jit, 0.3), height)  # height jitter on trees and buildings
    co = np.stack([(col[keep] + 0.5) * V, -(row[keep] + 0.5) * V, ground], 1)
    photo = srgb_to_linear(d["rgb"][keep].astype("float32") / 255)
    print(f"{keep.sum():,} voxels of {Vs:.1f} m, explode {a.explode}")

    vox = point_object("voxels", co, {"h": h, "layer": cls + 1.0, "cls": cls, "shade": shade, "seed": d["seed"][keep] / 255}, {"photo": photo})
    vmat = voxel_material(palette_image(d["palette"]), a.photo)
    add_modifier(vox, voxel_nodes("PixelAxonVoxels", a.explode, gap, k, Vs, vmat, dots=a.shape == "dots"))
    vox.data.materials.append(vmat)

    g = (flags & 3) != 0
    ghost = point_object("disagreement", co[g], {"h": np.full(g.sum(), 1.2), "layer": np.full(g.sum(), 6.0), "core": (flags[g] & 1).astype("float32")}, {})
    gmat = ghost_material()
    add_modifier(ghost, voxel_nodes("PixelAxonGhost", a.explode, gap, k, Vs, gmat, 0.86, dots=a.shape == "dots"))
    ghost.data.materials.append(gmat)

    # frames, leader lines, labels
    size = float(col.max() + 1) * V
    m = 18.0
    lo, hi = -m, size + m
    ink = flat_material("ink", "#4b5058", rough=0.9)
    e = a.explode
    for i in range(7):
        zf = i * gap * e
        polyline(f"frame_{i}", [(lo, -lo, zf), (hi, -lo, zf), (hi, -hi, zf), (lo, -hi, zf)], 0.5, flat_material(f"f{i}", CORE) if i == 6 else ink, closed=True)
    top = 6 * gap * e + 150 * k * e
    for x, y in [(lo, -lo), (hi, -lo), (hi, -hi), (lo, -hi)]:
        polyline(f"leader_{x}_{y}", [(x, y, 0), (x, y, top)], 0.35, ink)
    lm = json.loads(str(d["landmarks"]))
    white = flat_material("landmark", "#ffffff", emission=0.6)
    for name, pts in lm.items():
        polyline(f"landmark_{name}", [(x, -z, y * (1 + (k - 1) * e) + 1.5) for x, y, z in pts], 1.0, white)

    # camera: orthographic isometric from the north-east (the slope faces north)
    target = Vector((size / 2, -size / 2, 70 + 120 * e))
    cam_data = bpy.data.cameras.new("camera")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 1500 + 260 * e
    cam_data.clip_end = 20000
    cam = bpy.data.objects.new("camera", cam_data)
    cam.rotation_euler = (math.radians(54.736), 0, math.radians(135))
    direction = Vector((0, 0, -1))
    direction.rotate(cam.rotation_euler)
    right = Vector((1, 0, 0))
    right.rotate(cam.rotation_euler)
    if a.labels and a.explode > 0.3:
        target += right * 150  # the stack moves left, the labels get the right-hand margin
    cam.location = target - direction * 4000
    sc.collection.objects.link(cam)
    sc.camera = cam

    if a.labels and e > 0.3:
        names = ["Base plate"] + CLASS_LABELS + ["Disagreement"]
        for i, nm in enumerate(names):
            text(f"label_{i}", f"{i:02d}  {nm}", Vector((lo - 22, -lo + 22, i * gap * e)), cam.rotation_euler, 17, flat_material(f"t{i}", CORE if i == 6 else "#16181d"))

    # light: one soft sun from the north-west, high; light grey world for fill
    sun_data = bpy.data.lights.new("sun", "SUN")
    sun_data.energy = 2.6
    sun_data.angle = math.radians(3)
    sun = bpy.data.objects.new("sun", sun_data)
    sun.rotation_euler = Vector((1.0, -1.0, -1.7)).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(sun)
    world = bpy.data.worlds.new("world")
    world.use_nodes = True
    bg = world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.86, 0.87, 0.89, 1)
    bg.inputs["Strength"].default_value = 0.55
    sc.world = world

    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = a.samples
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = a.res
    sc.render.film_transparent = False
    sc.view_settings.view_transform = "Standard"  # keep the palette's colours as written
    sc.render.image_settings.file_format = "PNG"

    if a.export:
        export_gltf(Path(a.export), d, size, Path(a.npz).parent)
    if a.save:
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(a.save).resolve()))
    if a.render:
        Path(a.render).parent.mkdir(parents=True, exist_ok=True)
        sc.render.filepath = str(Path(a.render).resolve())
        bpy.ops.render.render(write_still=True)
        print("rendered", a.render)


def export_gltf(out: Path, d, size: float, src: Path) -> None:
    """base.glb: terrain decimated to about 50k faces with the NAIP photo; frames.glb: the
    drawing lines (frames at explode 0, leaders, landmarks) and the river surface. Y-up for three.js."""
    out.mkdir(parents=True, exist_ok=True)
    terrain_bin = src / "terrain.bin"
    meta = json.loads((src / "meta.json").read_text())
    tc, tr, cell = meta["terrain"]["cols"], meta["terrain"]["rows"], meta["terrain"]["cell_m"]
    t = np.frombuffer(terrain_bin.read_bytes(), "<u2").reshape(tr, tc) / 100.0
    step = max(1, round(tc / 158))  # about 158 x 158 vertices = 50k faces
    t = t[::step, ::step]
    n = t.shape[0]
    xs = (np.arange(n) * step + 0.5) * cell
    X, Y = np.meshgrid(xs, -xs)
    verts = np.stack([X, Y, t], -1).reshape(-1, 3)
    faces = [(r * n + c, r * n + c + 1, (r + 1) * n + c + 1, (r + 1) * n + c) for r in range(n - 1) for c in range(n - 1)]
    me = bpy.data.meshes.new("base_plate")
    me.from_pydata(verts.tolist(), [], faces)
    uvl = me.uv_layers.new(name="UVMap")
    uv = np.stack([X / size, 1 + Y / size], -1).reshape(-1, 2)
    loops = np.array([li.vertex_index for li in me.loops])
    uvl.data.foreach_set("uv", uv[loops].astype("float32").ravel())
    base = bpy.data.objects.new("base_plate", me)
    bpy.context.scene.collection.objects.link(base)
    mat = bpy.data.materials.new("naip")
    mat.use_nodes = True
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(src / "naip.jpg"))
    mat.node_tree.links.new(tex.outputs["Color"], mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"])
    me.materials.append(mat)

    lvl = meta.get("water_levels_m") or [0.0]
    bpy.ops.mesh.primitive_plane_add(size=1, location=(size / 2, -size / 2, lvl[0] + 0.05))
    river = bpy.context.active_object
    river.name = "river_surface"
    river.scale = (size, size, 1)
    river.data.materials.append(flat_material("river", "#1D4E89"))

    def export(path: Path, names: list[str]) -> None:
        bpy.ops.object.select_all(action="DESELECT")
        for o in bpy.context.scene.objects:
            o.select_set(any(o.name.startswith(nm) for nm in names))
        kw = dict(filepath=str(path), use_selection=True, export_yup=True, export_apply=True)
        try:
            bpy.ops.export_scene.gltf(**kw, export_draco_mesh_compression_enable=True)
        except Exception as err:  # noqa: BLE001  draco missing in some builds
            print("draco unavailable, exporting uncompressed:", err)
            bpy.ops.export_scene.gltf(**kw)
        print("exported", path, f"{path.stat().st_size / 1e6:.1f} MB")

    export(out / "base.glb", ["base_plate"])
    export(out / "frames.glb", ["frame_", "leader_", "landmark_", "river_surface"])
    for o in (base, river):
        bpy.data.objects.remove(o)


if __name__ == "__main__":
    main()
    sys.stdout.flush()
    os._exit(0)  # bpy as a module can segfault while the interpreter tears down, after the work is saved
