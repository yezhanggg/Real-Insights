import { useThree } from "@react-three/fiber";
import { useEffect } from "react";
import * as THREE from "three";
import type { Data } from "../data";
import { useStore } from "../state";

// Hover on the disagreement layer. The voxels are placed in the shader, so instead of a
// raycast against 50k boxes this intersects the ray with the layer's plane, looks up the
// ground under the hit, moves the plane to that height and repeats: three steps converge.
export function Picking({ data }: { data: Data }) {
  const { camera, gl } = useThree();
  useEffect(() => {
    const el = gl.domElement;
    const { meta, ghost, ghostIndex, terrain } = data;
    const { cols, voxel_m: V } = meta.grid;
    const { gap_m: gap, terrain_exploded: K } = meta.explode;
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hit = new THREE.Vector3();
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const names = meta.classes.map((c) => meta.layers.find((l) => l.key === c)?.label ?? c);
    const label = { model: meta.sources.model?.label ?? "Model", city: meta.sources.city?.label ?? "City map" };
    let raf = 0;
    let last: PointerEvent | null = null;

    const run = () => {
      raf = 0;
      const ev = last;
      const s = useStore.getState();
      if (s.mode !== "voxels") return; // the model picks its own buildings
      if (!ev || !s.visible[6] || s.explode < 0.6) {
        if (s.hover) s.set({ hover: null });
        return;
      }
      const r = el.getBoundingClientRect();
      ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const tk = 1 + (K - 1) * s.explode;
      let y = 6 * gap * s.explode + 10 * tk;
      let cell = -1;
      for (let it = 0; it < 4; it++) {
        plane.constant = -(y + 1.2);
        if (!ray.ray.intersectPlane(plane, hit)) return s.set({ hover: null });
        const c = Math.floor(hit.x / V);
        const rw = Math.floor(hit.z / V);
        if (c < 0 || rw < 0 || c >= cols || rw >= cols) return s.hover && s.set({ hover: null });
        cell = rw * cols + c;
        y = terrain[cell] * tk + 6 * gap * s.explode;
      }
      const k = ghostIndex.get(cell);
      if (k === undefined) return s.hover && s.set({ hover: null });
      const m = ghost.klass[k * 4];
      const cc = ghost.klass[k * 4 + 1];
      const core = (ghost.klass[k * 4 + 3] & 1) !== 0;
      s.set({
        hover: {
          x: ev.clientX - r.left,
          y: ev.clientY - r.top,
          text: [
            `${label.model}: ${names[m] ?? "?"}`,
            `${label.city}: ${cc === 255 ? "no data" : names[cc]}`,
            core ? "Core pixel: a real difference" : "Edge pixel: mostly alignment",
          ],
        },
      });
    };
    const move = (ev: PointerEvent) => {
      last = ev;
      if (!raf) raf = requestAnimationFrame(run);
    };
    const leave = () => {
      last = null;
      if (useStore.getState().mode === "voxels") useStore.getState().set({ hover: null });
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [camera, gl, data]);
  return null;
}
