// The traffic layer inside the 3D scene (plan C2): vehicles, SEPTA buses, people and bikes moving on the street
// network, from the simulation worker (sim.worker.ts). Mounted by ModelTools; draws nothing while traffic is off.
//
// The clock is the sun tool's (useSun). While traffic plays at 1-8x, the worker runs the live simulation and is the
// clock's source (it writes the minutes back a few times a second); a clock moved by hand restarts the street at that
// time. While the sun tool plays its day (or year), or on a slow machine, the worker switches to the stateless flow
// mode, which any clock jump suits.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { LoadedModel } from "../model/load";
import { nightness, sunStrength } from "../model/tools/sun";
import { geoOf, sunAtClock } from "../model/tools/sunMath";
import { useSun } from "../model/tools/sunStore";
import { useStore } from "../state";
import {
  type AgentClass,
  type AgentUniforms,
  agentMaterial,
  agentUniforms,
  attachSnapshots,
  beamMaterial,
  bikeGeometry,
  blobMaterial,
  busGeometry,
  carGeometry,
  personGeometry,
  quadGeometry,
  type Snapshots,
  snapshots,
} from "./agents";
import { _setEngine } from "./api";
import { loadMobility, type MobilityNet } from "./data";
import { BUS_SLOTS, type FromWorker, type Snapshot, type ToWorker } from "./protocol";
import { useTraffic } from "./store";

// The frame loop's hold (scene/frameloop.ts, the smoothness work), when that module is in this build: the layer keeps
// frames coming while agents move.
const frameloop = import.meta.glob<{ keepAwake?: (id: string, on: boolean) => void; wake?: (frames?: number) => void }>("../scene/frameloop.ts", { eager: true });
const keepAwake = Object.values(frameloop)[0]?.keepAwake ?? null;
const wake = Object.values(frameloop)[0]?.wake ?? null;

/** Hold the frame loop while traffic is on and its network is in (the loop draws only on demand, and useFrame does
 *  not run while it sleeps, so this is set from the store, not from a frame). Agents also wake it per snapshot. */
function holdFrames() {
  const t = useTraffic.getState();
  const s = useStore.getState();
  keepAwake?.("traffic", t.on && t.net != null && s.mode === "model");
}
useTraffic.subscribe(holdFrames);
useStore.subscribe((s, p) => {
  if (s.mode !== p.mode) holdFrames();
});

// handles for the browser checks (dev server, or ?perf=1)
if (typeof window !== "undefined" && (import.meta.env.DEV || new URLSearchParams(location.search).get("perf") === "1"))
  Object.assign(window, { __traffic: useTraffic, __sun: useSun });

/** Zoom (screen px per metre) above which people show, bikes show, and cars get their detailed shape. */
const LOD = { ped: 2.2, bike: 1.5, carDetail: 2.6 };

type Rig = {
  group: THREE.Group;
  snaps: { veh: Snapshots; ped: Snapshots; bike: Snapshots };
  U: Record<AgentClass, AgentUniforms>;
  meshes: Record<AgentClass, THREE.InstancedMesh>;
  blobs: Record<AgentClass, THREE.InstancedMesh>;
  beams: THREE.InstancedMesh;
  car: { near: THREE.BufferGeometry; far: THREE.BufferGeometry };
  sel: THREE.LineSegments;
  counted: THREE.LineSegments;
  flip: { veh: number; ped: number; bike: number };
  used: { veh: [number, number]; ped: [number, number]; bike: [number, number]; bus: [number, number] };
  arrived: number;
  interval: number;
  caps: { veh: number; ped: number; bike: number };
  dispose: () => void;
};

function buildRig(net: MobilityNet, caps: { veh: number; ped: number; bike: number }): Rig {
  const group = new THREE.Group();
  group.name = "traffic";
  group.visible = false;
  const snaps = { veh: snapshots(caps.veh + BUS_SLOTS), ped: snapshots(caps.ped), bike: snapshots(caps.bike) };
  const U = { veh: agentUniforms(net.half, -1), bus: agentUniforms(net.half, 1), ped: agentUniforms(net.half), bike: agentUniforms(net.half) };
  const of: Record<AgentClass, Snapshots> = { veh: snaps.veh, bus: snaps.veh, ped: snaps.ped, bike: snaps.bike };
  const car = { near: carGeometry(true), far: carGeometry(false) };
  attachSnapshots(car.near, snaps.veh);
  attachSnapshots(car.far, snaps.veh);
  const geos: Record<AgentClass, THREE.BufferGeometry> = { veh: car.near, bus: busGeometry(), ped: personGeometry(), bike: bikeGeometry() };
  const owned: { dispose: () => void }[] = [car.far];
  const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number, order = 0) => {
    const mesh = new THREE.InstancedMesh(g, m, n);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.renderOrder = order;
    owned.push(g, m);
    group.add(mesh);
    return mesh;
  };
  const meshes = {} as Record<AgentClass, THREE.InstancedMesh>;
  const blobs = {} as Record<AgentClass, THREE.InstancedMesh>;
  for (const c of ["veh", "bus", "ped", "bike"] as AgentClass[]) {
    if (c !== "veh") attachSnapshots(geos[c], of[c]);
    const bq = quadGeometry();
    attachSnapshots(bq, of[c]);
    blobs[c] = inst(bq, blobMaterial(c, U[c]), of[c].cap, 1);
    meshes[c] = inst(geos[c], agentMaterial(c, U[c]), of[c].cap, 2);
    meshes[c].receiveShadow = true;
  }
  const bg = quadGeometry();
  attachSnapshots(bg, snaps.veh);
  const beamU = agentUniforms(net.half, -2); // -2: any kind (cars and buses)
  const beams = inst(bg, beamMaterial(beamU), snaps.veh.cap, 3);
  (U as Record<string, AgentUniforms>).beam = beamU;

  const lineMat = (color: string, opacity: number) =>
    new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false });
  const sel = new THREE.LineSegments(new THREE.BufferGeometry(), lineMat("#7c3aed", 1));
  sel.renderOrder = 20;
  sel.frustumCulled = false;
  const counted = new THREE.LineSegments(countedGeometry(net), lineMat("#7c3aed", 0.85));
  counted.renderOrder = 19;
  counted.frustumCulled = false;
  counted.visible = false;
  group.add(sel, counted);
  owned.push(sel.geometry, sel.material as THREE.Material, counted.geometry, counted.material as THREE.Material);
  return {
    group,
    snaps,
    U,
    meshes,
    blobs,
    beams,
    car,
    sel,
    counted,
    flip: { veh: 0, ped: 0, bike: 0 },
    used: { veh: [0, 0], ped: [0, 0], bike: [0, 0], bus: [0, 0] },
    arrived: 0,
    interval: 100,
    caps,
    dispose: () => owned.forEach((o) => o.dispose()),
  };
}

/** Line segments along every lane of the given links, lifted a little off the road. */
function laneLines(net: MobilityNet, links: number[]): THREE.BufferGeometry {
  const p: number[] = [];
  for (const l of links)
    for (let s = net.linkLane0[l]; s < net.linkLane0[l + 1]; s++)
      for (let i = net.segStart[s]; i < net.segStart[s + 1] - 1; i++)
        p.push(net.pts[i * 3], net.pts[i * 3 + 1] + 0.35, net.pts[i * 3 + 2], net.pts[i * 3 + 3], net.pts[i * 3 + 4] + 0.35, net.pts[i * 3 + 5]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  return g;
}

/** The streets with a measured vehicle count (DVRPC), for the "counted streets" view. */
function countedGeometry(net: MobilityNet): THREE.BufferGeometry {
  const links: number[] = [];
  for (let l = 0; l < net.nLinks; l++) if (net.volFlag[l * 3] > 0) links.push(l);
  return laneLines(net, links);
}

/** The link nearest a spot on the ground (model space), within max metres; -1 none. */
export function nearestLink(net: MobilityNet, x: number, z: number, max = 14): number {
  let best = -1;
  let bd = max * max;
  for (let s = 0; s < net.nLanes; s++) {
    const a = net.segStart[s];
    const b = net.segStart[s + 1];
    for (let i = a; i < b - 1; i++) {
      const x0 = net.pts[i * 3];
      const z0 = net.pts[i * 3 + 2];
      const dx = net.pts[i * 3 + 3] - x0;
      const dz = net.pts[i * 3 + 5] - z0;
      const L = dx * dx + dz * dz;
      const t = L > 0 ? Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / L)) : 0;
      const d = (x0 + dx * t - x) ** 2 + (z0 + dz * t - z) ** 2;
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
  }
  if (best < 0) return -1;
  for (let l = 0; l < net.nLinks; l++) if (best >= net.linkLane0[l] && best < net.linkLane0[l + 1]) return l;
  return -1;
}

const dayBits = (date: string) => {
  const d = new Date(`${date}T12:00:00Z`).getUTCDay();
  return d === 0 ? 4 : d === 6 ? 2 : 1;
};

export function MobilityLayer({ model }: { model: LoadedModel; size: number }) {
  const on = useTraffic((s) => s.on);
  const net = useTraffic((s) => s.net);
  const caps = useTraffic((s) => s.caps);
  const { camera, invalidate } = useThree();
  const ground = model.layers.find((l) => l.info.id === "ground") ?? model.layers[0];
  const geo = useMemo(() => geoOf(model.ref.info), [model]);

  // picking the Traffic tool turns the layer on (it stays on with other tools; its switch turns it off)
  useEffect(() => {
    if (useStore.getState().tool === "traffic") useTraffic.getState().set({ on: true });
    return useStore.subscribe((s, p) => {
      if (s.tool === "traffic" && p.tool !== "traffic") useTraffic.getState().set({ on: true });
    });
  }, []);

  // the pack, once traffic is first turned on
  useEffect(() => {
    if (!on) return;
    const st = useTraffic.getState();
    if (st.net || st.data === "loading") return;
    st.set({ data: "loading" });
    loadMobility(model.ref.base).then((n) => useTraffic.getState().set({ net: n, data: n ? "ready" : "missing" }));
  }, [on, model]);

  const rig = useMemo(() => (net ? buildRig(net, caps) : null), [net, caps]);
  useEffect(() => {
    if (!rig) return;
    ground.group.add(rig.group);
    return () => {
      ground.group.remove(rig.group);
      rig.dispose();
    };
  }, [rig, ground]);

  // the worker: up while traffic is on
  const worker = useRef<Worker | null>(null);
  const sent = useRef({ key: "", at: 0, written: -1, wroteAt: 0, storeAt: 0, slowSince: 0 });
  useEffect(() => {
    if (!on || !net || !rig) return;
    const w = new Worker(new URL("./sim.worker.ts", import.meta.url), { type: "module" });
    worker.current = w;
    const listeners = new Set<(m: FromWorker) => void>();
    const onSnap = (m: Snapshot) => {
      const now = performance.now();
      rig.interval = rig.arrived ? Math.min(250, Math.max(60, now - rig.arrived)) : 100;
      rig.arrived = now;
      for (const k of ["veh", "ped", "bike"] as const) {
        const s = rig.snaps[k];
        const src = m[k];
        const into = rig.flip[k] === 0 ? s.a : s.b; // the older becomes the newer
        if (src.length === into.array.length) (into.array as Float32Array).set(src);
        into.needsUpdate = true;
        rig.flip[k] = 1 - rig.flip[k];
        rig.used[k] = [rig.used[k][1], m.used[k]];
      }
      rig.used.bus = [rig.used.bus[1], m.used.bus];
      const bufs = [m.veh.buffer, m.ped.buffer, m.bike.buffer] as ArrayBuffer[];
      w.postMessage({ type: "return", bufs } satisfies ToWorker, bufs);
      const tr = useTraffic.getState();
      const r = sent.current;
      // the worker's clock is the clock while the live simulation plays
      if (m.mode === "sim" && tr.playing && !useSun.getState().playing && now - r.wroteAt > 240) {
        const minutes = m.t / 60;
        r.written = minutes;
        r.wroteAt = now;
        useSun.getState().set({ minutes });
      }
      // a machine too slow for the live simulation falls back to flow (auto mode)
      if (m.mode === "sim" && tr.mode === "auto" && m.stepMs > 8) {
        if (!r.slowSince) r.slowSince = now;
        else if (now - r.slowSince > 3000) tr.set({ slow: true });
      } else r.slowSince = 0;
      if (now - r.storeAt > 500 || tr.running !== m.mode) {
        r.storeAt = now;
        tr.set({ running: m.mode, alive: m.alive, oneIn: m.oneIn, stepMs: m.stepMs });
      }
      invalidate();
      wake?.(2);
    };
    w.onmessage = (ev: MessageEvent<FromWorker>) => {
      const m = ev.data;
      if (m.type === "snap") onSnap(m);
      else if (m.type === "ready") _setEngine({ post: (x) => w.postMessage(x), on: (f) => (listeners.add(f), () => listeners.delete(f)) });
      for (const f of listeners) f(m);
    };
    w.onerror = (e) => console.warn("traffic worker:", e.message);
    w.postMessage({ type: "init", net } satisfies ToWorker);
    sent.current.key = "";
    return () => {
      _setEngine(null);
      w.terminate();
      worker.current = null;
      rig.arrived = 0;
      useTraffic.getState().set({ running: null, alive: { veh: 0, ped: 0, bike: 0, bus: 0 } });
    };
  }, [on, net, rig, invalidate]);

  // a click on the ground near a street opens its readout
  useEffect(() => {
    if (!net) return;
    return useStore.subscribe((s, p) => {
      if (s.probe === p.probe || !s.probe || !useTraffic.getState().on) return;
      const l = nearestLink(net, s.probe.x, s.probe.z);
      useTraffic.getState().set({ link: l >= 0 ? l : null });
      if (l >= 0) useStore.getState().set({ detail: "traffic" });
    });
  }, [net]);

  // the selected street's outline
  const link = useTraffic((s) => s.link);
  useEffect(() => {
    if (!rig || !net) return;
    const links: number[] = [];
    if (link != null) for (let l = 0; l < net.nLinks; l++) if (net.linkEdge[l] === net.linkEdge[link]) links.push(l);
    rig.sel.geometry.dispose();
    rig.sel.geometry = laneLines(net, links);
    invalidate();
  }, [rig, net, link, invalidate]);

  const lit = useRef({ key: "", night: 0, day: 1 });
  useEffect(() => {
    holdFrames();
    return () => keepAwake?.("traffic", false);
  }, []);
  useFrame(() => {
    if (!rig) return;
    const s = useStore.getState();
    const tr = useTraffic.getState();
    const sun = useSun.getState();
    const gi = model.layers.indexOf(ground);
    const visible = tr.on && s.mode === "model" && s.modelIn > 0.5 && !s.real && s.modelVisible[gi] !== false;
    rig.group.visible = visible;
    const w = worker.current;
    if (!w) return;

    // the clock and what to run, to the worker when it changes (flow: a few times a second while the clock moves)
    const now = performance.now();
    const r = sent.current;
    const fast = sun.playing;
    const mode = tr.mode === "flow" || fast || (tr.mode === "auto" && tr.slow) ? "flow" : "sim";
    const speed = mode === "sim" && tr.playing ? tr.speed : 0;
    const moved = r.written >= 0 && Math.abs(sun.minutes - r.written) > 0.05;
    const key = `${mode}|${speed}|${JSON.stringify(tr.show)}|${tr.caps.veh},${tr.caps.ped},${tr.caps.bike}|${sun.date}`;
    const jump = mode === "sim" && (moved || r.written < 0);
    if (key !== r.key || jump || (mode === "flow" && now - r.at > 120 && Math.abs(sun.minutes - r.written) > 1e-3)) {
      w.postMessage({ type: "clock", t: sun.minutes * 60, speed, mode, show: tr.show, caps: tr.caps, jump, days: dayBits(sun.date) } satisfies ToWorker);
      r.key = key;
      r.at = now;
      r.written = sun.minutes;
    }
    if (!visible) return;

    // blend between the last two snapshots
    const alpha = rig.arrived ? Math.min(1, (now - rig.arrived) / rig.interval) : 1;
    // the light: night from the sun's height at the clock (the same rule the buildings' lights use)
    const lk = `${sun.date}|${Math.round(sun.minutes)}`;
    if (geo && lk !== lit.current.key) {
      const pos = sunAtClock(sun.date, sun.minutes, geo);
      lit.current = { key: lk, night: nightness(pos.el), day: sunStrength(pos.el) };
    }
    for (const [k, u] of Object.entries(rig.U)) {
      const src = k === "ped" ? "ped" : k === "bike" ? "bike" : "veh";
      u.uAlpha.value = alpha;
      u.uFlip.value = rig.flip[src];
      u.uNight.value = lit.current.night;
      u.uDay.value = lit.current.day;
    }
    // level of detail: people and bikes only close enough to be seen; cars as boxes from afar
    const ortho = camera as THREE.OrthographicCamera;
    const zoom = ortho.isOrthographicCamera ? ortho.zoom : 10;
    const showPed = tr.show.ped && zoom >= LOD.ped;
    const showBike = tr.show.bike && zoom >= LOD.bike;
    const n = (k: "veh" | "ped" | "bike" | "bus") => Math.max(rig.used[k][0], rig.used[k][1]);
    rig.meshes.veh.count = rig.blobs.veh.count = rig.beams.count = tr.show.veh || tr.show.bus ? n("veh") : 0;
    rig.meshes.bus.count = rig.blobs.bus.count = tr.show.bus ? n("bus") : 0;
    rig.meshes.ped.count = rig.blobs.ped.count = showPed ? n("ped") : 0;
    rig.meshes.bike.count = rig.blobs.bike.count = showBike ? n("bike") : 0;
    rig.beams.visible = lit.current.night > 0.02;
    const want = zoom >= LOD.carDetail ? rig.car.near : rig.car.far;
    if (rig.meshes.veh.geometry !== want) rig.meshes.veh.geometry = want;
    rig.counted.visible = tr.counted;
    if (alpha < 1) invalidate();
  });

  return null;
}
