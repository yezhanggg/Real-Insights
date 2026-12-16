// Building dossiers (update plan B10): loaders only; the panel workstream renders them.
//
// Files (written by research/merge.py and model3d/floors.py into the model folder):
//   dossier/index.json   id -> tier, content hash, claim count, has plan links, review state, one-line summary
//                        (or {see: subject} for a fragment of a bigger building, {st: "pending" | "failed"} when not
//                        researched yet)
//   dossier/<file>.json  one building's sourced dossier, 60 KB at most; <file> = id with anything but
//                        [A-Za-z0-9._-] turned into "_" (ids such as "lidar:446,-70")
//   floors.json          schematic floor plates (modelled, method not yet approved), fetched only when asked for
//
// Every claim keeps its source ({s: index into sources, q: quote}); show the quote, the publisher, the access date
// and the link with it. review "pending" = gate 2 (the per-claim review) has not judged the dossier yet.

import { assetUrl, type ModelRef } from "./info";

export type DossierSource = { url: string; publisher: string; accessed: string; confidence: "high" | "medium" | "low" };
export type SrcRef = { s: number; q: string };
export type DossierNum = {
  value: number;
  unit: "sqft" | "m2" | "ft" | "m" | "count" | "usd" | "usd_per_month" | "usd_per_sqft_year" | "year";
  as_of: number | null;
  /** the value in the other unit system: m2 + sqft for areas, m + ft for lengths */
  conv?: { m2?: number; sqft?: number; m?: number; ft?: number; usd_per_m2_year?: number };
  src: SrcRef;
};
export type DossierUse =
  | "office" | "residential" | "hotel" | "retail" | "parking" | "institutional" | "civic" | "religious"
  | "industrial" | "mechanical" | "other";

export type Dossier = {
  schema: "clm.dossier.web.v1";
  id: string;
  subject: string;
  members: string[];
  tier: "A" | "B" | "C" | "D" | null;
  name: string | null;
  address: string | null;
  review: "pending" | "verified";
  researched: string | null;
  verified_at: string | null;
  summary: string;
  identity: { matched_by: "address" | "name_and_block" | "coordinates" | "uncertain" | null; note: string; src: SrcRef[] };
  names: { name: string; kind: "current" | "former" | "original" | "popular"; from: number | null; to: number | null; src: SrcRef }[];
  space: Partial<Record<
    "gfa" | "rentable_area" | "floors_above" | "floors_below" | "units" | "hotel_keys" | "parking_spaces" | "typical_plate" | "floor_to_floor",
    DossierNum
  >> & { use_mix?: { use: DossierUse; floors: string; area: DossierNum | null; src: SrcRef }[] };
  floor_plans: {
    url: string;
    publisher: string;
    floors: string;
    kind: "measured_drawing" | "nomination_figure" | "leasing_plan" | "archive_scan";
    rights: "public_domain" | "publisher_copyright" | "unknown";
    accessed: string;
    note: string;
  }[];
  price: {
    construction_cost?: DossierNum;
    sales?: { date: string; price: DossierNum; scope: "whole_building" | "portfolio" | "interest"; src: SrcRef }[];
    asking_rent?: { what: string; rent: DossierNum; src: SrcRef }[];
  };
  dates: {
    construction_start?: DossierNum;
    completed?: DossierNum;
    opened?: DossierNum;
    renovations?: { year: number; what: string; src: SrcRef }[];
  };
  history: {
    year: number | null;
    year_end: number | null;
    kind: "origin" | "construction" | "alteration" | "use_change" | "designation" | "event" | "predecessor";
    text: string;
    src: SrcRef[];
    /** a designation year that equals the register's: the register named here */
    corroborates?: string;
  }[];
  /** web claims equal to a dataset fact: a mark on the dataset row, not a second row */
  corroborations: {
    fact: "year_built" | "opened" | "stories" | "floor_area" | "name" | "architect";
    ours: string | number;
    ours_source: string;
    web: string | number;
    src: SrcRef | null;
    [k: string]: unknown;
  }[];
  /** both values kept, no winner picked; origin "agent" (the researcher wrote it) or "merge" (found when merging) */
  conflicts: { field: string; ours: string; ours_source: string; web: string; src: SrcRef; origin: "agent" | "merge" }[];
  not_found: { topic: "names" | "history" | "space" | "floor_plans" | "price" | "dates"; reason: string }[];
  people: { name: string; role: "architect" | "engineer" | "builder" | "historic_figure" }[];
  sources: DossierSource[];
  claims: number;
  /** set when items were left out to keep the file under 60 KB */
  cut?: string;
};

export type DossierIndexEntry =
  | { t: Dossier["tier"]; h: string; n: number; p: boolean; r: "v" | "p"; s: string }
  | { see: string }
  | { t: Dossier["tier"]; st: "pending" | "failed" };
export type DossierIndex = {
  schema: "clm.dossier.index.v1";
  generated: string;
  buildings: Record<string, DossierIndexEntry>;
};

/** What loadDossier resolves with: the dossier, or why there is none. */
export type DossierResult =
  | { status: "ok"; dossier: Dossier; via?: string }
  | { status: "pending" | "failed" | "missing" };

export const dossierFile = (id: string) => `dossier/${id.replace(/[^A-Za-z0-9._-]/g, "_")}.json`;

const indexCache = new Map<string, Promise<DossierIndex | null>>();
const shardCache = new Map<string, Promise<DossierResult>>();

/** dossier/index.json, once per model folder; null when the model has no dossiers (tried again next time). */
export function loadDossierIndex(ref: ModelRef): Promise<DossierIndex | null> {
  let p = indexCache.get(ref.base);
  if (!p) {
    p = fetch(assetUrl(ref, "dossier/index.json"))
      .then((r) => (r.ok ? (r.json() as Promise<DossierIndex>) : null))
      .catch(() => null);
    indexCache.set(ref.base, p);
    p.then((v) => v || indexCache.delete(ref.base));
  }
  return p;
}

/** The index entry without waiting (null until the index has loaded). */
export function dossierEntry(index: DossierIndex | null, id: string): DossierIndexEntry | null {
  return index?.buildings[id] ?? null;
}

/** One building's dossier, cached. A fragment of a bigger building resolves to that building's dossier
 *  (`via` = the fragment's own id). Failed fetches are not cached. */
export function loadDossier(ref: ModelRef, id: string): Promise<DossierResult> {
  const key = ref.base + "\n" + id;
  let p = shardCache.get(key);
  if (!p) {
    p = (async (): Promise<DossierResult> => {
      const index = await loadDossierIndex(ref);
      const entry = index?.buildings[id];
      if (index && !entry) return { status: "missing" };
      if (entry && "see" in entry) {
        const r = await loadDossier(ref, entry.see);
        return r.status === "ok" ? { ...r, via: id } : r;
      }
      if (entry && "st" in entry) return { status: entry.st };
      const res = await fetch(assetUrl(ref, dossierFile(id)));
      if (!res.ok) throw new Error(`dossier ${id}: HTTP ${res.status}`);
      const d = (await res.json()) as Dossier | { id: string; see?: string; status?: "pending" | "failed" };
      if ("see" in d && d.see) {
        const r = await loadDossier(ref, d.see);
        return r.status === "ok" ? { ...r, via: id } : r;
      }
      if ("schema" in d && "sources" in d) return { status: "ok", dossier: d as Dossier };
      return { status: ("status" in d && d.status) || "pending" };
    })();
    shardCache.set(key, p);
    p.catch(() => shardCache.delete(key));
  }
  return p;
}

/** The dossier if it is already loaded, without fetching (for a first paint without a spinner). */
export async function dossierIfLoaded(ref: ModelRef, id: string): Promise<DossierResult | null> {
  const p = shardCache.get(ref.base + "\n" + id);
  return p ? p.catch(() => null) : null;
}

export const PREFETCH_HOVER_MS = 300;

/** Call when the pointer enters a building: after 300 ms of hover the dossier is fetched in the background.
 *  Returns the cancel to call when the pointer leaves. */
export function prefetchDossierOnHover(ref: ModelRef, id: string, delayMs = PREFETCH_HOVER_MS): () => void {
  const t = setTimeout(() => {
    loadDossier(ref, id).catch(() => {});
  }, delayMs);
  return () => clearTimeout(t);
}

/** The source behind a claim. */
export function sourceOf(d: Dossier, ref: SrcRef): DossierSource & { quote: string } {
  return { ...d.sources[ref.s], quote: ref.q };
}

// ------------------------------------------------------------------ schematic floor plates (floors.json)

/** Rings in the viewer's frame (x east, z = -north), integers in decimetres: [x0, z0, x1, z1, ...]; per polygon
 *  the outer ring first, then holes. */
export type FloorPoly = number[][][];
export type FloorPlate = { from: number; to: number; area_m2: number; poly: FloorPoly };
export type BuildingFloors = {
  id: string;
  i: number;
  storeys?: number;
  storeys_source?: string;
  height_m?: number;
  ftf_m?: number;
  gfa_est_m2?: number;
  gfa_est_sqft?: number;
  /** reported areas, shown first; diff_pct = (estimate - reported) / reported */
  reported?: { what: string; sqft: number; m2: number; diff_pct: number | null; shared_parcels?: number; shared_property?: boolean }[];
  plates: FloorPlate[];
  /** 6+ storeys only: drawn dashed, labelled "estimated, not surveyed" */
  core?: { estimated: true; label: string; use: string; share: number; area_m2: number; storeys: [number, number]; poly: FloorPoly };
  flags?: string[];
  note?: string;
};
export type FloorsFile = {
  schema: "clm.floors.v1";
  method: string[];
  approved: boolean;
  label: string;
  axes: string;
  buildings: BuildingFloors[];
};

const floorsCache = new Map<string, Promise<Map<string, BuildingFloors> | null>>();

/** floors.json (about 1.6 MB, 350 KB gzipped), once per model folder, keyed by building id. */
export function loadFloors(ref: ModelRef): Promise<Map<string, BuildingFloors> | null> {
  let p = floorsCache.get(ref.base);
  if (!p) {
    p = fetch(assetUrl(ref, "floors.json"))
      .then((r) => (r.ok ? (r.json() as Promise<FloorsFile>) : null))
      .then((f) => (f ? new Map(f.buildings.map((b) => [b.id, b])) : null))
      .catch(() => null);
    floorsCache.set(ref.base, p);
    p.then((v) => v || floorsCache.delete(ref.base));
  }
  return p;
}
