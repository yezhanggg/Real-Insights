// A scenario's numbers (method: content/methods/scenario-massing.md, modelled, not yet approved):
//  - per proposal: floor plates, gross floor area (GFA = the sum of the plates), FAR = GFA / lot area against the
//    base district's FAR limit (buildings_detail.json zoning_rules[district].limits.max_far_pct), height against the
//    district's height limit where one is stated. Base district limits only: bonuses and overlays not applied, and
//    not a zoning determination.
//  - the shadow change: hours of direct sun over the chosen day (the sun tool's day and trees) with and without the
//    scenario, from the same shadow engine as the sun tool; the area losing more than an hour.
import * as THREE from "three";
import type { ZoningRule } from "../model/detail";
import { GRID, shadowEngine } from "../model/tools/shadowEngine";
import { useSun } from "../model/tools/sunStore";
import { inside, polyArea, type P2 } from "./geom";
import { type LotRec, type LotsData, poly2 } from "./lots";
import type { Massing } from "./massing";
import { useEdit } from "./scenarioStore";

export const M2_TO_SQFT = 10.763910417;
export const FT = 0.3048;

export const CAVEAT = "Base district limit; bonuses and overlays not applied; not a zoning determination.";

export type BuildNumbers = {
  lot: LotRec | null; // the lot the FAR is measured on
  lotM2: number | null;
  lotWords: string; // what the lot area is
  district: string | null;
  rule: ZoningRule | null;
  farLimit: number | null; // ratio (max_far_pct / 100)
  farMapLimit: number | null; // ratio on lots in the Center City FAR map (CMX-5)
  far: number | null;
  gfa: number; // m²
  plates: number[];
  floorsBuilt: number;
  height: number; // m
  maxHeight: number | null; // m
  footprintM2: number; // ground floor plate
  notes: string[];
};

const pct = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v / 100 : null);

/** The lot under a point (east/north), if any. */
export function lotAt(lots: LotsData, p: P2): LotRec | null {
  for (const b of lots.buildings) if (b.lot && b.lot.some((r) => inside(p, poly2(r)))) return b;
  return null;
}

export function buildNumbers(m: Massing, lots: LotsData | null, rules: Record<string, ZoningRule> | null): BuildNumbers {
  const op = m.op;
  const notes: string[] = [];
  let lot: LotRec | null = null;
  let lotM2: number | null = null;
  let lotWords = "";
  if (op.lot != null && lots) {
    lot = lots.buildings[op.lot] ?? null;
    if (lot?.lot_m2) {
      lotM2 = lot.lot_m2;
      lotWords = `DOR lot, ${lot.parcels.length} parcel${lot.parcels.length === 1 ? "" : "s"}`;
    } else if (lot) {
      lotM2 = lot.footprint_m2;
      lotWords = "the footprint (no DOR parcel found under it)";
    }
    if (lot?.lot_in_box != null && lot.lot_in_box < 0.98) notes.push("Part of this lot is outside the model's box; the area is the whole lot.");
  } else if (op.ring && lots) {
    const ringA = polyArea({ outer: op.ring, holes: [] });
    const c = op.ring.reduce<P2>((s, q) => [s[0] + q[0] / op.ring!.length, s[1] + q[1] / op.ring!.length], [0, 0]);
    lot = lotAt(lots, c);
    if (lot?.lot_m2) {
      lotM2 = lot.lot_m2;
      lotWords = "the DOR lot under the outline's middle";
      if (ringA > lot.lot_m2 * 1.02) notes.push("The outline is bigger than the lot under it; it may cross into other lots or the street.");
    } else {
      lotM2 = ringA;
      lotWords = "the drawn outline (no DOR lot under it)";
    }
  }
  const district = lot?.zoning ?? null;
  const rule = district && rules ? (rules[district] ?? null) : null;
  const lim = rule?.limits ?? {};
  const farLimit = pct(lim.max_far_pct);
  const farMapLimit = pct(lim.max_far_pct_far_map);
  const gfa = m.plates.reduce((s, a) => s + (a ?? 0), 0);
  const maxFt = typeof lim.max_height_ft === "number" ? lim.max_height_ft : null;
  if (lot && lot.zoning_2) notes.push(`The lot also touches ${lot.zoning_2}; the larger share (${lot.zoning}) is used.`);
  if (rule && farLimit == null && !maxFt) notes.push(typeof lim.dimensions === "string" ? `No FAR limit in this district's base rules: ${lim.dimensions}` : "No FAR limit stated for this district in the data.");
  if (m.plates.length < op.floors) notes.push(`A setback is too deep for this outline: ${m.plates.length} of ${op.floors} floors fit.`);
  return {
    lot,
    lotM2,
    lotWords,
    district,
    rule,
    farLimit,
    farMapLimit,
    far: lotM2 ? gfa / lotM2 : null,
    gfa,
    plates: m.plates,
    floorsBuilt: m.plates.length,
    height: m.height,
    maxHeight: maxFt != null ? maxFt * FT : null,
    footprintM2: m.plates[0] ?? 0,
    notes,
  };
}

// ---------------------------------------------------------------- the shadow change

const FULL_VS = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
// R: hours lost (+) or gained (-) at the cell; G: 1 where the surface itself changed (a lot cleared or built on)
const DIFF_FS = /* glsl */ `
uniform sampler2D uBase;
uniform sampler2D uCur;
uniform sampler2D uHB;
uniform sampler2D uHC;
uniform float uStepB;
uniform float uStepC;
varying vec2 vUv;
void main() {
  vec4 hb = texture2D(uHB, vUv);
  vec4 hc = texture2D(uHC, vUv);
  if (hc.a < 0.5) { gl_FragColor = vec4(0.0); return; }
  float changed = (hb.a < 0.5 || abs(hb.r - hc.r) > 1.5 || abs(hb.a - hc.a) > 0.5) ? 1.0 : 0.0;
  float d = texture2D(uBase, vUv).r * uStepB - texture2D(uCur, vUv).r * uStepC;
  gl_FragColor = vec4(changed > 0.5 ? 0.0 : d, changed, 0.0, 1.0);
}`;

/** The last shadow difference (GRID x GRID, float): R hours lost, G surface changed. Read by EditLayer's overlay. */
export let diffTarget: THREE.WebGLRenderTarget | null = null;
let running = 0;

/** Work out the shadow change for the sun tool's day: both maps through the shared engine, then the difference. */
export async function runShadowImpact(gl: THREE.WebGLRenderer) {
  const eng = shadowEngine();
  const set = useEdit.getState().set;
  if (!eng) return set({ shadow: { status: "error", message: "The shadow engine is not ready yet." } });
  const key = eng.scenario();
  if (!key) return set({ shadow: { status: "error", message: "Nothing in the scenario changes the shadows (take down or put up a building first)." } });
  const { date, trees } = useSun.getState();
  const mine = ++running;
  const rev = useEdit.getState().rev;
  const base = eng.hours(date, trees, false, true);
  const cur = eng.hours(date, trees, false, false);
  if (!base || !cur) return set({ shadow: { status: "error", message: "No sun on that day at this place." } });
  set({ shadow: { status: "running", date, progress: 0 } });
  const tick = () => {
    if (mine !== running || useEdit.getState().shadow.status !== "running") return;
    const n = base.dirs.length + cur.dirs.length;
    const p = (Math.max(0, base.done) + Math.max(0, cur.done)) / Math.max(1, n);
    set({ shadow: { status: "running", date, progress: p } });
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  await Promise.all([base.promise, cur.promise]);
  if (mine !== running) return;
  if (eng.scenario() !== key || !base.ready || !cur.ready || useEdit.getState().rev !== rev) return set({ shadow: { status: "idle" } });

  // the difference, on the GPU
  diffTarget ??= new THREE.WebGLRenderTarget(GRID, GRID, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
  const mat = new THREE.ShaderMaterial({
    vertexShader: FULL_VS,
    fragmentShader: DIFF_FS,
    uniforms: {
      uBase: { value: base.rt.texture },
      uCur: { value: cur.rt.texture },
      uHB: { value: eng.height(true).texture },
      uHC: { value: eng.height(false).texture },
      uStepB: { value: base.stepHours },
      uStepC: { value: cur.stepHours },
    },
    depthTest: false,
    depthWrite: false,
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const quad = new THREE.Mesh(geo, mat);
  quad.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(quad);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const before = gl.getRenderTarget();
  const clear = new THREE.Color();
  gl.getClearColor(clear);
  const alpha = gl.getClearAlpha();
  const shadows = [gl.shadowMap.autoUpdate, gl.shadowMap.needsUpdate];
  gl.shadowMap.autoUpdate = gl.shadowMap.needsUpdate = false;
  gl.setRenderTarget(diffTarget);
  gl.setClearColor(0x000000, 0);
  gl.clear(true, false, false);
  gl.render(scene, cam);
  gl.setRenderTarget(before);
  gl.setClearColor(clear, alpha);
  [gl.shadowMap.autoUpdate, gl.shadowMap.needsUpdate] = shadows;
  mat.dispose();
  geo.dispose();

  const px = new Float32Array(GRID * GRID * 4);
  await gl.readRenderTargetPixelsAsync(diffTarget, 0, 0, GRID, GRID, px);
  if (mine !== running) return;
  const cell = (eng.size / GRID) ** 2;
  let lost = 0;
  let gained = 0;
  let changed = 0;
  let lostHours = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (px[i + 1] > 0.5) {
      changed++;
      continue;
    }
    const d = px[i];
    if (d > 1) lost++;
    else if (d < -1) gained++;
    if (d > 0) lostHours += d;
  }
  set({
    shadow: { status: "done", date, trees, lostM2: lost * cell, gainedM2: gained * cell, lostHours: lostHours * cell, cellM2: cell, changedM2: changed * cell, rev },
    showDiff: true,
  });
}

/** Forget a running shadow change (the scenario changed). */
export function cancelShadowImpact() {
  running++;
}

// ---------------------------------------------------------------- the difference drawn on the model

const OVERLAY_VS_HEAD = /* glsl */ `
varying vec3 vModelPos;
`;
const OVERLAY_FS = /* glsl */ `
uniform sampler2D uDiff;
uniform sampler2D uHeight;
uniform float uSize;
uniform float uTexel;
varying vec3 vModelPos;
`;
const OVERLAY_BODY = /* glsl */ `
#include <color_fragment>
{
  vec3 fn = normalize(cross(dFdx(vModelPos), dFdy(vModelPos)));
  if (fn.y < 0.55) discard;
  vec2 uv = vec2(vModelPos.x / uSize + 0.5, 0.5 - vModelPos.z / uSize);
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) discard;
  vec4 h = texture2D(uHeight, uv);
  if (h.a < 0.5 || abs(h.r - vModelPos.y) > 1.2) discard;
  vec4 d = texture2D(uDiff, uv);
  if (d.g > 0.5 || abs(d.r) < 0.25) discard;
  float t = clamp(abs(d.r) / 4.0, 0.0, 1.0);
  vec3 lost = mix(vec3(0.80, 0.74, 0.98), vec3(0.30, 0.11, 0.58), t);
  vec3 gained = mix(vec3(0.99, 0.90, 0.62), vec3(0.85, 0.47, 0.04), t);
  diffuseColor.rgb = d.r > 0.0 ? lost : gained;
  diffuseColor.a = 0.55 + 0.35 * t;
}`;

/** Copies of the ground and building meshes that show the shadow change where it is over 15 minutes. */
export class DiffOverlay {
  readonly meshes: THREE.Mesh[] = [];
  readonly uniforms = {
    uDiff: { value: null as THREE.Texture | null },
    uHeight: { value: null as THREE.Texture | null },
    uSize: { value: 1 },
    uTexel: { value: 1 / GRID },
  };
  private mat: THREE.MeshBasicMaterial;

  constructor(groups: { group: THREE.Group; meshes: THREE.Mesh[] }[], size: number) {
    this.uniforms.uSize.value = size;
    this.mat = new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, toneMapped: false });
    const u = this.uniforms;
    this.mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\n${OVERLAY_VS_HEAD}`).replace("#include <begin_vertex>", "#include <begin_vertex>\nvModelPos = transformed;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${OVERLAY_FS}`).replace("#include <color_fragment>", OVERLAY_BODY);
    };
    this.mat.customProgramCacheKey = () => "edit-shadow-diff";
    for (const { group, meshes } of groups)
      for (const src of meshes) {
        if (!src.isMesh || (src as THREE.InstancedMesh).isInstancedMesh || !src.geometry?.attributes.position) continue;
        const m = new THREE.Mesh(src.geometry, this.mat);
        m.name = "edit-shadow-diff";
        m.frustumCulled = false;
        m.matrixAutoUpdate = false;
        m.renderOrder = 4;
        m.visible = false;
        group.add(m);
        this.meshes.push(m);
      }
  }

  show(on: boolean) {
    for (const m of this.meshes) if (m.visible !== on) m.visible = on;
  }

  dispose() {
    for (const m of this.meshes) m.removeFromParent();
    this.mat.dispose();
  }
}
