import { OrbitControls, OrthographicCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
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
const DIST = 3000;

const GLIDE_S = 1.1; // a preset change or a site switch glides the camera over this long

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
const NICE = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000];
function niceScale(zoom: number, px = 88): number {
  let best = NICE[0];
  for (const m of NICE) if (m * zoom <= px) best = m;
  return best;
}

/** top: the top of the fully exploded stack in m (the voxels' 310, or a model's own). */
export function Rig({ data, top = BASE_TOP }: { data: Data; top?: number }) {
  const size = data.meta.grid.cols * data.meta.grid.voxel_m;
  const target = useMemo(() => new THREE.Vector3(size / 2, (140 * top) / BASE_TOP, size / 2), [size, top]);
  const start = useRef(target.clone()).current; // OrbitControls' first target; glides move it after that
  // stable objects: a new vector on each render would make React reset the camera on every re-render
  const startPos = useRef(start.clone().addScaledVector(PRESETS.iso.dir, DIST)).current;
  const cam = useRef<THREE.OrthographicCamera>(null);
  const controls = useRef<OrbitImpl>(null);
  const { size: view } = useThree();
  const preset = useStore((s) => s.camera);
  const nonce = useStore((s) => s.cameraNonce);
  const glide = useRef<Glide | null>(null);
  const now = useRef({ shear: 0, room: 0 }); // what the last frame drew, where a glide starts from
  const shear = useMemo(() => new THREE.Matrix4(), []);
  const nudge = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const qk = useMemo(() => new THREE.Quaternion(), []);
  const dir = useMemo(() => new THREE.Vector3(), []);
  const tg = useMemo(() => new THREE.Vector3(), []);

  // room on the right for the layer labels, where there are labels and the screen is wide enough
  const labelRoom = (c: CameraPreset) => ((c === "iso" || c === "section") && view.width > 640 ? Math.min(240, view.width * 0.22) : 0);
  const fitZoom = (c: CameraPreset) => {
    const p = PRESETS[c];
    const k = size / 999; // the fits were set on the 999 m Mount Washington box
    const h = p.fit[1] + TALL[c] * Math.max(0, top - BASE_TOP);
    return Math.min((view.width - labelRoom(c)) / (p.fit[0] * k), view.height / (h * k));
  };

  // first frame: sit at the preset. Every preset change or new site after that: glide to it.
  useEffect(() => {
    const c = cam.current;
    if (!c) return;
    const p = PRESETS[preset];
    const ctl = controls.current;
    if (nonce === 0 && !glide.current && c.userData.placed !== true) {
      c.userData.placed = true;
      c.position.copy(target).addScaledVector(p.dir, DIST);
      c.zoom = fitZoom(preset);
      c.updateProjectionMatrix();
      now.current = { shear: p.shear, room: labelRoom(preset) };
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
      r0: now.current.room,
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
    c.zoom = fitZoom(cur);
    now.current.room = labelRoom(cur);
    c.updateProjectionMatrix();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.width, view.height]);

  useFrame((_, dt) => {
    const c = cam.current;
    if (!c) return;
    const cur = useStore.getState().camera;
    let sh = PRESETS[cur].shear;
    let room = labelRoom(cur);
    const g = glide.current;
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
      const ctl = controls.current;
      if (ctl) {
        ctl.target.copy(tg);
        ctl.update();
      }
      if (g.t >= 1) glide.current = null;
    }
    now.current.shear = sh;
    now.current.room = room;
    // plan oblique: true plan, verticals drawn straight up the sheet (a view-space shear about
    // the target's depth, so the plan itself stays put)
    c.updateProjectionMatrix();
    if (sh) {
      shear.set(1, 0, 0, 0, 0, 1, sh, sh * DIST, 0, 0, 1, 0, 0, 0, 0, 1);
      c.projectionMatrix.multiply(shear);
    }
    if (room) {
      nudge.makeTranslation(-room / view.width, 0, 0); // NDC spans 2, so this moves the drawing room/2 px left
      c.projectionMatrix.premultiply(nudge);
    }
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    // north arrow and scale bar in the title block
    const ctlTarget = controls.current?.target ?? target;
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
      if (label && label.textContent !== `${m} m`) label.textContent = `${m} m`;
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
        enableDamping
        dampingFactor={0.12}
        minPolarAngle={0}
        maxPolarAngle={Math.PI / 2}
        minZoom={0.15}
        maxZoom={14}
        screenSpacePanning
      />
    </>
  );
}
