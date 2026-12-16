// Hours of direct sun over the model box, on the GPU (method: content/methods/sunlight-hours.md).
//
//  1. The top surface: the ground and the buildings drawn once from straight above into a float target, GRID x GRID
//     cells over the box (about 1 m): height above the lowest ground, the surface's slope (normal x and z) and what it
//     is (ground or roof). Trees are left out: the analysis reads the ground under them, and the roofs.
//  2. For each step of the day (every STEP_MIN minutes from sunrise to sunset, at the middle of each step) the model
//     is drawn from the sun into a depth map (SHADOW x SHADOW): buildings, terrain, and the tree crowns when trees
//     count. Every top-surface cell is then tested against that map (lifted a little along its normal, four taps)
//     and its sunlit share of the step is added into the day's target (additive blending, half floats).
//  3. Hours = sunlit steps x step length. A day's target is kept (a few days cached) for the overlay and the probe.
//
// Trees: the measured canopy (canopy.ts, model3d/canopy.py) as crown columns, drawn into a second depth map so a
// crown's shade can let light through: none in leaf (solid, as the approved method), BARE_TRANSMIT when bare. A model
// without canopy.png falls back to the tree layer's crowns.
//
// Solar energy (solar): the same test for every bin of a typical year's direct beam (solarData.ts, about 340 sun
// positions, each weighted by its beam x cos incidence, kWh/m²) into twelve monthly sums, and for the 145 Tregenza
// sky patches into a sky view factor that the months' diffuse light is multiplied by.
//
// The steps are spread over frames (a few each frame) so the viewer keeps moving; progress goes to useSunJobs.
// Point questions (is this spot in the sun now; the value of a map at a spot) go through the same queue and come
// back as promises, read with readRenderTargetPixelsAsync so the GPU never stalls the page.
//
// Scenario (knock down and rebuild, edit/): setScenario() swaps in the buildings without the ones taken down, plus the
// proposal massings. Maps are then made for the scenario; a day asked for with `base` is made for the model as built
// (key + "|base"), so the edit tool can show the difference.
import * as THREE from "three";
import type { LoadedModel } from "../load";
import { BARE_TRANSMIT, type Canopy, canopyMesh, loadCanopy, type TreeMode, treeMode } from "./canopy";
import { loadSolar, type SolarData, tregenzaSky } from "./solarData";
import { type Geo, geoOf, localToUtc, solarPosition, sunDay, sunVector } from "./sunMath";
import { jobKey, solarKey, useSunJobs } from "./sunStore";

export { solarKey };

export type { TreeMode };

export const GRID = 1024; // top-surface cells across the box
const SHADOW = 2048; // the sun's depth map
export const STEP_MIN = 15; // minutes between sun positions
const STEPS_PER_FRAME = 4;
const SOLAR_EXTRA = 2; // the solar job's steps a frame beyond what days leave
const KEEP_JOBS = 8;
const CLASS = { ground: 2, building: 3 } as const;

export type HoursJob = {
  key: string;
  date: string;
  trees: TreeMode;
  dirs: THREE.Vector3[]; // toward the sun at the middle of each step, model frame
  stepHours: number; // hours each step stands for
  dayLength: number; // hours, sunrise to sunset
  sunrise: number; // local clock minutes
  sunset: number;
  done: number; // steps added so far
  rt: THREE.WebGLRenderTarget; // R: sunlit steps (fractional)
  base: boolean; // made for the model as built, whatever the scenario (edit/)
  ready: boolean;
  view: boolean; // only a tool's view asked for it (nothing awaits it): a newer view may drop it before it starts
  promise: Promise<HoursJob>;
  resolve: (j: HoursJob) => void;
  used: number;
};

/** A typical year's sunlight on the ground and roofs (kWh/m²): twelve months of shaded direct beam, and the sky view
 *  factor (0..1 of an open horizontal surface's diffuse light). */
export type SolarJob = {
  key: string;
  trees: TreeMode;
  steps: { dir: THREE.Vector3; w: number; month: number }[]; // month -1: a sky patch (into the sky view factor)
  done: number; // -1: targets not cleared yet
  rts: THREE.WebGLRenderTarget[]; // months 1-4, 5-8, 9-12 in RGBA; [3].r: sky view factor
  out: THREE.WebGLRenderTarget; // R: the chosen period's total, kWh/m² (combine)
  outKey: string;
  data: SolarData;
  ready: boolean;
  promise: Promise<SolarJob>;
  resolve: (j: SolarJob) => void;
  used: number;
};

/** The top surface at a spot: height above the lowest ground (m), up-facing normal, ground or roof. */
export type TopCell = { h: number; nx: number; nz: number; kind: "ground" | "roof" | "none" };

/** A spot question waiting for the next frame; cancel() settles it if the engine goes first. */
type Task = { run: () => void; cancel: () => void };

const FULL_VS = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const HEIGHT_VS = /* glsl */ `
varying vec3 vW;
void main() {
  vec4 p = vec4(position, 1.0);
#ifdef USE_INSTANCING
  p = instanceMatrix * p;
#endif
  vec4 w = modelMatrix * p;
  vW = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const HEIGHT_FS = /* glsl */ `
uniform float uClass;
varying vec3 vW;
void main() {
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  if (n.y < 0.0) n = -n;
  gl_FragColor = vec4(vW.y, n.x, n.z, uClass);
}`;

// is a point lit by the sun: the sun's depth map, sampled four times around the point (lifted along its normal)
const LIT = /* glsl */ `
uniform sampler2D uSunDepth;
uniform mat4 uSunVP;
uniform vec3 uSunDir;
uniform float uLift;
uniform float uBias;
uniform vec2 uShadowTexel;
uniform sampler2D uCanopyDepth;
uniform float uCanopyOn;
uniform float uCanopyT;
float taps(sampler2D map, vec2 st, float d) {
  vec2 o = uShadowTexel * 0.5;
  float lit = step(d, texture2D(map, st + vec2(-o.x, -o.y)).x);
  lit += step(d, texture2D(map, st + vec2(o.x, -o.y)).x);
  lit += step(d, texture2D(map, st + vec2(-o.x, o.y)).x);
  lit += step(d, texture2D(map, st + vec2(o.x, o.y)).x);
  return lit * 0.25;
}
float litAt(vec3 P, vec3 n) {
  if (dot(n, uSunDir) <= 0.0) return 0.0;
  vec4 clip = uSunVP * vec4(P + n * uLift + uSunDir * 0.1, 1.0);
  vec3 ndc = clip.xyz / clip.w;
  vec2 st = ndc.xy * 0.5 + 0.5;
  if (st.x < 0.0 || st.y < 0.0 || st.x > 1.0 || st.y > 1.0) return 1.0;
  float d = ndc.z * 0.5 + 0.5 - uBias;
  float lit = taps(uSunDepth, st, d);
  // in a crown's shade: what the crown lets through (0 in leaf)
  if (uCanopyOn > 0.5) lit *= mix(uCanopyT, 1.0, taps(uCanopyDepth, st, d));
  return lit;
}`;

const ACCUM_FS = /* glsl */ `
uniform sampler2D uHeight;
uniform float uSize;
varying vec2 vUv;
${LIT}
void main() {
  vec4 h = texture2D(uHeight, vUv);
  if (h.a < 0.5) { gl_FragColor = vec4(0.0); return; }
  vec3 P = vec3((vUv.x - 0.5) * uSize, h.r, (0.5 - vUv.y) * uSize);
  vec3 n = vec3(h.g, sqrt(max(0.0, 1.0 - h.g * h.g - h.b * h.b)), h.b);
  float l = litAt(P, n);
  gl_FragColor = vec4(l, l * max(dot(n, uSunDir), 0.0), 0.0, 0.0);
}`;

// one weighted step of the solar job: lit x cos(incidence) x weight, into one channel (uMask) of a month target
const ACCUMW_FS = /* glsl */ `
uniform sampler2D uHeight;
uniform float uSize;
uniform float uW;
uniform vec4 uMask;
varying vec2 vUv;
${LIT}
void main() {
  vec4 h = texture2D(uHeight, vUv);
  if (h.a < 0.5) { gl_FragColor = vec4(0.0); return; }
  vec3 P = vec3((vUv.x - 0.5) * uSize, h.r, (0.5 - vUv.y) * uSize);
  vec3 n = vec3(h.g, sqrt(max(0.0, 1.0 - h.g * h.g - h.b * h.b)), h.b);
  gl_FragColor = uMask * (litAt(P, n) * max(dot(n, uSunDir), 0.0) * uW);
}`;

// a period's total from the solar job: the months' direct beam (weights 0 or 1) + sky view factor x diffuse light
const COMBINE_FS = /* glsl */ `
uniform sampler2D uM0;
uniform sampler2D uM1;
uniform sampler2D uM2;
uniform sampler2D uSky;
uniform vec4 uW0;
uniform vec4 uW1;
uniform vec4 uW2;
uniform float uDhi;
varying vec2 vUv;
void main() {
  float v = dot(texture2D(uM0, vUv), uW0) + dot(texture2D(uM1, vUv), uW1) + dot(texture2D(uM2, vUv), uW2) + texture2D(uSky, vUv).r * uDhi;
  gl_FragColor = vec4(v, 0.0, 0.0, 1.0);
}`;

const POINT_FS = /* glsl */ `
uniform vec3 uP;
uniform vec3 uN;
${LIT}
void main() { gl_FragColor = vec4(litAt(uP, uN), 0.0, 0.0, 1.0); }`;

const SAMPLE_FS = /* glsl */ `
uniform sampler2D uTex;
uniform vec2 uAt;
void main() { gl_FragColor = texture2D(uTex, uAt); }`;

function fullScreen(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  return g;
}

export class ShadowEngine {
  readonly size: number; // the box, m (model.json size_m)
  top: number; // the tallest point that can cast a shadow, m
  readonly geo: Geo | null;
  /** The measured canopy, once loaded (null: none for this model, or still loading; see `settled`). */
  canopy: Canopy | null = null;
  /** The typical year's sunlight (solar.json), once loaded. */
  solarData: SolarData | null = null;
  /** Resolves when the canopy and the weather have loaded (or are known missing). */
  readonly settled: Promise<void>;
  private isSettled = false;
  private gl: THREE.WebGLRenderer;
  private scene = new THREE.Scene(); // buildings and ground
  private canopyScene = new THREE.Scene(); // crowns: the measured canopy, or the tree layer's crowns
  private fallbackTrees: THREE.Mesh[] = [];
  private heightMats: THREE.ShaderMaterial[] = [];
  private depthMat = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  private heightRT: THREE.WebGLRenderTarget | null = null;
  private heightBaseRT: THREE.WebGLRenderTarget | null = null; // as built, while a scenario is set
  private baseMeshes: THREE.Mesh[] = []; // the buildings as built
  private scenMeshes: THREE.Mesh[] = []; // the scenario's buildings (edit/): without the ones taken down, plus proposals
  private scenKey = ""; // "" = as built
  private shownScene: "base" | "scen" = "base";
  private sunRT: THREE.WebGLRenderTarget;
  private canopyRT: THREE.WebGLRenderTarget;
  private sunCam = new THREE.OrthographicCamera();
  private sunVP = new THREE.Matrix4();
  private sunAt = "";
  private quadScene = new THREE.Scene();
  private quad: THREE.Mesh;
  private quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private accum: THREE.ShaderMaterial;
  private accumW: THREE.ShaderMaterial;
  private combineMat: THREE.ShaderMaterial;
  private point: THREE.ShaderMaterial;
  private sample: THREE.ShaderMaterial;
  private jobs = new Map<string, HoursJob>();
  private order: string[] = []; // jobs waiting, first runs first
  private solarJobs = new Map<string, SolarJob>();
  private solarOrder: string[] = [];
  private tasks: Task[] = [];
  private clear = new THREE.Color();
  private v = new THREE.Vector3();
  private disposed = false;

  constructor(gl: THREE.WebGLRenderer, model: LoadedModel) {
    this.gl = gl;
    const info = model.ref.info;
    this.size = info.size_m;
    this.geo = geoOf(info);
    const trees = model.layers.find((l) => l.info.id === "trees");
    this.top = Math.max(model.featureTop, trees?.yMax ?? 0, 1) + 5;
    for (const c of [CLASS.ground, CLASS.building]) {
      this.heightMats[c] = new THREE.ShaderMaterial({
        vertexShader: HEIGHT_VS,
        fragmentShader: HEIGHT_FS,
        uniforms: { uClass: { value: c } },
        side: THREE.DoubleSide,
      });
    }
    // our own meshes over the model's geometry: true heights (no explode squash, no rise), model space
    const add = (src: THREE.Mesh, cls: number | null) => {
      if (!src.isMesh || !src.geometry?.attributes.position) return;
      let m: THREE.Mesh;
      if ((src as THREE.InstancedMesh).isInstancedMesh) {
        const s = src as THREE.InstancedMesh;
        const im = new THREE.InstancedMesh(s.geometry, this.depthMat, s.count);
        im.instanceMatrix = s.instanceMatrix;
        m = im;
      } else m = new THREE.Mesh(src.geometry, cls != null ? this.heightMats[cls] : this.depthMat);
      m.frustumCulled = false;
      m.matrixAutoUpdate = false;
      m.userData.cls = cls;
      if (cls === CLASS.building) this.baseMeshes.push(m);
      if (cls == null) {
        this.canopyScene.add(m);
        this.fallbackTrees.push(m);
      } else this.scene.add(m);
    };
    for (const m of model.features) add(m, CLASS.building);
    for (const m of model.layers.find((l) => l.info.id === "ground")?.meshes ?? []) add(m, CLASS.ground);
    for (const m of trees?.meshes ?? []) add(m, null);

    const depthRT = () => {
      const rt = new THREE.WebGLRenderTarget(SHADOW, SHADOW, { depthBuffer: true, depthTexture: new THREE.DepthTexture(SHADOW, SHADOW) });
      rt.texture.generateMipmaps = false;
      return rt;
    };
    this.sunRT = depthRT();
    this.canopyRT = depthRT();
    const common = () => ({
      uSunDepth: { value: this.sunRT.depthTexture },
      uCanopyDepth: { value: this.canopyRT.depthTexture },
      uCanopyOn: { value: 0 },
      uCanopyT: { value: 0 },
      uSunVP: { value: this.sunVP },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uLift: { value: 1 },
      uBias: { value: 0 },
      uShadowTexel: { value: new THREE.Vector2(1 / SHADOW, 1 / SHADOW) },
    });
    const additive = {
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendEquationAlpha: THREE.AddEquation,
      blendSrcAlpha: THREE.OneFactor,
      blendDstAlpha: THREE.OneFactor,
    } as const;
    this.accum = new THREE.ShaderMaterial({
      vertexShader: FULL_VS,
      fragmentShader: ACCUM_FS,
      uniforms: { ...common(), uHeight: { value: null }, uSize: { value: this.size } },
      ...additive,
    });
    this.accumW = new THREE.ShaderMaterial({
      vertexShader: FULL_VS,
      fragmentShader: ACCUMW_FS,
      uniforms: { ...common(), uHeight: { value: null }, uSize: { value: this.size }, uW: { value: 0 }, uMask: { value: new THREE.Vector4() } },
      ...additive,
    });
    this.point = new THREE.ShaderMaterial({
      vertexShader: FULL_VS,
      fragmentShader: POINT_FS,
      uniforms: { ...common(), uP: { value: new THREE.Vector3() }, uN: { value: new THREE.Vector3(0, 1, 0) } },
      depthTest: false,
      depthWrite: false,
    });
    this.combineMat = new THREE.ShaderMaterial({
      vertexShader: FULL_VS,
      fragmentShader: COMBINE_FS,
      uniforms: {
        uM0: { value: null },
        uM1: { value: null },
        uM2: { value: null },
        uSky: { value: null },
        uW0: { value: new THREE.Vector4() },
        uW1: { value: new THREE.Vector4() },
        uW2: { value: new THREE.Vector4() },
        uDhi: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.sample = new THREE.ShaderMaterial({
      vertexShader: FULL_VS,
      fragmentShader: SAMPLE_FS,
      uniforms: { uTex: { value: null }, uAt: { value: new THREE.Vector2() } },
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(fullScreen(), this.accum);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);

    // the measured canopy replaces the tree layer's crowns once it is in; the weather for the solar view
    this.settled = Promise.all([
      loadCanopy(model.ref).then((c) => {
        if (!c || this.disposed) return;
        this.canopy = c;
        for (const m of this.fallbackTrees) this.canopyScene.remove(m);
        this.canopyScene.add(canopyMesh(c, this.depthMat));
        this.top = Math.max(this.top, c.maxTop + 5);
        this.sunAt = "";
      }),
      loadSolar(model.ref).then((d) => {
        this.solarData = d;
      }),
    ]).then(() => {
      this.isSettled = true;
    });
  }

  /** Where the trees in the analysis come from (for the source lines). */
  treeSource(): "canopy" | "crowns" | "none" {
    return this.canopy ? "canopy" : this.fallbackTrees.length ? "crowns" : "none";
  }

  /** Grid uv of a model-space spot (u east, v north), or null outside the box. */
  uvOf(x: number, z: number): [number, number] | null {
    const u = x / this.size + 0.5;
    const v = 0.5 - z / this.size;
    // a click on the plate's very edge can land a hair outside the map (rounding): within half a cell, clamp
    const e = 0.5 / GRID;
    if (u < -e || v < -e || u > 1 + e || v > 1 + e) return null;
    return [Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v))];
  }

  // ---------------------------------------------------------------- drawing

  /** Draw into a target with the renderer's state put back after (the viewer's frame is drawn around this). */
  private draw(target: THREE.WebGLRenderTarget, scene: THREE.Scene, camera: THREE.Camera, clear: boolean) {
    const gl = this.gl;
    const before = gl.getRenderTarget();
    const auto = gl.autoClear;
    const shadows = [gl.shadowMap.autoUpdate, gl.shadowMap.needsUpdate];
    gl.getClearColor(this.clear);
    const alpha = gl.getClearAlpha();
    gl.shadowMap.autoUpdate = gl.shadowMap.needsUpdate = false;
    gl.autoClear = false;
    gl.setRenderTarget(target);
    if (clear) {
      gl.setClearColor(0x000000, 0);
      gl.clear(true, true, false);
    }
    gl.render(scene, camera);
    gl.setRenderTarget(before);
    gl.setClearColor(this.clear, alpha);
    gl.autoClear = auto;
    [gl.shadowMap.autoUpdate, gl.shadowMap.needsUpdate] = shadows;
  }

  private clearTarget(rt: THREE.WebGLRenderTarget) {
    const gl = this.gl;
    const before = gl.getRenderTarget();
    gl.getClearColor(this.clear);
    const alpha = gl.getClearAlpha();
    gl.setRenderTarget(rt);
    gl.setClearColor(0x000000, 0);
    gl.clear(true, false, false);
    gl.setRenderTarget(before);
    gl.setClearColor(this.clear, alpha);
  }

  /** The top surface (step 1), drawn the first time it is needed (trees are in their own scene, never in it). base:
   *  the model as built while a scenario is set (edit/). */
  height(base = false): THREE.WebGLRenderTarget {
    if (!this.scenKey) base = false;
    const have = base ? this.heightBaseRT : this.heightRT;
    if (have) return have;
    const rt = new THREE.WebGLRenderTarget(GRID, GRID, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true });
    rt.texture.generateMipmaps = false;
    const S = this.size;
    const cam = new THREE.OrthographicCamera(-S / 2, S / 2, S / 2, -S / 2, 1, this.top + 400);
    cam.position.set(0, this.top + 200, 0);
    cam.up.set(0, 0, -1); // north up: u runs east, v runs north
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld();
    this.scene.overrideMaterial = null;
    this.useScene(base);
    this.draw(rt, this.scene, cam, true);
    if (base) this.heightBaseRT = rt;
    else this.heightRT = rt;
    return rt;
  }

  /** Aim the sun's camera down `dir` over the box and draw its depth maps: buildings and terrain, and the crowns in
   *  their own map when trees count. */
  private sunDepth(dir: THREE.Vector3, trees: TreeMode, base = false) {
    if (!this.scenKey) base = false;
    const d = `${base ? "b" : "s"}#${dir.x.toFixed(6)},${dir.y.toFixed(6)},${dir.z.toFixed(6)},`;
    const key = `${d}${trees}`;
    if (key === this.sunAt) return;
    const sameDir = this.sunAt.startsWith(d);
    this.sunAt = key;
    const S = this.size;
    const H = this.top;
    const cam = this.sunCam;
    if (!sameDir) {
      const c = this.v.set(0, H / 2, 0);
      cam.position.copy(c).addScaledVector(dir, 4000);
      cam.up.set(0, 1, 0);
      if (Math.abs(dir.y) > 0.999) cam.up.set(0, 0, -1);
      cam.lookAt(c);
      cam.updateMatrixWorld();
      const inv = cam.matrixWorldInverse;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      const p = new THREE.Vector3();
      for (const x of [-S / 2, S / 2])
        for (const y of [-2, H])
          for (const z of [-S / 2, S / 2]) {
            p.set(x, y, z).applyMatrix4(inv);
            x0 = Math.min(x0, p.x);
            x1 = Math.max(x1, p.x);
            y0 = Math.min(y0, p.y);
            y1 = Math.max(y1, p.y);
            z0 = Math.min(z0, p.z);
            z1 = Math.max(z1, p.z);
          }
      cam.left = x0 - 2;
      cam.right = x1 + 2;
      cam.bottom = y0 - 2;
      cam.top = y1 + 2;
      cam.near = Math.max(0.1, -z1 - 5);
      cam.far = -z0 + 5;
      cam.updateProjectionMatrix();
      this.sunVP.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      this.useScene(base);
      this.scene.overrideMaterial = this.depthMat;
      this.draw(this.sunRT, this.scene, cam, true);
      this.scene.overrideMaterial = null;
    }
    const tx = (cam.right - cam.left) / SHADOW;
    const ty = (cam.top - cam.bottom) / SHADOW;
    const on = trees !== "off" && this.canopyScene.children.length > 0;
    for (const m of [this.accum, this.accumW, this.point]) {
      const u = m.uniforms;
      u.uSunDir.value.copy(dir);
      u.uLift.value = 1.5 * Math.max(tx, ty, 0.5); // off the surface by a texel and a half
      u.uBias.value = 0.15 / (cam.far - cam.near);
      u.uCanopyOn.value = on ? 1 : 0;
      u.uCanopyT.value = trees === "bare" ? BARE_TRANSMIT : 0;
    }
    if (on) {
      this.canopyScene.overrideMaterial = this.depthMat;
      this.draw(this.canopyRT, this.canopyScene, cam, true);
      this.canopyScene.overrideMaterial = null;
    }
  }

  // ---------------------------------------------------------------- hours of sun

  /** The hours-of-sun map for a day (cached; queued if new). urgent: run it before the others. trees: true = crowns
   *  in leaf, false = no trees (as before), or a TreeMode. */
  hours(date: string, treesIn: boolean | TreeMode, urgent = false, baseIn = false): HoursJob | null {
    if (!this.geo || this.disposed) return null;
    const trees = treeMode(treesIn);
    const base = baseIn && !!this.scenKey;
    const key = jobKey(date, trees) + (base ? "|base" : "");
    let job = this.jobs.get(key);
    if (!job) {
      const day = sunDay(date, this.geo);
      if (!Number.isFinite(day.sunrise)) return null;
      const n = Math.max(1, Math.round((day.sunset - day.sunrise) / STEP_MIN));
      const dt = (day.sunset - day.sunrise) / n;
      const dirs: THREE.Vector3[] = [];
      for (let i = 0; i < n; i++) {
        const sun = solarPosition(localToUtc(date, day.sunrise + (i + 0.5) * dt), this.geo.lat, this.geo.lon);
        if (sun.el <= 0) continue; // below the horizon at the middle of the step: no direct sun
        dirs.push(new THREE.Vector3(...sunVector(sun, this.geo)));
      }
      const rt = new THREE.WebGLRenderTarget(GRID, GRID, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
      rt.texture.generateMipmaps = false;
      let resolve!: (j: HoursJob) => void;
      const promise = new Promise<HoursJob>((r) => (resolve = r));
      job = { key, date, trees, dirs, stepHours: dt / 60, dayLength: day.length, sunrise: day.sunrise, sunset: day.sunset, done: -1, rt, base, ready: false, view: urgent, promise, resolve, used: performance.now() };
      this.jobs.set(key, job);
      this.order.push(key);
      this.evict();
      useSunJobs.getState().report(key, 0);
    }
    job.used = performance.now();
    if (!urgent) job.view = false; // someone awaits it now
    if (urgent && !job.ready && this.order[0] !== key) {
      // the view on screen goes first; views it replaces that have not started are dropped
      for (const k of this.order) {
        const j = this.jobs.get(k);
        if (j && k !== key && j.view && j.done < 0) {
          j.rt.dispose();
          this.jobs.delete(k);
          useSunJobs.getState().report(k, null);
        }
      }
      this.order = [key, ...this.order.filter((k) => k !== key && this.jobs.has(k))];
    }
    return job;
  }

  /** Keep the most recently used days; drop the rest (never one still being made). */
  private evict() {
    if (this.jobs.size <= KEEP_JOBS) return;
    const old = [...this.jobs.values()].filter((j) => j.ready).sort((a, b) => a.used - b.used);
    while (this.jobs.size > KEEP_JOBS && old.length) {
      const j = old.shift()!;
      j.rt.dispose();
      this.jobs.delete(j.key);
      useSunJobs.getState().report(j.key, null);
    }
  }

  /** One step of a day: the sun's depth map, then every top-surface cell tested and added. */
  private stepJob(job: HoursJob) {
    if (job.done < 0) {
      this.clearTarget(job.rt);
      job.done = 0;
      return;
    }
    const dir = job.dirs[job.done];
    this.sunDepth(dir, job.trees, job.base);
    this.accum.uniforms.uHeight.value = this.height(job.base).texture;
    this.quad.material = this.accum;
    this.draw(job.rt, this.quadScene, this.quadCam, false);
    job.done++;
  }

  // ---------------------------------------------------------------- solar energy (a typical year)

  /** The year's sunlight map (cached; queued if new), or null without weather data. Progress under solarKey. */
  solar(treesIn: boolean | TreeMode, urgent = false): SolarJob | null {
    if (!this.geo || this.disposed || !this.solarData) return null;
    const trees = treeMode(treesIn);
    const key = solarKey(trees);
    let job = this.solarJobs.get(key);
    if (!job) {
      const geo = this.geo;
      const data = this.solarData;
      const steps: SolarJob["steps"] = [];
      for (const [month, az, el, kwh] of data.bins) if (el > 0 && kwh > 0) steps.push({ dir: new THREE.Vector3(...sunVector({ az, el } as never, geo)), w: kwh, month });
      for (const p of tregenzaSky()) steps.push({ dir: new THREE.Vector3(...sunVector({ az: p.az, el: p.el } as never, geo)), w: p.w, month: -1 });
      const mk = () => {
        const rt = new THREE.WebGLRenderTarget(GRID, GRID, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
        rt.texture.generateMipmaps = false;
        return rt;
      };
      const out = new THREE.WebGLRenderTarget(GRID, GRID, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false });
      out.texture.generateMipmaps = false;
      let resolve!: (j: SolarJob) => void;
      const promise = new Promise<SolarJob>((r) => (resolve = r));
      job = { key, trees, steps, done: -1, rts: [mk(), mk(), mk(), mk()], out, outKey: "", data, ready: false, promise, resolve, used: performance.now() };
      this.solarJobs.set(key, job);
      this.solarOrder.push(key);
      useSunJobs.getState().report(key, 0);
      // keep two (in leaf and one other)
      const old = [...this.solarJobs.values()].filter((j) => j.ready && j.key !== key).sort((a, b) => a.used - b.used);
      while (this.solarJobs.size > 2 && old.length) {
        const j = old.shift()!;
        for (const rt of [...j.rts, j.out]) rt.dispose();
        this.solarJobs.delete(j.key);
        useSunJobs.getState().report(j.key, null);
      }
    }
    job.used = performance.now();
    if (urgent && this.solarOrder[0] !== key) this.solarOrder = [key, ...this.solarOrder.filter((k) => k !== key)];
    return job;
  }

  private stepSolar(job: SolarJob) {
    if (job.done < 0) {
      for (const rt of job.rts) this.clearTarget(rt);
      job.done = 0;
      return;
    }
    const s = job.steps[job.done];
    this.sunDepth(s.dir, job.trees);
    const u = this.accumW.uniforms;
    u.uHeight.value = this.height().texture;
    u.uW.value = s.w;
    let rt: THREE.WebGLRenderTarget;
    if (s.month < 0) {
      u.uMask.value.set(1, 0, 0, 0);
      rt = job.rts[3];
    } else {
      const m = s.month - 1;
      u.uMask.value.set(m % 4 === 0 ? 1 : 0, m % 4 === 1 ? 1 : 0, m % 4 === 2 ? 1 : 0, m % 4 === 3 ? 1 : 0);
      rt = job.rts[Math.floor(m / 4)];
    }
    this.quad.material = this.accumW;
    this.draw(rt, this.quadScene, this.quadCam, false);
    job.done++;
  }

  /** The total for a period (month 1-12, or 0 for the year) into job.out, kWh/m²; returns the open flat ground's
   *  total for the period (the global horizontal from the weather data), the scale for a legend. */
  combine(job: SolarJob, month: number): number {
    const d = job.data.monthly_kwh;
    const key = String(month);
    const pick = (m: number) => (month === 0 || month === m ? 1 : 0);
    const ghi = month === 0 ? job.data.annual_kwh.ghi : d.ghi[month - 1];
    if (job.outKey === key || !job.ready) return ghi;
    const u = this.combineMat.uniforms;
    u.uM0.value = job.rts[0].texture;
    u.uM1.value = job.rts[1].texture;
    u.uM2.value = job.rts[2].texture;
    u.uSky.value = job.rts[3].texture;
    u.uW0.value.set(pick(1), pick(2), pick(3), pick(4));
    u.uW1.value.set(pick(5), pick(6), pick(7), pick(8));
    u.uW2.value.set(pick(9), pick(10), pick(11), pick(12));
    u.uDhi.value = month === 0 ? d.dhi.reduce((a, b) => a + b, 0) : d.dhi[month - 1];
    this.quad.material = this.combineMat;
    this.draw(job.out, this.quadScene, this.quadCam, true);
    job.outKey = key;
    return ghi;
  }

  /** The year's sunlight at a spot: twelve months (direct, diffuse, total, kWh/m²) and the sky view factor. */
  async solarAt(treesIn: boolean | TreeMode, x: number, z: number): Promise<SolarSpot | null> {
    const job = this.solar(treesIn);
    if (!job) return null;
    await job.promise;
    if (this.disposed || !this.solarJobs.has(job.key)) return null;
    const px = await Promise.all(job.rts.map((rt) => this.sampleAt(() => rt.texture, x, z)));
    if (px.some((p) => !p)) return null;
    const svf = px[3]![0];
    const dhi = job.data.monthly_kwh.dhi;
    const months = dhi.map((df, m) => {
      const direct = px[Math.floor(m / 4)]![m % 4];
      const diffuse = svf * df;
      return { direct, diffuse, total: direct + diffuse };
    });
    return { months, svf, year: months.reduce((a, m) => a + m.total, 0), job };
  }

  // ---------------------------------------------------------------- spot questions

  private async read(fill: (rt: THREE.WebGLRenderTarget) => void): Promise<Float32Array> {
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, format: THREE.RGBAFormat, depthBuffer: false });
    const out = new Float32Array(4);
    try {
      fill(rt);
      await this.gl.readRenderTargetPixelsAsync(rt, 0, 0, 1, 1, out);
    } finally {
      rt.dispose();
    }
    return out;
  }

  /** The value of a map (the top surface, or a day's hours) at a model-space spot. */
  private sampleAt(tex: () => THREE.Texture, x: number, z: number): Promise<Float32Array | null> {
    const uv = this.uvOf(x, z);
    if (!uv) return Promise.resolve(null);
    return new Promise((resolve, reject) => {
      this.tasks.push({
        run: () => {
          this.read((rt) => {
            this.sample.uniforms.uTex.value = tex();
            this.sample.uniforms.uAt.value.set(uv[0], uv[1]);
            this.quad.material = this.sample;
            this.draw(rt, this.quadScene, this.quadCam, true);
          }).then(resolve, reject);
        },
        cancel: () => resolve(null),
      });
    });
  }

  /** The top surface at a spot. */
  async topAt(x: number, z: number): Promise<TopCell> {
    const px = await this.sampleAt(() => this.height().texture, x, z);
    if (!px || px[3] < 0.5) return { h: NaN, nx: 0, nz: 0, kind: "none" };
    return { h: px[0], nx: px[1], nz: px[2], kind: Math.round(px[3]) === CLASS.building ? "roof" : "ground" };
  }

  /** Hours of direct sun at a spot on a day (waits for the day's map). */
  async hoursAt(date: string, trees: boolean | TreeMode, x: number, z: number): Promise<{ hours: number; job: HoursJob } | null> {
    // a day's map can be dropped from the cache, or its read cancelled, while it is awaited (another tool asks for
    // other days at the same moment): ask again rather than answer nothing
    for (let tries = 0; tries < 3 && !this.disposed; tries++) {
      const job = this.hours(date, trees);
      if (!job) return null;
      await job.promise;
      if (this.disposed) return null;
      if (!this.jobs.has(job.key)) continue;
      const px = await this.sampleAt(() => job.rt.texture, x, z);
      if (px) return { hours: px[0] * job.stepHours, job };
      if (!this.uvOf(x, z)) return null; // the spot is outside the map
      // else the read was cancelled (the engine's queue was cleared for other work): try again
    }
    return null;
  }

  /** Is a spot (model space, on a surface with normal n) in direct sun with the sun toward `dir`: 0..1. */
  litAt(p: { x: number; y: number; z: number }, n: THREE.Vector3, dir: THREE.Vector3, trees: boolean | TreeMode): Promise<number> {
    if (dir.y <= 0) return Promise.resolve(0);
    const d = dir.clone();
    const mode = treeMode(trees);
    return new Promise((resolve, reject) => {
      this.tasks.push({
        run: () => {
          this.read((rt) => {
            this.sunDepth(d, mode);
            this.point.uniforms.uP.value.set(p.x, p.y, p.z);
            this.point.uniforms.uN.value.copy(n);
            this.quad.material = this.point;
            this.draw(rt, this.quadScene, this.quadCam, true);
          }).then((px) => resolve(px[0]), reject);
        },
        cancel: () => reject(new Error("shadow engine closed")),
      });
    });
  }

  // ---------------------------------------------------------------- the scenario (edit/: knock down and rebuild)

  /** The scenario the maps are made for: buildings taken down (indices into buildings.json) and proposal massings
   *  (meshes whose geometry is in model space). Nothing taken down and no extras: the model as built. Maps made for
   *  the old scenario are dropped (those made as built are kept, under their "|base" keys). */
  setScenario(s: { gone: number[]; extras: THREE.Mesh[] }) {
    if (this.disposed) return;
    const gone = [...new Set(s.gone)].sort((a, b) => a - b);
    const key = gone.length || s.extras.length ? `${gone.join(",")}|${s.extras.map((m) => m.geometry.uuid).join(",")}` : "";
    if (key === this.scenKey) return;
    const was = this.scenKey;
    for (const m of this.scenMeshes) {
      this.scene.remove(m);
      if (m.userData.own) m.geometry.dispose();
    }
    this.scenMeshes = [];
    this.scenKey = key;
    if (key) {
      const out = new Set(gone);
      for (const b of this.baseMeshes) {
        const geo = withoutFeatures(b.geometry, out);
        const m = new THREE.Mesh(geo, this.heightMats[CLASS.building]);
        m.userData.own = geo !== b.geometry;
        this.scenMeshes.push(m);
      }
      for (const e of s.extras) {
        const m = new THREE.Mesh(e.geometry, this.heightMats[CLASS.building]);
        e.geometry.computeBoundingBox();
        this.top = Math.max(this.top, (e.geometry.boundingBox?.max.y ?? 0) + 5);
        this.scenMeshes.push(m);
      }
      for (const m of this.scenMeshes) {
        m.frustumCulled = false;
        m.matrixAutoUpdate = false;
        m.userData.cls = CLASS.building;
        m.visible = false;
        this.scene.add(m);
      }
    }
    // the maps of the scenario that was: as built, they stay on as the base; else they go
    for (const j of [...this.jobs.values()]) {
      if (j.base) continue;
      if (!was && key && j.ready) {
        this.jobs.delete(j.key);
        useSunJobs.getState().report(j.key, null);
        j.key += "|base";
        j.base = true;
        this.jobs.set(j.key, j);
        useSunJobs.getState().report(j.key, 1);
        continue;
      }
      this.dropJob(j);
    }
    // back to as built: the base maps are the maps again
    if (!key)
      for (const j of [...this.jobs.values()]) {
        if (!j.base) continue;
        if (!j.ready) {
          this.dropJob(j);
          continue;
        }
        this.jobs.delete(j.key);
        useSunJobs.getState().report(j.key, null);
        j.key = j.key.replace(/\|base$/, "");
        j.base = false;
        this.jobs.set(j.key, j);
        useSunJobs.getState().report(j.key, 1);
      }
    this.order = this.order.filter((k) => this.jobs.has(k));
    for (const j of [...this.solarJobs.values()]) {
      if (!j.ready) j.resolve(j);
      for (const rt of [...j.rts, j.out]) rt.dispose();
      this.solarJobs.delete(j.key);
      useSunJobs.getState().report(j.key, null);
    }
    this.solarOrder = [];
    if (!was && key) {
      this.heightBaseRT = this.heightRT; // the as-built surface stays on as the base
      this.heightRT = null;
    } else if (!key) {
      this.heightRT?.dispose();
      this.heightRT = this.heightBaseRT;
      this.heightBaseRT = null;
    } else {
      this.heightRT?.dispose();
      this.heightRT = null;
    }
    // drawn as built until a step asks for the scenario
    this.shownScene = "base";
    for (const m of this.baseMeshes) m.visible = true;
    this.sunAt = "";
  }

  /** The scenario's key ("" = as built): maps made under one key are for that scenario only. */
  scenario(): string {
    return this.scenKey;
  }

  private dropJob(j: HoursJob) {
    if (!j.ready) j.resolve(j);
    j.rt.dispose();
    this.jobs.delete(j.key);
    useSunJobs.getState().report(j.key, null);
  }

  /** Draw the buildings as built, or the scenario's. */
  private useScene(base: boolean) {
    const want = base || !this.scenKey ? "base" : "scen";
    if (want === this.shownScene) return;
    this.shownScene = want;
    for (const m of this.baseMeshes) m.visible = want === "base";
    for (const m of this.scenMeshes) m.visible = want === "scen";
    this.sunAt = "";
  }

  // ---------------------------------------------------------------- the frame

  /** Called every frame (SunTool): answer spot questions, then a few steps of the first waiting day (or year). */
  tick() {
    if (this.disposed || !this.isSettled) return; // the canopy first: no map is made without its trees
    if (!this.tasks.length && !this.order.length && !this.solarOrder.length) return;
    const tasks = this.tasks;
    this.tasks = [];
    for (const t of tasks) t.run();
    let budget = STEPS_PER_FRAME;
    while (budget > 0 && this.order.length) {
      const job = this.jobs.get(this.order[0]);
      if (!job) {
        this.order.shift();
        continue;
      }
      if (job.done < job.dirs.length) {
        this.stepJob(job);
        budget--;
      }
      if (job.done >= job.dirs.length) {
        job.ready = true;
        this.order.shift();
        useSunJobs.getState().report(job.key, 1);
        job.resolve(job);
      } else useSunJobs.getState().report(job.key, Math.max(0, job.done) / Math.max(1, job.dirs.length));
    }
    budget += SOLAR_EXTRA;
    while (budget > 0 && this.solarOrder.length) {
      const job = this.solarJobs.get(this.solarOrder[0]);
      if (!job) {
        this.solarOrder.shift();
        continue;
      }
      if (job.done < job.steps.length) {
        this.stepSolar(job);
        budget--;
      }
      if (job.done >= job.steps.length) {
        job.ready = true;
        this.solarOrder.shift();
        useSunJobs.getState().report(job.key, 1);
        job.resolve(job);
      } else useSunJobs.getState().report(job.key, Math.max(0, job.done) / Math.max(1, job.steps.length));
    }
  }

  dispose() {
    this.disposed = true;
    // whoever waits gets an answer (null: the engine is gone, e.g. the model closed)
    for (const t of this.tasks) t.cancel();
    this.tasks = [];
    for (const j of this.jobs.values()) if (!j.ready) j.resolve(j);
    for (const j of this.solarJobs.values()) if (!j.ready) j.resolve(j);
    for (const j of this.jobs.values()) {
      j.rt.dispose();
      useSunJobs.getState().report(j.key, null);
    }
    for (const j of this.solarJobs.values()) {
      for (const rt of [...j.rts, j.out]) rt.dispose();
      useSunJobs.getState().report(j.key, null);
    }
    this.jobs.clear();
    this.solarJobs.clear();
    this.order = [];
    this.solarOrder = [];
    this.heightRT?.dispose();
    this.heightBaseRT?.dispose();
    for (const m of this.scenMeshes) if (m.userData.own) m.geometry.dispose();
    for (const rt of [this.sunRT, this.canopyRT]) {
      rt.dispose();
      rt.depthTexture?.dispose();
    }
    for (const c of this.canopyScene.children) if ((c as THREE.InstancedMesh).isInstancedMesh && !this.fallbackTrees.includes(c as THREE.Mesh)) (c as THREE.InstancedMesh).geometry.dispose();
    for (const m of this.heightMats) m?.dispose();
    this.depthMat.dispose();
    this.accum.dispose();
    this.accumW.dispose();
    this.combineMat.dispose();
    this.point.dispose();
    this.sample.dispose();
    this.quad.geometry.dispose();
  }
}


export type SolarSpot = { months: { direct: number; diffuse: number; total: number }[]; svf: number; year: number; job: SolarJob };

// ---------------------------------------------------------------- the one engine (the open model's)

let engine: ShadowEngine | null = null;
let waiting: ((e: ShadowEngine) => void)[] = [];

export function setShadowEngine(e: ShadowEngine | null) {
  engine = e;
  if (e) {
    for (const w of waiting) w(e);
    waiting = [];
  }
}
export const shadowEngine = () => engine;
/** The engine for a model, once SunTool has made it. */
export function whenShadowEngine(): Promise<ShadowEngine> {
  return engine ? Promise.resolve(engine) : new Promise((r) => waiting.push(r));
}

/** A building mesh's geometry without some buildings' triangles (shares its attributes); the same geometry when none
 *  of them is in it. */
function withoutFeatures(g: THREE.BufferGeometry, out: Set<number>): THREE.BufferGeometry {
  const f = g.attributes.featureId;
  if (!f || !out.size) return g;
  const idx = g.index;
  const n = idx ? idx.count : g.attributes.position.count;
  const keep: number[] = [];
  let dropped = false;
  for (let t = 0; t + 2 < n; t += 3) {
    const a = idx ? idx.getX(t) : t;
    if (out.has(Math.round(f.getX(a)))) {
      dropped = true;
      continue;
    }
    keep.push(a, idx ? idx.getX(t + 1) : t + 1, idx ? idx.getX(t + 2) : t + 2);
  }
  if (!dropped) return g;
  const c = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(g.attributes)) c.setAttribute(name, attr);
  c.setIndex(keep);
  return c;
}
