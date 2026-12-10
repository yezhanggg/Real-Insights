"""The real look for blender/city_model.py (--look real): the model as a photograph would show it.

- Roofs and ground: the City's 3-inch aerial photo (model3d/ortho.py: registered to the lidar, its own
  shadows lifted), projected straight down, so every roof shows its real plant, skylights and gravel and
  every street its markings, crossings and cars.
- Facades: a procedural shader driven by each building's data (buildings.json: use, year built, stories,
  height, name). A wall is laid out as a grid of floors and bays measured from the building's ground,
  centred on each wall, with punched windows (frames, recesses, interiors and blinds that vary window by
  window), ribbon windows, glass curtain walls (mullions, spandrels, a reflective coating), storefronts,
  open garage decks, brick, limestone, granite, concrete and weathering. The look of each building is
  an inference from those fields, not a survey of its facade (README, "Real look").
- Trees: leafy crowns built from thousands of small leaves on branches and a trunk, sized to each
  tree's lidar height and crown, instanced per tree.
- Light: a physical sky (multiple scattering) and a sun from the direction the photo was lit from
  (ortho.json), with the sun-to-sky ratio measured on the photo's shadows. Shadows the render casts
  fall where the photo had them.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector


def lin(hex_color: str) -> tuple[float, float, float]:
    h = hex_color.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def pbr_neutral(c):
    """Khronos PBR Neutral tone map (linear in, linear out), as Blender's view transform applies it."""
    c = np.asarray(c, float).copy()
    x = c.min()
    c -= x - 6.25 * x * x if x < 0.08 else 0.04
    peak = c.max()
    start = 0.8 - 0.04
    if peak < start:
        return c
    d = 1 - start
    new = 1 - d * d / (peak + d - start)
    c *= new / peak
    g = 1 - 1 / (0.15 * (peak - new) + 1)
    return c * (1 - g) + new * g


def pbr_neutral_inverse(t):
    """The scene colour that PBR Neutral shows as t (linear): so flat diagram colours keep their exact hue."""
    t = np.asarray(t, float)
    c = t.copy()
    for _ in range(200):
        c = np.maximum(c + (t - pbr_neutral(c)), 0.0)
    return tuple(float(v) for v in c)


# ---------------------------------------------------------------- a small node-graph builder
class G:
    """Shader nodes as expressions: G(material).mul(a, b) returns an output socket; numbers become constants."""

    def __init__(self, tree):
        self.t = tree
        self.N, self.L = tree.nodes, tree.links

    def new(self, kind: str, **props):
        n = self.N.new(kind)
        for k, v in props.items():
            setattr(n, k, v)
        return n

    def put(self, sock, v):
        if v is None:
            return
        if hasattr(v, "is_output") or isinstance(v, bpy.types.NodeSocket):
            self.L.new(v, sock)
        else:
            if isinstance(v, (int, float)) and hasattr(sock, "default_value") and hasattr(sock.default_value, "__len__"):
                n = len(sock.default_value)
                sock.default_value = (v,) * n if n != 4 else (v, v, v, 1.0)
            elif isinstance(v, tuple) and hasattr(sock.default_value, "__len__") and len(sock.default_value) == 4 and len(v) == 3:
                sock.default_value = (*v, 1.0)
            else:
                sock.default_value = v

    def math(self, op: str, a, b=None, c=None, clamp=False):
        n = self.new("ShaderNodeMath", operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b, c)):
            if v is not None:
                self.put(n.inputs[i], v)
        return n.outputs[0]

    def add(self, a, b): return self.math("ADD", a, b)
    def sub(self, a, b): return self.math("SUBTRACT", a, b)
    def mul(self, a, b): return self.math("MULTIPLY", a, b)
    def div(self, a, b): return self.math("DIVIDE", a, b)
    def floor(self, a): return self.math("FLOOR", a)
    def fract(self, a): return self.math("FRACT", a)
    def gt(self, a, b): return self.math("GREATER_THAN", a, b)
    def lt(self, a, b): return self.math("LESS_THAN", a, b)
    def mn(self, a, b): return self.math("MINIMUM", a, b)
    def mx(self, a, b): return self.math("MAXIMUM", a, b)
    def clamp(self, a): return self.math("ADD", a, 0.0, clamp=True)
    def madd(self, a, b, c): return self.math("MULTIPLY_ADD", a, b, c)
    def inv(self, a): return self.sub(1.0, a)

    def between(self, x, lo, hi):
        return self.mul(self.gt(x, lo), self.lt(x, hi))

    def lerp(self, f, a, b):  # floats
        return self.add(a, self.mul(f, self.sub(b, a)))

    def mixc(self, f, a, b, blend="MIX"):
        n = self.new("ShaderNodeMix", data_type="RGBA", blend_type=blend)
        self.put(next(s for s in n.inputs if s.identifier == "Factor_Float"), f)
        self.put(next(s for s in n.inputs if s.identifier == "A_Color"), a)
        self.put(next(s for s in n.inputs if s.identifier == "B_Color"), b)
        return next(s for s in n.outputs if s.identifier == "Result_Color")

    def attr(self, name: str, out: str = "Fac"):
        n = self.new("ShaderNodeAttribute", attribute_type="GEOMETRY", attribute_name=name)
        return n.outputs[out]

    def xyz(self, v):
        n = self.new("ShaderNodeSeparateXYZ")
        self.put(n.inputs[0], v)
        return n.outputs[0], n.outputs[1], n.outputs[2]

    def vec(self, x, y, z):
        n = self.new("ShaderNodeCombineXYZ")
        for i, v in enumerate((x, y, z)):
            self.put(n.inputs[i], v)
        return n.outputs[0]

    def noise(self, vector, scale=1.0, detail=2.0, rough=0.5, dims="3D", w=None, out="Fac"):
        n = self.new("ShaderNodeTexNoise", noise_dimensions=dims)
        self.put(n.inputs["Vector"], vector)
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        n.inputs["Roughness"].default_value = rough
        if w is not None and "W" in n.inputs:
            self.put(n.inputs["W"], w)
        return n.outputs[out]

    def white(self, vector, dims="3D", w=None, out="Value"):
        n = self.new("ShaderNodeTexWhiteNoise", noise_dimensions=dims)
        self.put(n.inputs["Vector"], vector)
        if w is not None:
            self.put(n.inputs["W"], w)
        return n.outputs[out]

    def hsv(self, col, h=0.5, s=1.0, v=1.0):
        n = self.new("ShaderNodeHueSaturation")
        self.put(n.inputs["Hue"], h)
        self.put(n.inputs["Saturation"], s)
        self.put(n.inputs["Value"], v)
        self.put(n.inputs["Color"], col)
        return n.outputs[0]

    def bsdf(self, **inputs):
        b = self.N.get("Principled BSDF") or self.new("ShaderNodeBsdfPrincipled")
        for k, v in inputs.items():
            self.put(b.inputs[k.replace("_", " ")], v)
        return b


def new_material(name: str):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m["real"] = True  # city_model.py wraps these for the section cut
    return m, G(m.node_tree)


# ---------------------------------------------------------------- the photo: roofs and ground
def photo_uv(g: G, size: float):
    """Local x, y (metres from the box centre) -> photo UV. Object space: the layers only move in z."""
    tc = g.new("ShaderNodeTexCoord")
    x, y, _ = g.xyz(tc.outputs["Object"])
    return g.vec(g.div(g.add(x, size / 2), size), g.div(g.add(y, size / 2), size), 0.0)


def photo_material(name: str, image: bpy.types.Image, size: float, rough: float = 0.86, side_hex: str | None = None,
                   sat: float = 1.08, gain: float = 1.0):
    """The aerial photo straight down. Faces that are not facing up (curbs, slab sides) get side_hex instead."""
    m, g = new_material(name)
    tex = g.new("ShaderNodeTexImage", interpolation="Cubic", extension="EXTEND")
    tex.image = image
    g.put(tex.inputs["Vector"], photo_uv(g, size))
    col = g.hsv(tex.outputs["Color"], s=sat, v=gain)
    # a little of the photo's own fine relief (gravel, joints, cars) as bump
    lum = g.new("ShaderNodeRGBToBW")
    g.put(lum.inputs[0], tex.outputs["Color"])
    bump = g.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.12
    bump.inputs["Distance"].default_value = 0.02
    g.put(bump.inputs["Height"], lum.outputs[0])
    rough_s = g.add(rough, g.mul(g.noise(g.new("ShaderNodeTexCoord").outputs["Object"], 0.4, 2.0), 0.08))
    if side_hex:
        geo = g.new("ShaderNodeNewGeometry")
        _, _, nz = g.xyz(geo.outputs["Normal"])
        up = g.gt(nz, 0.5)
        col = g.mixc(up, side_hex_color(g, side_hex), col)
    g.bsdf(Base_Color=col, Roughness=rough_s, Specular_IOR_Level=0.32, Normal=bump.outputs[0])
    return m


def side_hex_color(g: G, hex_color: str):
    """A plain material colour with a little noise (concrete curbs)."""
    tc = g.new("ShaderNodeTexCoord")
    n = g.noise(tc.outputs["Object"], 3.0, 3.0)
    return g.mixc(g.mul(n, 0.35), (*lin(hex_color), 1.0), (*[c * 0.7 for c in lin(hex_color)], 1.0))


def soil_material(name: str = "soil"):
    """The cut face of the ground slab: asphalt and base course over layered earth."""
    m, g = new_material(name)
    tc = g.new("ShaderNodeTexCoord")
    _, _, z = g.xyz(tc.outputs["Object"])
    obj = tc.outputs["Object"]
    stretch = g.new("ShaderNodeMapping")
    stretch.inputs["Scale"].default_value = (0.25, 0.25, 3.0)
    g.put(stretch.inputs["Vector"], obj)
    strata = g.noise(stretch.outputs[0], 1.5, 4.0, 0.6)
    grit = g.noise(obj, 40.0, 2.0)
    earth = g.mixc(strata, (*lin("#6b5544"), 1), (*lin("#8a705a"), 1))
    earth = g.mixc(g.mul(grit, 0.4), earth, (*lin("#4a3a2e"), 1))
    g.bsdf(Base_Color=earth, Roughness=0.95, Specular_IOR_Level=0.2)
    m["poche_from_base"] = True
    return m


# ---------------------------------------------------------------- facades
STYLES = {  # id: (name, bay m, window width frac, window height frac, sill frac, roughness)
    "brick": 0, "limestone": 1, "granite": 2, "concrete": 3, "ribbon": 4, "curtain": 5, "garage": 6, "cityhall": 7,
}
BRICKS = ["#84402f", "#7a3a2b", "#8e4b37", "#6f3f31", "#865444", "#6f4a3a", "#9a6a4f", "#b08d6e", "#7d5a48", "#94523c",
          "#a07a5e", "#5e3b30"]
PAINTED = ["#d9d2c5", "#c9c1b2", "#e4ddd0", "#b9b1a4", "#6b4a3a"]  # painted brick, brownstone
LIMESTONE = ["#cfc5b0", "#d8d0bd", "#c2b59b", "#bfb39c", "#e0d8c6"]
GRANITE = ["#a89a8c", "#8f8780", "#9b8b7e", "#6e5c55", "#b7aca0"]
CONCRETE = ["#b8b3aa", "#a9a59e", "#c7c2b8", "#9e9a93", "#cbc6bc"]
GLASS = ["#5a7da0", "#6f8594", "#8e9ba5", "#5f8a86", "#4a5866", "#7d93a8"]
FRAMES_OLD = ["#e8e6e1", "#efece6", "#3b342e", "#2c2a28", "#d9d4ca"]
FRAMES_NEW = ["#a7a9ab", "#3a3c3e", "#2b2c2e", "#8c8f92"]

GLASS_TOWERS = {  # all-glass towers, by the City's or OSM's name (lower case, contains): tint
    "comcast innovation": "#8e9ba5", "comcast center": "#7d93a8", "one liberty place": "#5a7da0",
    "two liberty place": "#5a7da0", "w hotel": "#4a5866", "the laurel": "#8e9ba5",
    "residences at the ritz": "#5f8a86", "pnc center": "#4a5866",
}


def style_for(b: dict, rng: np.random.Generator) -> dict:
    """A facade for one building from its data: use, year built, stories, height and name."""
    use = (b.get("use") or "").lower()
    name = (b.get("name") or "").lower()
    year = b.get("year_built") or 0
    h = b.get("height_m") or 0.0
    st = b.get("stories")
    shop = any(w in use for w in ("store", "str/", "retail", "restaurant", "bar", "mixed", "bank", "hotel", "office", "off bld"))
    row = "row" in use
    s = {"shop": float(shop and h < 120), "seed": float(rng.random() * 1000)}

    def pick(xs):
        return xs[int(rng.integers(len(xs)))]

    tower_glass = next((v for k, v in GLASS_TOWERS.items() if k in name), None)
    if "city hall" in name:
        s.update(style="cityhall", wall="#b4b0a6", frame="#3b342e", glass="#2a2c2e", fh=5.2, gfh=6.0, bay=2.6, ww=0.42, wh=0.55, sill=0.28)
    elif "parking" in use or "garage" in use:
        s.update(style="garage", wall=pick(CONCRETE), frame="#777777", glass="#111111", fh=3.1, gfh=4.0, bay=7.5, ww=0.93, wh=0.42, sill=0.38)
    elif tower_glass or (year >= 2000 and h >= 50):
        s.update(style="curtain", wall=pick(CONCRETE), frame=pick(FRAMES_NEW), glass=tower_glass or pick(GLASS), fh=4.1 if "office" in use else 3.3,
                 gfh=6.0, bay=1.5, ww=0.96, wh=0.78, sill=0.18)
    elif year >= 1980 and h >= 60:
        s.update(style="granite", wall=pick(GRANITE), frame=pick(FRAMES_NEW), glass=pick(GLASS), fh=4.0, gfh=6.5, bay=1.55, ww=0.62, wh=0.62, sill=0.24)
    elif year >= 1955 and h >= 25:
        if rng.random() < 0.5:
            s.update(style="ribbon", wall=pick(CONCRETE), frame=pick(FRAMES_NEW), glass=pick(GLASS), fh=3.7, gfh=5.0, bay=1.6, ww=0.97, wh=0.5, sill=0.3)
        else:
            s.update(style="concrete", wall=pick(CONCRETE), frame=pick(FRAMES_NEW), glass=pick(GLASS), fh=3.4, gfh=4.5, bay=1.7, ww=0.6, wh=0.55, sill=0.3)
    elif year and year < 1955 and h >= 22:
        if rng.random() < 0.55:
            s.update(style="limestone", wall=pick(LIMESTONE), frame=pick(FRAMES_OLD), glass="#2a2c2e", fh=3.9, gfh=5.5, bay=1.75, ww=0.5, wh=0.58, sill=0.27)
        else:
            s.update(style="brick", wall=pick(BRICKS), frame=pick(FRAMES_OLD), glass="#2a2c2e", fh=3.6, gfh=5.0, bay=1.7, ww=0.5, wh=0.58, sill=0.27)
    elif "religious" in use or "church" in name:
        s.update(style="limestone", wall=pick(["#7d7563", "#6b6a5a", "#8a7a66", "#5f5a4c"]), frame="#2c2a28", glass="#1d2230",
                 fh=7.0, gfh=2.5, bay=3.8, ww=0.32, wh=0.62, sill=0.22, shop=0.0)
    elif year >= 1990 and h >= 14:
        s.update(style="concrete", wall=pick(CONCRETE + LIMESTONE[:2]), frame=pick(FRAMES_NEW), glass=pick(GLASS), fh=3.2, gfh=4.5, bay=1.6, ww=0.62, wh=0.6, sill=0.25)
    else:  # rows, low-rise masonry: Philadelphia brick, some painted or brownstone
        wall = pick(PAINTED) if rng.random() < 0.18 else pick(BRICKS)
        s.update(style="brick", wall=wall, frame=pick(FRAMES_OLD), glass="#2a2c2e", fh=3.5 if row else 3.6, gfh=4.3,
                 bay=1.85 if row else 1.75, ww=0.46, wh=0.6, sill=0.26)
    if not s["shop"] and s["style"] not in ("garage", "cityhall") and s["gfh"] > 2.5:
        s["gfh"] = 0.6  # no shops: floors (and windows) from a raised first floor up
    if st and h > 8 and s["style"] not in ("garage", "cityhall"):
        fh = (h - s["gfh"]) / max(st - 1, 1) if s["shop"] else (h - s["gfh"]) / st
        if 2.8 <= fh <= 5.2:
            s["fh"] = fh
    s["fh"] *= 1 + 0.04 * float(rng.standard_normal())
    s["bay"] *= 1 + 0.05 * float(rng.standard_normal())
    s["cornice"] = float(s["style"] in ("brick", "limestone", "cityhall") and (not year or year < 1945))
    s["id"] = STYLES[s["style"]]
    return s


def building_attributes(ob, feats: list[dict], seed: int = 11) -> dict:
    """Per face: wall or roof (material slot), the facade coordinates and the building's facade parameters."""
    me = ob.data
    nv, nf, nl = len(me.vertices), len(me.polygons), len(me.loops)
    co = np.empty(nv * 3, np.float32)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    nrm = np.empty(nf * 3, np.float32)
    me.polygons.foreach_get("normal", nrm)
    nrm = nrm.reshape(-1, 3)
    ls = np.empty(nf, np.int32)
    me.polygons.foreach_get("loop_start", ls)
    lt = np.empty(nf, np.int32)
    me.polygons.foreach_get("loop_total", lt)
    lv = np.empty(nl, np.int32)
    me.loops.foreach_get("vertex_index", lv)
    fid_v = np.empty(nv, np.int32)
    me.attributes["feature"].data.foreach_get("value", fid_v)
    poly_of_loop = np.repeat(np.arange(nf), lt)
    fid = fid_v[lv[ls]]
    rng = np.random.default_rng(seed)
    styles = [style_for(b, rng) for b in feats]
    ground = np.array([b.get("ground_m") or 0.0 for b in feats], np.float32)

    wall = np.abs(nrm[:, 2]) < 0.4
    roof = nrm[:, 2] >= 0.4
    me.materials.append(None)  # slot 1: roofs (set by the caller)
    mi = np.where(roof, 1, 0).astype(np.int32)
    me.polygons.foreach_set("material_index", mi)

    # facade coordinates per corner: u along the wall (m), v above the building's ground (m)
    n2 = nrm[:, :2].copy()
    ln = np.linalg.norm(n2, axis=1)
    n2 /= np.maximum(ln, 1e-6)[:, None]
    tan = np.c_[-n2[:, 1], n2[:, 0]]
    P = co[lv]
    pl = poly_of_loop
    u = (P[:, 0] * tan[pl, 0] + P[:, 1] * tan[pl, 1])
    v = P[:, 2] - ground[fid[pl]]
    # walls in one plane of one building share a layout: group by (building, direction, offset)
    ang = np.round(np.degrees(np.arctan2(n2[:, 1], n2[:, 0])) / 3.0).astype(np.int64)
    off = np.round((co[lv[ls], 0] * n2[:, 0] + co[lv[ls], 1] * n2[:, 1]) / 0.4).astype(np.int64)
    key = ((fid.astype(np.int64) * 1000 + (ang + 200)) * 1_000_000 + (off + 500_000)) * 2 + wall
    _, grp = np.unique(key, return_inverse=True)
    grp_l = grp[pl]
    ng = grp.max() + 1
    umin = np.full(ng, np.inf, np.float32)
    umax = np.full(ng, -np.inf, np.float32)
    vmin = np.full(ng, np.inf, np.float32)
    vmax = np.full(ng, -np.inf, np.float32)
    np.minimum.at(umin, grp_l, u)
    np.maximum.at(umax, grp_l, u)
    np.minimum.at(vmin, grp_l, v)
    np.maximum.at(vmax, grp_l, v)
    bay = np.array([s["bay"] for s in styles], np.float32)
    bay_f = bay[fid]
    span = (umax - umin)[grp]
    ncell = np.floor(span / bay_f)
    margin = (span - ncell * bay_f) / 2
    uc = u - umin[grp_l] - margin[pl]
    uv = np.c_[uc, v].astype(np.float32)
    a = me.attributes.new("fuv", "FLOAT2", "CORNER")
    a.data.foreach_set("vector", uv.ravel())

    def face_float(name, vals):
        at = me.attributes.new(name, "FLOAT", "FACE")
        at.data.foreach_set("value", np.asarray(vals, np.float32))

    def face_color(name, cols):
        at = me.attributes.new(name, "FLOAT_COLOR", "FACE")
        at.data.foreach_set("color", np.c_[np.asarray(cols, np.float32), np.ones(len(cols), np.float32)].ravel())

    face_float("uspan", ncell * bay_f)
    face_float("vtop", vmax[grp])
    face_float("vbot", vmin[grp])
    for k in ("fh", "gfh", "ww", "wh", "sill", "shop", "seed", "cornice"):
        face_float(k, np.array([s[k] for s in styles], np.float32)[fid])
    face_float("bay", bay_f)
    face_float("style", np.array([s["id"] for s in styles], np.float32)[fid])
    face_float("fseed", (fid * 0.6180339 % 1.0).astype(np.float32))
    pal = {k: np.array([lin(s[k]) for s in styles], np.float32) for k in ("wall", "frame", "glass")}
    for k in ("wall", "frame", "glass"):
        face_color(f"c_{k}", pal[k][fid])
    from collections import Counter
    return {"styles": Counter(s["style"] for s in styles), "walls": int(wall.sum()), "roofs": int(roof.sum())}


def facade_material(name: str = "facade"):
    """Floors and bays, windows and walls, from the per-face attributes building_attributes writes."""
    m, g = new_material(name)
    fuv = g.attr("fuv", "Vector")
    u, v, _ = g.xyz(fuv)
    A = {k: g.attr(k) for k in ("uspan", "vtop", "vbot", "fh", "gfh", "ww", "wh", "sill", "shop", "seed", "bay", "style", "fseed", "cornice")}
    C = {k: g.attr(f"c_{k}", "Color") for k in ("wall", "frame", "glass")}
    st = A["style"]

    def is_style(k):
        return g.between(st, STYLES[k] - 0.5, STYLES[k] + 0.5)

    curtain, ribbon, garage, brick = is_style("curtain"), is_style("ribbon"), is_style("garage"), is_style("brick")
    cityhall = is_style("cityhall")

    # bays
    cu = g.div(u, A["bay"])
    ci = g.floor(cu)
    fu = g.sub(cu, ci)
    in_u = g.mul(g.gt(u, 0.0), g.lt(u, A["uspan"]))
    # floors (above the ground floor)
    vc = g.sub(v, A["gfh"])
    cv = g.div(vc, A["fh"])
    fi = g.floor(cv)
    fv = g.sub(cv, fi)
    fbot = g.madd(fi, A["fh"], A["gfh"])
    wtop = g.madd(g.add(A["sill"], A["wh"]), A["fh"], fbot)
    wbot = g.madd(A["sill"], A["fh"], fbot)
    head_ok = g.lt(wtop, g.sub(A["vtop"], 0.45))
    sill_ok = g.gt(wbot, g.add(A["vbot"], 0.15))
    tall_ok = g.gt(g.sub(A["vtop"], A["vbot"]), 2.4)
    in_v = g.mul(g.mul(g.gt(vc, 0.0), head_ok), g.mul(sill_ok, tall_ok))
    hw = g.mul(A["ww"], 0.5)
    win_u = g.between(fu, g.sub(0.5, hw), g.add(0.5, hw))
    win_v = g.between(fv, A["sill"], g.add(A["sill"], A["wh"]))
    window = g.mul(g.mul(in_u, in_v), g.mul(win_u, win_v))
    # frame: a band ~7 cm inside the opening; a mullion in the middle of wide punched windows
    fw_u = g.div(0.07, A["bay"])
    fw_v = g.div(0.07, A["fh"])
    glass_u = g.between(fu, g.add(g.sub(0.5, hw), fw_u), g.sub(g.add(0.5, hw), fw_u))
    glass_v = g.between(fv, g.add(A["sill"], fw_v), g.sub(g.add(A["sill"], A["wh"]), fw_v))
    mid = g.lt(g.math("ABSOLUTE", g.sub(fu, 0.5)), g.mul(fw_u, 0.45))
    glass = g.mul(window, g.mul(g.mul(glass_u, glass_v), g.inv(g.mul(mid, g.gt(A["ww"], 0.55)))))
    # storefront on the ground floor
    shop_v = g.between(v, 0.35, g.sub(A["gfh"], 0.7))
    shop_u = g.mul(in_u, g.between(fu, 0.06, 0.94))
    shop = g.mul(g.mul(A["shop"], shop_v), shop_u)
    shop_glass = g.mul(shop, g.between(fu, 0.1, 0.9))
    # curtain wall: glass everywhere but mullions and the slab spandrel
    cw_mull = g.mx(g.lt(fu, g.div(0.05, A["bay"])), g.gt(fu, g.sub(1.0, g.div(0.05, A["bay"]))))
    cw_span = g.lt(fv, 0.16)
    cw_glass = g.mul(g.mul(g.gt(v, 0.6), g.lt(v, g.sub(A["vtop"], 0.3))), g.inv(g.mx(cw_mull, cw_span)))
    cw_frame = g.mul(g.gt(v, 0.6), g.inv(cw_glass))
    # garage: open decks, dark inside, no glass
    gar_open = g.mul(window, garage)

    is_glass = g.mx(g.mx(g.mul(glass, g.inv(curtain)), g.mul(shop_glass, g.inv(curtain))), g.mul(cw_glass, curtain))
    is_glass = g.mul(is_glass, g.inv(garage))
    is_frame = g.mx(g.mul(g.sub(window, glass), g.inv(curtain)), g.mul(g.sub(shop, shop_glass), g.inv(curtain)))
    is_frame = g.mx(g.mul(is_frame, g.inv(garage)), g.mul(cw_frame, curtain))
    is_frame = g.clamp(is_frame)

    # per-window randomness: interiors, blinds, the odd lit or open one
    cell = g.vec(ci, fi, A["seed"])
    rnd = g.white(cell)
    rnd2 = g.white(g.vec(fi, ci, A["seed"]))
    blind = g.gt(rnd, 0.82)
    interior = g.mixc(g.mul(rnd2, 1.0), (*lin("#141618"), 1), (*lin("#3a3630"), 1))
    interior = g.mixc(blind, interior, (*lin("#cfc6b4"), 1))
    blind_v = g.gt(fv, g.add(A["sill"], g.mul(A["wh"], g.sub(1.0, g.mul(rnd2, 0.8)))))  # blinds pulled down part way
    interior = g.mixc(g.mul(blind, g.inv(blind_v)), g.mixc(rnd2, (*lin("#141618"), 1), (*lin("#2a2622"), 1)), interior)
    glass_col = g.mixc(curtain, interior, g.hsv(C["glass"], 0.5, 0.8, 0.45))

    # wall: colour, brick and stone texture, weathering streaks, a lighter coping and plinth
    tc = g.new("ShaderNodeTexCoord")
    bvec = g.vec(u, v, A["fseed"])
    brk = g.new("ShaderNodeTexBrick")
    g.put(brk.inputs["Vector"], bvec)
    brk.inputs["Scale"].default_value = 1.0
    brk.inputs["Mortar Size"].default_value = 0.012
    brk.inputs["Brick Width"].default_value = 0.215
    brk.inputs["Row Height"].default_value = 0.075
    g.put(brk.inputs["Color1"], C["wall"])
    g.put(brk.inputs["Color2"], g.hsv(C["wall"], 0.5, 1.05, 0.82))
    g.put(brk.inputs["Mortar"], (*lin("#b8b0a2"), 1))
    wall_col = g.mixc(brick, C["wall"], brk.outputs["Color"])
    stone = g.noise(g.vec(g.mul(u, 0.9), g.mul(v, 0.9), A["fseed"]), 2.5, 4.0, 0.55)
    wall_col = g.mixc(g.mul(g.inv(brick), 0.25), wall_col, g.hsv(C["wall"], 0.5, 0.9, g.add(0.82, g.mul(stone, 0.3))))
    joints = g.lt(g.fract(g.div(v, 0.62)), 0.035)  # stone coursing
    wall_col = g.mixc(g.mul(g.mul(joints, g.inv(brick)), 0.35), wall_col, g.hsv(C["wall"], 0.5, 1.0, 0.7))
    streak = g.noise(g.vec(g.mul(u, 1.3), g.mul(v, 0.05), A["fseed"]), 3.0, 3.0, 0.6)
    grime = g.mul(g.clamp(g.sub(g.mul(streak, 1.6), 0.55)), 0.45)
    low = g.clamp(g.sub(1.0, g.div(v, 3.0)))  # splash zone near the street
    wall_col = g.mixc(g.clamp(g.add(grime, g.mul(low, 0.25))), wall_col, g.hsv(wall_col, 0.5, 0.85, 0.62))
    coping = g.gt(v, g.sub(A["vtop"], 0.3))
    wall_col = g.mixc(g.mul(coping, g.inv(curtain)), wall_col, g.hsv(C["wall"], 0.5, 0.6, 1.25))
    # pre-war cornice: a pale projecting band under the coping, its shadow line beneath; belt courses at floors
    tall = g.gt(g.sub(A["vtop"], A["vbot"]), 3.0)
    corn = g.mul(g.mul(A["cornice"], tall), g.between(v, g.sub(A["vtop"], 1.1), g.sub(A["vtop"], 0.3)))
    corn_sh = g.mul(g.mul(A["cornice"], tall), g.between(v, g.sub(A["vtop"], 1.45), g.sub(A["vtop"], 1.1)))
    wall_col = g.mixc(corn, wall_col, g.hsv(C["wall"], 0.5, 0.45, 1.55))
    wall_col = g.mixc(g.mul(corn_sh, 0.8), wall_col, g.hsv(C["wall"], 0.5, 1.0, 0.35))
    belt = g.mul(g.mul(A["cornice"], g.gt(vc, 0.0)), g.lt(fv, g.div(0.18, A["fh"])))
    wall_col = g.mixc(g.mul(belt, 0.5), wall_col, g.hsv(C["wall"], 0.5, 0.5, 1.3))
    # garage decks: dark openings with a glimpse of slab and cars
    gar_col = g.mixc(g.gt(rnd, 0.6), (*lin("#2b2b2b"), 1), (*lin("#55524c"), 1))
    wall_col = g.mixc(gar_open, wall_col, gar_col)
    # curtain-wall spandrels: the same glass, made opaque
    span_col = g.hsv(C["glass"], 0.5, 0.7, 0.55)

    base = g.mixc(is_frame, wall_col, C["frame"])
    base = g.mixc(g.mul(g.mul(curtain, cw_span), g.inv(cw_mull)), base, span_col)
    base = g.mixc(is_glass, base, glass_col)

    rough_wall = g.add(g.mul(brick, 0.1), 0.78)
    rough = g.lerp(is_frame, rough_wall, 0.45)
    panel = g.white(g.vec(ci, fi, g.add(A["seed"], 7.0)))  # coated panels are never quite flat
    rough = g.lerp(is_glass, rough, 0.04)
    spec = g.lerp(is_glass, 0.35, 0.8)

    # relief: windows set back, the frames proud of the glass; each pane tilted a hair, so reflections break
    depth = g.add(g.mul(g.mul(window, g.inv(curtain)), -0.14), g.mul(g.mul(shop, g.inv(curtain)), -0.1))
    depth = g.add(depth, g.mul(is_frame, 0.03))
    depth = g.add(depth, g.mul(g.mx(corn, g.mul(belt, 0.3)), 0.12))
    tilt = g.add(g.mul(g.sub(panel, 0.5), fu), g.mul(g.sub(rnd2, 0.5), fv))
    depth = g.add(depth, g.mul(g.mul(is_glass, tilt), g.lerp(curtain, 0.03, 0.06)))
    bump = g.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 1.0
    bump.inputs["Distance"].default_value = 1.0
    g.put(bump.inputs["Height"], depth)
    bev = g.new("ShaderNodeBevel", samples=6)
    bev.inputs["Radius"].default_value = 0.06
    g.put(bump.inputs["Normal"], bev.outputs[0])
    body = g.bsdf(Base_Color=base, Roughness=rough, Specular_IOR_Level=spec, Normal=bump.outputs[0])
    # coated glass: a mirror layer over the interior, stronger on curtain walls, varying pane to pane
    gl = g.new("ShaderNodeBsdfGlossy")
    g.put(gl.inputs["Color"], g.mixc(curtain, (*lin("#a9b4bd"), 1), g.hsv(C["glass"], 0.5, 0.8, 2.4)))
    g.put(gl.inputs["Roughness"], g.add(0.015, g.mul(panel, 0.04)))
    g.put(gl.inputs["Normal"], bump.outputs[0])
    lw = g.new("ShaderNodeLayerWeight")
    lw.inputs["Blend"].default_value = 0.35
    g.put(lw.inputs["Normal"], bump.outputs[0])
    coat = g.lerp(curtain, g.add(0.16, g.mul(rnd, 0.22)), g.add(0.5, g.mul(panel, 0.25)))
    coat = g.mul(is_glass, g.clamp(g.add(coat, g.mul(lw.outputs["Fresnel"], 0.35))))
    mix = g.new("ShaderNodeMixShader")
    g.put(mix.inputs[0], coat)
    g.L.new(body.outputs[0], mix.inputs[1])
    g.L.new(gl.outputs[0], mix.inputs[2])
    g.L.new(mix.outputs[0], g.N["Material Output"].inputs["Surface"])
    del tc, cityhall, ribbon
    return m


# ---------------------------------------------------------------- trees
def leaf_mesh_arrays(height: float, radius: float, depth: float, rng: np.random.Generator, leaves: int = 5200):
    """One tree in real units: a tapered trunk, a few branches into the crown, and leaves in clumps on the crown's
    outer shell (denser at the top and on the sunny side). Returns (verts, faces, leaf flag per face, leaf random)."""
    V, F, isleaf, lrand = [], [], [], []

    def add(vs, fs, leaf=0.0, r=0.0):
        o = sum(len(x) for x in V)
        V.append(np.asarray(vs, np.float32))
        F.extend([tuple(i + o for i in f) for f in fs])
        isleaf.extend([leaf] * len(fs))
        lrand.extend([r] * len(fs))

    def tube(p0, p1, r0, r1, sides=6):
        p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
        d = p1 - p0
        d /= np.linalg.norm(d) + 1e-9
        a = np.cross(d, [0, 0, 1.0] if abs(d[2]) < 0.9 else [1.0, 0, 0])
        a /= np.linalg.norm(a)
        b = np.cross(d, a)
        ring = [(math.cos(2 * math.pi * k / sides), math.sin(2 * math.pi * k / sides)) for k in range(sides)]
        vs = [p0 + r0 * (c * a + s * b) for c, s in ring] + [p1 + r1 * (c * a + s * b) for c, s in ring]
        fs = [(k, (k + 1) % sides, sides + (k + 1) % sides, sides + k) for k in range(sides)]
        add(vs, fs)

    crown_base = height - depth
    cz = height - depth / 2
    trunk_r = max(0.12, 0.045 * radius + 0.004 * height)
    tube((0, 0, -0.3), (0, 0, crown_base + depth * 0.35), trunk_r, trunk_r * 0.55, 8)
    # branches: from the trunk into the crown, toward clump centres
    clumps = []
    n_clump = int(np.clip(10 + 2.2 * radius, 12, 28))
    for _ in range(n_clump):
        while True:
            p = rng.uniform(-1, 1, 3)
            if (p ** 2).sum() <= 1:
                break
        p = p / max(np.linalg.norm(p), 1e-3) * (0.55 + 0.4 * rng.random()) ** 0.7
        p[2] = abs(p[2]) * 0.9 if rng.random() < 0.7 else p[2]
        c = np.array([p[0] * radius * 0.82, p[1] * radius * 0.82, cz + p[2] * depth * 0.42])
        clumps.append((c, radius * (0.3 + 0.18 * rng.random())))
        start = np.array([0, 0, crown_base + depth * rng.uniform(0.05, 0.3)])
        tube(start, c, trunk_r * 0.42, trunk_r * 0.12, 5)
    # leaves: small quads on each clump's surface, facing out and up a little
    per = leaves // len(clumps)
    for c, cr in clumps:
        dirs = rng.normal(size=(per, 3))
        dirs /= np.linalg.norm(dirs, axis=1)[:, None]
        dirs[:, 2] = np.abs(dirs[:, 2]) * 0.7 + dirs[:, 2] * 0.3
        dirs /= np.linalg.norm(dirs, axis=1)[:, None]
        rad = cr * (0.75 + 0.3 * rng.random(per)) ** 0.5
        centres = c + dirs * rad[:, None]
        # keep leaves inside the crown envelope (an ellipsoid a little bigger than the crown)
        e = ((centres[:, 0] / (radius * 1.05)) ** 2 + (centres[:, 1] / (radius * 1.05)) ** 2 + ((centres[:, 2] - cz) / (depth * 0.55)) ** 2)
        centres = centres[e <= 1.0]
        nrm = dirs[e <= 1.0] + rng.normal(scale=0.5, size=(len(centres), 3)) + np.array([0, 0, 0.6])
        nrm /= np.linalg.norm(nrm, axis=1)[:, None]
        ax = np.cross(nrm, rng.normal(size=(len(centres), 3)))
        ax /= np.linalg.norm(ax, axis=1)[:, None] + 1e-9
        bx = np.cross(nrm, ax)
        size = 0.16 + 0.012 * radius
        w, l = size * 0.6, size
        q = np.stack([centres - ax * w - bx * l * 0.2, centres + ax * w - bx * l * 0.2, centres + ax * w * 0.5 + bx * l, centres - ax * w * 0.5 + bx * l], 1)
        o = sum(len(x) for x in V)
        V.append(q.reshape(-1, 4 * 3).reshape(-1, 3).astype(np.float32))
        k = np.arange(len(centres)) * 4 + o
        F.extend(zip(k, k + 1, k + 2, k + 3))
        isleaf.extend([1.0] * len(centres))
        lrand.extend(rng.random(len(centres)).tolist())
    return np.concatenate(V), np.asarray(F, np.int32), np.asarray(isleaf, np.float32), np.asarray(lrand, np.float32)


def tree_material():
    m, g = new_material("tree")
    leaf = g.attr("leaf")
    lr = g.attr("lrand")
    oi = g.new("ShaderNodeObjectInfo")
    tree_r = oi.outputs["Random"]
    # leaf colour: a per-tree hue and a per-leaf variation, yellow-green to deep green
    c1 = g.mixc(tree_r, (*lin("#4f6b2a"), 1), (*lin("#2f4f22"), 1))
    c2 = g.mixc(tree_r, (*lin("#7b8f3a"), 1), (*lin("#4c6e33"), 1))
    leaf_col = g.mixc(lr, c1, c2)
    leaf_col = g.mixc(g.mul(g.gt(lr, 0.93), 0.6), leaf_col, (*lin("#8d8f45"), 1))
    bark = (*lin("#4a4038"), 1)
    col = g.mixc(leaf, bark, leaf_col)
    b = g.bsdf(Base_Color=col, Roughness=g.lerp(leaf, 0.85, 0.55), Specular_IOR_Level=g.lerp(leaf, 0.2, 0.45))
    # light through the leaves
    tr = g.new("ShaderNodeBsdfTranslucent")
    g.put(tr.inputs["Color"], g.hsv(leaf_col, 0.5, 1.2, 1.1))
    mix = g.new("ShaderNodeMixShader")
    g.put(mix.inputs[0], g.mul(leaf, 0.3))
    g.L.new(b.outputs[0], mix.inputs[1])
    g.L.new(tr.outputs[0], mix.inputs[2])
    g.L.new(mix.outputs[0], g.N["Material Output"].inputs["Surface"])
    return m


def build_trees(trees_npz: Path, trees_json: Path, coll, parent, n_variants: int = 14, seed: int = 5):
    """Every tree of the trees layer as an instance of one of n_variants leafy trees, sized to its height and crown."""
    d = np.load(trees_npz)
    feats = json.loads(trees_json.read_text())
    # crowns: (pos0, fid0); trunks: (pos1, fid1)
    pc, fc = d["pos0"], d["fid0"]
    pt, ft = d["pos1"], d["fid1"]
    n = len(feats)
    cmin = np.full((n, 3), np.inf)
    cmax = np.full((n, 3), -np.inf)
    np.minimum.at(cmin, fc, pc)
    np.maximum.at(cmax, fc, pc)
    tmin = np.full(n, np.inf)
    np.minimum.at(tmin, ft, pt[:, 2])
    ok = np.isfinite(cmin[:, 0]) & np.isfinite(tmin)
    x = (cmin[:, 0] + cmax[:, 0]) / 2
    y = (cmin[:, 1] + cmax[:, 1]) / 2
    base = tmin + 0.2
    top = cmax[:, 2]
    rad = ((cmax[:, 0] - cmin[:, 0]) + (cmax[:, 1] - cmin[:, 1])) / 4
    dep = cmax[:, 2] - cmin[:, 2]
    h = top - base
    rng = np.random.default_rng(seed)
    # variants: k-means on (height, radius, depth)
    X = np.c_[h, rad, dep][ok]
    cent = X[rng.choice(len(X), n_variants, replace=False)]
    for _ in range(25):
        lab = np.argmin(((X[:, None, :] - cent[None]) ** 2).sum(-1), 1)
        for k in range(n_variants):
            if (lab == k).any():
                cent[k] = X[lab == k].mean(0)
    mat = tree_material()
    lib = bpy.data.collections.new("tree variants")
    bpy.context.scene.collection.children.link(lib)
    lib.hide_render = True
    lib.hide_viewport = True
    for k, (hh, rr, dd) in enumerate(cent):
        vs, fs, isl, lr = leaf_mesh_arrays(float(hh), float(rr), float(dd), np.random.default_rng(100 + k))
        me = bpy.data.meshes.new(f"tree_{k:02d}")
        me.vertices.add(len(vs))
        me.vertices.foreach_set("co", vs.ravel())
        nloop = 4
        tris = np.array([len(f) for f in fs])
        if (tris != nloop).any():
            raise RuntimeError("tree faces must be quads")
        me.loops.add(len(fs) * 4)
        me.loops.foreach_set("vertex_index", np.asarray(fs, np.int32).ravel())
        me.polygons.add(len(fs))
        me.polygons.foreach_set("loop_start", np.arange(0, len(fs) * 4, 4, dtype=np.int32))
        me.update(calc_edges=True)
        a = me.attributes.new("leaf", "FLOAT", "FACE")
        a.data.foreach_set("value", isl)
        a = me.attributes.new("lrand", "FLOAT", "FACE")
        a.data.foreach_set("value", lr)
        me.materials.append(mat)
        ob = bpy.data.objects.new(f"tree_{k:02d}", me)
        lib.objects.link(ob)
    # one point per tree; geometry nodes instance the variant with its scale and a random turn
    idx = np.flatnonzero(ok)
    lab_all = np.argmin(((np.c_[h, rad, dep][:, None, :] - cent[None]) ** 2).sum(-1), 1)
    me = bpy.data.meshes.new("tree_points")
    me.vertices.add(len(idx))
    me.vertices.foreach_set("co", np.c_[x[idx], y[idx], base[idx]].astype(np.float32).ravel())
    var = lab_all[idx]
    sxy = rad[idx] / np.maximum(cent[var, 1], 0.3)
    sz = h[idx] / np.maximum(cent[var, 0], 0.5)
    s = np.sqrt(sxy * sz)  # mostly uniform, a little of each
    scl = np.c_[0.5 * s + 0.5 * sxy, 0.5 * s + 0.5 * sxy, sz].astype(np.float32)
    for name, typ, vals in (("variant", "INT", var.astype(np.int32)), ("rot", "FLOAT", rng.uniform(0, 2 * math.pi, len(idx)).astype(np.float32))):
        a = me.attributes.new(name, typ, "POINT")
        a.data.foreach_set("value", vals)
    a = me.attributes.new("scl", "FLOAT_VECTOR", "POINT")
    a.data.foreach_set("vector", scl.ravel())
    ob = bpy.data.objects.new("trees:real", me)
    coll.objects.link(ob)
    ob.parent = parent
    ob["layer"] = "trees"
    ng = bpy.data.node_groups.new("trees_instance", "GeometryNodeTree")
    ng.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    N, L = ng.nodes, ng.links
    gi, go = N.new("NodeGroupInput"), N.new("NodeGroupOutput")
    ci = N.new("GeometryNodeCollectionInfo")
    ci.inputs["Collection"].default_value = lib
    ci.inputs["Separate Children"].default_value = True
    ci.inputs["Reset Children"].default_value = True
    inst = N.new("GeometryNodeInstanceOnPoints")
    inst.inputs["Pick Instance"].default_value = True

    def named(name, typ):
        n = N.new("GeometryNodeInputNamedAttribute")
        n.data_type = typ
        n.inputs["Name"].default_value = name
        return n.outputs["Attribute"]

    rot = N.new("ShaderNodeCombineXYZ")
    L.new(named("rot", "FLOAT"), rot.inputs[2])
    e2r = N.new("FunctionNodeEulerToRotation")
    L.new(rot.outputs[0], e2r.inputs[0])
    L.new(gi.outputs[0], inst.inputs["Points"])
    L.new(ci.outputs[0], inst.inputs["Instance"])
    L.new(named("variant", "INT"), inst.inputs["Instance Index"])
    L.new(e2r.outputs[0], inst.inputs["Rotation"])
    L.new(named("scl", "FLOAT_VECTOR"), inst.inputs["Scale"])
    L.new(inst.outputs[0], go.inputs[0])
    mod = ob.modifiers.new("trees", "NODES")
    mod.node_group = ng
    print(f"  trees: {len(idx)} instances of {n_variants} variants ({sum(len(o.data.polygons) for o in lib.objects):,} faces in all)")
    return ob


# ---------------------------------------------------------------- split and link
def split_roofs(ob):
    """The building mesh's roof faces (material slot 1) as their own object, so lights can be linked to them."""
    import bmesh

    ob2 = ob.copy()
    ob2.data = ob.data.copy()
    ob2.name = ob.name + ":roofs"
    for c in ob.users_collection:
        c.objects.link(ob2)
    ob2.parent = ob.parent
    for me, keep in ((ob.data, 0), (ob2.data, 1)):
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index != keep], context="FACES")
        bm.to_mesh(me)
        bm.free()
    return ob2


def link_photo_sun(sc, sun_ob, photo_obs: list, blockers: list):
    """The photo already holds the real shadows of the buildings (it was lit by this same sun). So the sun that
    lights the photo surfaces (ground, roofs) is cast only by the leafy trees, which the April photo shows bare;
    the sun that lights everything else (facades, trees, cuts) leaves the photo surfaces alone."""
    photo = bpy.data.collections.new("photo surfaces")
    for o in photo_obs:
        photo.objects.link(o)
    sun_ob.light_linking.receiver_collection = photo
    for item in photo.collection_objects:
        item.light_linking.link_state = "EXCLUDE"
    sun2 = sun_ob.copy()
    sun2.name = "sun (photo)"
    sun2.data = sun_ob.data.copy()
    sc.collection.objects.link(sun2)
    photo2 = bpy.data.collections.new("photo surfaces (lit)")
    for o in photo_obs:
        photo2.objects.link(o)
    sun2.light_linking.receiver_collection = photo2
    casters = bpy.data.collections.new("photo shadow casters")
    for o in blockers:
        casters.objects.link(o)
    sun2.light_linking.blocker_collection = casters
    return sun2


# ---------------------------------------------------------------- light
def sky_and_sun(sc, az: float, el: float, sun_over_sky: float, strength: float = 4.0, angle: float = 0.8, haze_sat: float = 0.5,
                haze_amount: float = 0.85, haze_gain: float = 1.6):
    """A physical sky without its sun disc, scaled so its light on the ground is 1/sun_over_sky of the sun's,
    and a sun lamp from azimuth az (deg, clockwise from north), elevation el."""
    w = bpy.data.worlds.new("sky")
    w.use_nodes = True
    N, L = w.node_tree.nodes, w.node_tree.links
    bg = N["Background"]
    sky = N.new("ShaderNodeTexSky")
    sky.sky_type = "MULTIPLE_SCATTERING" if "MULTIPLE_SCATTERING" in [e.identifier for e in sky.bl_rna.properties["sky_type"].enum_items] else "NISHITA"
    sky.sun_disc = False
    sky.sun_elevation = math.radians(el)
    sky.sun_rotation = math.radians(az)  # 0 = north, 90 = east (probed)
    sky.altitude = 120.0
    sky.air_density = 1.0
    sky.aerosol_density = 1.4
    hz = N.new("ShaderNodeHueSaturation")  # a city sky: hazier and whiter than the clean-air model
    hz.inputs["Saturation"].default_value = haze_sat
    L.new(sky.outputs[0], hz.inputs["Color"])
    # and a bright band of haze along the horizon (and below it): the glow city air has, which lights walls
    # from the side and is what curtain walls mostly reflect. Set from the clean sky's own brightness.
    g = G(w.node_tree)
    tc = g.new("ShaderNodeTexCoord")
    _, _, dz = g.xyz(tc.outputs["Generated"])
    band = g.math("POWER", g.clamp(g.sub(1.0, g.div(g.mx(dz, 0.0), 0.45))), 2.2)
    amount = g.new("ShaderNodeMath", operation="MULTIPLY")
    g.put(amount.inputs[0], band)
    amount.inputs[1].default_value = 0.0
    haze_rgb = g.new("ShaderNodeRGB")
    haze_rgb.outputs[0].default_value = (*lin("#e9e6df"), 1.0)
    L.new(g.mixc(amount.outputs[0], hz.outputs[0], haze_rgb.outputs[0]), bg.inputs["Color"])
    sc.world = w
    clean = calibrate_world(sc)  # the clean sky: E / pi on a white floor at strength 1
    haze_rgb.outputs[0].default_value = (*[c * clean * haze_gain for c in lin("#e9e6df")], 1.0)
    amount.inputs[1].default_value = haze_amount
    e_sky_unit = calibrate_world(sc)  # horizontal irradiance / pi from the sky at strength 1
    e_sun = strength * math.sin(math.radians(el))
    target = e_sun / max(sun_over_sky - 1.0, 0.2)  # sky irradiance on the ground
    bg.inputs["Strength"].default_value = (target / math.pi) / max(e_sky_unit, 1e-6)
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy = strength
    sun.angle = math.radians(angle)
    sun.color = (1.0, 0.97, 0.92)
    so = bpy.data.objects.new("sun", sun)
    d = Vector((math.sin(math.radians(az)) * math.cos(math.radians(el)), math.cos(math.radians(az)) * math.cos(math.radians(el)),
                math.sin(math.radians(el))))
    so.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    sc.collection.objects.link(so)
    sc["sun_object"] = so.name
    print(f"  sun azimuth {az:.1f}, elevation {el:.1f}; sky strength {bg.inputs['Strength'].default_value:.3f} "
          f"(sun/sky on the ground {sun_over_sky:.2f})")
    return (e_sun + target) / math.pi  # radiance of a white horizontal surface in full light


def calibrate_world(sc) -> float:
    """Render a white floor under the world alone (16 x 16 px) and return its radiance: E / pi."""
    keep = (sc.camera, sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage, sc.render.film_transparent,
            sc.cycles.samples, sc.render.filepath, sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure)
    me = bpy.data.meshes.new("calib_floor")
    me.from_pydata([(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)], [], [(0, 1, 2, 3)])
    fl = bpy.data.objects.new("calib_floor", me)
    fl.location = (0, 0, 50000)
    mat = bpy.data.materials.new("calib_white")
    mat.use_nodes = True
    mat.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (1, 1, 1, 1)
    mat.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1.0
    mat.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.0
    me.materials.append(mat)
    sc.collection.objects.link(fl)
    hidden = [o for o in sc.objects if o is not fl and not o.hide_render]
    for o in hidden:
        o.hide_render = True
    cd = bpy.data.cameras.new("calib_cam")
    cd.type = "ORTHO"
    cd.ortho_scale = 0.5
    cam = bpy.data.objects.new("calib_cam", cd)
    cam.location = (0, 0, 50010)
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.resolution_x = sc.render.resolution_y = 16
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = False
    sc.cycles.samples = 64
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    sc.view_settings.exposure = 0.0
    import tempfile

    p = Path(tempfile.gettempdir()) / "pixel_axon_calib.exr"
    sc.render.image_settings.file_format = "OPEN_EXR"
    sc.render.filepath = str(p)
    bpy.ops.render.render(write_still=True)
    img = bpy.data.images.load(str(p))
    px = np.empty(img.size[0] * img.size[1] * 4, np.float32)
    img.pixels.foreach_get(px)
    val = float(np.mean(px.reshape(-1, 4)[:, :3] @ np.array([0.2126, 0.7152, 0.0722])))
    bpy.data.images.remove(img)
    p.unlink(missing_ok=True)
    for o in hidden:
        o.hide_render = False
    bpy.data.objects.remove(fl)
    bpy.data.objects.remove(cam)
    (sc.camera, sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage, sc.render.film_transparent,
     sc.cycles.samples, sc.render.filepath, sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure) = keep
    sc.render.image_settings.file_format = "PNG"
    return val
