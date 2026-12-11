"""The Center City 3D model in Blender: open-data layers, one Explode control, the Vision REAL look.

    /Applications/Blender.app/Contents/MacOS/Blender -b -P blender/city_model.py -- \\
        [--look drawing|real] [--view assembled|exploded|section|cityhall|plan|aerial] [--explode 0..1] \\
        [--render out.jpg [--quality 90] [--web small.jpg]] [--res 2400 1600] [--samples 96] [--save scene.blend] \\
        [--anim out.mp4 --seconds 8 --fps 24] [--cam X Y Z TX TY TZ LENS] [--sun AZ EL] [--ev 0] \\
        [--id-pass ids.bin [--id-preview ids.png]]

Reads the layers that model3d/*.py wrote to data/<site>/model3d/ (npz: plain arrays, fast to build).
Bottom to top: transit, ground, landcover, parcels, trees, buildings. Each layer hangs from an empty
whose height is driven by the scene's "explode" property (0 = assembled, 1 = fully apart), so one
value, or one keyframed curve, explodes the whole model. Dashed violet leaders run up the four
corners, as in the voxel axon.

Look: white and clean, architectural clay buildings with soft shadows and ambient occlusion from the
sky, violet (#7c3aed) linework (building outlines and corners drawn as thin curves, parcel lines, leaders) and a violet
transit layer. --view section cuts the model along Market Street and fills the cut with a solid
poche; --view cityhall is a close perspective of City Hall; --view aerial the whole box in perspective.

--look real (real_look.py): the City's aerial photo on roofs and ground, facades from each building's data,
leafy trees, a physical sky and the photo's own sun; the diagram layers keep their drawing colours.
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
sys.path.insert(0, str(Path(__file__).resolve().parent))  # real_look.py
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
    ap.add_argument("--view", default="assembled", choices=["assembled", "exploded", "section", "cityhall", "plan", "aerial"])
    ap.add_argument("--explode", type=float, default=None)
    ap.add_argument("--render", default=None)
    ap.add_argument("--res", type=int, nargs=2, default=[2400, 1600])
    ap.add_argument("--samples", type=int, default=96)
    ap.add_argument("--save", default=None)
    ap.add_argument("--anim", default=None, help="explode animation (mp4)")
    ap.add_argument("--quality", type=int, default=90, help="JPEG quality of --render")
    ap.add_argument("--web", default=None, help="also write a smaller copy of --render here (--web-width wide)")
    ap.add_argument("--web-width", type=int, default=2400)
    ap.add_argument("--seconds", type=float, default=8.0)
    ap.add_argument("--fps", type=int, default=24)
    ap.add_argument("--no-lines", action="store_true")
    ap.add_argument("--id-pass", default=None,
                    help="also render which building is at each pixel (same camera, --res), run-length encoded (.bin)")
    ap.add_argument("--id-preview", default=None, help="the ID pass as a false-colour PNG, to check it by eye")
    ap.add_argument("--no-labels", action="store_true")
    ap.add_argument("--engine", default="CYCLES", choices=["CYCLES", "BLENDER_EEVEE"])
    ap.add_argument("--look", default="drawing", choices=["drawing", "real"],
                    help="drawing: white clay and violet linework; real: the aerial photo, facades, leafy trees, sky (real_look.py)")
    ap.add_argument("--cam", type=float, nargs=7, default=None, metavar=("X", "Y", "Z", "TX", "TY", "TZ", "LENS"),
                    help="a perspective camera at X Y Z (m, local frame) looking at TX TY TZ, LENS mm (overrides --view's camera)")
    ap.add_argument("--ev", type=float, default=0.0, help="real look: exposure above the photo's own (stops)")
    ap.add_argument("--sun", type=float, nargs=2, default=None, metavar=("AZ", "EL"),
                    help="real look: sun azimuth and elevation (deg); default: the photo's own (ortho.json)")
    return ap.parse_args(argv)


def lin(hex_color: str) -> tuple[float, float, float]:
    h = hex_color.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


# ---------------------------------------------------------------- materials
SECTION: dict = {"on": False, "n": 0.0}


def section_mix(m: bpy.types.Material, out_socket, poche="#3b2a63"):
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
    if isinstance(poche, str):
        poche_s.inputs["Color"].default_value = (*lin(poche), 1)
    else:  # a colour socket of the material itself (the soil's strata)
        L.new(poche, poche_s.inputs["Color"])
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


def wrap_section(m: bpy.types.Material, poche="#3b2a63") -> None:
    """section_mix around a finished material's surface (the real look's materials are built elsewhere)."""
    if not SECTION["on"]:
        return
    out = m.node_tree.nodes["Material Output"]
    if not out.inputs["Surface"].links:
        return
    link = out.inputs["Surface"].links[0]
    src = link.from_socket
    m.node_tree.links.remove(link)
    m.node_tree.links.new(section_mix(m, src, poche), out.inputs["Surface"])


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


def flat_image(name: str, image: Path, strength: float = 1.0, wash: float = 0.0):
    """An image shown as it is (emission, nearest filtering): for diagram layers in the real look."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    N, L = m.node_tree.nodes, m.node_tree.links
    N.remove(N["Principled BSDF"])
    tex = N.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(str(image))
    tex.interpolation = "Closest"
    tex.extension = "EXTEND"
    em = N.new("ShaderNodeEmission")
    em.inputs["Strength"].default_value = strength
    col = tex.outputs["Color"]
    if wash:
        mix = N.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.inputs["Factor"].default_value = wash
        L.new(col, mix.inputs["A"])
        mix.inputs["B"].default_value = (1, 1, 1, 1)
        col = mix.outputs["Result"]
    L.new(col, em.inputs["Color"])
    L.new(section_mix(m, em.outputs[0]), N["Material Output"].inputs["Surface"])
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
    if a.look == "real":
        return setup_render_real(a, sc)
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


def setup_render_real(a, sc):
    """Cycles on the GPU, enough bounces for glass and leaves, denoised; colours as the photo has them
    (Khronos PBR Neutral keeps base colours true and only rolls off the highlights)."""
    prefs = bpy.context.preferences.addons["cycles"].preferences
    try:
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for dv in prefs.devices:
            dv.use = dv.type != "CPU"
        sc.cycles.device = "GPU"
    except Exception as e:  # noqa: BLE001
        print("GPU unavailable:", e)
    c = sc.cycles
    c.samples = a.samples
    c.use_adaptive_sampling = True
    c.adaptive_threshold = 0.006
    c.use_denoising = True
    c.denoising_use_gpu = True
    c.denoising_prefilter = "ACCURATE"
    c.denoising_quality = "HIGH"
    c.max_bounces = 8
    c.diffuse_bounces = 3
    c.glossy_bounces = 4
    c.transmission_bounces = 4
    c.transparent_max_bounces = 24
    c.sample_clamp_indirect = 6.0
    c.use_light_tree = True
    c.filter_width = 1.5
    sc.render.resolution_x, sc.render.resolution_y = a.res
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = True  # on a white page, like the drawing
    sc.view_settings.view_transform = "Khronos PBR Neutral"
    sc.view_settings.look = "None"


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


def camera(sc, view: str, free=None):
    cd = bpy.data.cameras.new("camera")
    cam = bpy.data.objects.new("camera", cd)
    sc.collection.objects.link(cam)
    cd.clip_end = 20000
    cd.clip_start = 1
    if free:
        cd.type = "PERSP"
        cd.lens = free[6]
        cam.location = Vector(free[:3])
        cam.rotation_euler = (Vector(free[3:6]) - cam.location).to_track_quat("-Z", "Y").to_euler()
    elif view == "cityhall":
        cd.type = "PERSP"
        cd.lens = 38
        target = Vector((372, 112, 62))
        cam.location = Vector((600, -150, 175))
        cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
    elif view == "aerial":  # the whole box in perspective, as from a drone to the south-east
        cd.type = "PERSP"
        cd.lens = 35
        target = Vector((-10, 30, 40))
        cam.location = Vector((1010, -1080, 860))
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


def fit_persp(cam, pts: np.ndarray, aspect: float, margin: float = 0.05, iters: int = 30):
    """Keep the perspective camera's direction; move it along and across its view until pts (world, n x 3) fill
    the frame with the same margin on the long side and sit centred."""
    R = np.array(cam.rotation_euler.to_matrix())
    right, up, fwd = R[:, 0], R[:, 1], -R[:, 2]
    tan_h = (cam.data.sensor_width / 2) / cam.data.lens  # horizontal half-angle (sensor fit: auto, wide frame)
    tan_v = tan_h / aspect
    loc = np.array(cam.location, float)
    for _ in range(iters):
        d = pts - loc
        z = d @ fwd
        x, y = (d @ right) / z / tan_h, (d @ up) / z / tan_v
        cx, cy = (x.max() + x.min()) / 2, (y.max() + y.min()) / 2
        span = max(x.max() - x.min(), y.max() - y.min()) / 2
        zc = float(np.median(z))
        loc = loc + right * cx * zc * tan_h + up * cy * zc * tan_v  # centre
        loc = loc - fwd * zc * (span / (1 - margin) - 1)  # scale to fit
    cam.location = Vector(loc)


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


# the real look's grade, in display space: a gentle S-curve (0.75 x + 0.25 smoothstep) and a little saturation;
# the same points go to ffmpeg's curves filter for the animation
GRADE_X = np.linspace(0.0, 1.0, 9)
GRADE_Y = 0.75 * GRADE_X + 0.25 * (3 * GRADE_X ** 2 - 2 * GRADE_X ** 3)
GRADE_SAT = 1.06


def grade(lin_rgb: np.ndarray) -> np.ndarray:
    """Linear RGB (n x 3) -> graded linear RGB."""
    x = np.clip(lin_rgb, 0.0, 1.0)
    d = np.where(x <= 0.0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - 0.055)
    d = np.interp(d, GRADE_X, GRADE_Y)
    lum = (d @ np.array([0.2126, 0.7152, 0.0722]))[:, None]
    d = np.clip(lum + (d - lum) * GRADE_SAT, 0.0, 1.0)
    return np.where(d <= 0.04045, d / 12.92, ((d + 0.055) / 1.055) ** 2.4).astype(np.float32)


def on_white(png: Path, out: Path, quality: int = 90, web: Path | None = None, web_width: int = 2400, exact: bool = False) -> None:
    """The transparent render on a white page, saved as JPEG (or PNG).
    exact: composite in linear light and encode back to sRGB, so the page shows the render as Blender displayed it.
    Without it (the drawing look, as its published renders were made) the linear values are written as if they were
    sRGB, which darkens the midtones; kept so the drawing look's renders do not change."""
    img = bpy.data.images.load(str(png))
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    a = px[:, 3:4]
    if exact:
        px[:, :3] = grade(px[:, :3])
    px[:, :3] = px[:, :3] * a + (1.0 - a)
    px[:, 3] = 1.0
    res = bpy.data.images.new("page", w, h, alpha=False, float_buffer=exact)
    if not exact:
        res.colorspace_settings.name = "sRGB"
    res.pixels.foreach_set(px.ravel())
    res.filepath_raw = str(out)
    res.file_format = "JPEG" if out.suffix.lower() in (".jpg", ".jpeg") else "PNG"
    res.save(quality=quality)
    if web is not None and w > web_width:  # rendered big, shown smaller: supersampled, so sharper
        res.scale(web_width, int(round(h * web_width / w)))
        res.filepath_raw = str(web)
        res.file_format = "JPEG" if web.suffix.lower() in (".jpg", ".jpeg") else "PNG"
        res.save(quality=88)


# ---------------------------------------------------------------- ID pass (clickable renders)
ID_MAGIC = b"PXID"


def building_face_ids(me) -> np.ndarray:
    """The building index (buildings.json) of every face: the majority of its corners' "feature" values. Walls shared
    with a neighbour were welded, so one corner of a face may carry the neighbour's index; two out of three wins."""
    nf, nv, nl = len(me.polygons), len(me.vertices), len(me.loops)
    fid_v = np.empty(nv, np.int32)
    me.attributes["feature"].data.foreach_get("value", fid_v)
    ls = np.empty(nf, np.int32)
    me.polygons.foreach_get("loop_start", ls)
    lt = np.empty(nf, np.int32)
    me.polygons.foreach_get("loop_total", lt)
    lv = np.empty(nl, np.int32)
    me.loops.foreach_get("vertex_index", lv)
    a = fid_v[lv[ls]]
    b = fid_v[lv[ls + np.minimum(1, lt - 1)]]
    c = fid_v[lv[ls + np.minimum(2, lt - 1)]]
    return np.where((b == c) & (a != b), b, a)


def render_id_pass(sc, out: Path, preview: Path | None = None) -> None:
    """Render the scene again with every building as a flat colour that encodes its index + 1 (0 = no building), one
    sample, no filter, so each pixel is exactly one building or none. Everything else (ground, trees, tunnels,
    labels) is drawn black, so it hides what it covers, as in the render. Written as rows of (run length, id)
    uint16 pairs after a 12-byte header: b"PXID", version, width, height, 0 (little-endian uint16s)."""
    import struct

    black = bpy.data.materials.new("id-none")
    black.use_nodes = True
    N, L = black.node_tree.nodes, black.node_tree.links
    N.clear()
    em = N.new("ShaderNodeEmission")
    em.inputs["Color"].default_value = (0, 0, 0, 1)
    L.new(em.outputs[0], N.new("ShaderNodeOutputMaterial").inputs["Surface"])

    idm = bpy.data.materials.new("id-building")
    idm.use_nodes = True
    N, L = idm.node_tree.nodes, idm.node_tree.links
    N.clear()
    at = N.new("ShaderNodeAttribute")
    at.attribute_type = "GEOMETRY"
    at.attribute_name = "bid"

    def math(op, x, y):
        m = N.new("ShaderNodeMath")
        m.operation = op
        for i, v in enumerate((x, y)):
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                L.new(v, m.inputs[i])
        return m.outputs[0]

    v = math("ROUND", at.outputs["Fac"], 0.0)
    lo = math("DIVIDE", math("MODULO", v, 256.0), 255.0)
    hi = math("DIVIDE", math("FLOOR", math("DIVIDE", v, 256.0), 0.0), 255.0)
    rgb = N.new("ShaderNodeCombineColor")
    L.new(lo, rgb.inputs[0])
    L.new(hi, rgb.inputs[1])
    em = N.new("ShaderNodeEmission")
    L.new(rgb.outputs[0], em.inputs["Color"])
    L.new(em.outputs[0], N.new("ShaderNodeOutputMaterial").inputs["Surface"])

    # every material goes black (this also reaches materials set inside geometry nodes and on text)
    for m in list(bpy.data.materials):
        if m in (black, idm) or not m.use_nodes:
            continue
        m.node_tree.nodes.clear()
        e = m.node_tree.nodes.new("ShaderNodeEmission")
        e.inputs["Color"].default_value = (0, 0, 0, 1)
        m.node_tree.links.new(e.outputs[0], m.node_tree.nodes.new("ShaderNodeOutputMaterial").inputs["Surface"])
    n_b = 0
    for ob in bpy.data.objects:
        if ob.type != "MESH" or ob.get("layer") != "buildings" or "feature" not in ob.data.attributes:
            continue
        me = ob.data
        if "bid" not in me.attributes:
            fa = me.attributes.new("bid", "FLOAT", "FACE")
            fa.data.foreach_set("value", (building_face_ids(me) + 1).astype(np.float32))
        for i in range(len(me.materials)):
            me.materials[i] = idm
        n_b += 1
    for ob in bpy.data.objects:  # world lights do not matter: emission only
        if ob.type == "LIGHT":
            ob.hide_render = True
    if sc.world:
        sc.world = None

    sc.render.engine = "CYCLES"
    c = sc.cycles
    c.samples = 1
    c.use_adaptive_sampling = False
    c.use_denoising = False
    c.filter_width = 0.01
    c.max_bounces = 0
    c.seed = 0
    sc.render.film_transparent = True
    sc.render.use_motion_blur = False
    exr = out.with_suffix(".exr")
    sc.render.image_settings.file_format = "OPEN_EXR"
    sc.render.image_settings.color_depth = "32"
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.filepath = str(exr)
    bpy.ops.render.render(write_still=True)

    img = bpy.data.images.load(str(exr))
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)[::-1]  # Blender stores rows bottom-up
    ids = (np.rint(px[..., 0] * 255) + 256 * np.rint(px[..., 1] * 255)).astype(np.int64)
    ids[px[..., 3] < 0.5] = 0
    ids = np.clip(ids, 0, 65535).astype(np.uint16)
    bpy.data.images.remove(img)
    exr.unlink()

    buf = bytearray(ID_MAGIC + struct.pack("<4H", 1, w, h, 0))
    for row in ids:
        cut = np.flatnonzero(np.diff(row)) + 1
        starts = np.r_[0, cut]
        lens = np.diff(np.r_[starts, w])
        for s0, n in zip(starts, lens):  # runs never exceed the width (< 65536)
            buf += struct.pack("<2H", int(n), int(row[s0]))
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(bytes(buf))
    seen = np.unique(ids)
    print(f"id pass: {out} ({len(buf) / 1e3:.0f} kB, {w} x {h}, {len(seen) - (0 in seen)} buildings seen, "
          f"{n_b} building objects)")
    if preview:
        rng = np.random.default_rng(3)
        pal = rng.uniform(0.25, 1.0, (65536, 3)).astype(np.float32)
        pal[0] = 1.0
        col = pal[ids][::-1]
        im = bpy.data.images.new("id-preview", w, h, alpha=False, float_buffer=True)
        im.pixels.foreach_set(np.c_[col.reshape(-1, 3), np.ones(w * h, np.float32)].ravel())
        im.filepath_raw = str(preview)
        im.file_format = "PNG"
        im.save()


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

    real = a.look == "real"
    if real:
        import real_look as R

        setup_render(a, sc)
        ortho = json.loads((WORK / "ortho.json").read_text())
        # the photo as flown, its real shadows and all, when the render's sun is the photo's own; the photo with its
        # shadows lifted (model3d/ortho.py) when another sun is asked for
        as_flown = a.sun is None and "file_raw" in ortho
        photo = bpy.data.images.load(str(WORK / (ortho["file_raw"] if as_flown else ortho["file"])))
        photo.colorspace_settings.name = "sRGB"
        a.no_lines = True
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
    if real:
        mats.update({
            "building": R.facade_material(),
            "naip-2022": R.photo_material("photo-ground", photo, size),
            "roadway": R.photo_material("photo-roadway", photo, size, rough=0.9, side_hex="#8d8a84"),
            "sidewalk": R.photo_material("photo-sidewalk", photo, size, rough=0.88, side_hex="#b9b4aa"),
            "ground-side": R.soil_material(),
        })
        roof_mat = R.photo_material("photo-roof", photo, size, rough=0.8)
        mats["cnn-2022-classes"] = flat_image("landcover-flat", WORK / "landcover.png", wash=0.22)  # a diagram: unlit
    for name, col in (("Broad Street Line (SEPTA subway)", "#6d28d9"), ("Market-Frankford Line (SEPTA subway)", "#7c3aed"),
                      ("Subway-surface trolley tunnel (SEPTA)", "#8b5cf6"),
                      ("Regional Rail: Center City Commuter Connection (SEPTA)", "#a78bfa"), ("PATCO Speedline", "#5b21b6")):
        mats[f"tunnel {name}"] = principled(f"tunnel {name}", col, rough=0.55, alpha=0.62, emission=0.15)

    photo_obs, tree_ob = [], None
    root = bpy.data.collections.new("CenterCity")
    sc.collection.children.link(root)
    empties, colls = {}, {}
    for k, (lid, label) in enumerate(LAYERS):
        c = bpy.data.collections.new(f"{k + 1:02d} {label}")
        root.children.link(c)
        colls[lid] = c
        empties[lid] = driven_empty(f"layer_{lid}", k, c)
        if real and lid == "trees":
            tree_ob = R.build_trees(WORK / "trees.npz", WORK / "trees.json", c, empties[lid])
            continue
        if real and lid in ("landcover", "parcels", "transit") and e < 0.02:  # assembled: diagram layers lie under the photo
            continue
        obs = load_layer(lid, c, empties[lid], mats)
        if real and lid == "buildings":
            feats = json.loads((WORK / "buildings.json").read_text())
            for ob in list(obs):
                ob.data.shade_smooth()  # curved roofs smooth, corners sharp
                ob.data.set_sharp_from_angle(angle=math.radians(32))
                info = R.building_attributes(ob, feats)
                ob.data.materials[1] = roof_mat
                print(f"  facades: {info}")
                roofs = R.split_roofs(ob)
                photo_obs.append(roofs)
        if real and lid == "ground":
            photo_obs += [o for o in obs if o.data.materials and o.data.materials[0].name.startswith("photo-")]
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
        soil.data.materials.append(R.soil_material("earth") if real else principled("soil", "#efe9e1", rough=1.0, poche="#e9e3da"))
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

    if real:
        for m in [m for m in bpy.data.materials if m.get("real")]:
            if m.get("poche_from_base"):  # cut earth shows its own strata
                bsdf = m.node_tree.nodes["Principled BSDF"]
                wrap_section(m, bsdf.inputs["Base Color"].links[0].from_socket)
            else:
                wrap_section(m, "#3b2a63")
        sun_az, sun_el = a.sun if a.sun else (ortho["sun"]["azimuth_deg"], ortho["sun"]["elevation_deg"])
        r = ortho["lift"]["ratio"]
        full = R.sky_and_sun(sc, sun_az, sun_el, sun_over_sky=0.2126 * r[0] + 0.7152 * r[1] + 0.0722 * r[2])
        if as_flown:  # tree shadows on the photo only when the trees stand on it
            R.link_photo_sun(sc, bpy.data.objects[sc["sun_object"]], photo_obs, [tree_ob] if tree_ob and e < 0.02 else [])
        sc.view_settings.exposure = math.log2(0.92 / full) + a.ev  # 0: a white roof in full sun sits just under white
        # the drawing's own colours (violet linework, labels, the land cover) show as they are, whatever the exposure
        k_em = 2.0 ** -sc.view_settings.exposure
        for m in bpy.data.materials:
            if not m.node_tree:
                continue
            for n in m.node_tree.nodes:
                if n.bl_idname == "ShaderNodeEmission":
                    n.inputs["Strength"].default_value *= k_em
                    col = n.inputs["Color"]
                    if not col.links:  # undo the view transform's toe and shoulder too
                        col.default_value = (*R.pbr_neutral_inverse(tuple(col.default_value)[:3]), 1.0)
    else:
        world(sc)
    cam = camera(sc, a.view, a.cam)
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
    if a.view == "aerial" and not a.cam:
        pts = scene_points([o for c in colls.values() for o in c.objects if o.type == "MESH"], {}, sample=20)
        fit_persp(cam, pts, aspect, margin=0.07)
    radius = LINE_RADIUS_PX * (cam.data.ortho_scale / a.res[0] if cam.data.type == "ORTHO" else 0.11 * 2400 / a.res[0])
    for ob in bpy.data.objects:
        mod = ob.modifiers.get("lines")
        if mod and ob.get("layer") == "buildings":
            for n in mod.node_group.nodes:
                if n.bl_idname == "GeometryNodeSetCurveRadius":
                    n.inputs["Radius"].default_value = radius
    if a.anim:  # in an explode animation: the diagram layers, labels and frames only once the layers part
        for ob in bpy.data.objects:
            lid = ob.get("layer")
            if (lid in ("landcover", "parcels", "transit") and ob.type == "MESH") or ob.name.startswith(("label_", "frame_")):
                fc = ob.driver_add("hide_render")
                v = fc.driver.variables.new()
                v.name = "ex"
                v.targets[0].id_type = "SCENE"
                v.targets[0].id = sc
                v.targets[0].data_path = '["explode"]'
                fc.driver.expression = "ex < 0.04" if lid else "ex < 0.45"
    if not real:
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
        web = Path(a.web).resolve() if a.web else None
        if web:
            web.parent.mkdir(parents=True, exist_ok=True)
        on_white(png, out, a.quality, web, a.web_width, exact=real)
        png.unlink()
        print("rendered", out, f"and {web}" if web else "")
    if a.anim:
        n = int(a.seconds * a.fps)
        sc.frame_start, sc.frame_end = 1, n
        sc.render.fps = a.fps
        for f, v in ((1, 0.0), (int(n * 0.12), 0.0), (int(n * 0.5), 1.0), (int(n * 0.62), 1.0), (n, 0.0)):
            sc["explode"] = v
            sc.keyframe_insert('["explode"]', frame=f)
        # transparent frames, then put on a white page and encoded by ffmpeg (H.264, every frame kept sharp)
        out = Path(a.anim).resolve()
        frame_dir = out.parent / f"{out.stem}_frames"
        frame_dir.mkdir(parents=True, exist_ok=True)
        sc.render.image_settings.file_format = "PNG"
        sc.render.image_settings.color_mode = "RGBA"
        sc.render.use_persistent_data = True
        sc.render.filepath = str(frame_dir / "f_")
        bpy.ops.render.render(animation=True)
        import subprocess

        w, h = a.res
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"color=white:s={w}x{h}:r={a.fps}",
                        "-framerate", str(a.fps), "-i", str(frame_dir / "f_%04d.png"),
                        "-filter_complex", "[0][1]overlay=shortest=1" + (
                            f",curves=all='{' '.join(f'{x:.4f}/{y:.4f}' for x, y in zip(GRADE_X, GRADE_Y))}',eq=saturation={GRADE_SAT}"
                            if real else "") + ",format=yuv420p", "-c:v", "libx264", "-preset", "slow",
                        "-crf", "16", "-movflags", "+faststart", str(out)], check=True)
        print("rendered", out)
    if a.id_pass:  # last: it replaces every material
        render_id_pass(sc, Path(a.id_pass).resolve(), Path(a.id_preview).resolve() if a.id_preview else None)


if __name__ == "__main__":
    main()
