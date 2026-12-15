// The measured tree canopy (model3d/canopy.py: canopy.png + canopy.json): where the crowns are (UVM / City 2018 land
// cover and NAIP 2022, leaf-on), how high their tops and bottoms are (2024 lidar). The shadow engine turns it into
// crown columns that cast shade; the probe reads it at a spot.
import * as THREE from "three";
import { assetUrl, type ModelRef } from "../info";

export type CanopyInfo = {
  grid: { cells: number; res_m: number };
  encoding: { top_unit: number; ground_unit: number };
  ground_min_m: number;
  sources: Record<string, { what?: string; vintage?: string; imagery_dates?: Record<string, number> }>;
  stats: Record<string, unknown>;
  validation?: Record<string, unknown>;
};

export type Canopy = {
  info: CanopyInfo;
  n: number; // cells across
  res: number; // m per cell
  top: Float32Array; // top of the crown above the ground, m (0: no canopy)
  base: Float32Array; // bottom of the crown above the ground, m
  ground: Float32Array; // ground, m above the model's y = 0
  maxTop: number; // highest crown top, model y
};

/** Trees in the shadow analysis: crowns in leaf (solid), bare (winter: the light through leafless crowns), or none. */
export type TreeMode = "leaf" | "bare" | "off";
export const treeMode = (t: boolean | TreeMode): TreeMode => (t === true ? "leaf" : t === false ? "off" : t);

export { BARE_TRANSMIT } from "./sunStore";

export async function loadCanopy(ref: ModelRef): Promise<Canopy | null> {
  try {
    const [ir, pr] = await Promise.all([fetch(assetUrl(ref, "canopy.json")), fetch(assetUrl(ref, "canopy.png"))]);
    if (!ir.ok || !pr.ok) return null;
    const info = (await ir.json()) as CanopyInfo;
    const bmp = await createImageBitmap(await pr.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
    const n = bmp.width;
    const cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(n, n) : Object.assign(document.createElement("canvas"), { width: n, height: n });
    const ctx = cv.getContext("2d") as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
    if (!ctx) return null;
    ctx.drawImage(bmp, 0, 0);
    const px = ctx.getImageData(0, 0, n, n).data;
    bmp.close();
    const top = new Float32Array(n * n);
    const base = new Float32Array(n * n);
    const ground = new Float32Array(n * n);
    const tu = info.encoding.top_unit;
    const gu = info.encoding.ground_unit;
    let maxTop = 0;
    for (let i = 0; i < n * n; i++) {
      ground[i] = px[i * 4 + 2] * gu;
      if (px[i * 4]) {
        top[i] = px[i * 4] * tu;
        base[i] = px[i * 4 + 1] * tu;
        maxTop = Math.max(maxTop, ground[i] + top[i]);
      }
    }
    return { info, n, res: info.grid.res_m, top, base, ground, maxTop };
  } catch (e) {
    console.warn("canopy:", e);
    return null;
  }
}

/** The canopy at a model-space spot (x east, z = -north), or null outside the box. */
export function canopyAt(c: Canopy, x: number, z: number): { top: number; base: number; ground: number } | null {
  const half = (c.n * c.res) / 2;
  const col = Math.floor((x + half) / c.res);
  const row = Math.floor((z + half) / c.res); // row 0 is the north edge (z = -half)
  if (col < 0 || row < 0 || col >= c.n || row >= c.n) return null;
  const i = row * c.n + col;
  return { top: c.top[i], base: c.base[i], ground: c.ground[i] };
}

/** The crowns as boxes, one per run of cells along a row with the same top, base and ground (to 0.5 m): an
 *  InstancedMesh drawn only into the sun's depth maps (never shown). */
export function canopyMesh(c: Canopy, material: THREE.Material): THREE.InstancedMesh {
  const q = (v: number) => Math.round(v * 2) / 2;
  const half = (c.n * c.res) / 2;
  const runs: number[] = []; // x0, x1, z, y0, y1
  for (let r = 0; r < c.n; r++) {
    let start = -1;
    let key = "";
    let y0 = 0;
    let y1 = 0;
    const flush = (end: number) => {
      if (start >= 0) runs.push(-half + start * c.res, -half + end * c.res, -half + (r + 0.5) * c.res, y0, y1);
      start = -1;
      key = "";
    };
    for (let col = 0; col < c.n; col++) {
      const i = r * c.n + col;
      if (!c.top[i]) {
        flush(col);
        continue;
      }
      const a = q(c.ground[i] + c.base[i]);
      const b = q(c.ground[i] + c.top[i]);
      const k = `${a}|${b}`;
      if (k !== key) {
        flush(col);
        start = col;
        key = k;
        y0 = a;
        y1 = b;
      }
    }
    flush(c.n);
  }
  const count = runs.length / 5;
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const mesh = new THREE.InstancedMesh(geo, material, Math.max(1, count));
  mesh.count = count;
  const m = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const rot = new THREE.Quaternion();
  for (let k = 0; k < count; k++) {
    const [x0, x1, z, a, b] = runs.slice(k * 5, k * 5 + 5);
    p.set((x0 + x1) / 2, (a + b) / 2, z);
    s.set(x1 - x0, Math.max(0.5, b - a), c.res);
    mesh.setMatrixAt(k, m.compose(p, rot, s));
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  return mesh;
}
