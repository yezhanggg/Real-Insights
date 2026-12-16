// The web research shards (research/merge.py -> model/dossier/<file>.json, schema clm.dossier.web.v1) and the
// schematic floor plates (model3d/floors.py -> model/floors.json, clm.floors.v1), read defensively: either file may
// be missing (not built yet, or a place without research), and then the tabs say so instead of failing.
// The research loader is model/dossier.ts (workstream B) when it is there; until then the shard is fetched here.
import { useEffect, useState } from "react";
import type { ModelRef } from "../../model/info";

/** A claim's source: an index into the shard's `sources` and the quote that supports it. */
export type SrcRef = { s: number; q: string };
export type WebSource = { url: string; publisher: string; accessed: string; confidence: "high" | "medium" | "low" };
export type WebNum = { value: number; unit: string; as_of: number | null; conv?: Record<string, number>; src: SrcRef } | null;

export type WebDossier = {
  schema: "clm.dossier.web.v1";
  id: string;
  status?: "pending" | "failed";
  see?: string;
  subject?: string;
  members?: string[];
  tier?: string | null;
  name?: string | null;
  address?: string | null;
  review?: "pending" | "verified";
  researched?: string | null;
  verified_at?: string | null;
  summary?: string;
  identity?: { matched_by: string | null; note: string; src: SrcRef[] };
  names?: { name: string; kind: string; from: number | null; to: number | null; src: SrcRef }[];
  space?: Partial<Record<"gfa" | "rentable_area" | "floors_above" | "floors_below" | "units" | "hotel_keys" | "parking_spaces" | "typical_plate" | "floor_to_floor", WebNum>> & {
    use_mix?: { use: string; floors: string; area: WebNum; src: SrcRef }[];
  };
  floor_plans?: { url: string; publisher: string; floors: string; kind: string; rights: string; accessed: string; note: string }[];
  price?: {
    construction_cost?: WebNum;
    sales?: { date: string; price: WebNum; scope: string; src: SrcRef }[];
    asking_rent?: { what: string; rent: WebNum; src: SrcRef }[];
  };
  dates?: Partial<Record<"construction_start" | "completed" | "opened", WebNum>> & { renovations?: { year: number; what: string; src: SrcRef }[] };
  history?: { year: number | null; year_end: number | null; kind: string; text: string; src: SrcRef[]; corroborates?: string }[];
  corroborations?: { fact: string; ours: string | number; ours_source: string; web: string | number; src: SrcRef | null }[];
  conflicts?: { field: string; ours: string; ours_source: string; web: string; src: SrcRef; origin?: string }[];
  not_found?: { topic: string; reason: string }[];
  people?: { name: string; role: string }[];
  sources?: WebSource[];
  claims?: number;
  cut?: string;
};

/** The same rule merge.py uses for file names. */
export const fileKey = (id: string) => id.replace(/[^A-Za-z0-9._-]/g, "_");

type Loader = { loadDossier?: (id: string, ...rest: unknown[]) => Promise<unknown> };
// import.meta.glob finds model/dossier.ts when it exists and nothing when it does not, so this builds either way.
const fromB = import.meta.glob<Loader>("../../model/dossier.ts");

const isShard = (x: unknown): x is WebDossier => !!x && typeof x === "object" && (x as { schema?: string }).schema === "clm.dossier.web.v1";

const cache = new Map<string, Promise<WebDossier | null>>();
async function fetchShard(base: string, id: string): Promise<WebDossier | null> {
  const r = await fetch(`${base}dossier/${fileKey(id)}.json`);
  if (!r.ok || !(r.headers.get("content-type") ?? "").includes("json")) return null;
  const j: unknown = await r.json();
  return isShard(j) ? j : null;
}

/** One building's shard, following a member's pointer to its subject's dossier once. null: nothing to show. */
export function loadResearch(ref: ModelRef, id: string): Promise<WebDossier | null> {
  const key = `${ref.base}|${id}`;
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      let d: WebDossier | null = null;
      const b = Object.values(fromB)[0];
      if (b) {
        try {
          const mod = await b();
          const got = await mod.loadDossier?.(id);
          if (isShard(got)) d = got;
        } catch {
          /* fall back to the file */
        }
      }
      d ??= await fetchShard(ref.base, id).catch(() => null);
      if (d?.see && d.see !== id) d = (await fetchShard(ref.base, d.see).catch(() => null)) ?? d;
      return d;
    })();
    cache.set(key, p);
  }
  return p;
}

/** undefined while loading, null when there is no research for it. */
export function useResearch(ref: ModelRef | null, id: string | undefined): WebDossier | null | undefined {
  const [state, setState] = useState<{ key: string; d: WebDossier | null } | null>(null);
  const key = ref && id ? `${ref.base}|${id}` : "";
  useEffect(() => {
    if (!ref || !id) return;
    let live = true;
    loadResearch(ref, id).then((d) => live && setState({ key: `${ref.base}|${id}`, d }), () => live && setState({ key: `${ref.base}|${id}`, d: null }));
    return () => {
      live = false;
    };
  }, [ref, id]);
  if (!key) return null;
  return state?.key === key ? state.d : undefined;
}

// ---- floors.json ----
export type Ring = [number, number][] | number[];
export type FloorsRec = {
  id: string;
  i: number;
  storeys?: number;
  storeys_source?: string;
  height_m?: number;
  ftf_m?: number;
  gfa_est_m2?: number;
  gfa_est_sqft?: number;
  reported?: { what: string; sqft: number; m2: number; diff_pct: number | null; shared_parcels?: number; shared_property?: boolean }[];
  plates: { from: number; to: number; area_m2: number; poly: Ring[][] }[];
  core?: { estimated: true; label: string; use: string; share: number; area_m2: number; storeys: [number, number]; poly: Ring[][] };
  flags?: string[];
  note?: string;
};
export type FloorsDoc = { schema: string; label?: string; method?: string[]; buildings: FloorsRec[] };

const floorsCache = new Map<string, Promise<Map<string, FloorsRec> | null>>();
export function loadFloors(ref: ModelRef): Promise<Map<string, FloorsRec> | null> {
  let p = floorsCache.get(ref.base);
  if (!p) {
    p = fetch(`${ref.base}floors.json`)
      .then((r) => (r.ok && (r.headers.get("content-type") ?? "").includes("json") ? (r.json() as Promise<FloorsDoc>) : null))
      .then((doc) => (doc && Array.isArray(doc.buildings) ? new Map(doc.buildings.map((b) => [b.id, b])) : null))
      .catch(() => null);
    floorsCache.set(ref.base, p);
  }
  return p;
}

/** undefined while loading, null when there is no floors.json or no record for the building. */
export function useFloors(ref: ModelRef | null, id: string | undefined, on: boolean): FloorsRec | null | undefined {
  const [all, setAll] = useState<{ base: string; m: Map<string, FloorsRec> | null } | null>(null);
  useEffect(() => {
    if (!ref || !on) return;
    let live = true;
    loadFloors(ref).then((m) => live && setAll({ base: ref.base, m }));
    return () => {
      live = false;
    };
  }, [ref, on]);
  if (!ref || !id) return null;
  if (!all || all.base !== ref.base) return undefined;
  return all.m?.get(id) ?? null;
}
