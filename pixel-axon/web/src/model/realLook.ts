// The real look in the live viewer (plan.md, Spec A): the model as the Blender real-look renders show it, but
// every building still clickable.
//  - Roofs and ground: the City's 2025 aerial photo (model.json "real"), projected straight down. As flown (the
//    default) it holds its own shadows from the April sun, so it is drawn unlit, like the Blender renders' photo
//    surfaces. With a live sun (the sun tool), the photo's shadows are lifted (model3d/ortho.py) and it is lit by
//    that sun, with live shadows, and the sky. Close up, the full-resolution tiles stream in (real/assets.ts).
//  - Walls: the Blender facade shader (blender/real_look.py facade_material) ported to GLSL (real/glsl.ts), its
//    window grid box-filtered so it stays sharp further out without shimmering; close up, windows are set back in
//    the wall with rooms behind them (interior mapping) and the masonry takes CC0 textures with relief. Parameters per
//    building come from facades.json (model3d/facade.py, the one source both looks read); coordinates per wall (u
//    along the wall, centred on its bays; v above the building's ground) are worked out here, at load, the way
//    building_attributes() does in Blender. Every facade is inferred, not surveyed.
//  - Light: a sun from the photo's own direction (so the walls' light and the photo's shadows agree), or the sun tool's
//    live sun, and a physical sky for that sun (real/sky.ts): image-based light on walls and trees, and what the glass
//    reflects. Exposed as the Blender renders are: a white roof in full sun sits at 0.92 before the tone map.
//  - Trees: branching trees with leaf cards (real/trees.ts), one per tree of the layer, sized from it and the measured
//    canopy; as flown, their shade falls on the photo (real/treeShade.ts), which was flown with the trees bare.
import * as THREE from "three";
import { assetUrl, type ModelRef } from "./info";
import type { LoadedModel } from "./load";
import { type FeatureUniforms, ghostable, ghostKey, patchFeature } from "./materials";
import { blankTexture, loadBitmapTexture, loadDetail, PhotoTiles, type TexInfo, type TilesInfo } from "./real/assets";
import { COMMON, FACADE, GLASS, ROOM } from "./real/glsl";
import { PhysicalSky } from "./real/sky";
import { TreeShade } from "./real/treeShade";
import { hiddenTreeMaterial, RealTrees, treeSpots } from "./real/trees";
import { type Canopy, loadCanopy } from "./tools/canopy";

export type RealInfo = {
  photo: string;
  px?: number;
  tiles?: TilesInfo | null;
  lift?: { mask: string; ratio: [number, number, number]; haze: [number, number, number] } | null;
  bounds_local: [number, number, number, number]; // west, south, east, north: metres from the box centre
  as_flown?: boolean;
  flown?: string;
  sun: { azimuth_deg: number; elevation_deg: number };
  source?: string;
  licence?: string;
  facades?: string | null;
  sky?: Record<string, string> | null; // how the sky is made (real/sky.ts), for the record
  textures?: Partial<Record<"brick" | "stone" | "concrete", TexInfo>> | null;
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

/** The exposure, as the Blender renders set it (blender/city_model.py): a white level surface in full light under the
 *  photo's sun (sun + sky) has radiance 0.92 before the tone map. The lights are scaled to it, so the drawing's colours
 *  and the tools' overlays need no exposure of their own. */
export const FULL = 0.92;
/** The share of the sun's light on level ground that comes back off the street and the facades across it onto a
 *  wall in the shade (what the Blender renders' path tracing gives a street canyon). Sunlit walls also take
 *  WALL_SUN_BOUNCE more of their direct sun (realBuildingMaterial). */
export const BOUNCE = 0.06;
/** A sunlit wall's own sunlight, bounced back to it off the sunlit street and the sunlit faces across (more than one
 *  bounce, as the Blender renders' path tracing has it): a share of its direct light, so walls in shade are untouched.
 *  Set against the Blender still (without it, the sunlit walls sat 17 % under it). */
export const WALL_SUN_BOUNCE = 0.08;
/** A wall turned away from the sun looks across the street at sunlit faces: their light, warm (brick, limestone),
 *  up to this many times the street's bounce. Path tracing gives it in Blender; without it north walls, which the
 *  default view looks at, read muddy. */
export const FACING_BOUNCE = 2.5;

export type RealLook = {
  info: RealInfo;
  photo: THREE.Texture;
  uniforms: RealUniforms;
  /** per building mesh: the geometry with facade coordinates, and the real-look material for it */
  buildings: { mesh: THREE.Mesh; geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial }[];
  /** a ground mesh's photo material (terrain, roadway, sidewalk), or null for one that keeps its own (the slab's
   *  cut faces keep their soil). Made once per mesh. */
  groundMaterial: (mesh: THREE.Mesh) => THREE.Material | null;
  /** a tree mesh's material in the real look: invisible (still picked); the trees drawn are realTrees'. */
  treeMaterial: (mesh: THREE.Mesh) => { material: THREE.Material; depth: THREE.Material | null } | null;
  /** the trees drawn in the real look, made once from the tree layer's meshes (null before they arrive) */
  realTrees: (meshes: THREE.Mesh[]) => RealTrees | null;
  /** world direction toward the sun the photo was lit by (+X east, +Y up, -Z north) */
  sunDir: THREE.Vector3;
  /** the sky (prefiltered, already in scene units) */
  env: THREE.Texture;
  /** the trees' shade on the photo as flown */
  treeShade: TreeShade;
  /** the physical sky: redrawn for a live sun */
  sky: PhysicalSky;
  /** the sun's irradiance at normal incidence (the DirectionalLight's intensity) */
  sunI: number;
  /** sun + sky on level ground under the photo's sun */
  eFull: number;
  /** the full-resolution photo tiles, or null when the model has none */
  tiles: PhotoTiles | null;
  /** load the shadow-lift mask (the first time a live sun is asked for) */
  needLift: () => void;
  styles: Record<string, number>;
};

export type RealUniforms = {
  uPhoto: { value: THREE.Texture };
  uPhotoBounds: { value: THREE.Vector4 };
  uPhotoWB: { value: THREE.Vector3 }; // the photo's white balance: gains on its lit surfaces (photoWhiteBalance)
  uTile0: { value: THREE.Texture };
  uTile1: { value: THREE.Texture };
  uTile2: { value: THREE.Texture };
  uTile3: { value: THREE.Texture };
  uTileSlot: { value: THREE.Vector4[] };
  uTileGrid: { value: number };
  uLiftMask: { value: THREE.Texture };
  uLiftR: { value: THREE.Vector3 };
  uLiftH: { value: THREE.Vector3 };
  uLive: { value: number };
  uAlbedoK: { value: number };
  uSky: { value: number };
  uSunW: { value: THREE.Vector3 };
  uDay: { value: number };
  uNight: { value: number }; // 0 by day, 1 once it is dark: the lights in the buildings (the sun tool's clock)
  uBounce: { value: number }; // sunlight thrown back by the street and the walls across it, on walls (irradiance)
  uFacade: { value: THREE.DataTexture };
  uTint: { value: number }; // Colour by over the real look: 0 = none
  uDetBrick: { value: THREE.Texture };
  uDetStone: { value: THREE.Texture };
  uDetConcrete: { value: THREE.Texture };
  uDetScale: { value: THREE.Vector3 };
  uDetailOn: { value: number };
  uTreeShade: { value: THREE.Texture };
  uTreeShadeM: { value: THREE.Matrix4 };
  uTreeShadeOn: { value: number }; // the trees' shade on the photo as flown (real/treeShade.ts)
};

const FACADE_TEXELS = 6; // per building: [fh gfh ww wh] [sill shop seed bay] [style fseed cornice -] wall frame glass

/** The sun's direction from azimuth (deg clockwise from north) and elevation, in the model frame. */
export function sunDirection(az: number, el: number): THREE.Vector3 {
  const a = THREE.MathUtils.degToRad(az);
  const e = THREE.MathUtils.degToRad(el);
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}

const cache = new WeakMap<LoadedModel, Promise<RealLook | null>>();

/** Everything the real look needs, made once per model the first time it is asked for. Null when the model has no
 *  real look (no photo in model.json). The close-up textures and the canopy are optional: without them the walls stay
 *  smooth and the trees keep the layer's sizes. */
export function prepareReal(model: LoadedModel, gl: THREE.WebGLRenderer): Promise<RealLook | null> {
  let p = cache.get(model);
  if (!p) {
    p = build(model, gl);
    p.catch(() => cache.delete(model));
    cache.set(model, p);
  }
  return p;
}

export const hasReal = (ref: ModelRef) => !!(ref.info as { real?: RealInfo | null }).real?.photo;

async function build(model: LoadedModel, gl: THREE.WebGLRenderer): Promise<RealLook | null> {
  const ref = model.ref;
  const info = (ref.info as { real?: RealInfo | null }).real;
  if (!info?.photo) return null;
  const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
  const optional = <T,>(p: Promise<T>, what: string) =>
    p.catch((err) => {
      console.warn(`real look: no ${what}:`, err);
      return null;
    });
  const tex = info.textures ?? {};
  const [photo, facades, brick, stone, concrete, canopy] = await Promise.all([
    loadBitmapTexture(assetUrl(ref, info.photo), true),
    info.facades
      ? fetch(assetUrl(ref, info.facades))
          .then((r) => (r.ok ? r.json() : null))
          .then((j: { buildings?: Facade[] } | null) => j?.buildings ?? [])
          .catch(() => [] as Facade[])
      : Promise.resolve([] as Facade[]),
    tex.brick ? optional(loadDetail(assetUrl(ref, tex.brick.file), aniso), "brick texture") : Promise.resolve(null),
    tex.stone ? optional(loadDetail(assetUrl(ref, tex.stone.file), aniso), "stone texture") : Promise.resolve(null),
    tex.concrete ? optional(loadDetail(assetUrl(ref, tex.concrete.file), aniso), "concrete texture") : Promise.resolve(null),
    loadCanopy(ref) as Promise<Canopy | null>, // the measured canopy, for the trees' heights and crowns (null if none)
  ]);
  photo.anisotropy = aniso;
  photo.wrapS = photo.wrapT = THREE.ClampToEdgeWrapping;

  const n = Math.max(1, model.buildings.length);
  const ground = new Float32Array(n);
  const bay = new Float32Array(n).fill(1.75);
  model.buildings.forEach((b, i) => (ground[i] = (b as { ground_m?: number | null }).ground_m ?? 0));
  facades.forEach((f, i) => i < n && (bay[i] = f.bay || 1.75));
  const b = info.bounds_local;
  const grey = blankTexture();
  const tiles = info.tiles ? new PhotoTiles(ref.base, info.tiles, b, info.px ?? 4096, blankTexture([0, 0, 0, 255]), aniso, gl) : null;
  const slots = tiles?.slots;
  // the sky's light on level ground: the sun's over (sun + sky : sky - 1), the ratio measured on the photo's shadows
  const sunDir = sunDirection(info.sun.azimuth_deg, info.sun.elevation_deg);
  const ratio = info.lift ? 0.2126 * info.lift.ratio[0] + 0.7152 * info.lift.ratio[1] + 0.0722 * info.lift.ratio[2] : 3;
  const kSky = 1 / Math.max(0.2, ratio - 1); // sky over sun, on level ground
  const sunI = (FULL * Math.PI) / (Math.max(0.05, sunDir.y) * (1 + kSky));
  const eSun = sunI * Math.max(0.05, sunDir.y);
  const eSky = eSun * kSky;
  const sky = new PhysicalSky(gl, sunDir, eSky);
  const treeShade = new TreeShade(Math.max(...info.bounds_local.map(Math.abs)), model.top);
  const uniforms: RealUniforms = {
    uPhoto: { value: photo },
    uPhotoBounds: { value: new THREE.Vector4(b[0], b[1], b[2], b[3]) },
    uPhotoWB: { value: photoWhiteBalance(photo) },
    uTile0: slots ? slots[0].tex : { value: grey },
    uTile1: slots ? slots[1].tex : { value: grey },
    uTile2: slots ? slots[2].tex : { value: grey },
    uTile3: slots ? slots[3].tex : { value: grey },
    uTileSlot: { value: slots ? slots.map((s) => s.slot) : [0, 1, 2, 3].map(() => new THREE.Vector4(-1, -1, 0, 0)) },
    uTileGrid: { value: info.tiles?.grid ?? 1 },
    uLiftMask: { value: blankTexture([0, 0, 0, 255]) },
    uLiftR: { value: new THREE.Vector3(...(info.lift?.ratio ?? [1, 1, 1])) },
    uLiftH: { value: new THREE.Vector3(...(info.lift?.haze ?? [0, 0, 0])) },
    uLive: { value: 0 },
    uAlbedoK: { value: (FULL * Math.PI) / (eSun + eSky) }, // 1: the lifted photo is the albedo
    uSky: { value: 1 },
    uSunW: { value: sunDir.clone() },
    uDay: { value: 1 },
    uNight: { value: 0 },
    uBounce: { value: BOUNCE * eSun },
    uFacade: { value: facadeTexture(facades, n) },
    uTint: { value: 0 },
    uDetBrick: { value: brick ?? grey },
    uDetStone: { value: stone ?? grey },
    uDetConcrete: { value: concrete ?? grey },
    uDetScale: { value: new THREE.Vector3(1 / (tex.brick?.size_m ?? 2), 1 / (tex.stone?.size_m ?? 2), 1 / (tex.concrete?.size_m ?? 2)) },
    uDetailOn: { value: brick && stone && concrete ? 1 : 0 },
    uTreeShade: { value: treeShade.target.depthTexture! },
    uTreeShadeM: { value: treeShade.matrix },
    uTreeShadeOn: { value: 0 },
  };
  let lift: Promise<unknown> | null = null;
  const needLift = () => {
    if (lift || !info.lift?.mask) return;
    lift = loadBitmapTexture(assetUrl(ref, info.lift.mask), false)
      .then((t) => {
        t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        uniforms.uLiftMask.value = t;
      })
      .catch((err) => console.warn("real look: no lift mask:", err));
  };

  const buildings: RealLook["buildings"] = [];
  for (const mesh of model.features) {
    const geometry = await facadeGeometry(mesh.geometry, ground, bay);
    const src = (mesh.userData.axonDraw ?? mesh.material) as THREE.Material;
    const material = realBuildingMaterial(model.feature, uniforms, src.clippingPlanes ?? []);
    buildings.push({ mesh, geometry, material });
  }
  const groundMats = new WeakMap<THREE.Mesh, THREE.Material | null>();
  const groundMaterial = (mesh: THREE.Mesh) => {
    if (!groundMats.has(mesh)) {
      const mat = mesh.material as THREE.Material;
      const side = !mesh.isMesh || Array.isArray(mesh.material) || /ground-side/i.test(mesh.name) || /ground-side/i.test(mat.name ?? "");
      groundMats.set(mesh, side ? null : photoMaterial(uniforms, !mesh.geometry.attributes.normal));
    }
    return groundMats.get(mesh) ?? null;
  };
  const treeMats = new WeakMap<THREE.Mesh, { material: THREE.Material; depth: THREE.Material | null } | null>();
  const treeMaterial = (mesh: THREE.Mesh) => {
    if (!treeMats.has(mesh)) {
      const ok = mesh.isMesh && !Array.isArray(mesh.material) && mesh.geometry.attributes.featureId;
      treeMats.set(mesh, ok ? { material: hidden, depth: null } : null);
    }
    return treeMats.get(mesh) ?? null;
  };
  const hidden = hiddenTreeMaterial();
  let trees: RealTrees | null = null;
  const realTrees = (meshes: THREE.Mesh[]) => {
    const withIds = meshes.filter((m) => m.isMesh && m.geometry.attributes.featureId);
    if (trees || !withIds.length) return trees;
    const src = (withIds[0].userData.axonDraw ?? withIds[0].material) as THREE.Material;
    const spots = treeSpots(withIds, (i) => model.trees[i]?.species, canopy);
    trees = new RealTrees(spots, model.instance, src.clippingPlanes ?? []);
    return trees;
  };
  const styles: Record<string, number> = {};
  for (const f of facades) styles[f.style] = (styles[f.style] ?? 0) + 1;
  return {
    info,
    photo,
    uniforms,
    buildings,
    groundMaterial,
    treeMaterial,
    realTrees,
    sunDir,
    env: sky.env,
    sky,
    treeShade,
    sunI,
    eFull: eSun + eSky,
    tiles,
    needLift,
    styles,
  };
}

/** The photo's white balance (grey world on its lit surfaces). The 2025 flight's midtones and highlights carry a
 *  yellow-brown cast (blue at ~0.77 of green, red at ~1.07, measured on the 4096 px photo, 2026-12-15) while its
 *  shadows are neutral: gains that take most of that cast out (WB_STRENGTH; a little warmth stays, as sunlight has),
 *  luminance kept. Applied to the lit surfaces only (photoLook in real/glsl.ts), so the shadows stay neutral. A colour
 *  correction of the image, not of what it shows. */
const WB_STRENGTH = 0.75;
function photoWhiteBalance(tex: THREE.Texture): THREE.Vector3 {
  const one = new THREE.Vector3(1, 1, 1);
  try {
    const img = tex.image as CanvasImageSource;
    const N = 64;
    const cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(N, N) : Object.assign(document.createElement("canvas"), { width: N, height: N });
    const ctx = cv.getContext("2d") as CanvasRenderingContext2D | null;
    if (!ctx) return one;
    ctx.drawImage(img, 0, 0, N, N);
    const px = ctx.getImageData(0, 0, N, N).data;
    const lut = Array.from({ length: 256 }, (_, i) => (i / 255 <= 0.04045 ? i / 255 / 12.92 : ((i / 255 + 0.055) / 1.055) ** 2.4));
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < px.length; i += 4) {
      const R = lut[px[i]], G = lut[px[i + 1]], B = lut[px[i + 2]];
      if (0.2126 * R + 0.7152 * G + 0.0722 * B < 0.08) continue; // lit surfaces only
      r += R;
      g += G;
      b += B;
    }
    if (!(g > 0 && r > 0 && b > 0)) return one;
    const clampG = (x: number) => Math.min(1.3, Math.max(0.8, x));
    const gr = clampG(Math.pow(g / r, WB_STRENGTH));
    const gb = clampG(Math.pow(g / b, WB_STRENGTH));
    const k = 0.2126 * gr + 0.7152 + 0.0722 * gb;
    return new THREE.Vector3(gr / k, 1 / k, gb / k);
  } catch {
    return one;
  }
}

/** How the facade colours inferred in facades.json are drawn in the real look: the same choice of material, a
 *  cleaner rendering of it. Brick toward the red-orange of fired brick (not the mud brown that read as old and
 *  dirty), stone, concrete and painted walls toward cool off-whites, curtain-wall mullions toward aluminium. Done here,
 *  once at load, so it costs the GPU nothing; facades.json (shared with the Blender renders) is unchanged. */
const hsl = { h: 0, s: 0, l: 0 };
export function gradeFacadeColour(c: THREE.Color, role: "wall" | "frame" | "glass", style: string): THREE.Color {
  c.getHSL(hsl, THREE.SRGBColorSpace);
  let { h, s, l } = hsl;
  if (role === "wall") {
    const brickHue = (h < 0.12 || h > 0.97) && s > 0.18 && l < 0.6;
    if (brickHue) {
      // fired brick: red-orange, a little lighter and cleaner; the lightest (buff, tan) stay the lightest
      h = h > 0.5 ? h - 1 : h;
      h = Math.max(0, h * 0.6 + 0.022);
      s = Math.min(0.48, s * 0.95 + 0.04);
      l = 0.17 + l * 0.85;
    } else {
      // stone, precast, concrete, painted brick: less of the warm cast, a touch lighter
      s *= 0.6;
      l = Math.min(0.9, l * 1.08 + 0.04);
    }
  } else if (role === "frame") {
    s *= 0.4;
    if (style === "curtain" || style === "ribbon") l = l * 0.5 + 0.3; // anodised aluminium mullions
  } else {
    s = Math.min(0.5, s * 1.1);
  }
  return c.setHSL(h, s, l, THREE.SRGBColorSpace);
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
      gradeFacadeColour(c.set("#c7c2b8"), "wall", "concrete");
      d.set([c.r, c.g, c.b, 1, c.r, c.g, c.b, 1, c.r, c.g, c.b, 1], o + 12);
      continue;
    }
    d.set([f.fh, f.gfh, f.ww, f.wh, f.sill, f.shop, f.seed, f.bay, f.id, (i * 0.6180339) % 1, f.cornice, 0], o);
    for (const [k, hex] of [
      [3, f.wall],
      [4, f.frame],
      [5, f.glass],
    ] as const) {
      gradeFacadeColour(c.set(hex), k === 3 ? "wall" : k === 4 ? "frame" : "glass", f.style); // sRGB hex -> linear working colour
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
export async function facadeGeometry(src: THREE.BufferGeometry, ground: Float32Array, bay: Float32Array): Promise<THREE.BufferGeometry> {
  // time-sliced: the work (a few hundred ms for a city) yields to the frame every ~8 ms, so the model keeps moving
  let slice = performance.now();
  const breathe = async () => {
    if (performance.now() - slice < 8) return;
    await new Promise((r) => setTimeout(r, 0));
    slice = performance.now();
  };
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
    if ((t & 2047) === 0) await breathe();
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
    if ((t & 2047) === 0) await breathe();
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
    if ((t & 2047) === 0) await breathe();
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
    if ((t & 2047) === 0) await breathe();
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

// ---------------------------------------------------------------- materials
const FACADE_PARS = /* glsl */ `
uniform sampler2D uFacade;
uniform float uTint;
uniform vec3 uHi;
uniform sampler2D uDetBrick;
uniform sampler2D uDetStone;
uniform sampler2D uDetConcrete;
uniform vec3 uDetScale;
uniform float uDetailOn;
varying vec3 vFeat;
varying float vHi;
varying vec4 vFA;
varying vec2 vFB;
varying vec2 vXZ;
varying vec3 vWP;
flat varying int vFidR;
`;
const GLOBALS = /* glsl */ `
float rlRough = 0.8;
float rlCoat = 0.0;
vec3 rlRefl = vec3(0.0);
float rlRoof = 0.0;
vec3 rlPhoto = vec3(0.0);
vec3 rlEmit = vec3(0.0);
vec3 rlGN = vec3(0.0, 1.0, 0.0);
vec3 rlN = vec3(0.0, 1.0, 0.0);
float rlNOn = 0.0;
float rlVis = 1.0; // how much of the sky a surface sees (walls deep in the street canyons see little of it)
float rlBounce = 0.0; // 1 on walls: light off the sunlit street and facades across it
uniform float uBounce;
`;
/** The shading normal from the facade (texture relief, reveals), world to view. */
const NORMAL = /* glsl */ `
#include <normal_fragment_maps>
if (rlNOn > 0.0) normal = normalize(mix(normal, normalize((viewMatrix * vec4(rlN, 0.0)).xyz), rlNOn));
`;

/** The buildings in the real look: the feature material's rise, squash, Cut, hover and pin, with the facade on
 *  walls and the photo on roofs. */
export function realBuildingMaterial(u: FeatureUniforms, r: RealUniforms, clip: THREE.Plane[]) {
  const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.8, metalness: 0, flatShading: true });
  // the Cut's plane is attached only while the Cut is on (setCut): a shader that can discard keeps Apple GPUs from
  // dropping hidden fragments early, and this shader is the heaviest in the scene
  mat.userData.clip = clip;
  mat.clippingPlanes = [];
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
varying vec3 vWP;
flat varying int vFidR;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vFA = facadeA; vFB = facadeB; vXZ = transformed.xz; vWP = transformed; vFidR = int(featureId + 0.5);`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${COMMON}\n${ROOM}\n${FACADE_PARS}\n${GLOBALS}`)
      .replace("#include <color_fragment>", `#include <color_fragment>\n${FACADE}`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = rlRough;")
      .replace("#include <normal_fragment_maps>", NORMAL)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += rlEmit;")
      .replace("#include <lights_fragment_maps>", `#include <lights_fragment_maps>\niblIrradiance = iblIrradiance * rlVis * vec3(1.0, 1.0, 0.98) + rlBounce * uBounce * (vec3(1.0, 0.98, 0.95) + ${FACING_BOUNCE.toFixed(2)} * max(0.0, -dot(normalize(rlGN.xz + 1e-5), normalize(uSunW.xz + 1e-5))) * vec3(1.0, 0.96, 0.91));\nradiance *= rlVis;`)
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\nreflectedLight.directDiffuse *= 1.0 + ${WALL_SUN_BOUNCE.toFixed(3)} * step(0.01, rlBounce) * (1.0 - rlRoof);`)
      .replace("#include <opaque_fragment>", `${GLASS}\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => "axon-real-building" + ghostKey(u);
  ghostable(u, mat);
  return mat;
}

/** The Cut on or off for a real-look material (see realBuildingMaterial). */
export function setCut(mat: THREE.Material, on: boolean) {
  const clip = mat.userData.clip as THREE.Plane[] | undefined;
  if (!clip || (mat.clippingPlanes?.length ?? 0) > 0 === on) return;
  mat.clippingPlanes = on ? clip : [];
  mat.needsUpdate = true;
}

/** The ground in the real look: the photo straight down, as flown (unlit, its shadows are the real ones) or lifted and
 *  lit by a live sun; kerbs and anything else that is not facing up in plain concrete. */
export function photoMaterial(r: RealUniforms, flat: boolean): THREE.Material {
  const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.95, metalness: 0, flatShading: flat });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, r);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vP;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvP = transformed;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${COMMON}\nvarying vec3 vP;\nfloat rlRoof = 0.0;\nvec3 rlPhoto = vec3(0.0);\nvec3 rlLamp = vec3(0.0);`)
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
{
  vec2 puv = photoUV(vP.xz);
  vec2 pdx = dFdx(puv);
  vec2 pdy = dFdy(puv);
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP)));
  if (abs(n.y) > 0.5) {
    vec3 ph = photoGrad(puv, pdx, pdy);
    if (uLive > 0.5) {
      diffuseColor.rgb *= photoAlbedo(ph, puv, pdx, pdy);
      // after dark: the streets and squares under street lamps, warm and in pools
      float pool = 0.55 + 0.45 * rl_noise(vec3(vP.xz / 14.0, 0.0));
      rlLamp = uNight * pool * vec3(1.0, 0.78, 0.52) * 0.55;
    }
    else { rlRoof = 1.0; rlPhoto = photoLook(ph) * RL_FULL * mix(vec3(1.0), 1.0 / uLiftR, treeShade(vP)); }
  } else {
    diffuseColor.rgb *= vec3(0.42, 0.41, 0.39) * (0.8 + 0.2 * rl_noise(vP * 3.0));
  }
}`,
      )
      .replace("#include <lights_fragment_maps>", "#include <lights_fragment_maps>\niblIrradiance *= 0.5 * vec3(1.0, 1.0, 0.98);\nradiance *= 0.5;")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * rlLamp;")
      .replace("#include <opaque_fragment>", "outgoingLight = mix(outgoingLight, rlPhoto, rlRoof);\n#include <opaque_fragment>");
  };
  mat.customProgramCacheKey = () => "axon-real-photo";
  return mat;
}
