// The data knock down and rebuild needs, fetched the first time the edit tool opens (or a scenario link arrives):
// lots.json (model3d/lots.py: per building its footprint, DOR parcel lot, lot area and base zoning district; and
// street polygons), and the street links of the traffic layer (mobility.json) when that file is there.
import type * as THREE from "three";
import type { LoadedModel } from "../model/load";
import type { P2, Poly } from "./geom";

/** [x, y, z] in the model frame: metres, x east, y above the lowest ground, z = -north. */
export type V3 = [number, number, number];
export type Ring3 = { outer: V3[]; holes: V3[][] };

export type LotRec = {
  i: number;
  id: string | null;
  address: string | null;
  footprint: Ring3[];
  footprint_m2: number;
  lot: Ring3[] | null;
  lot_m2: number | null;
  lot_sqft: number | null;
  lot_in_box: number | null;
  parcels: { mapreg: string | null; address: string | null; m2: number }[];
  on_lot: number[];
  zoning: string | null;
  zoning_share: number | null;
  zoning_2: string | null;
  overlays: string[];
};

/** One street piece that can be edited: a traffic link (mobility.json) or a City centreline segment's pavement. */
export type Street = { src: "mobility" | "city"; id: number; name: string | null; poly: Ring3[]; m2: number; length_m: number | null; lanes: number | null };

export type LotsData = { buildings: LotRec[]; streets: Street[]; streetSource: "mobility" | "city" | null; generated: string | null };

/** The 2D (east, north) polygon of a model-frame ring. */
export const poly2 = (r: Ring3): Poly => ({ outer: r.outer.map((v) => [v[0], -v[2]] as P2), holes: r.holes.map((h) => h.map((v) => [v[0], -v[2]] as P2)) });

let pending: Promise<LotsData> | null = null;
let pendingBase = "";

export function loadLots(model: LoadedModel): Promise<LotsData> {
  if (pending && pendingBase === model.ref.base) return pending;
  pendingBase = model.ref.base;
  const base = model.ref.base;
  pending = (async () => {
    const res = await fetch(base + "lots.json");
    if (!res.ok) throw new Error(`lots.json: ${res.status}`);
    const j = (await res.json()) as { buildings?: LotRec[]; streets?: (Omit<Street, "src" | "lanes"> & { line?: unknown })[]; generated?: string };
    const buildings = Array.isArray(j.buildings) ? j.buildings : [];
    const city: Street[] = (j.streets ?? []).map((s) => ({ src: "city", id: s.id, name: s.name, poly: s.poly, m2: s.m2, length_m: s.length_m ?? null, lanes: null }));
    const mob = await loadMobilityStreets(model).catch(() => null);
    return {
      buildings,
      streets: mob && mob.length ? mob : city,
      streetSource: mob && mob.length ? "mobility" : city.length ? "city" : null,
      generated: j.generated ?? null,
    };
  })();
  pending.catch(() => {
    pending = null;
  });
  return pending;
}

/**
 * The traffic layer's street pieces (mobility/data.ts loadMobility, mobility/api.ts streetPieces), when the model has
 * a mobility pack: one per street piece (`edge`, the id applyNetworkPatch takes, so an edit here is the street the
 * simulation closes), its road polygon in model space (x, z). Heights come from the ground (the paint is drawn on it).
 * Loaded lazily; with no pack (or if it fails) the City curb polygons in lots.json are used instead.
 */
async function loadMobilityStreets(model: LoadedModel): Promise<Street[] | null> {
  const [{ loadMobility }, { streetPieces }] = await Promise.all([import("../mobility/data"), import("../mobility/api")]);
  const net = await loadMobility(model.ref.base);
  if (!net) return null;
  const ground = groundSampler(model);
  const out: Street[] = [];
  for (const p of streetPieces(net)) {
    if (!p.poly || p.poly.length < 3) continue;
    const outer: V3[] = p.poly.map(([x, z]) => [x, ground(x, z), z]);
    let a = 0;
    for (let i = 0, j = p.poly.length - 1; i < p.poly.length; j = i++) a += (p.poly[j][0] - p.poly[i][0]) * (p.poly[j][1] + p.poly[i][1]);
    out.push({ src: "mobility", id: p.edge, name: p.name, poly: [{ outer, holes: [] }], m2: Math.round(Math.abs(a / 2) * 10) / 10, length_m: p.length, lanes: p.lanes || null });
  }
  return out;
}

/**
 * Ground height at a model-space spot (x, z), from the ground layer's own vertices binned on a 2 m grid (the lidar
 * terrain the layer was made from). For drawing street paint on the ground; NaN outside the box.
 */
export function groundSampler(model: LoadedModel): (x: number, z: number) => number {
  const S = model.ref.info.size_m;
  const CELL = 2;
  const n = Math.ceil(S / CELL) + 1;
  const sum = new Float32Array(n * n);
  const cnt = new Uint16Array(n * n);
  const ground = model.layers.find((l) => l.info.id === "ground");
  for (const m of (ground?.meshes ?? []) as THREE.Mesh[]) {
    const p = m.geometry?.attributes?.position;
    if (!p) continue;
    for (let i = 0; i < p.count; i++) {
      const cx = Math.floor((p.getX(i) + S / 2) / CELL);
      const cz = Math.floor((p.getZ(i) + S / 2) / CELL);
      if (cx < 0 || cz < 0 || cx >= n || cz >= n) continue;
      const k = cz * n + cx;
      const y = p.getY(i);
      // the higher surface where two meet (the sidewalk over the terrain)
      if (cnt[k] && y > sum[k] / cnt[k] + 0.5) {
        sum[k] = y;
        cnt[k] = 1;
      } else if (!cnt[k] || y > sum[k] / cnt[k] - 0.5) {
        sum[k] += y;
        cnt[k]++;
      }
    }
  }
  const h = new Float32Array(n * n).fill(NaN);
  for (let k = 0; k < h.length; k++) if (cnt[k]) h[k] = sum[k] / cnt[k];
  // fill gaps from the nearest filled neighbours (a few passes)
  for (let pass = 0; pass < 8; pass++) {
    let left = 0;
    const next = h.slice();
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++) {
        const k = z * n + x;
        if (!Number.isNaN(h[k])) continue;
        let s = 0;
        let c = 0;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const xx = x + dx;
          const zz = z + dz;
          if (xx < 0 || zz < 0 || xx >= n || zz >= n) continue;
          const v = h[zz * n + xx];
          if (!Number.isNaN(v)) {
            s += v;
            c++;
          }
        }
        if (c) next[k] = s / c;
        else left++;
      }
    h.set(next);
    if (!left) break;
  }
  return (x, z) => {
    const fx = (x + S / 2) / CELL;
    const fz = (z + S / 2) / CELL;
    const x0 = Math.max(0, Math.min(n - 2, Math.floor(fx)));
    const z0 = Math.max(0, Math.min(n - 2, Math.floor(fz)));
    const tx = Math.min(1, Math.max(0, fx - x0));
    const tz = Math.min(1, Math.max(0, fz - z0));
    const v = (a: number, b: number) => h[b * n + a];
    const y = (v(x0, z0) * (1 - tx) + v(x0 + 1, z0) * tx) * (1 - tz) + (v(x0, z0 + 1) * (1 - tx) + v(x0 + 1, z0 + 1) * tx) * tz;
    return Number.isNaN(y) ? 0 : y;
  };
}
