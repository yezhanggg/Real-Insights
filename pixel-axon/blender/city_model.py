"""The Center City 3D model in Blender: open-data layers, one Explode control, the Vision REAL look.

    /Applications/Blender.app/Contents/MacOS/Blender -b -P blender/city_model.py -- \\
        [--view assembled|exploded|section|cityhall|plan] [--explode 0..1] [--render out.jpg] \\
        [--res 2400 1600] [--samples 96] [--save scene.blend] [--anim out.mp4 --seconds 8]

Reads the layers that model3d/*.py wrote to data/<site>/model3d/ (npz: plain arrays, fast to build).
Bottom to top: transit, ground, landcover, parcels, trees, buildings. Each layer hangs from an empty
whose height is driven by the scene's "explode" property (0 = assembled, 1 = fully apart), so one
value, or one keyframed curve, explodes the whole model. Dashed violet leaders run up the four
corners, as in the voxel axon.

Look: white and clean, architectural clay buildings with soft shadows and ambient occlusion from the
sky, violet (#7c3aed) linework (building outlines and corners drawn as thin curves, parcel lines, leaders) and a violet
transit layer. --view section cuts the model along Market Street and fills the cut with a solid
poche; --view cityhall is a close perspective of City Hall.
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

ROOT = Path(__file__).resolve().parent.parent
SITE = os.environ.get("SITE", "center-city")
WORK = ROOT / "data" / SITE / "model3d"
FONTS = ROOT / "data" / SITE / "model-raw" / "fonts"
LAYERS = [  # id, label, gap index
    ("transit", "Underground transit"),
    ("ground", "Ground, streets and sidewalks"),
    ("landcover", "Land cover, CNN 2022"),
    ("parcels", "Parcels"),
    ("trees", "Trees"),
    ("buildings", "Buildings"),
]
VIOLET = "#7c3aed"
INK = "#18181b"
GAP = 75.0  # m between layer bases at explode = 1


def args() -> argparse.Namespace:
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--view", default="assembled", choices=["assembled", "exploded", "section", "cityhall", "plan"])
    ap.add_argument("--explode", type=float, default=None)
    ap.add_argument("--render", default=None)
    ap.add_argument("--res", type=int, nargs=2, default=[2400, 1600])
    ap.add_argument("--samples", type=int, default=96)
    ap.add_argument("--save", default=None)
    ap.add_argument("--anim", default=None, help="explode animation (mp4)")
    ap.add_argument("--seconds", type=float, default=8.0)
    ap.add_argument("--fps", type=int, default=24)
    ap.add_argument("--no-lines", action="store_true")
    ap.add_argument("--no-labels", action="store_true")
    ap.add_argument("--engine", default="CYCLES", choices=["CYCLES", "BLENDER_EEVEE"])
    return ap.parse_args(argv)


def lin(hex_color: str) -> tuple[float, float, float]:
    h = hex_color.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


# ---------------------------------------------------------------- materials
SECTION: dict = {"on": False, "n": 0.0}


def section_mix(m: bpy.types.Material, out_socket, poche: str = "#3b2a63"):
    """Wrap a material's surface: beyond the section plane it is transparent, and backfaces seen
    through the cut are a flat poche colour, so the cut reads solid."""
    if not SECTION["on"]:
        return out_socket
    N, L = m.node_tree.nodes, m.node_tree.links
    geo = N.new("ShaderNodeNewGeometry")
    sep = N.new("ShaderNodeSeparateXYZ")
    L.new(geo.outputs["Position"], sep.inputs[0])
    cmp = N.new("ShaderNodeMath")
    cmp.operation = "LESS_THAN"  # y < plane: cut away (we look from the south)
    L.new(sep.outputs["Y"], cmp.inputs[0])
    cmp.inputs[1].default_value = SECTION["n"]
    poche_s = N.new("ShaderNodeEmission")
    poche_s.inputs["Color"].default_value = (*lin(poche), 1)
    poche_s.inputs["Strength"].default_value = 1.0
    back = N.new("ShaderNodeMixShader")
    L.new(geo.outputs["Backfacing"], back.inputs[0])
    L.new(out_socket, back.inputs[1])
    L.new(poche_s.outputs[0], back.inputs[2])
    tr = N.new("ShaderNodeBsdfTransparent")
    cut = N.new("ShaderNodeMixShader")
    L.new(cmp.outputs[0], cut.inputs[0])
    L.new(back.outputs[0], cut.inputs[1])
    L.new(tr.outputs[0], cut.inputs[2])
    return cut.outputs[0]


def principled(name: str, hex_color: str, rough: float = 0.8, alpha: float = 1.0, emission: float = 0.0,
               image: Path | None = None, nearest: bool = False, poche: str = "#3b2a63", wash: float = 0.0,
               ao: float = 0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    b = N["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*lin(hex_color), 1)
    b.inputs["Roughness"].default_value = rough
    if "Specular IOR Level" in b.inputs:
        b.inputs["Specular IOR Level"].default_value = 0.25
    if emission:
        b.inputs["Emission Color"].default_value = (*lin(hex_color), 1)
        b.inputs["Emission Strength"].default_value = emission
    if image is not None:
        tex = N.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(str(image))
        tex.interpolation = "Closest" if nearest else "Linear"
        tex.extension = "EXTEND"
        col = tex.outputs["Color"]
        if wash:  # photo washed towards white, so it sits in the white drawing
            mix = N.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.inputs["Factor"].default_value = wash
            L.new(col, mix.inputs["A"])
            mix.inputs["B"].default_value = (1, 1, 1, 1)
            col = mix.outputs["Result"]
        L.new(col, b.inputs["Base Color"])
    if ao and image is None:  # soft contact shadow in corners and between buildings, the model-shop look
        occ = N.new("ShaderNodeAmbientOcclusion")
        occ.inputs["Distance"].default_value = 7.0
        occ.samples = 12
        mr = N.new("ShaderNodeMapRange")
        mr.inputs["To Min"].default_value = 1.0 - ao
        L.new(occ.outputs["AO"], mr.inputs["Value"])
        mul = N.new("ShaderNodeMix")
        mul.data_type = "RGBA"
        mul.blend_type = "MULTIPLY"
        mul.inputs["Factor"].default_value = 1.0
        mul.inputs["A"].default_value = (*lin(hex_color), 1)
        L.new(mr.outputs["Result"], mul.inputs["B"])
        L.new(mul.outputs["Result"], b.inputs["Base Color"])
    surf = b.outputs[0]
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
    out = N["Material Output"]
    L.new(section_mix(m, surf, poche), out.inputs["Surface"])
    return m


def emission_mat(name: str, hex_color: str, strength: float = 1.0, alpha: float = 1.0, dash: float = 0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    N.remove(N["Principled BSDF"])
    em = N.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (*lin(hex_color), 1)
    em.inputs["Strength"].default_value = strength
    surf = em.outputs[0]
    if alpha < 1 or dash:
        tr = N.new("ShaderNodeBsdfTransparent")
        mix = N.new("ShaderNodeMixShader")
        fac = None
        if dash:  # dashes along world z
            geo = N.new("ShaderNodeNewGeometry")
            sep = N.new("ShaderNodeSeparateXYZ")
            L.new(geo.outputs["Position"], sep.inputs[0])
            div = N.new("ShaderNodeMath")
            div.operation = "DIVIDE"
            L.new(sep.outputs["Z"], div.inputs[0])
            div.inputs[1].default_value = dash
            fr = N.new("ShaderNodeMath")
            fr.operation = "FRACT"
            L.new(div.outputs[0], fr.inputs[0])
            gt = N.new("ShaderNodeMath")
            gt.operation = "GREATER_THAN"
            L.new(fr.outputs[0], gt.inputs[0])
            gt.inputs[1].default_value = 0.55
            fac = gt.outputs[0]
        if fac is None:
            mix.inputs[0].default_value = 1 - alpha
        else:
            L.new(fac, mix.inputs[0])
        L.new(surf, mix.inputs[1])
        L.new(tr.outputs[0], mix.inputs[2])
        surf = mix.outputs[0]
    L.new(section_mix(m, surf, hex_color), N["Material Output"].inputs["Surface"])
    return m


# ---------------------------------------------------------------- geometry
def mesh_object(name: str, pos: np.ndarray, idx: np.ndarray, mode: int, coll, parent, uv=None, fid=None, merge=False):
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(pos))
    me.vertices.foreach_set("co", pos.astype(np.float32).ravel())
    if mode == 4:
        t = idx.reshape(-1, 3)
        me.loops.add(t.size)
        me.loops.foreach_set("vertex_index", t.ravel().astype(np.int32))
        me.polygons.add(len(t))
        me.polygons.foreach_set("loop_start", np.arange(0, t.size, 3, dtype=np.int32))
        if uv is not None:
            layer = me.uv_layers.new(name="UVMap")
            layer.data.foreach_set("uv", uv[t.ravel()].astype(np.float32).ravel())
    else:
        e = idx.reshape(-1, 2)
        me.edges.add(len(e))
        me.edges.foreach_set("vertices", e.ravel().astype(np.int32))
    if fid is not None:
        a = me.attributes.new("feature", "INT", "POINT")
        a.data.foreach_set("value", fid.astype(np.int32))
    me.update(calc_edges=True)
    me.validate(clean_customdata=False)
    if merge:
        import bmesh

        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
        bm.to_mesh(me)
        bm.free()
    for p in me.polygons:
        p.use_smooth = False
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    ob.parent = parent
    return ob


def lines_to_curves(ob, radius: float):
    """Edges -> thin tubes (geometry nodes: curves with a radius swept by a square profile)."""
    ng = bpy.data.node_groups.new(f"lines_{ob.name}", "GeometryNodeTree")
    ng.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    N, L = ng.nodes, ng.links
    gi, go = N.new("NodeGroupInput"), N.new("NodeGroupOutput")
    m2c = N.new("GeometryNodeMeshToCurve")
    rad = N.new("GeometryNodeSetCurveRadius")
    rad.inputs["Radius"].default_value = radius
    circ = N.new("GeometryNodeCurvePrimitiveCircle")
    circ.inputs["Resolution"].default_value = 4
    circ.inputs["Radius"].default_value = 1.0
    c2m = N.new("GeometryNodeCurveToMesh")
    setm = N.new("GeometryNodeSetMaterial")
    setm.inputs["Material"].default_value = ob.data.materials[0] if ob.data.materials else None
    L.new(gi.outputs[0], m2c.inputs["Mesh"])
    L.new(m2c.outputs[0], rad.inputs["Curve"])
    L.new(rad.outputs[0], c2m.inputs["Curve"])
    L.new(circ.outputs["Curve"], c2m.inputs["Profile Curve"])
    L.new(c2m.outputs[0], setm.inputs["Geometry"])
    L.new(setm.outputs[0], go.inputs[0])
    mod = ob.modifiers.new("lines", "NODES")
    mod.node_group = ng


LINE_RADIUS = {"parcels": 0.3, "transit": 0.35, "buildings": 0.17}
LINE_RADIUS_PX = 0.3  # building linework: radius in pixels (set from the camera once it is framed)


def load_layer(lid: str, coll, parent, mats: dict, npz: str | None = None) -> list:
    p = WORK / f"{npz or lid}.npz"
    if not p.exists():
        print(f"  {lid}: {p} missing, skipped")
        return []
    d = np.load(p)
    obs = []
    for k in range(len(d["names"])):
        name, matname, mode = str(d["names"][k]), str(d["materials"][k]), int(d["modes"][k])
        uv = d[f"uv{k}"] if f"uv{k}" in d.files else None
        fid = d[f"fid{k}"] if f"fid{k}" in d.files else None
        ob = mesh_object(f"{lid}:{name}", d[f"pos{k}"], d[f"idx{k}"], mode, coll, parent, uv, fid, merge=(lid == "buildings"))
        m = mats.get(matname) or mats.get(lid)
        if m is not None:
            ob.data.materials.append(m)
        ob["layer"] = lid
        if mode == 1:
            lines_to_curves(ob, LINE_RADIUS.get(lid, 0.3))
        obs.append(ob)
    print(f"  {lid}: {len(obs)} objects, {sum(len(o.data.vertices) for o in obs):,} vertices")
    return obs


# ---------------------------------------------------------------- explode
def driven_empty(name: str, k: int, coll):
    e = bpy.data.objects.new(name, None)
    coll.objects.link(e)
    fc = e.driver_add("location", 2)
    drv = fc.driver
    drv.type = "SCRIPTED"
    v = drv.variables.new()
    v.name = "ex"
    v.targets[0].id_type = "SCENE"
    v.targets[0].id = bpy.context.scene
    v.targets[0].data_path = '["explode"]'
    drv.expression = f"ex * {k * GAP}"
    return e


def leaders(coll, mat, lo_z: float, size: float):
    """Four dashed violet lines up the corners, from the transit layer to the buildings layer."""
    h = size / 2 + 14
    obs = []
    for i, (x, y) in enumerate([(-h, -h), (h, -h), (h, h), (-h, h)]):
        bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.55, depth=1.0, location=(x, y, 0.5))
        ob = bpy.context.active_object
        ob.name = f"leader_{i}"
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        ob.data.transform(__import__("mathutils").Matrix.Translation((0, 0, 0.5)))  # base at z = 0
        ob.location = (x, y, lo_z)
        for c in ob.users_collection:
            c.objects.unlink(ob)
        coll.objects.link(ob)
        ob.data.materials.append(mat)
        fc = ob.driver_add("scale", 2)
        drv = fc.driver
        v = drv.variables.new()
        v.name = "ex"
        v.targets[0].id_type = "SCENE"
        v.targets[0].id = bpy.context.scene
        v.targets[0].data_path = '["explode"]'
        drv.expression = f"max(0.01, ex * {(len(LAYERS) - 1) * GAP} + {-lo_z:.2f})"
        obs.append(ob)
    return obs


def frames(coll, mat, size: float, empties: dict):
    """A thin violet frame at the base of each layer (moves with it)."""
    h = size / 2 + 14
    out = []
    for lid, _ in LAYERS:
        z = {"transit": -24.0, "ground": -2.0}.get(lid, 0.0)
        pts = [(-h, -h, z), (h, -h, z), (h, h, z), (-h, h, z)]
        me = bpy.data.meshes.new(f"frame_{lid}")
        me.from_pydata(pts, [(0, 1), (1, 2), (2, 3), (3, 0)], [])
        ob = bpy.data.objects.new(f"frame_{lid}", me)
        coll.objects.link(ob)
        ob.parent = empties[lid]
        ob.data.materials.append(mat)
        lines_to_curves(ob, 0.45)
        out.append(ob)
    return out


LABEL_SIZE = 24.0


def labels(coll, rot, empties: dict, size: float, mat_num, mat_txt):
    """'01  Underground transit' etc., right-aligned just left of the layer's west corner, facing the camera."""
    font = None
    for f in ("SpaceGrotesk-Medium.ttf", "DMSans-Medium.ttf"):
        if (FONTS / f).exists():
            font = bpy.data.fonts.load(str(FONTS / f))
            break
    h = size / 2 + 14
    right = Vector((1, 0, 0))
    right.rotate(rot)
    out = []
    for i, (lid, label) in enumerate(LAYERS):
        num = f"{i + 1:02d}"
        cu = bpy.data.curves.new(f"label_{lid}", "FONT")
        cu.body = f"{num}   {label}"
        cu.size = LABEL_SIZE
        cu.align_x = "RIGHT"
        cu.align_y = "CENTER"
        if font:
            cu.font = font
        ob = bpy.data.objects.new(cu.name, cu)
        coll.objects.link(ob)
        ob.data.materials.append(mat_txt)
        ob.data.materials.append(mat_num)
        for k in range(len(num)):
            cu.body_format[k].material_index = 1
        ob.parent = empties[lid]
        z = {"transit": -12.0, "ground": 4.0}.get(lid, 8.0)
        ob.location = Vector((-h, -h, z)) - right * 40
        ob.rotation_euler = rot
        ob["label_width"] = 0.56 * LABEL_SIZE * len(cu.body)
        out.append(ob)
    return out


# ---------------------------------------------------------------- scene
def setup_render(a, sc):
    sc.render.engine = a.engine
    if a.engine == "CYCLES":
        try:
            prefs = bpy.context.preferences.addons["cycles"].preferences
            prefs.compute_device_type = "METAL"
            prefs.get_devices()
            for dv in prefs.devices:
                dv.use = True
            sc.cycles.device = "GPU"
        except Exception as e:  # noqa: BLE001
            print("GPU unavailable:", e)
        sc.cycles.samples = a.samples
        sc.cycles.use_denoising = True
        sc.cycles.max_bounces = 6
        sc.cycles.transparent_max_bounces = 24
        sc.cycles.use_adaptive_sampling = True
    sc.render.resolution_x, sc.render.resolution_y = a.res
    sc.render.resolution_percentage = 100
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.look = "AgX - Medium High Contrast"
    sc.view_settings.exposure = 0.45
    sc.render.film_transparent = True  # composited on a white page after the render


def world(sc):
    w = bpy.data.worlds.new("world")
    w.use_nodes = True
    N, L = w.node_tree.nodes, w.node_tree.links
    bg = N["Background"]
    bg.inputs["Color"].default_value = (*lin("#eef0f4"), 1)
    bg.inputs["Strength"].default_value = 0.9
    L.new(bg.outputs[0], N["World Output"].inputs["Surface"])
    sc.world = w
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy = 3.2
    sun.angle = math.radians(4.0)
    sun.color = lin("#fffaf2")
    so = bpy.data.objects.new("sun", sun)
    so.rotation_euler = Vector((0.55, 0.8, -1.25)).to_track_quat("-Z", "Y").to_euler()  # from the south-west, high
    sc.collection.objects.link(so)


def camera(sc, view: str):
    cd = bpy.data.cameras.new("camera")
    cam = bpy.data.objects.new("camera", cd)
    sc.collection.objects.link(cam)
    cd.clip_end = 20000
    cd.clip_start = 1
    if view == "cityhall":
        cd.type = "PERSP"
        cd.lens = 38
        target = Vector((372, 112, 62))
        cam.location = Vector((600, -150, 175))
        cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    elif view == "plan":
        cd.type = "ORTHO"
        cd.ortho_scale = 1060
        cam.location = (0, 0, 3000)
        cam.rotation_euler = (0, 0, 0)
    else:
        cd.type = "ORTHO"
        az = math.radians(40 if view != "section" else 18)  # from the south-east, looking north-west
        el = math.radians(32 if view != "section" else 24)
        cam.rotation_euler = (math.pi / 2 - el, 0, az)
    sc.camera = cam
    return cam


def fit_ortho(cam, pts: np.ndarray, aspect: float, margin: float = 0.05):
    """Centre the orthographic camera on pts (world, n x 3) and size it to hold them all."""
    R = np.array(cam.rotation_euler.to_matrix())
    right, up, fwd = R[:, 0], R[:, 1], -R[:, 2]
    u, v = pts @ right, pts @ up
    cu, cv = (u.min() + u.max()) / 2, (v.min() + v.max()) / 2
    w, h = u.max() - u.min(), v.max() - v.min()
    cam.data.ortho_scale = max(w, h * aspect) * (1 + 2 * margin)
    centre = cu * right + cv * up + (pts @ fwd).mean() * fwd
    cam.location = Vector(centre - fwd * 6000)


def scene_points(objs, offsets: dict, sample: int = 40) -> np.ndarray:
    """World points of the layers at the current explode (vertices subsampled), for framing."""
    out = []
    for ob in objs:
        me = ob.data
        if not hasattr(me, "vertices") or len(me.vertices) == 0:
            continue
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)[::sample].astype(np.float64)
        lid = ob.get("layer")
        co[:, 2] += offsets.get(lid, 0.0)
        out.append(co)
    return np.concatenate(out)


def on_white(png: Path, out: Path, quality: int = 90) -> None:
    """The transparent render on a white page, saved as JPEG (or PNG)."""
    img = bpy.data.images.load(str(png))
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    a = px[:, 3:4]
    px[:, :3] = px[:, :3] * a + (1.0 - a)
    px[:, 3] = 1.0
    res = bpy.data.images.new("page", w, h, alpha=False)
    res.colorspace_settings.name = "sRGB"
    res.pixels.foreach_set(px.ravel())
    res.filepath_raw = str(out)
    res.file_format = "JPEG" if out.suffix.lower() in (".jpg", ".jpeg") else "PNG"
    res.save(quality=quality)


def main() -> None:
    a = args()
    if a.view == "section":
        SECTION.update(on=True, n=88.0)  # Market Street: the MFL and trolley tunnel run under it
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = "METRIC"
    e = a.explode if a.explode is not None else {"exploded": 1.0}.get(a.view, 0.0)
    sc["explode"] = e
    model = json.loads((WORK / "model_blender.json").read_text()) if (WORK / "model_blender.json").exists() else {}
    size = 999.0

    clay = principled("clay", "#f4f2ee", rough=0.72, ao=0.38)
    mats = {
        "building": clay,
        "naip-2022": principled("naip", "#ffffff", rough=1.0, image=WORK / "naip_2048.jpg", wash=0.28),
        "ground-side": principled("ground-side", "#e4e2df", rough=1.0),
        "roadway": principled("roadway", "#dcdad6", rough=0.95, ao=0.3),
        "sidewalk": principled("sidewalk", "#fbfaf8", rough=0.95, ao=0.3),
        "cnn-2022-classes": principled("landcover", "#ffffff", rough=1.0, image=WORK / "landcover.png", nearest=True),
        "parcel-line": emission_mat("parcel-line", VIOLET, 1.2),
        "tree-crown": principled("tree-crown", "#9fc8a8", rough=0.9, ao=0.25),
        "tree-trunk": principled("tree-trunk", "#9c938a", rough=0.9),
        "track": emission_mat("track", "#4c1d95", 1.0),
        "platform": principled("platform", "#ddd6fe", rough=0.8),
        "concourse": principled("concourse", "#c4b5fd", rough=0.7, alpha=0.75),
        "entrance": principled("entrance", VIOLET, rough=0.6),
        "building-edge": emission_mat("building-edge", VIOLET, 1.0, alpha=0.55),
    }
    for name, col in (("Broad Street Line (SEPTA subway)", "#6d28d9"), ("Market-Frankford Line (SEPTA subway)", "#7c3aed"),
                      ("Subway-surface trolley tunnel (SEPTA)", "#8b5cf6"),
                      ("Regional Rail: Center City Commuter Connection (SEPTA)", "#a78bfa"), ("PATCO Speedline", "#5b21b6")):
        mats[f"tunnel {name}"] = principled(f"tunnel {name}", col, rough=0.55, alpha=0.62, emission=0.15)

    root = bpy.data.collections.new("CenterCity")
    sc.collection.children.link(root)
    empties, colls = {}, {}
    for k, (lid, label) in enumerate(LAYERS):
        c = bpy.data.collections.new(f"{k + 1:02d} {label}")
        root.children.link(c)
        colls[lid] = c
        empties[lid] = driven_empty(f"layer_{lid}", k, c)
        load_layer(lid, c, empties[lid], mats)
        if lid == "buildings" and not a.no_lines:  # violet linework: roof outlines and corners
            load_layer(lid, c, empties[lid], mats, npz="buildings_edges")

    if a.view == "section":  # a block of earth under the ground, cut with the rest
        import bmesh  # noqa: F401

        bpy.ops.mesh.primitive_cube_add(size=1)
        soil = bpy.context.active_object
        soil.name = "soil"
        soil.scale = (size, size, 26.0)
        soil.location = (0, 0, -15.0)
        for c in soil.users_collection:
            c.objects.unlink(soil)
        colls["ground"].objects.link(soil)
        soil.data.materials.append(principled("soil", "#efe9e1", rough=1.0, poche="#e9e3da"))
        soil["layer"] = "ground"

    if a.view == "section":  # cut the geometry itself: the shader cut alone needs too many transparent bounces
        import bmesh

        for ob in [o for c in colls.values() for o in c.objects if o.type == "MESH"]:
            bm = bmesh.new()
            bm.from_mesh(ob.data)
            if ob.matrix_basis != ob.matrix_basis.Identity(4):
                bm.transform(ob.matrix_basis)
                ob.matrix_basis.identity()
            geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
            bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, SECTION["n"], 0), plane_no=(0, 1, 0), clear_inner=True)
            bm.to_mesh(ob.data)
            bm.free()

    deco = bpy.data.collections.new("drawing")
    root.children.link(deco)
    ink_v = emission_mat("leader", VIOLET, 1.0, dash=6.0)
    if e > 0.02 and a.view not in ("cityhall", "plan"):
        leaders(deco, ink_v, -24.0, size)
        frames(deco, emission_mat("frame", VIOLET, 1.0, alpha=0.9), size, empties)

    world(sc)
    cam = camera(sc, a.view)
    aspect = a.res[0] / a.res[1]
    lab = []
    if e > 0.3 and not a.no_labels and a.view == "exploded":
        lab = labels(deco, cam.rotation_euler, empties, size, emission_mat("label-num", VIOLET, 1.0), emission_mat("label-txt", INK, 1.0))
    if cam.data.type == "ORTHO" and a.view != "plan":
        offsets = {lid: k * GAP * e for k, (lid, _) in enumerate(LAYERS)}
        pts = scene_points([o for c in colls.values() for o in c.objects if o.type == "MESH"], offsets)
        h = size / 2 + 14
        corners = np.array([[x, y, z] for x in (-h, h) for y in (-h, h) for z in (-24.0, offsets["buildings"])])
        extra = [corners]
        right = np.array(cam.rotation_euler.to_matrix())[:, 0]
        for ob in lab:
            p0 = np.array(ob.location) + np.array([0, 0, offsets[ob.parent.name.replace("layer_", "")]])
            extra.append(np.array([p0, p0 - right * ob["label_width"]]))
        if a.view == "section":
            pts = pts[pts[:, 1] >= SECTION["n"] - 5]
            corners[:, 1] = np.maximum(corners[:, 1], SECTION["n"])
            corners[:, 2] = np.minimum(corners[:, 2], 40.0)
            extra = [corners]
        fit_ortho(cam, np.concatenate([pts] + extra), aspect, margin=0.04)
    radius = LINE_RADIUS_PX * (cam.data.ortho_scale / a.res[0] if cam.data.type == "ORTHO" else 0.11 * 2400 / a.res[0])
    for ob in bpy.data.objects:
        mod = ob.modifiers.get("lines")
        if mod and ob.get("layer") == "buildings":
            for n in mod.node_group.nodes:
                if n.bl_idname == "GeometryNodeSetCurveRadius":
                    n.inputs["Radius"].default_value = radius
    setup_render(a, sc)

    if a.save:
        bpy.ops.wm.save_as_mainfile(filepath=str(Path(a.save).resolve()))
    if a.render:
        out = Path(a.render).resolve()
        out.parent.mkdir(parents=True, exist_ok=True)
        png = out.with_suffix(".rgba.png")
        sc.render.image_settings.file_format = "PNG"
        sc.render.image_settings.color_mode = "RGBA"
        sc.render.filepath = str(png)
        bpy.ops.render.render(write_still=True)
        on_white(png, out)
        png.unlink()
        print("rendered", out)
    if a.anim:
        n = int(a.seconds * a.fps)
        sc.frame_start, sc.frame_end = 1, n
        sc.render.fps = a.fps
        for f, v in ((1, 0.0), (int(n * 0.12), 0.0), (int(n * 0.5), 1.0), (int(n * 0.62), 1.0), (n, 0.0)):
            sc["explode"] = v
            sc.keyframe_insert('["explode"]', frame=f)
        out = Path(a.anim).resolve()
        sc.render.image_settings.file_format = "FFMPEG"
        sc.render.ffmpeg.format = "MPEG4"
        sc.render.ffmpeg.codec = "H264"
        sc.render.ffmpeg.constant_rate_factor = "MEDIUM"
        sc.render.filepath = str(out)
        bpy.ops.render.render(animation=True)
        print("rendered", out)


if __name__ == "__main__":
    main()
