// The flood tool's own state and data (plan.md, Spec D: flood zones). flood.json is written by the pipeline
// (pixel-axon/model3d/flood.py) next to model.json: FEMA flood zones (drawn draped on the ground in the box and flat
// on a map around it), base flood elevation lines, named water levels with their sources, each building's lowest
// ground and zone, and the box's bathtub curve. No three.js here: the Tools card reads this from the main bundle.
// flood_hand.json + flood_grid.bin (model3d/flood_hand.py) add two more models of the water, both modelled and not yet
// approved (content/methods/flood-hand.md): river water by HAND (height above nearest drainage) at a level of the
// Schuylkill or the Delaware at its gauge, and rain ponding in the ground's depressions. waterGrid() below is the one
// place the water surface is worked out, for the scene, the panel and the probe alike.
import { create } from "zustand";
import type { BuildingInfo } from "../info";

export type FloodClass = "floodway" | "sfha" | "x02" | "xlevee" | "x" | "water" | "other";
export type FloodMesh = { pos: number[]; idx: number[] };
export type FloodClassGeo = { area_in_box_m2: number; area_in_margin_m2: number; inside?: FloodMesh; outside?: FloodMesh; lines?: number[][] };
/** A FEMA zone polygon for the probe: rings as flat [x, z, ...] in the model frame (outer ring first). */
export type FloodZone = { cls: FloodClass; zone: string | null; subtype: string | null; sfha: boolean; static_bfe_m: number | null; id: string | null; polys: number[][][] };
export type FloodMark = {
  id: string;
  label: string;
  short: string;
  elev_m: number; // NAVD88
  elev_ft: number;
  date?: string | null;
  where: string;
  kind: string; // tide | stage | event | fema
  source: string;
  url?: string;
  note?: string;
};
/** One building (buildings.json order): lowest and highest ground along its footprint edge (m NAVD88), the worst FEMA
 *  zone its footprint touches, and its highlight ring ([x, y, z, ...] on the ground, model frame). */
export type FloodBuilding = { i: number; lag: number; hag: number; zone: FloodClass | null; zone_label: string | null; share: number; bfe_m: number | null; ring: number[][] };
export type FloodBfe = { elev_m: number; elev_ft: number; as_mapped: string; dist_to_box_m: number; line: number[] };
export type FloodData = {
  site: string;
  made: string;
  frame: { ground_min_m: number; size_m: number; margin_m: number };
  nfhl: {
    source: string;
    via: { kind: string; what: string; url: string; live_tried?: string };
    fetched: string;
    effective: string[];
    panels: { panel: string; effective: string | null; in_box: boolean }[];
    community: string | null;
    datum: string;
    datum_shift: { ft: number; how: string; source?: string; range_ft?: [number, number] } | null;
    check: { what: string; url: string; result: string } | null;
  };
  summary: {
    zones_in_box_m2: Partial<Record<FloodClass, number>>;
    zones_in_margin_m2: Partial<Record<FloodClass, number>>;
    buildings_by_zone: Record<string, number>;
    nearest_sfha?: { dist_m: number; toward: string; stream: string | null } | null; // when no 1% zone is in the box
    x02_in_box_toward?: string | null;
    lowest_ground_m: number;
    lowest_at_xz: [number, number];
    highest_ground_m: number;
  };
  classes: Partial<Record<FloodClass, FloodClassGeo>>;
  zones: FloodZone[];
  bfe: FloodBfe[];
  marks: FloodMark[];
  notes: { nws_30th?: { gauge: string; impacts: { stage_ft: number; stage_ft_navd88?: number; text: string }[]; source: string; url: string } };
  bathtub: { from_m: number; step_m: number; share_below: number[]; source: string };
  buildings: FloodBuilding[];
  method: string;
};

/** One reference level for the river or rain models (flood_hand.json presets), with its source. */
export type FloodPreset = {
  id: string;
  model: "river" | "rain";
  river?: string; // river key
  ref?: string; // the gauge it was measured at (a key of gauges)
  label: string;
  short: string;
  elev_m?: number; // m NAVD88 at ref
  elev_ft?: number;
  rise_m?: number; // above the ref gauge's lidar-day river surface
  at_main_m?: number; // the same rise as a level at the river's own gauge (the slider's level)
  mm?: number; // rain
  date?: string | null;
  kind: string;
  where: string;
  source: string;
  url?: string;
  note?: string | null;
};
export type FloodRiver = {
  key: string;
  index: number; // 1-based, as in the grid's river layer
  name: string;
  gauge: string;
  gauge_url: string;
  surface_m: number; // the river's water surface in the DEM at its gauge (lidar day), m NAVD88
  first_in_box: { gauge_level_m: number; at_xz: [number, number]; ground_m: number; share_of_box: number } | null;
  /** The pool above a dam, fitted against the gauge's level from paired USGS records: pool = a + b x level. Cells
   *  whose drain surface is above split_m drain to the pool. */
  pool?: {
    a: number;
    b: number;
    n: number;
    surface_m: number;
    split_m: number;
    loo_rmse_m: number;
    constant_rise_rmse_m: number;
    source: string;
    low: { l30_m: number; anchor_l30_m: number; anchor_pool_m: number };
  } | null;
};
/** Per building: r = [river index, level at the river's gauge (m NAVD88) at which its edge is first reached, reach
 *  (1 the gauge's own, 2 the pool above the dam), ground m there]; p = [depression id, lowest ground m] for each
 *  depression along its edge. */
export type HandBuilding = { i: number; r: [number, number, number, number][]; p: [number, number][] };
export type HandData = {
  site: string;
  made: string;
  method: string;
  approved: boolean;
  frame: { ground_min_m: number; size_m: number };
  grid: { file: string; n: number; e0: number; n0: number; step: number; layout: { name: string; type: string; offset: number; count: number }[] };
  dem: { source: string; url: string; read: string | null; res_m: number; check_vs_box_lidar: { median_m: number; p05_m: number; p95_m: number } };
  channels: { source: string; url: string };
  rivers: FloodRiver[];
  gauges: Record<string, { name: string; url: string; river: string; surface: { m: number } }>;
  pond: { steps_mm: number[]; count: number; storage_m3: number; deepest_m: number; source: string };
  presets: FloodPreset[];
  buildings: HandBuilding[];
};
/** flood_grid.bin decoded: one value per vertex of the terrain mesh's lattice (rows north to south). */
export type HandGrid = {
  n: number;
  e0: number;
  n0: number;
  step: number;
  on: Record<number, Int16Array>; // per river index: the level at its gauge (cm NAVD88) at which the spot is reached
  reach: Record<number, Uint8Array>; // per river index: 1 the gauge's reach, 2 the pool above the dam
  dep: Uint16Array;
  ground: Int16Array;
  levels: Int16Array;
  steps: number;
};
export const NEVER = 32767;

export type FloodMode = "bathtub" | "river" | "rain";

/** How each zone class is drawn and named (FEMA's own words, shortened). */
export const ZONE_STYLE: Record<FloodClass, { label: string; short: string; fill: string; line: string; opacity: number; hatch?: boolean }> = {
  floodway: { label: "Regulatory floodway, inside the 1% zone", short: "Floodway (in the 1% zone)", fill: "#1d4ed8", line: "#1e3a8a", opacity: 0.42, hatch: true },
  sfha: { label: "1% annual chance flood (Zone A, AE): the 100-year floodplain", short: "1% chance, 100-year (A, AE)", fill: "#3b82f6", line: "#1d4ed8", opacity: 0.34 },
  x02: { label: "0.2% annual chance flood (shaded Zone X): the 500-year floodplain", short: "0.2% chance, 500-year (X)", fill: "#67e8f9", line: "#0891b2", opacity: 0.42 },
  xlevee: { label: "Reduced risk behind a levee (Zone X)", short: "Levee (X)", fill: "#a5b4fc", line: "#6366f1", opacity: 0.45 },
  x: { label: "Minimal flood hazard (Zone X, unshaded)", short: "Minimal (X)", fill: "#ffffff", line: "#cbd5e1", opacity: 0 },
  water: { label: "Open water", short: "Water", fill: "#93c5fd", line: "#3b82f6", opacity: 0.45 },
  other: { label: "Other mapped area", short: "Other", fill: "#cbd5e1", line: "#94a3b8", opacity: 0.4 },
};
export const DRAWN: FloodClass[] = ["floodway", "sfha", "x02", "xlevee", "water", "other"];
export const RING_COLOR = "#ea580c"; // buildings whose ground is below the water
export const WATER = { shallow: "#7cc4f5", deep: "#1e4f9c" };

export const FT_PER_M = 1 / 0.3048;
export const LEVEL_MIN = 0; // m NAVD88: low enough to show the tide marks, which sit under the box's lowest ground
export const levelMax = (d: FloodData | null) => (d ? Math.ceil((d.frame.ground_min_m + 10.5) * 2) / 2 : 16);

type FloodState = {
  mode: FloodMode; // which model draws the water
  river: string; // river mode: which river rises (flood_hand.json rivers[].key)
  stage: Record<string, number>; // river mode: the level at each river's gauge, m NAVD88
  rain: number; // rain mode: mm of rain
  hand: HandData | null;
  grid: HandGrid | null;
  handStatus: "idle" | "loading" | "ready" | "missing";
  level: number | null; // the water surface, m NAVD88 (null until flood.json picks the default)
  water: boolean; // draw the bathtub water
  zones: boolean; // draw the FEMA zones
  data: FloodData | null;
  status: "idle" | "loading" | "ready" | "missing";
  names: BuildingInfo[]; // buildings.json, from the loaded model (FloodTool hands it over)
  set: (p: Partial<Omit<FloodState, "set">>) => void;
};

const urlLevel = (() => {
  if (typeof location === "undefined") return null;
  const v = Number.parseFloat(new URLSearchParams(location.search).get("flood") ?? "");
  return Number.isFinite(v) ? v : null;
})();
/** ?floodmodel=river:schuylkill:4.96 or rain:74 (the bathtub keeps ?flood=). */
const urlModel = (() => {
  const out: { mode: FloodMode; river: string; stage: Record<string, number>; rain: number } = { mode: "bathtub", river: "schuylkill", stage: {}, rain: 50 };
  if (typeof location === "undefined") return out;
  const [m, a, b] = (new URLSearchParams(location.search).get("floodmodel") ?? "").split(":");
  if (m === "river" && a) {
    out.mode = "river";
    out.river = a;
    const v = Number.parseFloat(b ?? "");
    if (Number.isFinite(v)) out.stage[a] = v;
  } else if (m === "rain") {
    out.mode = "rain";
    const v = Number.parseFloat(a ?? "");
    if (Number.isFinite(v)) out.rain = v;
  }
  return out;
})();

export const useFlood = create<FloodState>((set) => ({
  ...urlModel,
  hand: null,
  grid: null,
  handStatus: "idle",
  level: urlLevel,
  water: true,
  zones: true,
  data: null,
  status: "idle",
  names: [],
  set: (p) => set(p),
}));

/** The water level now: the slider's, else the nearest 1% base flood elevation, else the lowest ground. */
export function currentLevel(): number | null {
  const s = useFlood.getState();
  if (s.level != null) return s.level;
  return s.data ? defaultLevel(s.data) : null;
}

export function defaultLevel(d: FloodData): number {
  const bfe = d.marks.find((m) => m.id === "bfe_near");
  return bfe ? bfe.elev_m : d.frame.ground_min_m;
}

const loads = new Map<string, Promise<FloodData | null>>();

/** flood.json for a model folder, once. null when the model has none. */
export function loadFlood(base: string): Promise<FloodData | null> {
  let p = loads.get(base);
  if (!p) {
    useFlood.getState().set({ status: "loading" });
    p = fetch(`${base}flood.json`)
      .then((r) => (r.ok && (r.headers.get("content-type") ?? "").includes("json") ? (r.json() as Promise<FloodData>) : null))
      .then((d) => (d && Array.isArray(d.marks) && d.frame ? d : null))
      .catch(() => null)
      .then((d) => {
        const s = useFlood.getState();
        s.set({ data: d, status: d ? "ready" : "missing", level: s.level ?? (d ? defaultLevel(d) : null) });
        return d;
      });
    loads.set(base, p);
  }
  return p;
}

const handLoads = new Map<string, Promise<HandData | null>>();

function decodeGrid(h: HandData, buf: ArrayBuffer): HandGrid | null {
  const L = Object.fromEntries(h.grid.layout.map((l) => [l.name, l]));
  const end = Math.max(...h.grid.layout.map((l) => l.offset + l.count * (l.type === "u8" ? 1 : 2)));
  if (!L.dep || !L.levels_cm || !L.ground_cm || buf.byteLength < end) return null;
  const on: Record<number, Int16Array> = {};
  const reach: Record<number, Uint8Array> = {};
  for (const rv of h.rivers) {
    const a = L[`on${rv.index}_cm`];
    const b = L[`reach${rv.index}`];
    if (!a || !b) return null;
    on[rv.index] = new Int16Array(buf, a.offset, a.count);
    reach[rv.index] = new Uint8Array(buf, b.offset, b.count);
  }
  return {
    n: h.grid.n,
    e0: h.grid.e0,
    n0: h.grid.n0,
    step: h.grid.step,
    on,
    reach,
    dep: new Uint16Array(buf, L.dep.offset, L.dep.count),
    ground: new Int16Array(buf, L.ground_cm.offset, L.ground_cm.count),
    levels: new Int16Array(buf, L.levels_cm.offset, L.levels_cm.count),
    steps: h.pond.steps_mm.length,
  };
}

/** flood_hand.json and flood_grid.bin for a model folder, once. null when the model has none. */
export function loadHand(base: string): Promise<HandData | null> {
  let p = handLoads.get(base);
  if (!p) {
    useFlood.getState().set({ handStatus: "loading" });
    p = fetch(`${base}flood_hand.json`)
      .then((r) => (r.ok && (r.headers.get("content-type") ?? "").includes("json") ? (r.json() as Promise<HandData>) : null))
      .then(async (h) => {
        if (!h || !h.grid || !Array.isArray(h.rivers)) return null;
        const r = await fetch(`${base}${h.grid.file}`);
        if (!r.ok) return null;
        const g = decodeGrid(h, await r.arrayBuffer());
        return g ? { h, g } : null;
      })
      .catch(() => null)
      .then((x) => {
        const s = useFlood.getState();
        if (!x) {
          s.set({ handStatus: "missing" });
          return null;
        }
        const stage = { ...s.stage };
        for (const rv of x.h.rivers) if (stage[rv.key] == null) stage[rv.key] = defaultStage(x.h, rv.key);
        s.set({ hand: x.h, grid: x.g, handStatus: "ready", stage });
        return x.h;
      });
    handLoads.set(base, p);
  }
  return p;
}

/** A river's first level: its most recent recorded event (Ida at 30th St, the record tide), else its first preset. */
export function defaultStage(h: HandData, river: string): number {
  const ps = h.presets.filter((p) => p.model === "river" && p.river === river && p.at_main_m != null);
  const ev = ps.filter((p) => p.kind === "event" && p.ref === river).sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))[0];
  const tide = ps.find((p) => p.id === "tide_max");
  return (ev ?? tide ?? ps[0])?.at_main_m ?? h.rivers.find((r) => r.key === river)?.surface_m ?? 0;
}

export const riverOf = (h: HandData, key: string) => h.rivers.find((r) => r.key === key) ?? h.rivers[0];
/** The river's water surface (m NAVD88) for a level at its gauge, on a reach: the level itself on the gauge's own
 *  (tidal) reach, the fitted pool above the dam on reach 2 (model3d/flood_hand.py connected()). */
export function reachSurface(rv: FloodRiver, level: number, reach: number): number {
  const p = rv.pool;
  if (!p || reach !== 2) return level;
  // the fit from the lowest fitted flood up; below it, joined to the lidar day's pair of surfaces (pool_at)
  const { l30_m: l1, anchor_l30_m: l0, anchor_pool_m: p0 } = p.low;
  const p1 = p.a + p.b * l1;
  const v = level >= l1 ? p.a + p.b * level : p0 + ((p1 - p0) * (level - l0)) / (l1 - l0);
  return Math.max(p.surface_m, v);
}

/** The water level (m NAVD88) of depression d (1-based) after `mm` of rain: linear between the pipeline's steps. */
export function pondLevel(g: HandGrid, h: HandData, d: number, mm: number): number {
  const st = h.pond.steps_mm;
  const k = Math.max(0, Math.min(st.length - 1, (mm - st[0]) / (st[1] - st[0])));
  const i = Math.min(st.length - 2, Math.floor(k));
  const base = (d - 1) * g.steps;
  const a = g.levels[base + i] / 100;
  const b = g.levels[base + i + 1] / 100;
  return a + (b - a) * (k - i);
}

/** The lattice cell nearest a model-frame point (x east, z = -north), or -1 outside. */
export function cellAt(g: HandGrid, x: number, z: number): number {
  const c = Math.round((x - g.e0) / g.step);
  const r = Math.round((g.n0 + z) / g.step);
  if (c < 0 || r < 0 || c >= g.n || r >= g.n) return -1;
  return r * g.n + c;
}

export type WaterSpec = { mode: FloodMode; level: number; river: string; stage: number; rain: number };
/** The model's water now, as one value: what the scene, the panel and the probe all work from. */
export function waterSpec(s: FloodState = useFlood.getState()): WaterSpec | null {
  const level = s.level ?? (s.data ? defaultLevel(s.data) : null);
  if (level == null) return null;
  const mode = s.mode !== "bathtub" && (!s.hand || !s.grid) ? "bathtub" : s.mode;
  const river = s.hand ? riverOf(s.hand, s.river).key : s.river;
  return { mode, level, river, stage: s.stage[river] ?? 0, rain: s.rain };
}
export const specKey = (w: WaterSpec | null) => (w ? `${w.mode}|${w.level}|${w.river}|${w.stage}|${w.rain}` : "");

/** The water surface at one lattice cell (m NAVD88), or NaN where it is dry. The bathtub's is the level everywhere. */
export function surfaceAt(w: WaterSpec, h: HandData | null, g: HandGrid | null, i: number): number {
  if (w.mode === "bathtub" || !h || !g || i < 0) return w.level;
  if (w.mode === "river") {
    const rv = riverOf(h, w.river);
    const on = g.on[rv.index]?.[i] ?? NEVER;
    if (on === NEVER || w.stage <= on / 100) return Number.NaN;
    return reachSurface(rv, w.stage, g.reach[rv.index][i]);
  }
  const d = g.dep[i];
  if (!d) return Number.NaN;
  return pondLevel(g, h, d, w.rain);
}

let surfCache: { key: string; surf: Float32Array; wet: number } | null = null;
/** The surface (m NAVD88, NaN dry) at every lattice cell for the river and rain models, and the share of the box's
 *  lattice cells under water (more than 1 cm deep). Cached per WaterSpec. */
export function waterGrid(w: WaterSpec, h: HandData, g: HandGrid): { surf: Float32Array; wet: number } {
  const key = specKey(w);
  if (surfCache?.key === key) return surfCache;
  const N = g.n * g.n;
  const surf = new Float32Array(N);
  let wet = 0;
  for (let i = 0; i < N; i++) {
    const s = surfaceAt(w, h, g, i);
    surf[i] = s;
    if (s - g.ground[i] / 100 > 0.01) wet++;
  }
  surfCache = { key, surf, wet: wet / N };
  return surfCache;
}

/** Buildings the river or the rain reaches: [index, depth m at the edge], deepest first (the bathtub: buildingsBelow). */
export function buildingsWet(w: WaterSpec, h: HandData, g: HandGrid): [number, number][] {
  const out: [number, number][] = [];
  if (w.mode === "river") {
    const rv = riverOf(h, w.river);
    for (const b of h.buildings) {
      const r = b.r.find((x) => x[0] === rv.index);
      if (!r || w.stage <= r[1]) continue;
      const dep = reachSurface(rv, w.stage, r[2]) - r[3];
      if (dep > 0.01) out.push([b.i, dep]);
    }
  } else if (w.mode === "rain") {
    for (const b of h.buildings) {
      let best = 0;
      for (const [d, ground] of b.p) best = Math.max(best, pondLevel(g, h, d, w.rain) - ground);
      if (best > CURB_M) out.push([b.i, best]);
    }
  }
  return out.sort((a, b) => b[1] - a[1]);
}

/** Rain: a building is listed when the pond at its edge is deeper than a curb (thinner water stands against most
 *  walls on the bare-earth ground and would list nearly every building). */
export const CURB_M = 0.15;

let urlTimer = 0;
/** Set the water level (m NAVD88), kept in the URL as ?flood= once the slider rests. */
export function setLevel(m: number) {
  useFlood.getState().set({ level: Math.round(m * 100) / 100 });
  clearTimeout(urlTimer);
  urlTimer = window.setTimeout(() => {
    const url = new URL(location.href);
    url.searchParams.set("flood", (Math.round(m * 100) / 100).toString());
    history.replaceState(null, "", url);
  }, 400);
}

let modelTimer = 0;
/** Switch the model or move its control; kept in the URL as ?floodmodel= once it rests. */
export function setModel(p: Partial<Pick<FloodState, "mode" | "river" | "rain">> & { stage?: number }) {
  const s = useFlood.getState();
  const { stage, ...rest } = p;
  const next: Partial<FloodState> = { ...rest };
  if (rest.rain != null) next.rain = Math.round(rest.rain);
  if (stage != null) next.stage = { ...s.stage, [rest.river ?? s.river]: Math.round(stage * 100) / 100 };
  s.set(next);
  clearTimeout(modelTimer);
  modelTimer = window.setTimeout(() => {
    const t = useFlood.getState();
    const url = new URL(location.href);
    if (t.mode === "bathtub") url.searchParams.delete("floodmodel");
    else url.searchParams.set("floodmodel", t.mode === "river" ? `river:${t.river}:${t.stage[t.river] ?? ""}` : `rain:${t.rain}`);
    history.replaceState(null, "", url);
  }, 400);
}

/** Buildings whose lowest ground (along the footprint edge) is below a level: [index, depth m], deepest first. */
export function buildingsBelow(d: FloodData, level: number): [number, number][] {
  const out: [number, number][] = [];
  for (const b of d.buildings) if (b.lag < level) out.push([b.i, level - b.lag]);
  return out.sort((a, b) => b[1] - a[1]);
}

/** Share of the box's ground under the level (the 1 m lidar ground), from the pipeline's bathtub curve. */
export function shareBelow(d: FloodData, level: number): number {
  const { from_m, step_m, share_below } = d.bathtub;
  const k = (level - from_m) / step_m;
  if (k <= 0) return 0;
  if (k >= share_below.length - 1) return share_below[share_below.length - 1] ?? 1;
  const i = Math.floor(k);
  return share_below[i] + (share_below[i + 1] - share_below[i]) * (k - i);
}

/** Two decimals, rounded half up (5.425 -> "5.43", where toFixed gives "5.42"). */
export const fix2 = (m: number) => (Math.round(m * 100 + 1e-7) / 100).toFixed(2);
/** The same level to the centimetre. */
export const sameLevel = (a: number, b: number) => Math.round(a * 100 + 1e-7) === Math.round(b * 100 + 1e-7);
export const dateLong = (iso: string | null | undefined) =>
  iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" }) : "";

// dev: the store on window, for the Playwright checks (tools/)
if (import.meta.env.DEV && typeof window !== "undefined") (window as unknown as { axonFlood: typeof useFlood }).axonFlood = useFlood;
