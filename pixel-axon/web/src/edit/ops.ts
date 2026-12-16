// A scenario is a list of edits (ops), applied in order to the model as built. Everything the viewer shows for a
// scenario (buildings taken down, proposal massings, street changes, the numbers) is worked out again from the list,
// so undo and redo are exact: no state drifts between steps.
import type { P2, Setback } from "./geom";

export type Use = "residential" | "office" | "retail" | "mixed" | "hotel" | "lab";
export const USES: { value: Use; label: string }[] = [
  { value: "residential", label: "Homes" },
  { value: "office", label: "Office" },
  { value: "retail", label: "Shops" },
  { value: "mixed", label: "Mixed" },
  { value: "hotel", label: "Hotel" },
  { value: "lab", label: "Lab" },
];

export type StreetChange = "close" | "bike" | "plaza" | "lanes";

/** Take a building down (b: index into buildings.json). */
export type DemolishOp = { k: "demolish"; b: number };
/** Put a massing up: on a building's lot (or its footprint), or on a drawn outline (ring, [east, north] m). */
export type BuildOp = {
  k: "build";
  id: string;
  lot?: number; // building index whose lot (or footprint) it stands on
  base?: "lot" | "footprint";
  ring?: P2[];
  floors: number;
  f2f: number; // floor to floor, m
  setbacks: Setback[];
  use: Use;
};
/** Change streets (links: ids in the street source: mobility.json edges, or the City centreline segments). */
export type StreetOp = { k: "street"; src: "mobility" | "city"; links: number[]; change: StreetChange; lanes?: number };
export type Op = DemolishOp | BuildOp | StreetOp;

export const FLOORS = { min: 1, max: 90 };
export const F2F = { min: 2.8, max: 6, step: 0.1 };
export const INSET = { min: 0, max: 15 };

/** What a list of ops comes to. */
export type World = {
  gone: Set<number>;
  builds: BuildOp[];
  streets: StreetOp[]; // the last word on each link
};

export function world(ops: Op[]): World {
  const gone = new Set<number>();
  const builds = new Map<string, BuildOp>();
  const streets = new Map<string, StreetOp>();
  for (const op of ops) {
    if (op.k === "demolish") gone.add(op.b);
    else if (op.k === "build") builds.set(op.id, op);
    else for (const l of op.links) streets.set(`${op.src}:${l}`, { ...op, links: [l] });
  }
  return { gone, builds: [...builds.values()], streets: [...streets.values()] };
}

/** How many changes a scenario makes (the stage pill). */
export const changeCount = (w: World) => w.gone.size + w.builds.length + w.streets.length;

export const newId = () => Math.random().toString(36).slice(2, 8);

// ---------------------------------------------------------------- reading an op list from outside (a link, storage)

const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v < 1e7 ? v : null);

/** A clean op list from untrusted JSON (a shared link, localStorage): anything malformed is left out. */
export function sanitize(raw: unknown, nBuildings: number): Op[] {
  if (!Array.isArray(raw)) return [];
  const out: Op[] = [];
  for (const r of raw.slice(0, 500)) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    if (o.k === "demolish") {
      const b = int(o.b);
      if (b != null && (nBuildings <= 0 || b < nBuildings)) out.push({ k: "demolish", b });
    } else if (o.k === "build") {
      const lot0 = int(o.lot);
      const lot = lot0 != null && (nBuildings <= 0 || lot0 < nBuildings) ? lot0 : null;
      const ring = Array.isArray(o.ring)
        ? (o.ring as unknown[])
            .filter((p): p is [number, number] => Array.isArray(p) && p.length >= 2 && p.every((x) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) < 1e5))
            .slice(0, 200)
            .map((p) => [p[0], p[1]] as P2)
        : undefined;
      if (lot == null && (!ring || ring.length < 3)) continue;
      const setbacks = Array.isArray(o.setbacks)
        ? (o.setbacks as unknown[])
            .slice(0, 4)
            .map((s) => s as Record<string, unknown>)
            .map((s) => ({ at: Math.round(num(s?.at, 1, FLOORS.max, 1)), inset: num(s?.inset, INSET.min, INSET.max, 0) }))
        : [];
      const use = USES.some((u) => u.value === o.use) ? (o.use as Use) : "mixed";
      out.push({
        k: "build",
        id: typeof o.id === "string" && /^[\w-]{1,16}$/.test(o.id) ? o.id : newId(),
        ...(lot != null ? { lot, base: o.base === "footprint" ? "footprint" : "lot" } : {}),
        ...(ring && ring.length >= 3 && lot == null ? { ring } : {}),
        floors: Math.round(num(o.floors, FLOORS.min, FLOORS.max, 4)),
        f2f: Math.round(num(o.f2f, F2F.min, F2F.max, 3.5) * 10) / 10,
        setbacks,
        use,
      } as BuildOp);
    } else if (o.k === "street") {
      const links = Array.isArray(o.links) ? (o.links as unknown[]).map(int).filter((x): x is number => x != null).slice(0, 50) : [];
      const change = (["close", "bike", "plaza", "lanes"] as const).find((c) => c === o.change);
      if (!links.length || !change) continue;
      out.push({ k: "street", src: o.src === "mobility" ? "mobility" : "city", links, change, ...(change === "lanes" ? { lanes: Math.round(num(o.lanes, 0, 8, 1)) } : {}) });
    }
  }
  return out;
}
