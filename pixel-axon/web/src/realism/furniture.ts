// Street furniture at real positions (model3d/street_furniture.py -> street_furniture.json): traffic signals, Indego
// docks, SEPTA bus stops and street lights. Every position comes from a public dataset; every model here is generic,
// and the hover label says so. What is inferred (a dock row's direction, a lamp arm's, a sign's facing, the signal
// head hung over the node) is said in the label too.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { assetUrl, type ModelRef } from "../model/info";

type V3 = [number, number, number];
export type Signal = { p: V3; yaw: number; src: "city" | "osm"; node?: number; osm?: number };
export type Dock = { p: V3; yaw: number; side: [number, number]; id: string; name: string | null; cap: number; street_m: number };
export type BusStop = { p: V3; yaw: number; side: [number, number]; id: string; name: string | null; routes: string[]; street_m: number };
export type Light = { p: V3; arm: [number, number]; h: number | null; n: number; type: string | null; pole: string | null; street_m: number };
type Kind = { label: string; count: number; note: string };
type Source = { url: string; fetched: string; credit: string; release?: string };

export type Furniture = {
  generated: string;
  label: string;
  sources: Record<"signals_city" | "signals_osm" | "indego" | "bus_stops" | "street_poles" | "centerline", Source>;
  kinds: Record<"signal" | "dock" | "bus" | "light", Kind>;
  env_probe?: { p: V3; what: string };
  signals: Signal[];
  docks: Dock[];
  bus_stops: BusStop[];
  lights: Light[];
};

const cache = new Map<string, Promise<Furniture | null>>();

/** street_furniture.json for a model, once; null where the model has none (other sites). */
export function loadFurniture(ref: ModelRef): Promise<Furniture | null> {
  const url = assetUrl(ref, "street_furniture.json");
  let p = cache.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok && (r.headers.get("content-type") ?? "").includes("json") ? (r.json() as Promise<Furniture>) : null))
      .catch(() => null);
    cache.set(url, p);
  }
  return p;
}

// ---------------------------------------------------------------- generic models (metres, +X along the street or arm)
const col = (g: THREE.BufferGeometry, hex: string) => {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(a, i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g;
};
const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: string) =>
  col(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
const rod = (r: number, h: number, x: number, y0: number, z: number, hex: string, sides = 6) =>
  col(new THREE.CylinderGeometry(r, r, h, sides, 1, true).translate(x, y0 + h / 2, z), hex);
const merge = (gs: THREE.BufferGeometry[]) => {
  const flat = gs.map((g) => (g.index ? g.toNonIndexed() : g));
  flat.forEach((g) => g.deleteAttribute("uv"));
  const m = mergeGeometries(flat)!;
  m.computeBoundingSphere();
  return m;
};

const METAL = "#2f3133"; // the City's black and dark-green poles, read at a distance
const SIGNAL_Y = 5.6; // bottom of the hung signal heads, above the street

/** A four-way signal head hung over the node from a span wire: four heads around a short hanger, one per approach. */
export function signalBody(): THREE.BufferGeometry {
  const gs = [box(0.05, 1.7, 0.05, 0, SIGNAL_Y + 1.15 + 0.85, 0, "#3a3a3a")]; // hanger up to the wire
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    const g = box(0.34, 1.1, 0.26, 0.24, SIGNAL_Y + 0.55, 0, "#2a2a22").rotateY(a);
    gs.push(g);
  }
  gs.push(box(0.2, 0.12, 0.2, 0, SIGNAL_Y + 1.16, 0, "#2a2a22"));
  return merge(gs);
}
/** The lenses: red, amber, green on each of the four faces (unlit, they glow). */
export function signalLenses(): THREE.BufferGeometry {
  const gs: THREE.BufferGeometry[] = [];
  const lens = ["#ff3b30", "#ffb020", "#2ee88a"];
  for (let k = 0; k < 4; k++)
    lens.forEach((c, i) => gs.push(box(0.03, 0.22, 0.2, 0.385, SIGNAL_Y + 0.88 - i * 0.33, 0, c).rotateY((k * Math.PI) / 2)));
  return merge(gs);
}

/** One Indego dock post (instanced along the row) and the station's kiosk (Indego blue). */
export function dockPost(): THREE.BufferGeometry {
  return merge([box(0.22, 0.95, 0.16, 0, 0.475, 0, "#3b3f45"), box(0.24, 0.08, 0.2, 0, 0.95, 0, "#0b72b9")]);
}
export function dockKiosk(): THREE.BufferGeometry {
  return merge([box(0.55, 2.1, 0.35, 0, 1.05, 0, "#0b72b9"), box(0.45, 0.5, 0.02, 0, 1.45, 0.18, "#d9e8f5")]);
}
export const DOCK_STEP = 0.85; // m between dock posts

/** A bus-stop pole with SEPTA's sign: the plate faces along the street (+X). */
export function busStop(): THREE.BufferGeometry {
  return merge([
    rod(0.04, 2.9, 0, 0, 0, "#6b6f73"),
    box(0.03, 0.62, 0.46, 0, 2.55, 0, "#f4f4f2"),
    box(0.035, 0.16, 0.46, 0, 2.78, 0, "#1f4fa3"),
    box(0.035, 0.1, 0.46, 0, 2.32, 0, "#e53935"),
  ]);
}

/** Street lights, two generic types: a pedestrian lantern (CCP and the like, up to PED_MAX) and a pole with an arm
 *  reaching over the street (+X) for the taller ones. The lantern's pole has unit height (scaled in y per instance)
 *  and its head is a separate instance set on top; the arm pole has unit height and scales whole (arms grow with the
 *  pole). */
export const PED_MAX = 6.5;
export function lanternPole(): THREE.BufferGeometry {
  return merge([rod(0.12, 0.08, 0, 0, 0, METAL, 8), rod(0.065, 1, 0, 0, 0, METAL, 6)]);
}
export function lanternHead(): THREE.BufferGeometry {
  return merge([box(0.36, 0.46, 0.36, 0, 0.23, 0, "#ffffff"), box(0.44, 0.06, 0.44, 0, 0.49, 0, METAL)]);
}
export function armPole(): THREE.BufferGeometry {
  // unit height 1: pole to 1, arm 0.22 out (scaled with the height, as real arms grow with the pole)
  return merge([rod(0.014, 1, 0, 0, 0, METAL, 6), box(0.22, 0.008, 0.012, 0.11, 0.985, 0, METAL)]);
}
export function armHead(): THREE.BufferGeometry {
  return box(0.075, 0.018, 0.032, 0.21, 0.97, 0, "#ffffff");
}

export function vertexColorMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.1 });
}

/** One InstancedMesh with each instance's matrix from (position, yaw about +Y, scale). */
export function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, items: { p: V3; yaw: number; s?: V3 }[]): THREE.InstancedMesh {
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const sc = new THREE.Vector3();
  items.forEach((it, i) => {
    q.setFromAxisAngle(up, it.yaw);
    m.compose(pos.set(...it.p), q, it.s ? sc.set(...it.s) : sc.set(1, 1, 1));
    im.setMatrixAt(i, m);
  });
  im.count = items.length;
  im.instanceMatrix.needsUpdate = true;
  im.computeBoundingSphere();
  im.castShadow = false;
  im.receiveShadow = false;
  return im;
}

/** Yaw that turns +X onto an x/z direction (glTF axes). */
export const yawOf = (dx: number, dz: number) => Math.atan2(-dz, dx);
