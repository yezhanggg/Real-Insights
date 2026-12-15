// The snow tool's state and its data (method: content/methods/snow-melt.md; the melt itself is in snowModel.ts).
// Light: the Tools card in the main bundle reads it. The storms and the weather after them are real (NOAA GHCN-Daily at
// Philadelphia International Airport, NASA POWER sky, from model3d/snow_climate.py); the melt at each spot is modelled
// and every number the tool shows says so.
import { create } from "zustand";
import { type Scenario, type SnowClimate, stormScenario, typicalScenario } from "./snowModel";

export type SnowView = "cover" | "melt";

type SnowState = {
  /** "typical", or a storm's id (its first day, YYYY-MM-DD) */
  scenario: string;
  /** cm of new snow, for the typical scenario (a real storm brings its own) */
  depth: number;
  /** days since the storm ended */
  days: number;
  view: SnowView;
  data: SnowClimate | null;
  status: "idle" | "loading" | "ready" | "missing";
  set: (p: Partial<Omit<SnowState, "set">>) => void;
};

export const useSnow = create<SnowState>((set) => ({
  scenario: "",
  depth: 15,
  days: 2,
  view: "cover",
  data: null,
  status: "idle",
  set: (p) => set(p),
}));

/** Typical-scenario sizes: round, illustrative depths. */
export const TYPICAL_DEPTHS = [
  { id: "light", label: "5 cm", depth: 5, note: "A light snowfall: 5 cm (2 in), an illustrative size" },
  { id: "moderate", label: "15 cm", depth: 15, note: "A moderate storm: 15 cm (6 in), an illustrative size" },
];

const loads = new Map<string, Promise<SnowClimate | null>>();

/** snow_climate.json for a model folder, once. null when the model has none. The latest winter's storm opens first. */
export function loadSnowClimate(base: string): Promise<SnowClimate | null> {
  let p = loads.get(base);
  if (!p) {
    useSnow.getState().set({ status: "loading" });
    p = fetch(`${base}snow_climate.json`)
      .then((r) => (r.ok && (r.headers.get("content-type") ?? "").includes("json") ? (r.json() as Promise<SnowClimate>) : null))
      .then((d) => (d && Array.isArray(d.storms) && d.normals ? d : null))
      .catch(() => null)
      .then((d) => {
        const s = useSnow.getState();
        const scenario = s.scenario || (d?.storms.length ? d.storms[d.storms.length - 1].id : "typical");
        s.set({ data: d, status: d ? "ready" : "missing", scenario });
        return d;
      });
    loads.set(base, p);
  }
  return p;
}

const cache = new Map<string, Scenario>();
/** The chosen scenario, worked out once per storm (or per typical depth). lat/lon: the box (for the sun's path). */
export function scenarioOf(s: Pick<SnowState, "scenario" | "depth" | "data">, lat: number, lon: number): Scenario | null {
  const d = s.data;
  if (!d) return null;
  const storm = d.storms.find((x) => x.id === s.scenario);
  const key = storm ? `${storm.id}|${lat.toFixed(3)}` : `typical|${s.depth}|${lat.toFixed(3)}`;
  let sc = cache.get(key);
  if (!sc) {
    sc = storm ? stormScenario(d, storm, lat, lon) : typicalScenario(d, s.depth, lat, lon);
    if (cache.size > 40) cache.clear();
    cache.set(key, sc);
  }
  return sc;
}

export const cmLabel = (cm: number) => `${Math.round(cm)} cm (${Math.round(cm / 2.54)} in)`;
export const tempLabel = (c: number | null) => (c == null ? "–" : `${Math.round(c)} °C (${Math.round((c * 9) / 5 + 32)} °F)`);
