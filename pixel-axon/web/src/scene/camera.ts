// Camera moves for the rest of the viewer (plan A2 "Camera"). The Rig (scene/Rig.tsx) owns the camera; this module is
// how anything else asks it to move. No React needed.
//
//   flyTo(target, opts?)          glide so `target` fills the free part of the stage (inside the panels' stagePad)
//     target: a building index (buildings.json), a THREE.Box3 in model space (metres, origin at the box centre,
//             y up from the lowest ground, as ProbePoint and lots.json), or { center: Vector3, radius } in model space
//     opts.fill     share of the free area the target's longer side takes (default 0.6)
//     opts.zoom     an exact zoom (screen px per metre) instead of a fit
//     opts.ifHidden only move if the target's centre is not inside the free area, and then only pan (zooming out
//                   if it would not fit); a pinned building uses this (default false)
//     opts.instant  jump (also always the case under prefers-reduced-motion)
//     returns false when the Rig is not mounted or the building is unknown
//
//   cameraState()                 { zoom, fitZoom, target (world), moving } for readouts
//
// stagePad: the Rig reads useStore().stagePad (written by the panel shell, ui/shell) every frame. The free part of
// the stage is the canvas minus that padding; the orbit target sits at its centre, the fit zoom fits it, and a change
// of padding eases the drawing over (a spring), so a panel opening never resizes the canvas or jolts the view.
//
// Motion: one critically damped spring per quantity (target, log zoom, view direction, shear, label room), dt-based,
// so it feels the same at 60 and 120 Hz, and a new request mid-flight retargets from the current velocity.
import * as THREE from "three";

export type FlyTarget = number | THREE.Box3 | { center: THREE.Vector3; radius: number };
export type FlyOptions = { fill?: number; zoom?: number; ifHidden?: boolean; instant?: boolean };

type Controller = {
  fly: (box: THREE.Box3, opts: FlyOptions) => boolean; // a world box
  state: () => { zoom: number; fitZoom: number; target: THREE.Vector3; moving: boolean };
};

let ctl: Controller | null = null;

/** The Rig registers itself. */
export function registerCamera(c: Controller | null) {
  ctl = c;
}

let boxes: ((index: number) => THREE.Box3 | null) | null = null;
/** ModelScene registers how to find a building's box (model space). */
export function registerBuildingBoxes(fn: ((index: number) => THREE.Box3 | null) | null) {
  boxes = fn;
}
/** A building's box in model space (as built, stack shut), or null (unknown index, no model open). */
export const buildingBox = (index: number) => boxes?.(index) ?? null;

let toWorld: ((box: THREE.Box3) => THREE.Box3) | null = null;
/** ModelScene registers model space -> world (the model's box centre sits at the world's size / 2). */
export function registerModelSpace(fn: ((box: THREE.Box3) => THREE.Box3) | null) {
  toWorld = fn;
}

export function flyTo(target: FlyTarget, opts: FlyOptions = {}): boolean {
  if (!ctl) return false;
  let box: THREE.Box3 | null;
  if (typeof target === "number") box = buildingBox(target);
  else if (target instanceof THREE.Box3) box = target.clone();
  else box = new THREE.Box3().setFromCenterAndSize(target.center, new THREE.Vector3(2, 2, 2).multiplyScalar(target.radius));
  if (!box || box.isEmpty()) return false;
  return ctl.fly(toWorld ? toWorld(box) : box, opts);
}

export function cameraState() {
  return ctl?.state() ?? null;
}

// ---- springs (exact critically damped step: stable for any dt)

/** One critically damped spring step toward `goal`; omega in 1/s (settles to 1 % in about 6.6 / omega s). */
export function springStep(x: number, v: number, goal: number, omega: number, dt: number): [number, number] {
  const d = x - goal;
  const e = Math.exp(-omega * dt);
  const c = v + omega * d;
  const nx = goal + (d + c * dt) * e;
  const nv = (v - omega * c * dt) * e;
  return [nx, nv];
}

/** A spring on a 3-vector. */
export class Spring3 {
  readonly v = new THREE.Vector3();
  step(x: THREE.Vector3, goal: THREE.Vector3, omega: number, dt: number) {
    [x.x, this.v.x] = springStep(x.x, this.v.x, goal.x, omega, dt);
    [x.y, this.v.y] = springStep(x.y, this.v.y, goal.y, omega, dt);
    [x.z, this.v.z] = springStep(x.z, this.v.z, goal.z, omega, dt);
  }
}
