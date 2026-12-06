import { OrbitControls, OrthographicCamera } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { OrbitControls as OrbitImpl } from "three-stdlib";
import type { Data } from "../data";
import { type CameraPreset, useStore } from "../state";

type Preset = { dir: THREE.Vector3; fit: [number, number]; rotate: boolean; shear: number };

// dir: from the target to the camera. The slope faces north, so the camera sits north-east
// of the box (looking south-west, from the Point towards Mount Washington).
const E = 1e-3;
const PRESETS: Record<CameraPreset, Preset> = {
  iso: { dir: new THREE.Vector3(1, 1, -1).normalize(), fit: [1500, 1200], rotate: true, shear: 0 },
  oblique: { dir: new THREE.Vector3(E, 1, -E).normalize(), fit: [1480, 1720], rotate: false, shear: 0.62 },
  plan: { dir: new THREE.Vector3(0, 1, E).normalize(), fit: [1080, 1080], rotate: false, shear: 0 },
  section: { dir: new THREE.Vector3(0, 0.02, -1).normalize(), fit: [1100, 520], rotate: true, shear: 0 },
};
const DIST = 3000;

export function Rig({ data }: { data: Data }) {
  const size = data.meta.grid.cols * data.meta.grid.voxel_m;
  const target = useMemo(() => new THREE.Vector3(size / 2, 140, size / 2), [size]);
  const cam = useRef<THREE.OrthographicCamera>(null);
  const controls = useRef<OrbitImpl>(null);
  const { size: view } = useThree();
  const preset = useStore((s) => s.camera);
  const nonce = useStore((s) => s.cameraNonce);
  const anim = useRef<{ from: THREE.Vector3; to: THREE.Vector3; z0: number; z1: number; t: number } | null>(null);
  const shear = useMemo(() => new THREE.Matrix4(), []);
  const nudge = useMemo(() => new THREE.Matrix4(), []);

  // room on the right for the layer labels, where there are labels and the screen is wide enough
  const labelRoom = (c: CameraPreset) => (c === "iso" || c === "section") && view.width > 640 ? Math.min(190, view.width * 0.18) : 0;
  const fitZoom = (p: Preset) => {
    const c = (Object.keys(PRESETS) as CameraPreset[]).find((k) => PRESETS[k] === p) ?? "iso";
    return Math.min((view.width - labelRoom(c)) / p.fit[0], view.height / p.fit[1]);
  };

  // first frame and every preset change: glide to the preset
  useEffect(() => {
    const c = cam.current;
    if (!c) return;
    const p = PRESETS[preset];
    const to = target.clone().addScaledVector(p.dir, DIST);
    if (nonce === 0) {
      c.position.copy(to);
      c.zoom = fitZoom(p);
      c.updateProjectionMatrix();
      controls.current?.update();
      return;
    }
    anim.current = { from: c.position.clone(), to, z0: c.zoom, z1: fitZoom(p), t: 0 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, nonce]);

  // keep the fit when the window changes size
  useEffect(() => {
    const c = cam.current;
    if (!c) return;
    c.zoom = fitZoom(PRESETS[useStore.getState().camera]);
    c.updateProjectionMatrix();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.width, view.height]);

  useFrame((_, dt) => {
    const c = cam.current;
    if (!c) return;
    const a = anim.current;
    if (a) {
      a.t = Math.min(1, a.t + dt / 0.8);
      const k = a.t < 0.5 ? 4 * a.t ** 3 : 1 - (-2 * a.t + 2) ** 3 / 2;
      // slerp the direction so the camera swings round the target instead of through it
      const d0 = a.from.clone().sub(target).normalize();
      const d1 = a.to.clone().sub(target).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(d0, d1);
      const d = d0.applyQuaternion(new THREE.Quaternion().slerp(q, k));
      c.position.copy(target).addScaledVector(d, DIST);
      c.zoom = a.z0 + (a.z1 - a.z0) * k;
      c.lookAt(target);
      if (a.t >= 1) anim.current = null;
      controls.current?.update();
    }
    // plan oblique: true plan, verticals drawn straight up the sheet (a view-space shear about
    // the target's depth, so the plan itself stays put)
    c.updateProjectionMatrix();
    const preset = useStore.getState().camera;
    const sh = PRESETS[preset].shear;
    if (sh && !a) {
      shear.set(1, 0, 0, 0, 0, 1, sh, sh * DIST, 0, 0, 1, 0, 0, 0, 0, 1);
      c.projectionMatrix.multiply(shear);
    }
    const room = labelRoom(preset);
    if (room) {
      nudge.makeTranslation(-room / view.width, 0, 0); // NDC spans 2, so this moves the drawing room/2 px left
      c.projectionMatrix.premultiply(nudge);
    }
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    // north arrow and scale bar in the title block
    const north = new THREE.Vector3(0, 0, -1).add(target).project(c);
    const centre = target.clone().project(c);
    const ang = Math.atan2(north.x - centre.x, north.y - centre.y) * (180 / Math.PI);
    const needle = document.getElementById("north-needle");
    if (needle) needle.style.transform = `rotate(${ang.toFixed(1)}deg)`;
    const bar = document.getElementById("scale-bar");
    if (bar) bar.style.width = `${Math.max(10, 100 * c.zoom).toFixed(1)}px`;
  }, -1);

  const rotate = PRESETS[preset].rotate;
  return (
    <>
      <OrthographicCamera ref={cam} makeDefault near={1} far={12000} position={target.clone().addScaledVector(PRESETS.iso.dir, DIST)} />
      <OrbitControls
        ref={controls}
        target={target}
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
