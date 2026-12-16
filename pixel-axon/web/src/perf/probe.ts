// Frame-time probe for web/tools/perf.mjs (plan A1). Only with ?perf=1: Scene mounts <PerfProbe> and this file sets
// window.axonPerf. Nothing here runs, or costs anything, without the flag.
//
//   axonPerf.start()            clear the counters and start a sample
//   axonPerf.stop()             end it and return the summary (see Summary)
//   axonPerf.snapshot()         the cold-load times and the camera, without touching the sample
//   axonPerf.buildings(n)       screen points (CSS px, canvas-relative) of the n tallest buildings' roofs in view
//   axonPerf.find(re)           the same for the first building whose name matches
//   axonPerf.play()             the explode loop 0 -> 1 -> 0 (Scene registers it)
//
// Frame times come from requestAnimationFrame (what the screen shows, main-thread stalls included); "drawn" counts the
// frames R3F actually rendered (useFrame ran), so an idle demand loop shows 0. GPU times use
// EXT_disjoint_timer_query_webgl2 where the browser exposes it: each gl.render is timed and labelled (shadow map,
// main scene, pick pass, everything else = post and helpers). React commits come from a devtools-hook stub that
// perf.mjs installs before the page loads (window.__axonCommits).
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect } from "react";
import * as THREE from "three";
import type { LoadedModel } from "../model/load";
import { useSun } from "../model/tools/sunStore";
import { useStore } from "../state";

export const perfOn = typeof location !== "undefined" && new URLSearchParams(location.search).get("perf") === "1";

type Label = "shadow" | "main" | "pick" | "other";
const LABELS: Label[] = ["shadow", "main", "pick", "other"];

export type Summary = {
  ms: number;
  vsyncs: number; // rAF callbacks seen
  drawn: number; // frames R3F rendered
  dt: { p50: number; p95: number; p99: number; max: number; over25: number; over50: number }; // between rAF callbacks, ms
  drawnDt: { p50: number; p95: number; p99: number; max: number; over25: number; over33: number; over50: number }; // between drawn frames while drawing, ms
  cpu: { p50: number; p95: number; max: number }; // useFrame start to the end of the last gl.render, ms
  calls: { avg: number; max: number };
  triangles: { avg: number; max: number };
  memory: { geometries: number; textures: number; jsHeapMB: number | null };
  dpr: number;
  gpu: Record<Label, { avg: number; p95: number; frames: number }> | null; // ms per drawn frame that had that pass
  longTasks: { count: number; totalMs: number; maxMs: number };
  commits: Record<string, number> | null; // per React renderer (1 = DOM, 2 = R3F, as injected)
  pin: { clicks: number; framesToHighlight: number[] }; // drawn frames from pointerup to the frame drawn with uPin set
};

const pct = (a: number[], p: number) => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};
const r2 = (x: number) => Math.round(x * 100) / 100;

const S = {
  on: false,
  t0: 0,
  raf: 0,
  lastVsync: 0,
  vsyncDt: [] as number[],
  lastDrawn: 0,
  drawnDt: [] as number[],
  drawn: 0,
  cpu: [] as number[],
  calls: [] as number[],
  tris: [] as number[],
  gpu: Object.fromEntries(LABELS.map((l) => [l, [] as number[]])) as Record<Label, number[]>,
  longTasks: [] as number[],
  commits0: {} as Record<string, number>,
  pinClicks: 0,
  pinFrames: [] as number[],
};
const load = { firstFrame: -1, firstModel: -1, modelIn: -1, notLookBusy: -1 };
let gl: THREE.WebGLRenderer | null = null;
let model: LoadedModel | null = null;
let camera: THREE.Camera | null = null;
const actions: { play?: () => void } = {};

/** Scene hands its actions over (the explode loop), so the probe needs no import of Scene. */
export function registerPerf(a: typeof actions) {
  Object.assign(actions, a);
}

const commits = () => (window as unknown as { __axonCommits?: Record<string, number> }).__axonCommits ?? null;

function vsync(t: number) {
  if (!S.on) return;
  if (S.lastVsync) S.vsyncDt.push(t - S.lastVsync);
  S.lastVsync = t;
  S.raf = requestAnimationFrame(vsync);
}

if (perfOn && typeof PerformanceObserver !== "undefined") {
  try {
    new PerformanceObserver((list) => {
      if (!S.on) return;
      for (const e of list.getEntries()) S.longTasks.push(e.duration);
    }).observe({ type: "longtask", buffered: false });
  } catch {
    /* no long-task timing here */
  }
}

// ---- GPU timer queries: one query open at a time (WebGL2 does not nest them), so a nested render (the shadow map
// inside the main render) closes the outer query and reopens it afterwards; the pieces add up per label per frame.
type Gpu = {
  ctx: WebGL2RenderingContext;
  ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };
  stack: Label[];
  open: { q: WebGLQuery; label: Label } | null;
  pending: { q: WebGLQuery; label: Label; frame: number }[];
  frames: Map<number, Record<Label, number>>;
  frame: number;
};
let gpu: Gpu | null = null;

function gpuOpen(label: Label) {
  if (!gpu) return;
  const q = gpu.ctx.createQuery();
  if (!q) return;
  gpu.ctx.beginQuery(gpu.ext.TIME_ELAPSED_EXT, q);
  gpu.open = { q, label };
}
function gpuClose() {
  if (!gpu?.open) return;
  gpu.ctx.endQuery(gpu.ext.TIME_ELAPSED_EXT);
  gpu.pending.push({ ...gpu.open, frame: gpu.frame });
  gpu.open = null;
}
function gpuPush(label: Label) {
  if (!gpu || !S.on) return;
  gpuClose();
  gpu.stack.push(label);
  gpuOpen(label);
}
function gpuPop() {
  if (!gpu || !gpu.stack.length) return;
  gpuClose();
  gpu.stack.pop();
  const outer = gpu.stack[gpu.stack.length - 1];
  if (outer) gpuOpen(outer);
}
function gpuPoll() {
  if (!gpu) return;
  const { ctx, ext } = gpu;
  const disjoint = ctx.getParameter(ext.GPU_DISJOINT_EXT);
  const keep: Gpu["pending"] = [];
  for (const p of gpu.pending) {
    if (!ctx.getQueryParameter(p.q, ctx.QUERY_RESULT_AVAILABLE)) {
      keep.push(p);
      continue;
    }
    const ns = ctx.getQueryParameter(p.q, ctx.QUERY_RESULT) as number;
    ctx.deleteQuery(p.q);
    if (disjoint) continue;
    const f = gpu.frames.get(p.frame) ?? { shadow: 0, main: 0, pick: 0, other: 0 };
    f[p.label] += ns / 1e6;
    gpu.frames.set(p.frame, f);
  }
  gpu.pending = keep;
}

let frameStart = 0;
let lastRenderEnd = 0;
let pinUp = -1; // drawn-frame count at the last pointerup on the canvas
let pinWatch = false;

function instrument(r: THREE.WebGLRenderer) {
  const ctx = r.getContext() as WebGL2RenderingContext;
  const ext = ctx.getExtension("EXT_disjoint_timer_query_webgl2") as Gpu["ext"] | null;
  if (ext && new URLSearchParams(location.search).get("gpu") !== "0") gpu = { ctx, ext, stack: [], open: null, pending: [], frames: new Map(), frame: 0 };
  const render = r.render.bind(r);
  r.render = (scene: THREE.Object3D, cam: THREE.Camera) => {
    const main = scene === mainScene;
    const label: Label = main ? (cam.layers.mask === 1 << 7 ? "pick" : "main") : "other";
    gpuPush(label);
    render(scene, cam);
    gpuPop();
    lastRenderEnd = performance.now();
  };
  const sm = r.shadowMap as unknown as { render: (...a: unknown[]) => void };
  const shadow = sm.render.bind(sm);
  sm.render = (...a: unknown[]) => {
    gpuPush("shadow");
    shadow(...a);
    gpuPop();
  };
  r.info.autoReset = false;
}
let mainScene: THREE.Scene | null = null;

function project(p: THREE.Vector3): { x: number; y: number; z: number } | null {
  if (!camera || !gl) return null;
  const v = p.clone().project(camera);
  const r = gl.domElement.getBoundingClientRect();
  if (Math.abs(v.x) > 0.95 || Math.abs(v.y) > 0.95) return null;
  const x = r.left + ((v.x + 1) / 2) * r.width;
  const y = r.top + ((1 - v.y) / 2) * r.height;
  // the canvas runs under the floating panels: a point under one is not on the stage (a click there hits the panel)
  const pad = useStore.getState().stagePad;
  if (x < r.left + pad.left + 8 || x > r.right - pad.right - 8 || y > r.bottom - pad.bottom - 8) return null;
  return { x, y, z: v.z };
}

/** Each building's roof centre (model mode, assembled): the mean x, z of its vertices, at its top. */
let roofs: THREE.Vector3[] | null = null;
function roofPoints(): THREE.Vector3[] {
  if (roofs || !model) return roofs ?? [];
  const n = model.buildings.length;
  const sx = new Float64Array(n);
  const sz = new Float64Array(n);
  const c = new Float64Array(n);
  const top = new Float64Array(n).fill(-1e9);
  for (const m of model.features) {
    const p = m.geometry.attributes.position;
    const f = m.geometry.attributes.featureId;
    for (let i = 0; i < p.count; i++) {
      const id = Math.round(f.getX(i));
      if (id < 0 || id >= n) continue;
      sx[id] += p.getX(i);
      sz[id] += p.getZ(i);
      c[id]++;
      top[id] = Math.max(top[id], p.getY(i));
    }
  }
  const root = model.layers[0]?.group.parent;
  root?.updateWorldMatrix(true, false);
  roofs = Array.from({ length: n }, (_, i) => {
    const v = new THREE.Vector3(c[i] ? sx[i] / c[i] : 0, c[i] ? top[i] - 0.5 : -1e6, c[i] ? sz[i] / c[i] : 0);
    if (root) v.applyMatrix4(root.matrixWorld);
    return v;
  });
  return roofs;
}

function summary(): Summary {
  const ms = performance.now() - S.t0;
  const dtS = S.vsyncDt;
  const dd = S.drawnDt.filter((x) => x < 1000); // gaps between bursts of drawing are idle time, not frames
  let g: Summary["gpu"] = null;
  if (gpu) {
    gpuPoll();
    g = {} as NonNullable<Summary["gpu"]>;
    for (const l of LABELS) {
      const a = [...gpu.frames.values()].map((f) => f[l]).filter((x) => x > 0);
      g[l] = { avg: r2(a.reduce((x, y) => x + y, 0) / Math.max(1, a.length)), p95: r2(pct(a, 95)), frames: a.length };
    }
  }
  const c1 = commits();
  const dc: Record<string, number> | null = c1 ? {} : null;
  if (c1 && dc) for (const k of Object.keys(c1)) dc[k] = c1[k] - (S.commits0[k] ?? 0);
  const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  return {
    ms: Math.round(ms),
    vsyncs: dtS.length + 1,
    drawn: S.drawn,
    dt: { p50: r2(pct(dtS, 50)), p95: r2(pct(dtS, 95)), p99: r2(pct(dtS, 99)), max: r2(Math.max(0, ...dtS)), over25: dtS.filter((x) => x > 25).length, over50: dtS.filter((x) => x > 50).length },
    drawnDt: {
      p50: r2(pct(dd, 50)),
      p95: r2(pct(dd, 95)),
      p99: r2(pct(dd, 99)),
      max: r2(Math.max(0, ...dd)),
      over25: dd.filter((x) => x > 25).length,
      over33: dd.filter((x) => x > 33.4).length,
      over50: dd.filter((x) => x > 50).length,
    },
    cpu: { p50: r2(pct(S.cpu, 50)), p95: r2(pct(S.cpu, 95)), max: r2(Math.max(0, ...S.cpu)) },
    calls: { avg: Math.round(S.calls.reduce((a, b) => a + b, 0) / Math.max(1, S.calls.length)), max: Math.max(0, ...S.calls) },
    triangles: { avg: Math.round(S.tris.reduce((a, b) => a + b, 0) / Math.max(1, S.tris.length)), max: Math.max(0, ...S.tris) },
    memory: { geometries: gl?.info.memory.geometries ?? 0, textures: gl?.info.memory.textures ?? 0, jsHeapMB: heap ? Math.round(heap.usedJSHeapSize / 1e6) : null },
    dpr: gl?.getPixelRatio() ?? 0,
    gpu: g,
    longTasks: { count: S.longTasks.length, totalMs: Math.round(S.longTasks.reduce((a, b) => a + b, 0)), maxMs: Math.round(Math.max(0, ...S.longTasks)) },
    commits: dc,
    pin: { clicks: S.pinClicks, framesToHighlight: S.pinFrames },
  };
}

const api = {
  start() {
    cancelAnimationFrame(S.raf);
    Object.assign(S, { on: true, t0: performance.now(), lastVsync: 0, vsyncDt: [], lastDrawn: 0, drawnDt: [], drawn: 0, cpu: [], calls: [], tris: [], longTasks: [], pinClicks: 0, pinFrames: [] });
    for (const l of LABELS) S.gpu[l] = [];
    if (gpu) gpu.frames.clear();
    S.commits0 = { ...(commits() ?? {}) };
    S.raf = requestAnimationFrame(vsync);
  },
  stop(): Summary {
    const out = summary();
    S.on = false;
    cancelAnimationFrame(S.raf);
    return out;
  },
  snapshot() {
    const c = camera as THREE.OrthographicCamera | null;
    return { load, zoom: c?.zoom ?? null, dpr: gl?.getPixelRatio() ?? 0, gpuTimer: !!gpu, drawnTotal: drawnTotal };
  },
  buildings(n = 10) {
    if (!model) return [];
    const pts = roofPoints();
    const order = model.buildings.map((b, i) => [b.height_m ?? 0, i] as const).sort((a, b) => b[0] - a[0]);
    const out: { i: number; name: string | null; x: number; y: number }[] = [];
    for (const [, i] of order) {
      const p = project(pts[i]);
      if (!p) continue;
      if (out.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < 40)) continue;
      out.push({ i, name: model.buildings[i].name ?? null, x: p.x, y: p.y });
      if (out.length >= n) break;
    }
    return out;
  },
  find(re: string) {
    if (!model) return null;
    const rx = new RegExp(re, "i");
    const i = model.buildings.findIndex((b) => rx.test(b.name ?? ""));
    if (i < 0) return null;
    const p = project(roofPoints()[i]);
    return p ? { i, name: model.buildings[i].name, ...p } : null;
  },
  play() {
    actions.play?.();
  },
  /** Knock down and rebuild (edit/scenarioStore), for the scripted checks: take building i down, rebuild on its lot,
   *  undo the last change, or clear the scenario. */
  async edit(op: "demolish" | "rebuild" | "undo" | "clear", i = 0, floors = 12) {
    const e = await import("../edit/scenarioStore");
    if (op === "demolish") e.demolish(i);
    else if (op === "rebuild") e.addBuild({ k: "build", id: `perf-${i}`, lot: i, base: "lot", floors, f2f: 3.5, setbacks: [], use: "mixed" });
    else if (op === "undo") e.undo();
    else e.clearAll();
    return e.useEdit.getState().ops.length;
  },
  /** The index of the first building whose name or address matches. */
  index(re: string) {
    if (!model) return -1;
    const rx = new RegExp(re, "i");
    return model.buildings.findIndex((b) => rx.test(b.name ?? "") || rx.test(b.address ?? ""));
  },
  /** The sun tool's day play (the tool must be open). */
  async sunPlay(on: boolean) {
    useSun.getState().set({ playing: on, playMode: "day", view: "time" });
    return true;
  },
};

let drawnTotal = 0;
if (perfOn) (window as unknown as { axonPerf: typeof api }).axonPerf = api;

/** Mounted in the Canvas with ?perf=1: per-frame counters and the cold-load marks. */
export function PerfProbe({ model: m }: { model: LoadedModel | null }) {
  const three = useThree();
  model = m;
  camera = three.camera;
  useEffect(() => {
    gl = three.gl;
    mainScene = three.scene;
    if (!(gl as unknown as { axonPerf?: boolean }).axonPerf) {
      (gl as unknown as { axonPerf?: boolean }).axonPerf = true;
      instrument(gl);
    }
    const el = gl.domElement;
    const up = () => {
      pinUp = drawnTotal;
      pinWatch = true;
      if (S.on) S.pinClicks++;
    };
    el.addEventListener("pointerup", up);
    return () => el.removeEventListener("pointerup", up);
  }, [three.gl, three.scene]);
  useEffect(() => {
    roofs = null;
  }, [m]);
  // first in every frame: the last frame's totals, then reset
  useFrame(() => {
    const now = performance.now();
    if (!gl) return;
    drawnTotal++;
    const s = useStore.getState();
    if (load.firstFrame < 0) load.firstFrame = Math.round(now);
    if (load.firstModel < 0 && s.mode === "model" && s.modelIn > 0.001) load.firstModel = Math.round(now);
    if (load.modelIn < 0 && s.modelIn > 0.999) load.modelIn = Math.round(now);
    if (load.notLookBusy < 0 && load.modelIn >= 0 && !s.lookBusy) load.notLookBusy = Math.round(now);
    // the pinned highlight: drawn in this frame if the uniform already holds the pin
    if (pinWatch && model && s.pinned != null && model.feature.uPin.value === s.pinned) {
      pinWatch = false;
      if (S.on) S.pinFrames.push(drawnTotal - pinUp);
    } else if (pinWatch && drawnTotal - pinUp > 30) pinWatch = false; // a click on nothing
    if (S.on) {
      // (a render outside the frame loop, like the pick buffer's, is not this frame's work)
      if (frameStart && lastRenderEnd > frameStart && lastRenderEnd - frameStart < 100) S.cpu.push(lastRenderEnd - frameStart);
      if (S.lastDrawn) S.drawnDt.push(now - S.lastDrawn);
      S.lastDrawn = now;
      S.drawn++;
      S.calls.push(gl.info.render.calls);
      S.tris.push(gl.info.render.triangles);
    }
    gl.info.reset();
    frameStart = now;
    if (gpu) {
      gpu.frame++;
      gpuPoll();
    }
  }, -1000);
  return null;
}
