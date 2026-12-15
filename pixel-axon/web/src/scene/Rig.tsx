import { OrbitControls, OrthographicCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitImpl } from "three-stdlib";
import type { Data } from "../data";
import { easeInOut } from "../motion";
import { type CameraPreset, prefersReducedMotion, useStore } from "../state";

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

const GLIDE_S = 1.1; // a preset change or a site switch glides the camera over this long

// Zoom is screen pixels per metre. 0.15 shows a 1 km box in 150 px; 100 puts a 1.5 m window across 150 px.
export const ZOOM_MIN = 0.15;
export const ZOOM_MAX = 100;
const clampZoom = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));

type Glide = {
  d0: THREE.Vector3; // direction target -> camera, from and to
  d1: THREE.Vector3;
  t0: THREE.Vector3; // orbit target, from and to (undoes any pan)
  t1: THREE.Vector3;
  z0: number;
  z1: number;
  sh0: number; // plan-oblique shear, from and to
  sh1: number;
  r0: number; // room for the labels, from and to
  r1: number;
  t: number;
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

/** top: the top of the fully exploded stack in m (the voxels' 310, or a model's own).
 *
 * Controls: drag to orbit (where the view allows it), right-drag or two fingers to pan, scroll or pinch to zoom
 * toward the pointer, from the whole box down to a window. Zoom is the rig's own (OrbitControls only orbits and
 * pans), so it can keep the point under the pointer fixed through the drawing's shear and label room. */
export function Rig({ data, top = BASE_TOP }: { data: Data; top?: number }) {
  const size = data.meta.grid.cols * data.meta.grid.voxel_m;
  const target = useMemo(() => new THREE.Vector3(size / 2, (140 * top) / BASE_TOP, size / 2), [size, top]);
  const start = useRef(target.clone()).current; // OrbitControls' first target; glides move it after that
  // stable objects: a new vector on each render would make React reset the camera on every re-render
  const startPos = useRef(start.clone().addScaledVector(PRESETS.iso.dir, DIST)).current;
  const cam = useRef<THREE.OrthographicCamera>(null);
  const controls = useRef<OrbitImpl>(null);
  const { size: view, gl, scene } = useThree();
  const preset = useStore((s) => s.camera);
  const nonce = useStore((s) => s.cameraNonce);
  const glide = useRef<Glide | null>(null);
  // what the projection adds to the plain orthographic one: the oblique shear, the room kept for the layer labels
  // (as the stack opens), and a lift that centres the assembled city. A glide starts from the last frame's values.
  const now = useRef({ shear: 0, room: 0, roomFull: 0, lift: 0, width: view.width });
  const zoomTo = useRef<{ z: number; x: number; y: number } | null>(null); // a wheel zoom easing in, about a point (NDC)
  const shear = useMemo(() => new THREE.Matrix4(), []);
  const nudge = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const qk = useMemo(() => new THREE.Quaternion(), []);
  const dir = useMemo(() => new THREE.Vector3(), []);
  const tg = useMemo(() => new THREE.Vector3(), []);
  now.current.width = view.width;

  // room on the right for the layer labels, where there are labels and the screen is wide enough
  const labelRoom = (c: CameraPreset) => ((c === "iso" || c === "section") && view.width > 640 ? Math.min(240, view.width * 0.22) : 0);
  const fitZoom = (c: CameraPreset) => {
    const p = PRESETS[c];
    const k = size / 999; // the fits were set on the 999 m Mount Washington box
    const h = p.fit[1] + TALL[c] * Math.max(0, top - BASE_TOP);
    return Math.min((view.width - labelRoom(c)) / (p.fit[0] * k), view.height / (h * k));
  };

  // The rig's additions live in the camera's own updateProjectionMatrix, so every caller (R3F on resize, the zoom
  // below, picking) gets the projection that is drawn, and unproject stays exact.
  useLayoutEffect(() => {
    const c = cam.current;
    if (!c) return;
    const plain = THREE.OrthographicCamera.prototype.updateProjectionMatrix;
    c.updateProjectionMatrix = function (this: THREE.OrthographicCamera) {
      plain.call(this);
      const { shear: sh, room, lift, width } = now.current;
      // plan oblique: true plan, verticals drawn straight up the sheet (a view-space shear about the target's depth,
      // so the plan itself stays put)
      if (sh) this.projectionMatrix.multiply(shear.set(1, 0, 0, 0, 0, 1, sh, sh * DIST, 0, 0, 1, 0, 0, 0, 0, 1));
      if (room || lift) this.projectionMatrix.premultiply(nudge.makeTranslation(-room / width, lift, 0)); // NDC spans 2
      this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
    };
    return () => {
      delete (c as { updateProjectionMatrix?: unknown }).updateProjectionMatrix; // back to the prototype's
    };
  }, [shear, nudge]);

  // first frame: sit at the preset. Every preset change or new site after that: glide to it, unless nothing is drawn
  // yet (a place opening in its model: the fit moves to the model's stack before it rises), then jump.
  useEffect(() => {
    const c = cam.current;
    if (!c) return;
    const p = PRESETS[preset];
    const ctl = controls.current;
    zoomTo.current = null;
    const s = useStore.getState();
    const blank = s.out > 0.999 && s.modelIn < 0.001;
    if ((nonce === 0 && !glide.current && c.userData.placed !== true) || blank) {
      c.userData.placed = true;
      glide.current = null;
      c.position.copy(target).addScaledVector(p.dir, DIST);
      c.zoom = fitZoom(preset);
      now.current.shear = p.shear;
      now.current.roomFull = labelRoom(preset);
      now.current.room = now.current.roomFull * roomShare();
      c.updateProjectionMatrix();
      ctl?.target.copy(target);
      ctl?.update();
      return;
    }
    const from = ctl ? ctl.target.clone() : target.clone();
    glide.current = {
      d0: c.position.clone().sub(from).normalize(),
      d1: p.dir.clone(),
      t0: from,
      t1: target.clone(),
      z0: c.zoom,
      z1: fitZoom(preset),
      sh0: now.current.shear,
      sh1: p.shear,
      r0: now.current.roomFull,
      r1: labelRoom(preset),
      t: prefersReducedMotion ? 1 : 0,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, nonce, target]);

  // keep the fit when the window changes size
  useEffect(() => {
    const c = cam.current;
    if (!c) return;
    const cur = useStore.getState().camera;
    if (glide.current) {
      glide.current.z1 = fitZoom(cur);
      glide.current.r1 = labelRoom(cur);
      return;
    }
    c.zoom = clampZoom(fitZoom(cur));
    c.updateProjectionMatrix();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.width, view.height]);

  // zoom toward the pointer (wheel, trackpad pinch) and two-finger pinch; a drag that orbits a close-up turns about
  // the surface under the middle of the view, not about a point in the air
  useEffect(() => {
    const el = gl.domElement;
    const ndc = (x: number, y: number) => {
      const r = el.getBoundingClientRect();
      return { x: ((x - r.left) / r.width) * 2 - 1, y: -((y - r.top) / r.height) * 2 + 1 };
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const c = cam.current;
      if (!c) return;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
      const dy = Math.max(-240, Math.min(240, e.deltaY * unit));
      const f = Math.exp(-dy * (e.ctrlKey ? 0.012 : 0.0018)); // ctrlKey: a trackpad pinch
      const g = glide.current;
      if (g) {
        // mid-glide: the glide lands that much closer or farther
        g.z0 *= f;
        g.z1 = clampZoom(g.z1 * f);
        return;
      }
      const p = ndc(e.clientX, e.clientY);
      zoomTo.current = { z: clampZoom((zoomTo.current?.z ?? c.zoom) * f), ...p };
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
      const s = useStore.getState();
      const rotating = e.pointerType === "touch" ? touches.size === 1 : e.button === 0 && !e.shiftKey && !e.ctrlKey && !e.metaKey;
      if (rotating && PRESETS[s.camera].rotate && !glide.current) repivot();
    };
    const move = (e: PointerEvent) => {
      if (!touches.has(e.pointerId)) return;
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const c = cam.current;
      if (touches.size !== 2 || !c || glide.current) return;
      const { d, x, y } = span();
      if (spread > 0 && d > 0) {
        zoomTo.current = null;
        const p = ndc(x, y);
        zoomAbout(p.x, p.y, clampZoom(c.zoom * (d / spread)));
      }
      spread = d;
    };
    const up = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      spread = touches.size === 2 ? span().d : 0;
    };
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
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
    const p = ctl.target.clone().project(c);
    ray.setFromCamera(new THREE.Vector2(p.x, p.y), c);
    const hit = ray.intersectObjects(meshes, false)[0];
    if (!hit) return;
    const fwd = c.getWorldDirection(new THREE.Vector3());
    const d = hit.point.clone().sub(ctl.target).dot(fwd);
    c.position.addScaledVector(fwd, d);
    ctl.target.addScaledVector(fwd, d);
    c.updateMatrixWorld();
  };

  /** How much of the label room the drawing keeps: none while the stack is shut (the labels show as it opens). */
  function roomShare() {
    return smooth(0.15, 0.85, useStore.getState().explode);
  }

  const lifted = useMemo(() => new THREE.Vector3(), []);
  const pTarget = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    const c = cam.current;
    if (!c) return;
    const s = useStore.getState();
    const cur = s.camera;
    let sh = PRESETS[cur].shear;
    let room = labelRoom(cur);
    const g = glide.current;
    const ctl = controls.current;
    if (g) {
      g.t = Math.min(1, g.t + dt / GLIDE_S);
      const k = easeInOut(g.t);
      // slerp the direction so the camera swings round the target instead of through it
      q.setFromUnitVectors(g.d0, g.d1);
      qk.identity().slerp(q, k);
      dir.copy(g.d0).applyQuaternion(qk);
      tg.copy(g.t0).lerp(g.t1, k);
      c.position.copy(tg).addScaledVector(dir, DIST);
      c.zoom = g.z0 * (g.z1 / g.z0) ** k; // even steps in scale, so a big zoom change doesn't lurch
      c.lookAt(tg);
      sh = g.sh0 + (g.sh1 - g.sh0) * k;
      room = g.r0 + (g.r1 - g.r0) * k;
      if (ctl) {
        ctl.target.copy(tg);
        ctl.update();
      }
      if (g.t >= 1) glide.current = null;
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
    c.updateProjectionMatrix(); // with the shear, room and lift above
    // north arrow and scale bar in the title block
    const north = new THREE.Vector3(0, 0, -1).add(ctlTarget).project(c);
    const centre = ctlTarget.clone().project(c);
    const ang = Math.atan2(north.x - centre.x, north.y - centre.y) * (180 / Math.PI);
    const needle = document.getElementById("north-needle");
    if (needle) needle.style.transform = `rotate(${ang.toFixed(1)}deg)`;
    const bar = document.getElementById("scale-bar");
    if (bar) {
      const m = niceScale(c.zoom);
      bar.style.width = `${(m * c.zoom).toFixed(1)}px`;
      const label = document.getElementById("scale-label");
      const text = scaleText(m);
      if (label && label.textContent !== text) label.textContent = text;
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
