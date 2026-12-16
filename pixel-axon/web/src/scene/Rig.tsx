import { OrbitControls, OrthographicCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitImpl } from "three-stdlib";
import type { Data } from "../data";
import { type CameraPreset, prefersReducedMotion, type StagePad, useStore } from "../state";
import { type FlyOptions, registerCamera, springStep, Spring3 } from "./camera";
import { pollAwake, wake } from "./frameloop";

type Preset = { dir: THREE.Vector3; fit: [number, number]; rotate: boolean; shear: number };

// dir: from the target to the camera. The slope faces north, so the camera sits north-east
// of the box (looking south-west, from the Point towards Mount Washington).
const E = 1e-3;
const PRESETS: Record<CameraPreset, Preset> = {
  iso: { dir: new THREE.Vector3(1, 1, -1).normalize(), fit: [1560, 1240], rotate: true, shear: 0 },
  oblique: { dir: new THREE.Vector3(E, 1, -E).normalize(), fit: [1520, 1820], rotate: false, shear: 0.62 },
  plan: { dir: new THREE.Vector3(0, 1, E).normalize(), fit: [1080, 1080], rotate: false, shear: 0 },
  section: { dir: new THREE.Vector3(0, 0.02, -1).normalize(), fit: [1100, 520], rotate: true, shear: 0 },
};
const DIST = 3000; // camera to target, m: orthographic, so only the near and far planes care (1 and 12000 m)

// Flights (a preset change, a site switch, flyTo) are critically damped springs: OMEGA 7/s is within a pixel of the
// goal in about 1.1 s, the old fixed glide's length. The panels' padding eases over a little faster.
const OMEGA = 7;
const PAD_OMEGA = 12;

// Zoom is screen pixels per metre. 0.15 shows a 1 km box in 150 px; 100 puts a 1.5 m window across 150 px.
export const ZOOM_MIN = 0.15;
export const ZOOM_MAX = 100;
const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));

/** A flight: springs from where the camera is to a goal. The direction (with the shear and label room that belong to
 *  the view) runs on one progress spring k 0 -> 1 and slerps, so the camera swings round the target. */
type Flight = {
  d0: THREE.Vector3; // direction target -> camera, from and to
  d1: THREE.Vector3;
  k: number;
  kv: number;
  sh0: number; // plan-oblique shear, from and to
  sh1: number;
  r0: number; // room for the labels, from and to
  r1: number;
  goal: THREE.Vector3; // orbit target
  tv: Spring3;
  lz: number; // log zoom goal
  lzv: number;
  fit: boolean; // lands at the preset's fit (it follows the window and the panels)
};

// How much of a taller stack each view's fit height takes up (the fits were set on the voxels' 310 m stack)
const TALL: Record<CameraPreset, number> = { iso: 0.82, oblique: 0.62, plan: 0, section: 1 };
const BASE_TOP = 310;

/** The scale bar's length: the longest round distance that stays within `px` on screen. */
const NICE = [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
function niceScale(zoom: number, px = 88): number {
  let best = NICE[0];
  for (const m of NICE) if (m * zoom <= px) best = m;
  return best;
}
const scaleText = (m: number) => (m < 1 ? `${Math.round(m * 100)} cm` : `${m} m`);

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** An element by id, kept while it stays in the page (the title block's needle and scale bar). */
function byId() {
  const cache = new Map<string, HTMLElement | null>();
  return (id: string) => {
    let el = cache.get(id);
    if (!el || !el.isConnected) {
      el = document.getElementById(id);
      cache.set(id, el);
    }
    return el;
  };
}

/** top: the top of the fully exploded stack in m (the voxels' 310, or a model's own).
 *
 * Controls: drag to orbit (where the view allows it), right-drag or two fingers to pan, scroll or pinch to zoom
 * toward the pointer, from the whole box down to a window; double-click zooms in there (shift: out); arrow keys pan
 * and + / - zoom. Zoom is the rig's own (OrbitControls only orbits and pans), so it can keep the point under the
 * pointer fixed through the drawing's shear and label room. Orbit and pan damping is per second, not per frame.
 *
 * The panels' stagePad (state.ts) shifts the drawing's centre into the free part of the stage and shrinks the fit,
 * through the projection, so the canvas never resizes. flyTo (scene/camera.ts) lands things there. */
export function Rig({ data, top = BASE_TOP }: { data: Data; top?: number }) {
  const size = data.meta.grid.cols * data.meta.grid.voxel_m;
  const target = useMemo(() => new THREE.Vector3(size / 2, (140 * top) / BASE_TOP, size / 2), [size, top]);
  const start = useRef(target.clone()).current; // OrbitControls' first target; flights move it after that
  // stable objects: a new vector on each render would make React reset the camera on every re-render
  const startPos = useRef(start.clone().addScaledVector(PRESETS.iso.dir, DIST)).current;
  const cam = useRef<THREE.OrthographicCamera>(null);
  const controls = useRef<OrbitImpl>(null);
  const { size: view, gl, scene } = useThree();
  const preset = useStore((s) => s.camera);
  const nonce = useStore((s) => s.cameraNonce);
  const flight = useRef<Flight | null>(null);
  // what the projection adds to the plain orthographic one: the oblique shear, the room kept for the layer labels
  // (as the stack opens), a lift that centres the assembled city, and the panels' padding (eased). A flight starts
  // from the last frame's values.
  const now = useRef({ shear: 0, room: 0, roomFull: 0, lift: 0, width: view.width, height: view.height, padX: 0, padY: 0 });
  const pad = useRef({ l: 0, r: 0, b: 0, vl: 0, vr: 0, vb: 0 }); // the padding drawn (eased toward the store's)
  const atFit = useRef(true); // the camera sits at the preset's fit (not zoomed by hand): it follows window and panels
  const zoomTo = useRef<{ z: number; x: number; y: number } | null>(null); // a wheel zoom easing in, about a point (NDC)
  const panLeft = useMemo(() => new THREE.Vector3(), []); // a keyboard pan still to go, world metres
  const shear = useMemo(() => new THREE.Matrix4(), []);
  const nudge = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const qk = useMemo(() => new THREE.Quaternion(), []);
  const dir = useMemo(() => new THREE.Vector3(), []);
  const tg = useMemo(() => new THREE.Vector3(), []);
  const tmp = useMemo(() => ({ a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), v2: new THREE.Vector2() }), []);
  const dom = useMemo(byId, []);
  const shown = useRef({ ang: "", width: "", text: "" });
  now.current.width = view.width;
  now.current.height = view.height;

  // room on the right for the layer labels, where there are labels and the screen is wide enough
  const labelRoom = (c: CameraPreset) => ((c === "iso" || c === "section") && view.width > 640 ? Math.min(240, view.width * 0.22) : 0);
  const padGoal = (): StagePad => useStore.getState().stagePad ?? { left: 0, right: 0, bottom: 0 };
  /** The free part of the stage, px: the canvas less the panels' padding. */
  const free = () => {
    const p = padGoal();
    return { w: Math.max(160, view.width - p.left - p.right), h: Math.max(160, view.height - p.bottom) };
  };
  const fitZoom = (c: CameraPreset) => {
    const p = PRESETS[c];
    const k = size / 999; // the fits were set on the 999 m Mount Washington box
    const h = p.fit[1] + TALL[c] * Math.max(0, top - BASE_TOP);
    const f = free();
    return Math.min((f.w - labelRoom(c)) / (p.fit[0] * k), f.h / (h * k));
  };

  // The rig's additions live in the camera's own updateProjectionMatrix, so every caller (R3F on resize, the zoom
  // below, picking) gets the projection that is drawn, and unproject stays exact.
  useLayoutEffect(() => {
    const c = cam.current;
    if (!c) return;
    const plain = THREE.OrthographicCamera.prototype.updateProjectionMatrix;
    c.updateProjectionMatrix = function (this: THREE.OrthographicCamera) {
      plain.call(this);
      const { shear: sh, room, lift, width, padX, padY } = now.current;
      // plan oblique: true plan, verticals drawn straight up the sheet (a view-space shear about the target's depth,
      // so the plan itself stays put)
      if (sh) this.projectionMatrix.multiply(shear.set(1, 0, 0, 0, 0, 1, sh, sh * DIST, 0, 0, 1, 0, 0, 0, 0, 1));
      // NDC spans 2: the label room, the panels' padding (the free area's centre) and the lift
      const nx = -room / width + padX;
      const ny = lift + padY;
      if (nx || ny) this.projectionMatrix.premultiply(nudge.makeTranslation(nx, ny, 0));
      this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
    };
    return () => {
      delete (c as { updateProjectionMatrix?: unknown }).updateProjectionMatrix; // back to the prototype's
    };
  }, [shear, nudge]);

  /** Start (or retarget) a flight to a direction, orbit target and zoom. */
  const fly = (d1: THREE.Vector3, goal: THREE.Vector3, z: number, sh1: number, r1: number, fit: boolean) => {
    const c = cam.current;
    if (!c) return;
    const ctl = controls.current;
    const from = ctl ? ctl.target : target;
    const prev = flight.current;
    const d0 = c.position.clone().sub(from).normalize();
    zoomTo.current = null;
    panLeft.set(0, 0, 0);
    flight.current = {
      d0,
      d1: d1.clone().normalize(),
      k: d0.angleTo(d1) < 1e-4 ? 1 : 0,
      kv: 0,
      sh0: now.current.shear,
      sh1,
      r0: now.current.roomFull,
      r1,
      goal: goal.clone(),
      tv: prev?.tv ?? new Spring3(), // a retarget keeps its speed
      lz: Math.log(clampZoom(z)),
      lzv: prev?.lzv ?? 0,
      fit,
    };
    atFit.current = fit;
    if (prefersReducedMotion) land();
    wake();
  };
  /** Jump to the flight's end. */
  const land = () => {
    const f = flight.current;
    const c = cam.current;
    if (!f || !c) return;
    const ctl = controls.current;
    c.position.copy(f.goal).addScaledVector(f.d1, DIST);
    c.zoom = Math.exp(f.lz);
    c.lookAt(f.goal);
    now.current.shear = f.sh1;
    now.current.roomFull = f.r1;
    if (ctl) {
      ctl.target.copy(f.goal);
      ctl.update();
    }
    flight.current = null;
  };

  // first frame: sit at the preset. Every preset change or new site after that: fly to it, unless nothing is drawn
  // yet (a place opening in its model: the fit moves to the model's stack before it rises), then jump.
  useEffect(() => {
    const c = cam.current;
    if (!c) return;
    const p = PRESETS[preset];
    const ctl = controls.current;
    zoomTo.current = null;
    const s = useStore.getState();
    const blank = s.out > 0.999 && s.modelIn < 0.001;
    if ((nonce === 0 && !flight.current && c.userData.placed !== true) || blank) {
      c.userData.placed = true;
      flight.current = null;
      atFit.current = true;
      c.position.copy(target).addScaledVector(p.dir, DIST);
      c.zoom = fitZoom(preset);
      now.current.shear = p.shear;
      now.current.roomFull = labelRoom(preset);
      now.current.room = now.current.roomFull * roomShare();
      c.updateProjectionMatrix();
      ctl?.target.copy(target);
      ctl?.update();
      wake();
      return;
    }
    fly(p.dir, target, fitZoom(preset), p.shear, labelRoom(preset), true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, nonce, target]);

  // keep the fit when the window changes size (a camera zoomed by hand keeps its zoom)
  useEffect(() => {
    const c = cam.current;
    if (!c) return;
    const cur = useStore.getState().camera;
    const f = flight.current;
    if (f) {
      if (f.fit) {
        f.lz = Math.log(clampZoom(fitZoom(cur)));
        f.r1 = labelRoom(cur);
      }
      return;
    }
    if (!atFit.current) return;
    c.zoom = clampZoom(fitZoom(cur));
    c.updateProjectionMatrix();
    wake();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.width, view.height]);

  // the panels' padding: a camera at its fit eases to the new fit (the drawing's centre follows in useFrame)
  useEffect(
    () =>
      useStore.subscribe((s, p) => {
        if (s.stagePad === p.stagePad) return;
        wake();
        const c = cam.current;
        if (!c || !atFit.current) return;
        const f = flight.current;
        const z = clampZoom(fitZoom(s.camera));
        if (f) f.lz = Math.log(z);
        else {
          const ctl = controls.current;
          fly(c.position.clone().sub(ctl ? ctl.target : target), ctl ? ctl.target : target, z, now.current.shear, now.current.roomFull, true);
        }
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [view.width, view.height, size, top],
  );

  // zoom toward the pointer (wheel, trackpad pinch) and two-finger pinch; a drag that orbits a close-up turns about
  // the surface under the middle of the view, not about a point in the air; double-click and keys
  useEffect(() => {
    const el = gl.domElement;
    const ndc = (x: number, y: number) => {
      const r = el.getBoundingClientRect();
      return { x: ((x - r.left) / r.width) * 2 - 1, y: -((y - r.top) / r.height) * 2 + 1 };
    };
    const zoomBy = (f: number, x: number, y: number) => {
      const c = cam.current;
      if (!c) return;
      atFit.current = false;
      const g = flight.current;
      if (g) {
        // mid-flight: it lands that much closer or farther
        g.lz = Math.log(clampZoom(Math.exp(g.lz) * f));
        g.fit = false;
        return;
      }
      zoomTo.current = { z: clampZoom((zoomTo.current?.z ?? c.zoom) * f), x, y };
      wake();
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dy = Math.max(-240, Math.min(240, e.deltaY * unit));
      const p = ndc(e.clientX, e.clientY);
      zoomBy(Math.exp(-dy * (e.ctrlKey ? 0.012 : 0.0018)), p.x, p.y); // ctrlKey: a trackpad pinch
    };
    const dbl = (e: MouseEvent) => {
      const p = ndc(e.clientX, e.clientY);
      zoomBy(e.shiftKey ? 0.5 : 2, p.x, p.y);
    };
    // pinch: two touches; the zoom keeps the point between the fingers under them (OrbitControls pans with them)
    const touches = new Map<number, { x: number; y: number }>();
    let spread = 0;
    const span = () => {
      const [a, b] = [...touches.values()];
      return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType === "touch") {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2) spread = span().d;
      }
      // a hand on the view ends a flight where it is
      if (flight.current) {
        flight.current = null;
        atFit.current = false;
      }
      panLeft.set(0, 0, 0);
      const s = useStore.getState();
      const rotating = e.pointerType === "touch" ? touches.size === 1 : e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey;
      if (rotating && PRESETS[s.camera].rotate) repivot();
    };
    const move = (e: PointerEvent) => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const c = cam.current;
      if (touches.size !== 2 || !c || flight.current) return;
      const { d, x, y } = span();
      if (spread > 0 && d > 0) {
        zoomTo.current = null;
        atFit.current = false;
        const p = ndc(x, y);
        zoomAbout(p.x, p.y, clampZoom(c.zoom * (d / spread)));
      }
      spread = d;
    };
    const up = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      spread = touches.size === 2 ? span().d : 0;
    };
    // keys: arrows pan a fifth of the view, + and - zoom about the middle (not while typing in a field)
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      // only when nothing else has the focus (a panel's list or slider keeps its own arrow keys)
      const t = e.target as HTMLElement | null;
      if (t && t !== document.body && t !== el && t !== document.documentElement) return;
      const c = cam.current;
      if (!c) return;
      if (e.key === "+" || e.key === "=") return zoomBy(1.5, 0, 0);
      if (e.key === "-" || e.key === "_") return zoomBy(1 / 1.5, 0, 0);
      const dx = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      const dy = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
      if (!dx && !dy) return;
      e.preventDefault();
      if (flight.current) land();
      atFit.current = false;
      const f = free();
      c.updateMatrixWorld();
      const right = tmp.a.setFromMatrixColumn(c.matrixWorld, 0);
      const upv = tmp.b.setFromMatrixColumn(c.matrixWorld, 1);
      panLeft.addScaledVector(right, (dx * 0.2 * f.w) / c.zoom).addScaledVector(upv, (dy * 0.2 * f.h) / c.zoom);
      wake();
    };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("dblclick", dbl);
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    addEventListener("keydown", key);
    return () => {
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("dblclick", dbl);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      removeEventListener("keydown", key);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl]);

  const before = useMemo(() => new THREE.Vector3(), []);
  const after = useMemo(() => new THREE.Vector3(), []);
  /** Set the zoom, keeping the scene point at (x, y) in NDC where it is on screen. */
  const zoomAbout = (x: number, y: number, z: number) => {
    const c = cam.current;
    const ctl = controls.current;
    if (!c || z === c.zoom) return;
    c.updateMatrixWorld();
    before.set(x, y, 0).unproject(c);
    c.zoom = z;
    c.updateProjectionMatrix();
    after.set(x, y, 0).unproject(c);
    before.sub(after); // both at the same depth: a move in the view plane
    c.position.add(before);
    ctl?.target.add(before);
    c.updateMatrixWorld();
  };

  // Turn about what is in the middle of the view: move the orbit target (and the camera with it, so nothing on screen
  // moves) along the line of sight to the first surface there. Only for close-ups: at the fitted zoom, the preset's
  // pivot (the middle of the stack) is the better turn.
  const ray = useMemo(() => new THREE.Raycaster(), []);
  const repivot = () => {
    const c = cam.current;
    const ctl = controls.current;
    if (!c || !ctl || c.zoom < 1.6 * fitZoom(useStore.getState().camera)) return;
    const s = useStore.getState();
    const meshes: THREE.Object3D[] = [];
    const root = s.mode === "model" ? scene.getObjectByName("model") : scene;
    root?.traverseVisible((o) => {
      const m = o as THREE.Mesh & { isLineSegments2?: boolean; isInstancedMesh?: boolean };
      const g = m.geometry as (THREE.BufferGeometry & { isInstancedBufferGeometry?: boolean }) | undefined;
      // drawn meshes only: no line frames, nothing placed in a shader (the voxels), no picking-only copies
      if (m.isMesh && !m.isLineSegments2 && g && !g.isInstancedBufferGeometry && m.layers.test(c.layers)) meshes.push(m);
    });
    if (!meshes.length) return;
    c.updateMatrixWorld();
    const p = tmp.c.copy(ctl.target).project(c);
    ray.setFromCamera(tmp.v2.set(p.x, p.y), c);
    const hit = ray.intersectObjects(meshes, false)[0];
    if (!hit) return;
    const fwd = c.getWorldDirection(tmp.a);
    const d = tmp.b.copy(hit.point).sub(ctl.target).dot(fwd);
    c.position.addScaledVector(fwd, d);
    ctl.target.addScaledVector(fwd, d);
    c.updateMatrixWorld();
  };

  /** How much of the label room the drawing keeps: none while the stack is shut (the labels show as it opens). */
  function roomShare() {
    return smooth(0.15, 0.85, useStore.getState().explode);
  }

  // flyTo (scene/camera.ts): fit a world box in the free part of the stage, from the current direction
  useEffect(() => {
    const flyBox = (box: THREE.Box3, opts: FlyOptions): boolean => {
      const c = cam.current;
      if (!c) return false;
      const ctl = controls.current;
      const from = ctl ? ctl.target : target;
      const d = flight.current?.d1.clone() ?? c.position.clone().sub(from).normalize();
      const centre = box.getCenter(new THREE.Vector3());
      // the box's half extents across the view, in the camera's own frame
      const zAxis = d;
      const xAxis = new THREE.Vector3().crossVectors(c.up, zAxis);
      if (xAxis.lengthSq() < 1e-8) xAxis.set(1, 0, 0);
      xAxis.normalize();
      const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis);
      let hx = 0;
      let hy = 0;
      const corner = new THREE.Vector3();
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(centre);
        hx = Math.max(hx, Math.abs(corner.dot(xAxis)));
        hy = Math.max(hy, Math.abs(corner.dot(yAxis)));
      }
      const fr = free();
      const fill = opts.fill ?? 0.6;
      const fitZ = fill * Math.min(fr.w / Math.max(2 * hx, 1), fr.h / Math.max(2 * hy, 1));
      // ifHidden only brings it into view: the zoom stays, unless the target would not fit at it
      const z = clampZoom(opts.zoom ?? (opts.ifHidden ? Math.min(c.zoom, fitZ / fill) : fitZ));
      if (opts.ifHidden && !flight.current) {
        // already in view (its centre well inside the free area): stay
        c.updateMatrixWorld();
        const p = corner.copy(centre).project(c);
        const px = ((p.x + 1) / 2) * view.width;
        const py = ((1 - p.y) / 2) * view.height;
        const pd = padGoal();
        const m = 40;
        const inside = px > pd.left + m && px < view.width - pd.right - m && py > m && py < view.height - pd.bottom - m;
        if (inside) return true;
      }
      fly(d, centre, z, now.current.shear, now.current.roomFull, false);
      if (opts.instant) land();
      return true;
    };
    registerCamera({
      fly: flyBox,
      state: () => {
        const c = cam.current;
        const ctl = controls.current;
        return { zoom: c?.zoom ?? 0, fitZoom: fitZoom(useStore.getState().camera), target: (ctl ? ctl.target : target).clone(), moving: !!flight.current || !!zoomTo.current };
      },
    });
    return () => registerCamera(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  });

  // keep drawing while anything here moves
  useEffect(
    () =>
      pollAwake(() => {
        const p = padGoal();
        const P = pad.current;
        const padMoving = Math.abs(P.l - p.left) + Math.abs(P.r - p.right) + Math.abs(P.b - p.bottom) > 0.05;
        return !!flight.current || !!zoomTo.current || panLeft.lengthSq() > 1e-6 || padMoving;
      }),
    [panLeft],
  );

  // orbit and pan damping per second, not per frame: the 0.12 a frame it was tuned with at 60 Hz
  useFrame((_, dt) => {
    const ctl = controls.current;
    if (ctl) ctl.dampingFactor = 1 - (1 - 0.12) ** (Math.min(dt, 0.1) * 60);
  }, -2);

  const lifted = useMemo(() => new THREE.Vector3(), []);
  const pTarget = useMemo(() => new THREE.Vector3(), []);
  const north = useMemo(() => new THREE.Vector3(), []);
  const centreV = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, rawDt) => {
    const c = cam.current;
    if (!c) return;
    const dt = Math.min(rawDt, 0.1);
    const s = useStore.getState();
    const cur = s.camera;
    let sh = PRESETS[cur].shear;
    let room = labelRoom(cur);
    const g = flight.current;
    const ctl = controls.current;
    // the panels' padding, eased
    const pg = padGoal();
    const P = pad.current;
    [P.l, P.vl] = springStep(P.l, P.vl, pg.left, PAD_OMEGA, dt);
    [P.r, P.vr] = springStep(P.r, P.vr, pg.right, PAD_OMEGA, dt);
    [P.b, P.vb] = springStep(P.b, P.vb, pg.bottom, PAD_OMEGA, dt);
    if (Math.abs(P.l - pg.left) + Math.abs(P.r - pg.right) + Math.abs(P.b - pg.bottom) < 0.05) {
      Object.assign(P, { l: pg.left, r: pg.right, b: pg.bottom, vl: 0, vr: 0, vb: 0 });
    }
    now.current.padX = (P.l - P.r) / Math.max(1, view.width);
    now.current.padY = P.b / Math.max(1, view.height);
    if (g) {
      [g.k, g.kv] = springStep(g.k, g.kv, 1, OMEGA, dt);
      const k = Math.min(1, Math.max(0, g.k));
      // slerp the direction so the camera swings round the target instead of through it
      q.setFromUnitVectors(g.d0, g.d1);
      qk.identity().slerp(q, k);
      dir.copy(g.d0).applyQuaternion(qk);
      const from = ctl ? ctl.target : tg.copy(target);
      tg.copy(from);
      g.tv.step(tg, g.goal, OMEGA, dt);
      let lz = Math.log(c.zoom);
      [lz, g.lzv] = springStep(lz, g.lzv, g.lz, OMEGA, dt);
      c.zoom = Math.exp(lz);
      c.position.copy(tg).addScaledVector(dir, DIST);
      c.lookAt(tg);
      sh = g.sh0 + (g.sh1 - g.sh0) * k;
      room = g.r0 + (g.r1 - g.r0) * k;
      if (ctl) {
        ctl.target.copy(tg);
        ctl.update();
      }
      // landed: within a third of a pixel, near still (the rest is snapped)
      const px = tg.distanceTo(g.goal) * c.zoom;
      if (1 - g.k < 2e-3 && Math.abs(g.kv) < 2e-2 && px < 0.3 && g.tv.v.length() * c.zoom < 3 && Math.abs(lz - g.lz) < 3e-4 && Math.abs(g.lzv) < 3e-3) {
        land();
        sh = g.sh1;
        room = g.r1;
      }
    }
    // the stack shut: no label room, and the drawing lifted so the city (not the middle of the open stack) is centred
    const open = roomShare();
    const roomFull = room;
    room *= open;
    let lift = 0;
    const ctlTarget = ctl?.target ?? target;
    if (open < 1) {
      c.updateMatrixWorld();
      const plainTop = Math.min(ctlTarget.y, 0.2 * top); // the shut stack's middle, about
      pTarget.copy(ctlTarget).applyMatrix4(c.matrixWorldInverse);
      lifted.set(ctlTarget.x, plainTop, ctlTarget.z).applyMatrix4(c.matrixWorldInverse);
      // view-space height difference -> NDC (ortho: 2 / (top - bottom) * zoom)
      lift = (((pTarget.y - lifted.y) * 2 * c.zoom) / Math.max(1, c.top - c.bottom)) * (1 - open);
    }
    now.current.shear = sh;
    now.current.roomFull = roomFull;
    now.current.room = room;
    now.current.lift = lift;
    // a wheel zoom eases in over a few frames, about the point it was asked at
    const zt = zoomTo.current;
    if (zt && !g) {
      const k = 1 - Math.exp(-dt * 16);
      const z = Math.abs(zt.z / c.zoom - 1) < 0.002 ? zt.z : c.zoom * (zt.z / c.zoom) ** k;
      zoomAbout(zt.x, zt.y, z);
      if (z === zt.z) zoomTo.current = null;
    }
    // a keyboard pan eases in the same way
    if (panLeft.lengthSq() > 0 && !g) {
      const k = 1 - Math.exp(-dt * 14);
      const step = tmp.a.copy(panLeft).multiplyScalar(panLeft.length() * c.zoom < 0.3 ? 1 : k);
      c.position.add(step);
      ctl?.target.add(step);
      panLeft.sub(step);
      if (panLeft.length() * c.zoom < 0.01) panLeft.set(0, 0, 0);
    }
    c.updateProjectionMatrix(); // with the shear, room, lift and padding above
    // north arrow and scale bar in the title block, written only when they change
    north.set(0, 0, -1).add(ctlTarget).project(c);
    const centre = centreV.copy(ctlTarget).project(c);
    const ang = (Math.atan2(north.x - centre.x, north.y - centre.y) * (180 / Math.PI)).toFixed(1);
    const sv = shown.current;
    const needle = dom("north-needle");
    if (needle && ang !== sv.ang) {
      sv.ang = ang;
      needle.style.transform = `rotate(${ang}deg)`;
    }
    const bar = dom("scale-bar");
    if (bar) {
      const m = niceScale(c.zoom);
      const w = `${(m * c.zoom).toFixed(1)}px`;
      if (w !== sv.width) {
        sv.width = w;
        bar.style.width = w;
      }
      const label = dom("scale-label");
      const text = scaleText(m);
      if (label && text !== sv.text) {
        sv.text = text;
        label.textContent = text;
      }
    }
  }, -1);

  const rotate = PRESETS[preset].rotate;
  return (
    <>
      <OrthographicCamera ref={cam} makeDefault near={1} far={12000} position={startPos} />
      <OrbitControls
        ref={controls}
        target={start}
        enableRotate={rotate}
        enableZoom={false}
        // a view that cannot turn (plan, oblique) pans with the first button or one finger, like a map
        mouseButtons={{ LEFT: rotate ? THREE.MOUSE.ROTATE : THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN }}
        touches={{ ONE: rotate ? THREE.TOUCH.ROTATE : THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN }}
        enableDamping
        dampingFactor={0.12}
        minPolarAngle={0}
        maxPolarAngle={Math.PI / 2}
        minZoom={ZOOM_MIN}
        maxZoom={ZOOM_MAX}
        screenSpacePanning
      />
    </>
  );
}
