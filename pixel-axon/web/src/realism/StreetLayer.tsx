// Realism in the 3D scene (workstream E): street furniture at real positions with generic models (furniture.ts), lamp
// heads that light up after dark, and the real look's glass environment with the real skyline (glassEnv.ts).
// Mounted by ModelTools. The furniture rides the ground layer's group (the explode lift) and shows once the model is
// in and the view is close enough to see it. Hover a piece: what it is, where its position comes from, "real
// position, generic model", and what is inferred. ?street=0 turns the layer off (for before/after shots).
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { useStore } from "../state";
import type { LoadedModel } from "../model/load";
import { prepareReal, type RealLook } from "../model/realLook";
import { getSunLight } from "../model/tools/sun";
import {
  armHead,
  armPole,
  busStop,
  DOCK_STEP,
  dockKiosk,
  dockPost,
  type Furniture,
  instanced,
  lanternHead,
  lanternPole,
  loadFurniture,
  PED_MAX,
  signalBody,
  signalLenses,
  vertexColorMaterial,
  yawOf,
} from "./furniture";
import { GlassEnv } from "./glassEnv";

const params = typeof location !== "undefined" ? new URLSearchParams(location.search) : new URLSearchParams();
const STREET_ON = params.get("street") !== "0";
const GLASS_ON = params.get("glassenv") !== "0";
const MIN_ZOOM = 1.6; // css px per metre below which the furniture is too small to read: hidden
const PICK_PX = 7;

/** A hover target: a vertical segment (base to top, model space) and its label lines. */
type Spot = { a: THREE.Vector3; b: THREE.Vector3; text: string[] };

export function StreetLayer({ model }: { model: LoadedModel; size: number }) {
  const [data, setData] = useState<Furniture | null>(null);
  useEffect(() => {
    let alive = true;
    loadFurniture(model.ref).then((d) => alive && setData(d));
    return () => {
      alive = false;
    };
  }, [model]);
  return (
    <>
      {data && STREET_ON ? <Furnishings model={model} data={data} /> : null}
      {data && GLASS_ON ? <GlassReflections model={model} data={data} /> : null}
    </>
  );
}

function Furnishings({ model, data }: { model: LoadedModel; data: Furniture }) {
  const { gl, camera } = useThree();
  const ground = model.layers.find((l) => l.info.id === "ground") ?? model.layers[0];
  const built = useMemo(() => build(data), [data]);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    ground.group.add(built.group);
    // compile the three materials now, so the first close view does not stall on them
    gl.compileAsync(built.group, camera, scene).catch(() => {});
    return () => {
      ground.group.remove(built.group);
      built.dispose();
    };
  }, [ground, built, gl, camera, scene]);

  // after dark (the sun tool's clock): lamp heads glow warm; by day they read as pale glass
  const day = useMemo(() => new THREE.Color("#d8d6cf"), []);
  const lamp = useMemo(() => new THREE.Color("#ffd9a0").multiplyScalar(2.2), []);
  useFrame(() => {
    const s = useStore.getState();
    const cam = camera as THREE.OrthographicCamera;
    const zoom = cam.isOrthographicCamera ? cam.zoom : 4;
    built.group.visible = s.mode === "model" && s.modelIn > 0.98 && zoom >= MIN_ZOOM;
    if (!built.group.visible) return;
    const night = getSunLight()?.night ?? 0;
    if (night !== built.night) {
      built.night = night;
      built.lampMat.color.copy(day).lerp(lamp, night);
      built.lensMat.color.setScalar(0.85 + 0.6 * night);
    }
  });

  // hover: the nearest piece within a few pixels of the pointer, its label as a plain tooltip (buildings keep theirs)
  useEffect(() => {
    const el = gl.domElement;
    let raf = 0;
    let last: PointerEvent | null = null;
    let mine: unknown = null;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const run = () => {
      raf = 0;
      const ev = last;
      const s = useStore.getState();
      const clear = () => {
        if (mine && s.hover === mine) s.set({ hover: null });
        mine = null;
      };
      if (!ev || ev.buttons || !built.group.visible) return clear();
      if (s.hover && s.hover !== mine) return; // a building or tree is under the pointer: it keeps the tooltip
      const r = el.getBoundingClientRect();
      const px = ev.clientX - r.left;
      const py = ev.clientY - r.top;
      built.group.updateWorldMatrix(true, false);
      const w = built.group.matrixWorld;
      let best: Spot | null = null;
      let bestD = PICK_PX;
      for (const sp of built.spots) {
        a.copy(sp.a).applyMatrix4(w).project(camera);
        if (a.z > 1 || a.z < -1) continue;
        b.copy(sp.b).applyMatrix4(w).project(camera);
        const ax = (a.x * 0.5 + 0.5) * r.width;
        const ay = (-a.y * 0.5 + 0.5) * r.height;
        const bx = (b.x * 0.5 + 0.5) * r.width;
        const by = (-b.y * 0.5 + 0.5) * r.height;
        const dx = bx - ax;
        const dy = by - ay;
        const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / Math.max(1e-6, dx * dx + dy * dy)));
        const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
        if (d < bestD) {
          bestD = d;
          best = sp;
        }
      }
      if (!best) return clear();
      mine = { x: px, y: py, text: best.text };
      s.set({ hover: mine as typeof s.hover });
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerType === "touch") return;
      last = ev;
      if (!raf) raf = requestAnimationFrame(run);
    };
    const leave = () => {
      last = null;
      if (!raf) raf = requestAnimationFrame(run);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      if (raf) cancelAnimationFrame(raf);
      const s = useStore.getState();
      if (mine && s.hover === mine) s.set({ hover: null });
    };
  }, [gl, camera, built]);
  return null;
}

const GENERIC = "Real position, generic model";

function build(d: Furniture) {
  const group = new THREE.Group();
  group.name = "street-furniture";
  const solid = vertexColorMaterial();
  const lampMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: "#d8d6cf" });
  const lensMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const spots: Spot[] = [];
  const geos: THREE.BufferGeometry[] = [];
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, items: { p: [number, number, number]; yaw: number; s?: [number, number, number] }[], name: string) => {
    if (!items.length) return;
    geos.push(geo);
    const im = instanced(geo, mat, items);
    im.name = name;
    group.add(im);
  };
  const v = (p: [number, number, number], dy = 0) => new THREE.Vector3(p[0], p[1] + dy, p[2]);
  const src = d.sources;

  // traffic signals: a generic four-way head over the signalised node
  add(signalBody(), solid, d.signals, "signals");
  add(signalLenses(), lensMat, d.signals, "signal-lenses");
  for (const s of d.signals)
    spots.push({
      a: v(s.p, 5.4),
      b: v(s.p, 8.6),
      text: [
        "Traffic signal",
        s.src === "city" ? "Signalised intersection, City of Philadelphia Intersection Controls" : "OpenStreetMap traffic signal (not in the City's list)",
        GENERIC,
        "Heads hung over the intersection node: the real poles and arms are not in the data",
      ],
    });

  // Indego: the kiosk at one end, a post per dock along the street (direction inferred)
  const posts: { p: [number, number, number]; yaw: number }[] = [];
  const kiosks: { p: [number, number, number]; yaw: number }[] = [];
  for (const k of d.docks) {
    const n = Math.max(1, k.cap);
    const ux = Math.cos(k.yaw);
    const uz = -Math.sin(k.yaw);
    const half = ((n + 1) * DOCK_STEP) / 2;
    kiosks.push({ p: [k.p[0] - ux * half, k.p[1], k.p[2] - uz * half], yaw: k.yaw });
    for (let i = 0; i < n; i++) {
      const o = -half + (i + 1) * DOCK_STEP;
      posts.push({ p: [k.p[0] + ux * o, k.p[1], k.p[2] + uz * o], yaw: k.yaw });
    }
    const ends = [v([k.p[0] - ux * half, k.p[1], k.p[2] - uz * half], 0.2), v([k.p[0] + ux * half, k.p[1], k.p[2] + uz * half], 1)];
    spots.push({
      a: ends[0],
      b: ends[1],
      text: [
        `Indego station: ${k.name ?? k.id}`,
        `${k.cap || "?"} docks (bikes + free docks in the GBFS feed, ${src.indego.fetched})`,
        GENERIC,
        "Position from Indego GBFS; the row's direction is inferred (along the nearest street)",
      ],
    });
  }
  add(dockPost(), solid, posts, "indego-docks");
  add(dockKiosk(), solid, kiosks, "indego-kiosks");

  // SEPTA bus stops
  add(busStop(), solid, d.bus_stops, "bus-stops");
  for (const s of d.bus_stops)
    spots.push({
      a: v(s.p),
      b: v(s.p, 2.9),
      text: [
        `SEPTA bus stop: ${s.name ?? s.id}`,
        s.routes.length ? `Route${s.routes.length > 1 ? "s" : ""} ${s.routes.join(", ")} (GTFS ${src.bus_stops.release ?? ""})` : "SEPTA GTFS",
        GENERIC,
        "Position from SEPTA GTFS; the sign's facing is inferred; shelters not shown",
      ],
    });

  // street lights: pedestrian lanterns and arm poles, at the City's pole positions
  const ped = d.lights.filter((l) => (l.h ?? 9.1) <= PED_MAX);
  const tall = d.lights.filter((l) => (l.h ?? 9.1) > PED_MAX);
  const yawArm = (l: (typeof d.lights)[number]) => yawOf(l.arm[0], l.arm[1]);
  add(lanternPole(), solid, ped.map((l) => ({ p: l.p, yaw: 0, s: [1, (l.h ?? 4.6) - 0.5, 1] as [number, number, number] })), "lantern-poles");
  add(lanternHead(), lampMat, ped.map((l) => ({ p: [l.p[0], l.p[1] + (l.h ?? 4.6) - 0.5, l.p[2]] as [number, number, number], yaw: yawArm(l) })), "lantern-heads");
  const tallItems = tall.map((l) => {
    const h = l.h ?? 9.1;
    return { p: l.p, yaw: yawArm(l), s: [h, h, h] as [number, number, number] };
  });
  add(armPole(), solid, tallItems, "arm-poles");
  add(armHead(), lampMat, tallItems, "arm-heads");
  for (const l of d.lights) {
    const h = l.h ?? 9.1;
    spots.push({
      a: v(l.p),
      b: v(l.p, h),
      text: [
        "Street light",
        `City pole ${l.pole ?? ""}${l.type ? ` (type ${l.type})` : ""}, ${l.h ? `${l.h} m` : "height not recorded"}, ${l.n} lamp${l.n > 1 ? "s" : ""}`,
        GENERIC,
        "Position from the City's Street Poles; the arm's direction is inferred",
      ],
    });
  }

  return {
    group,
    spots,
    lampMat,
    lensMat,
    night: -1,
    dispose() {
      geos.forEach((g) => g.dispose());
      [solid, lampMat, lensMat].forEach((m) => m.dispose());
    },
  };
}

/** The real look's glass environment with the real skyline (glassEnv.ts), while the real look is on. */
function GlassReflections({ model, data }: { model: LoadedModel; data: Furniture }) {
  const { gl, scene } = useThree();
  const look = useStore((s) => s.look);
  const env = useRef<GlassEnv | null>(null);
  const real = useRef<RealLook | null>(null);
  const ground = model.layers.find((l) => l.info.id === "ground") ?? model.layers[0];
  useEffect(() => {
    if (look !== "real" || !data.env_probe) return;
    let alive = true;
    const p = data.env_probe.p;
    // the look is made by ModelScene; prepareReal is cached per model, so this is the same one
    prepareReal(model, gl)
      .then((r) => {
        if (!alive || !r) return;
        real.current = r;
        env.current = new GlassEnv(gl, new THREE.Vector3(p[0], p[1], p[2]));
        if (import.meta.env.DEV) (window as unknown as { axonGlass?: GlassEnv }).axonGlass = env.current;
      })
      .catch(() => {});
    return () => {
      alive = false;
      env.current?.dispose();
      env.current = null;
      real.current = null;
    };
  }, [look, model, gl, data]);
  useFrame(() => {
    const g = env.current;
    const r = real.current;
    if (!g || !r) return;
    const s = useStore.getState();
    // the capture's point is in model space; the ground layer's group is model space with the explode lift
    const space = ground.group.parent ?? ground.group;
    g.update(r, scene, space, s.mode === "model" && s.explode < 0.002 && s.modelIn > 0.999 && !s.lookBusy, performance.now());
  });
  return null;
}
