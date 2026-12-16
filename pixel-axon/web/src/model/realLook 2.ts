// The real look in the live viewer (plan.md, Spec A): the model as the Blender real-look renders show it, but
// every building still clickable.
//  - Roofs and ground: the City's 2025 aerial photo as flown (model.json "real"), projected straight down. It
//    holds its own shadows from the April sun, so it is drawn unlit, like the Blender renders' photo surfaces.
//  - Walls: the Blender facade shader (blender/real_look.py facade_material) ported to GLSL. Its parameters per
//    building come from facades.json (model3d/facade.py, the one source both looks read), and its coordinates
//    per wall (u along the wall, centred on its bays; v above the building's ground) are worked out here, at
//    load, the way building_attributes() does in Blender. Every facade is inferred, not surveyed.
//  - Walls are lit by a sun from the photo's own direction, so their light and the photo's shadows agree.
import * as THREE from "three";
import { assetUrl, type ModelRef } from "./info";
import type { LoadedModel } from "./load";
import { type FeatureUniforms, patchFeature } from "./materials";

export type RealInfo = {
  photo: string;
  px?: number;
  bounds_local: [number, number, number, number]; // west, south, east, north: metres from the box centre
  as_flown?: boolean;
  flown?: string;
  sun: { azimuth_deg: number; elevation_deg: number };
  source?: string;
  licence?: string;
  facades?: string | null;
};

type Facade = {
  style: string;
  id: number;
  wall: string;
  frame: string;
  glass: string;
  fh: number;
  gfh: number;
  bay: number;
  ww: number;
  wh: number;
  sill: number;
  shop: number;
  seed: number;
  cornice: number;
};

export type RealLook = {
  info: RealInfo;
  photo: THREE.Texture;
  uniforms: RealUniforms;
  /** per building mesh: the geometry with facade coordinates, and the real-look material for it */
  buildings: { mesh: THREE.Mesh; geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }[];
  /** per ground mesh (terrain, roadway, sidewalk): the photo material */
  ground: { mesh: THREE.Mesh; material: THREE.Material }[];
  /** world direction toward the sun the photo was lit by (+X east, +Y up, -Z north) */
  sunDir: THREE.Vector3;
  styles: Record<string, number>;
};

export type RealUniforms = {
  uPhoto: { value: THREE.Texture };
  uPhotoBounds: { value: THREE.Vector4 };
  uFacade: { value: THREE.DataTexture };
  uTint: { value: number }; // Colour by over the real look: 0 = none
  uSky: { value: number }; // brightness of the reflected sky
};

const FACADE_TEXELS = 6; // per building: [fh gfh ww wh] [sill shop seed bay] [style fseed cornice -] wall frame glass

/** The sun's direction from azimuth (deg clockwise from north) and elevation, in the model frame. */
export function sunDirection(az: number, el: number): THREE.Vector3 {
  const a = THREE.MathUtils.degToRad(az);
  const e = THREE.MathUtils.degToRad(el);
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}

const cache = new WeakMap<LoadedModel, Promise<RealLook | null>>();

/** Everything the real look needs, made once per model the first time it is asked for. Null when the model has
 *  no real look (no photo in model.json). */
export function prepareReal(model: LoadedModel): Promise<RealLook | null> {
  let p = cache.get(model);
  if (!p) {
    p = build(model);
    p.catch(() => cache.delete(model));
    cache.set(model, p);
  }
  return p;
}

export const hasReal = (ref: ModelRef) => !!(ref.info as { real?: RealInfo | null }).real?.photo;

async function build(model: LoadedModel): Promise<RealLook | null> {
  const ref = model.ref;
  const info = (ref.info as { real?: RealInfo | null }).real;
  if (!info?.photo) return null;
  const [photo, facades] = await Promise.all([
    new THREE.TextureLoader().loadAsync(assetUrl(ref, info.photo)),
    info.facades
      ? fetch(assetUrl(ref, info.facades))
          .then((r) => (r.ok ? r.json() : null))
          .then((j: { buildings?: Facade[] } | null) => j?.buildings ?? [])
          .catch(() => [] as Facade[])
      : Promise.resolve([] as Facade[]),
  ]);
  photo.colorSpace = THREE.SRGBColorSpace;
  photo.anisotropy = 8;
  photo.wrapS = photo.wrapT = THREE.ClampToEdgeWrapping;

  const n = Math.max(1, model.buildings.length);
  const ground = new Float32Array(n);
  const bay = new Float32Array(n).fill(1.75);
  model.buildings.forEach((b, i) => (ground[i] = (b as { ground_m?: number | null }).ground_m ?? 0));
  facades.forEach((f, i) => i < n && (bay[i] = f.bay || 1.75));
  const b = info.bounds_local;
  const uniforms: RealUniforms = {
    uPhoto: { value: photo },
    uPhotoBounds: { value: new THREE.Vector4(b[0], b[1], b[2], b[3]) },
    uFacade: { value: facadeTexture(facades, n) },
    uTint: { value: 0 },
    uSky: { value: 1 },
  };

  const buildings = model.features.map((mesh) => {
    const geometry = facadeGeometry(mesh.geometry, ground, bay);
    const material = realBuildingMaterial(model.feature, uniforms, (mesh.material as THREE.Material).clippingPlanes ?? []);
    return { mesh, geometry, material };
  });
  const groundLayer = model.layers.find((l) => l.info.id === "ground");
  const groundMeshes = (groundLayer?.meshes ?? []).filter((m) => m.isMesh && !/ground-side/i.test(m.name) && !/ground-side/i.test((m.material as THREE.Material).name ?? "")); // the slab's cut faces keep their soil
  const groundMats = groundMeshes.map((mesh) => ({ mesh, material: photoMaterial(uniforms) }));
  const styles: Record<string, number> = {};
  for (const f of facades) styles[f.style] = (styles[f.style] ?? 0) + 1;
  return { info, photo, uniforms, buildings, ground: groundMats, sunDir: sunDirection(info.sun.azimuth_deg, info.sun.elevation_deg), styles };
}

/** Facade parameters, one row of FACADE_TEXELS float texels per building (colours linear). */
function facadeTexture(facades: Facade[], n: number): THREE.DataTexture {
  const d = new Float32Array(FACADE_TEXELS * 4 * n);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const f = facades[i];
    const o = i * FACADE_TEXELS * 4;
    if (!f) {
      // no facade: plain light stone, no windows (bay 0 never fits a wall)
      d.set([3.5, 4, 0, 0, 0.3, 0, 0, 1000, 3, 0, 0, 0], o);
      c.set("#c7c2b8");
      d.set([c.r, c.g, c.b, 1, c.r, c.g, c.b, 1, c.r, c.g, c.b, 1], o + 12);
      continue;
    }
    d.set([f.fh, f.gfh, f.ww, f.wh, f.sill, f.shop, f.seed, f.bay, f.id, (i * 0.6180339) % 1, f.cornice, 0], o);
    for (const [k, hex] of [
      [3, f.wall],
      [4, f.frame],
      [5, f.glass],
    ] as const) {
      c.set(hex); // sRGB hex -> linear working colour
      d.set([c.r, c.g, c.b, 1], o + k * 4);
    }
  }
  const tex = new THREE.DataTexture(d, FACADE_TEXELS, n, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/**
 * The buildings' geometry with facade coordinates, as building_attributes() makes them in Blender:
 *  - each triangle belongs to one building (two corners out of three: walls shared with a neighbour were welded);
 *  - walls (|normal.y| < 0.4) in one plane of one building (direction to 3 deg, offset to 0.4 m) share a layout:
 *    u runs along the wall in metres, centred so the bays that fit sit in the middle; v is metres above the
 *    building's ground;
 *  - vertices are split where two walls, a wall and a roof, or two buildings meet, so each face keeps its own.
 * Attributes: position, featureId, facadeA (u, v, span of whole bays, top of the wall), facadeB (bottom of the
 * wall, kind: 0 roof, 1 wall, 2 underside).
 */
export function facadeGeometry(src: THREE.BufferGeometry, ground: Float32Array, bay: Float32Array): THREE.BufferGeometry {
  const P = src.attributes.position.array as Float32Array;
  const F = src.attributes.featureId.array as Float32Array;
  const idx = src.index ? (src.index.array as ArrayLike<number>) : null;
  const nTri = (idx ? idx.length : P.length / 3) / 3;
  const nFeat = ground.length;
  const corner = (t: number, k: number) => (idx ? idx[t * 3 + k] : t * 3 + k);

  // pass 1: each triangle's building and wall group (or roof / underside)
  const triFid = new Int32Array(nTri);
  const triGroup = new Int32Array(nTri); // >= 0 wall group, -1 roof, -2 underside
  const groupOf = new Map<number, number>();
  const gTan: number[] = []; // tangent (x, z) per group
  for (let t = 0; t < nTri; t++) {
    const a = corner(t, 0);
    const b = corner(t, 1);
    const c = corner(t, 2);
    const fa = Math.round(F[a]);
    const fb = Math.round(F[b]);
    const fc = Math.round(F[c]);
    const fid = Math.min(nFeat - 1, Math.max(0, fb === fc && fa !== fb ? fb : fa));
    triFid[t] = fid;
    const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
    const e1x = P[b * 3] - ax, e1y = P[b * 3 + 1] - ay, e1z = P[b * 3 + 2] - az;
    const e2x = P[c * 3] - ax, e2y = P[c * 3 + 1] - ay, e2z = P[c * 3 + 2] - az;
    const nx = e1y * e2z - e1z * e2y;
    const ny = e1z * e2x - e1x * e2z;
    const nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1;
    const up = ny / len;
    if (up >= 0.4) {
      triGroup[t] = -1;
      continue;
    }
    if (up <= -0.4) {
      triGroup[t] = -2;
      continue;
    }
    const h = Math.hypot(nx, nz) || 1;
    const hx = nx / h;
    const hz = nz / h;
    const ang = Math.round((Math.atan2(hz, hx) * 180) / Math.PI / 3);
    const off = Math.round((ax * hx + az * hz) / 0.4);
    const key = (fid * 128 + (ang + 64)) * 2 ** 21 + (off + 2 ** 20);
    let g = groupOf.get(key);
    if (g === undefined) {
      g = gTan.length / 2;
      groupOf.set(key, g);
      gTan.push(-hz, hx);
    }
    triGroup[t] = g;
  }
  const G = gTan.length / 2;

  // pass 2: each wall group's extent in u and v
  const umin = new Float32Array(G).fill(Infinity);
  const umax = new Float32Array(G).fill(-Infinity);
  const vmin = new Float32Array(G).fill(Infinity);
  const vmax = new Float32Array(G).fill(-Infinity);
  for (let t = 0; t < nTri; t++) {
    const g = triGroup[t];
    if (g < 0) continue;
    const gy = ground[triFid[t]];
    for (let k = 0; k < 3; k++) {
      const v0 = corner(t, k);
      const u = P[v0 * 3] * gTan[g * 2] + P[v0 * 3 + 2] * gTan[g * 2 + 1];
      const v = P[v0 * 3 + 1] - gy;
      if (u < umin[g]) umin[g] = u;
      if (u > umax[g]) umax[g] = u;
      if (v < vmin[g]) vmin[g] = v;
      if (v > vmax[g]) vmax[g] = v;
    }
  }
  const span = new Float32Array(G);
  const margin = new Float32Array(G);
  const gFid = new Int32Array(G);
  for (let t = 0; t < nTri; t++) if (triGroup[t] >= 0) gFid[triGroup[t]] = triFid[t];
  for (let g = 0; g < G; g++) {
    const bw = bay[gFid[g]];
    const s = umax[g] - umin[g];
    const cells = Math.floor(s / bw);
    span[g] = cells * bw;
    margin[g] = (s - cells * bw) / 2;
  }

  // pass 3: split vertices per (vertex, wall group | building's roofs | building's undersides)
  const S = G + 2 * nFeat;
  const slotOf = (t: number) => (triGroup[t] >= 0 ? triGroup[t] : G + 2 * triFid[t] + (triGroup[t] === -1 ? 0 : 1));
  const remap = new Map<number, number>();
  const index = new Uint32Array(nTri * 3);
  let nv = 0;
  for (let t = 0; t < nTri; t++) {
    const s = slotOf(t);
    for (let k = 0; k < 3; k++) {
      const key = corner(t, k) * S + s;
      let i = remap.get(key);
      if (i === undefined) {
        i = nv++;
        remap.set(key, i);
      }
      index[t * 3 + k] = i;
    }
  }
  const pos = new Float32Array(nv * 3);
  const fidOut = new Float32Array(nv);
  const fa = new Float32Array(nv * 4);
  const fb = new Float32Array(nv * 2);
  for (let t = 0; t < nTri; t++) {
    const g = triGroup[t];
    const fid = triFid[t];
    const gy = ground[fid];
    for (let k = 0; k < 3; k++) {
      const i = index[t * 3 + k];
      const v0 = corner(t, k);
      const x = P[v0 * 3], y = P[v0 * 3 + 1], z = P[v0 * 3 + 2];
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      fidOut[i] = fid;
      if (g >= 0) {
        fa[i * 4] = x * gTan[g * 2] + z * gTan[g * 2 + 1] - umin[g] - margin[g];
        fa[i * 4 + 1] = y - gy;
        fa[i * 4 + 2] = span[g];
        fa[i * 4 + 3] = vmax[g];
        fb[i * 2] = vmin[g];
        fb[i * 2 + 1] = 1;
      } else {
        fa[i * 4 + 1] = y - gy;
        fb[i * 2 + 1] = g === -1 ? 0 : 2;
      }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("featureId", new THREE.BufferAttribute(fidOut, 1));
  out.setAttribute("facadeA", new THREE.BufferAttribute(fa, 4));
  out.setAttribute("facadeB", new THREE.BufferAttribute(fb, 2));
  out.setIndex(new THREE.BufferAttribute(index, 1));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

// ---------------------------------------------------------------- shaders
const COMMON = /* glsl */ `
uniform sampler2D uPhoto;
uniform vec4 uPhotoBounds;
uniform float uSky;
vec3 photoAt(vec2 xz) {
  vec2 uv = vec2((xz.x - uPhotoBounds.x) / (uPhotoBounds.z - uPhotoBounds.x), (-xz.y - uPhotoBounds.y) / (uPhotoBounds.w - uPhotoBounds.y));
  return texture2D(uPhoto, clamp(uv, 0.0, 1.0)).rgb;
}
float rl_hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float rl_noise(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(rl_hash(i), rl_hash(i + vec3(1,0,0)), f.x), mix(rl_hash(i + vec3(0,1,0)), rl_hash(i + vec3(1,1,0)), f.x), f.y);
  float b = mix(mix(rl_hash(i + vec3(0,0,1)), rl_hash(i + vec3(1,0,1)), f.x), mix(rl_hash(i + vec3(0,1,1)), rl_hash(i + vec3(1,1,1)), f.x), f.y);
  return mix(a, b, f.z);
}
float rl_fbm(vec3 p) { return 0.6 * rl_noise(p) + 0.3 * rl_noise(p * 2.03) + 0.1 * rl_noise(p * 4.1); }
// the Hue/Saturation/Value node with the hue left alone: saturation and value multiplied
vec3 rl_hsv(vec3 c, float s, float v) { float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return max(mix(vec3(l), c, s) * v, 0.0); }
float rl_bw(float x, float lo, float hi) { return x > lo && x < hi ? 1.0 : 0.0; } // Blender's between()
// a city sky for the glass to reflect: haze at the horizon, blue above; below it the bright haze band the Blender
// sky has (city air lit by the sun), fading to the street and other buildings. From above, glass mostly sees that.
vec3 rl_sky(vec3 d) {
  vec3 hor = vec3(0.80, 0.80, 0.78);
  vec3 zen = vec3(0.26, 0.42, 0.68);
  vec3 low = vec3(0.20, 0.20, 0.20);
  return uSky * (d.y >= 0.0 ? mix(hor, zen, pow(d.y, 0.55)) : mix(hor * 0.85, low, smoothstep(0.0, 0.7, -d.y)));
}
`;

/** The buildings in the real look: the feature material's rise, squash, Cut, hover and pin, with the facade on
 *  walls and the photo on roofs. */
export function realBuildingMaterial(u: FeatureUniforms, r: RealUniforms, clip: THREE.Plane[]) {
  const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.8, metalness: 0, flatShading: true });
  mat.clippingPlanes = clip;
  mat.clipShadows = true;
  mat.onBeforeCompile = (sh) => {
    patchFeature(sh, u, "real");
    Object.assign(sh.uniforms, r);
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
attribute vec4 facadeA;
attribute vec2 facadeB;
varying vec4 vFA;
varying vec2 vFB;
varying vec2 vXZ;
flat varying int vFidR;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vFA = facadeA; vFB = facadeB; vXZ = transformed.xz; vFidR = int(featureId + 0.5);`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
${COMMON}
uniform sampler2D uFacade;
uniform float uTint;
uniform vec3 uHi;
varying vec3 vFeat;
varying float vHi;
varying vec4 vFA;
varying vec2 vFB;
varying vec2 vXZ;
flat varying int vFidR;
float rlRough = 0.8;
float rlCoat = 0.0;
vec3 rlRefl = vec3(0.0);
float rlRoof = 0.0;
vec3 rlPhoto = vec3(0.0);`,
      )
      .replace("#include <color_fragment>", `#include <color_fragment>\n${FACADE}`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = rlRough;")
      .replace(
        "#include <opaque_fragment>",
        `{
  // coated glass: the sky reflected over the interior, more at grazing angles
  vec3 vdir = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition);
  vec3 rw = inverseTransformDirection(reflect(-vdir, normal), viewMatrix);
  float fres = pow(1.0 - clamp(dot(normal, vdir), 0.0, 1.0), 5.0);
  float coat = clamp(rlCoat + fres * 0.35 * step(0.001, rlCoat), 0.0, 1.0);
  outgoingLight = mix(outgoingLight, rlRefl * rl_sky(rw), coat);
  // roofs: the photo as flown (its own light and shadows), unlit
  outgoingLight = mix(outgoingLight, rlPhoto, rlRoof);
}
#include <opaque_fragment>`,
      );
  };
  mat.customProgramCacheKey = () => "axon-real-building";
  return mat;
}

// The facade (blender/real_look.py facade_material), per fragment. Sets diffuseColor, rlRough, rlCoat, rlRefl,
// and for roofs rlRoof and rlPhoto.
const FACADE = /* glsl */ `
{
  vec4 p0 = texelFetch(uFacade, ivec2(0, vFidR), 0); // fh gfh ww wh
  vec4 p1 = texelFetch(uFacade, ivec2(1, vFidR), 0); // sill shop seed bay
  vec4 p2 = texelFetch(uFacade, ivec2(2, vFidR), 0); // style fseed cornice
  vec3 cWall = texelFetch(uFacade, ivec2(3, vFidR), 0).rgb;
  vec3 cFrame = texelFetch(uFacade, ivec2(4, vFidR), 0).rgb;
  vec3 cGlass = texelFetch(uFacade, ivec2(5, vFidR), 0).rgb;
  float fh = p0.x, gfh = p0.y, ww = p0.z, wh = p0.w;
  float sill = p1.x, shopOn = p1.y, seed = p1.z, bay = max(p1.w, 0.1);
  float st = p2.x, fseed = p2.y, cornice = p2.z;
  float u = vFA.x, v = vFA.y, uspan = vFA.z, vtop = vFA.w, vbot = vFB.x;
  float kind = vFB.y;
  float tint = vHi > 1.5 ? 0.62 : (vHi > 0.5 ? 0.3 : 0.0);
  if (kind < 0.5) {
    // a roof: the photo
    rlRoof = 1.0;
    rlPhoto = mix(mix(photoAt(vXZ), vFeat, 0.7 * uTint), uHi, tint);
    diffuseColor.rgb = vec3(0.0);
  } else {
    float curtain = abs(st - 5.0) < 0.5 ? 1.0 : 0.0;
    float garage = abs(st - 6.0) < 0.5 ? 1.0 : 0.0;
    float brick = abs(st - 0.0) < 0.5 ? 1.0 : 0.0;
    // bays and floors
    float cu = u / bay; float ci = floor(cu); float fu = cu - ci;
    float in_u = (u > 0.0 && u < uspan) ? 1.0 : 0.0;
    float vc = v - gfh; float cv = vc / fh; float fi = floor(cv); float fv = cv - fi;
    float fbot = fi * fh + gfh;
    float wtop = (sill + wh) * fh + fbot;
    float wbot = sill * fh + fbot;
    float in_v = (vc > 0.0 && wtop < vtop - 0.45 && wbot > vbot + 0.15 && vtop - vbot > 2.4) ? 1.0 : 0.0;
    float hw = ww * 0.5;
    float window = in_u * in_v * rl_bw(fu, 0.5 - hw, 0.5 + hw) * rl_bw(fv, sill, sill + wh);
    float fw_u = 0.07 / bay; float fw_v = 0.07 / fh;
    float mid = abs(fu - 0.5) < fw_u * 0.45 && ww > 0.55 ? 1.0 : 0.0;
    float glass = window * rl_bw(fu, 0.5 - hw + fw_u, 0.5 + hw - fw_u) * rl_bw(fv, sill + fw_v, sill + wh - fw_v) * (1.0 - mid);
    // storefront
    float shop = shopOn * rl_bw(v, 0.35, gfh - 0.7) * in_u * rl_bw(fu, 0.06, 0.94);
    float shopGlass = shop * rl_bw(fu, 0.1, 0.9);
    // curtain wall
    float cwMull = (fu < 0.05 / bay || fu > 1.0 - 0.05 / bay) ? 1.0 : 0.0;
    float cwSpan = fv < 0.16 ? 1.0 : 0.0;
    float cwGlass = (v > 0.6 && v < vtop - 0.3) ? 1.0 - max(cwMull, cwSpan) : 0.0;
    float cwFrame = v > 0.6 ? 1.0 - cwGlass : 0.0;
    float garOpen = window * garage;
    float isGlass = max(max(glass, shopGlass) * (1.0 - curtain), cwGlass * curtain) * (1.0 - garage);
    float isFrame = max((window - glass) * (1.0 - curtain), (shop - shopGlass) * (1.0 - curtain));
    isFrame = clamp(max(isFrame * (1.0 - garage), cwFrame * curtain), 0.0, 1.0);
    // per window: interiors, blinds
    float rnd = rl_hash(vec3(ci, fi, seed));
    float rnd2 = rl_hash(vec3(fi, ci, seed + 0.5));
    float blind = rnd > 0.82 ? 1.0 : 0.0;
    vec3 interior = mix(vec3(0.0070, 0.0080, 0.0091), vec3(0.0409, 0.0356, 0.0296), rnd2);
    interior = mix(interior, vec3(0.6038, 0.5647, 0.4564), blind);
    float blindV = fv > sill + wh * (1.0 - rnd2 * 0.8) ? 1.0 : 0.0;
    interior = mix(interior, mix(vec3(0.0070, 0.0080, 0.0091), vec3(0.0232, 0.0194, 0.0159), rnd2), blind * (1.0 - blindV));
    // a little light deep in the room, so the windows are not black holes from afar
    interior += vec3(0.012, 0.011, 0.010) * (1.0 - blind);
    vec3 glassCol = mix(interior, rl_hsv(cGlass, 0.8, 0.45), curtain);
    // wall: brick or stone, weathering, coping, cornice
    float fw = max(fwidth(u), fwidth(v)); // metres per pixel: fade fine detail before it shimmers
    vec3 wallCol = cWall;
    {
      float row = floor(v / 0.075);
      float bx = (u + mod(row, 2.0) * 0.1075) / 0.215;
      float mort = (fract(bx) * 0.215 < 0.012 || fract(v / 0.075) * 0.075 < 0.012) ? 1.0 : 0.0;
      vec3 b2 = rl_hsv(cWall, 1.05, 0.82);
      vec3 bc = mix(mix(cWall, b2, rl_hash(vec3(floor(bx), row, fseed))), vec3(0.479, 0.429, 0.356), mort);
      vec3 avg = mix(mix(cWall, b2, 0.5), vec3(0.479, 0.429, 0.356), 0.16);
      wallCol = mix(cWall, mix(bc, avg, smoothstep(0.008, 0.03, fw)), brick);
    }
    float stone = rl_fbm(vec3(u * 0.9 * 2.5, v * 0.9 * 2.5, fseed * 7.0));
    wallCol = mix(wallCol, rl_hsv(cWall, 0.9, 0.82 + stone * 0.3), (1.0 - brick) * 0.25);
    float joints = fract(v / 0.62) < 0.035 ? 1.0 : 0.0;
    wallCol = mix(wallCol, rl_hsv(cWall, 1.0, 0.7), joints * (1.0 - brick) * 0.35 * (1.0 - smoothstep(0.01, 0.04, fw)));
    float streak = rl_fbm(vec3(u * 1.3 * 3.0, v * 0.05 * 3.0, fseed * 5.0));
    float grime = clamp(streak * 1.6 - 0.55, 0.0, 1.0) * 0.45;
    float low = clamp(1.0 - v / 3.0, 0.0, 1.0);
    wallCol = mix(wallCol, rl_hsv(wallCol, 0.85, 0.62), clamp(grime + low * 0.25, 0.0, 1.0));
    float coping = v > vtop - 0.3 ? 1.0 : 0.0;
    wallCol = mix(wallCol, rl_hsv(cWall, 0.6, 1.25), coping * (1.0 - curtain));
    float tall = vtop - vbot > 3.0 ? 1.0 : 0.0;
    float corn = cornice * tall * rl_bw(v, vtop - 1.1, vtop - 0.3);
    float cornSh = cornice * tall * rl_bw(v, vtop - 1.45, vtop - 1.1);
    wallCol = mix(wallCol, rl_hsv(cWall, 0.45, 1.55), corn);
    wallCol = mix(wallCol, rl_hsv(cWall, 1.0, 0.35), cornSh * 0.8);
    float belt = cornice * (vc > 0.0 ? 1.0 : 0.0) * (fv < 0.18 / fh ? 1.0 : 0.0);
    wallCol = mix(wallCol, rl_hsv(cWall, 0.5, 1.3), belt * 0.5);
    vec3 garCol = rnd > 0.6 ? vec3(0.0844, 0.0844, 0.0844) : vec3(0.0908, 0.0844, 0.0723);
    wallCol = mix(wallCol, garCol, garOpen);
    vec3 spanCol = rl_hsv(cGlass, 0.7, 0.55);
    // window reveals: the head of each opening in shadow
    float reveal = window * (1.0 - curtain) * (fv > sill + wh - 0.16 / fh ? 1.0 : 0.0);
    vec3 base = mix(wallCol, cFrame, isFrame);
    base = mix(base, spanCol, curtain * cwSpan * (1.0 - cwMull));
    base = mix(base, glassCol, isGlass);
    base *= 1.0 - 0.45 * reveal;
    float rough = mix(0.78 + brick * 0.1, 0.45, isFrame);
    rough = mix(rough, 0.04, isGlass);
    float panel = rl_hash(vec3(ci, fi, seed + 7.0));
    float coat = mix(0.16 + rnd * 0.22, 0.5 + panel * 0.25, curtain) * isGlass;
    vec3 refl = mix(vec3(0.3967, 0.4564, 0.5089), rl_hsv(cGlass, 0.8, 2.4), curtain);
    // far away, the grid of windows becomes its average, so it never shimmers
    float far = smoothstep(bay * 0.16, bay * 0.45, fw);
    float glassShare = mix(clamp(ww * wh, 0.0, 1.0) * in_v * in_u, 0.8, curtain) * (1.0 - garage);
    vec3 avgCol = mix(mix(wallCol, glassCol, glassShare), cFrame, 0.08);
    base = mix(base, avgCol, far);
    rough = mix(rough, mix(0.8, 0.2, glassShare), far);
    coat = mix(coat, glassShare * mix(0.22, 0.6, curtain), far);
    if (kind > 1.5) { base = wallCol * 0.8; coat = 0.0; rough = 0.85; }
    base = mix(base, vFeat, 0.7 * uTint);
    diffuseColor.rgb = mix(base, uHi, tint);
    rlRough = rough;
    rlCoat = coat * (1.0 - tint);
    rlRefl = refl;
  }
}
`;

/** The ground in the real look: the photo straight down, unlit (its shadows are the real ones); kerbs and
 *  anything else that is not facing up in plain concrete. */
export function photoMaterial(r: RealUniforms): THREE.Material {
  const mat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, r);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = transformed;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${COMMON}\nvarying vec3 vP;`).replace(
      "#include <map_fragment>",
      `{
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
  vec3 side = vec3(0.42, 0.41, 0.39) * (0.8 + 0.2 * rl_noise(vP * 3.0));
  diffuseColor.rgb *= abs(n.y) > 0.5 ? photoAt(vP.xz) : side;
}`,
    );
  };
  mat.customProgramCacheKey = () => "axon-real-photo";
  return mat;
}
