// Building colours for the model's "Colour by": clay, height, age (year built) and use, with the legends
// the panel draws. Small and three-free apart from Color, so the panel can import it without the model chunk.
import { Color } from "three";
import type { ColorBy } from "../state";
import type { BuildingInfo } from "./info";

export const CLAY = "#f5f3fa";
export const NO_DATA = "#d9d5e2";
// violet, light to deep, for height (the site's primary)
const HEIGHT = ["#f6f4ff", "#e2d9fd", "#c3aef8", "#9a6df0", "#6d2bd9", "#3b1088"];
// the site's warm "more" ramp (VisionPitts), light = new, dark = old
const AGE = ["#fdf4e3", "#f5d9ab", "#eaa86f", "#d36f46", "#a8432f", "#6f2422"];

const USES: [RegExp, string, string][] = [
  [/mixed/i, "Mixed use", "#c4b5fd"],
  [/resid|apart|house|dwell|condo|row/i, "Residential", "#f3c98f"],
  [/office|commerc|business|bank/i, "Office", "#8b5cf6"],
  [/retail|shop|store|restaurant|market|mall/i, "Retail", "#f0abfc"],
  [/hotel|lodg|motel/i, "Hotel", "#fda4af"],
  [/civic|gov|institut|school|univers|college|educat|hospital|health|museum|library|public|station|transport/i, "Institutional", "#7dd3fc"],
  [/relig|church|worship|cathedral|synag|mosque|temple/i, "Religious", "#fcd34d"],
  [/industr|utility|warehouse|manufact/i, "Industrial", "#a8a29e"],
  [/park(ing)?\b|garage/i, "Parking", "#cbd5e1"],
];
const OTHER: [string, string] = ["Other", "#e9e3f7"];
const UNKNOWN: [string, string] = ["Not recorded", CLAY];

export function useClass(use: string | null | undefined): [string, string] {
  if (!use || !use.trim()) return UNKNOWN;
  for (const [re, name, colour] of USES) if (re.test(use)) return [name, colour];
  return OTHER;
}

export type BuildingStats = { maxH: number; minYear: number; maxYear: number; uses: [string, string, number][]; noYear: number; noHeight: number };

export function buildingStats(list: BuildingInfo[], maxHeight?: number): BuildingStats {
  let maxH = 0;
  let minYear = Infinity;
  let maxYear = -Infinity;
  let noYear = 0;
  let noHeight = 0;
  const uses = new Map<string, [string, number]>();
  for (const b of list) {
    if (b.height_m != null && b.height_m > 0) maxH = Math.max(maxH, b.height_m);
    else noHeight++;
    if (b.year_built != null && b.year_built > 1600 && b.year_built < 2100) {
      minYear = Math.min(minYear, b.year_built);
      maxYear = Math.max(maxYear, b.year_built);
    } else noYear++;
    const [name, colour] = useClass(b.use);
    const u = uses.get(name) ?? [colour, 0];
    u[1]++;
    uses.set(name, u);
  }
  if (!maxH) maxH = maxHeight ?? 100;
  if (!Number.isFinite(minYear)) [minYear, maxYear] = [1850, 2025];
  const order = [...uses.entries()].map(([n, [c, k]]) => [n, c, k] as [string, string, number]);
  // most common first, "Other" and "Not recorded" last
  order.sort((a, b) => +(a[0] === OTHER[0] || a[0] === UNKNOWN[0]) - +(b[0] === OTHER[0] || b[0] === UNKNOWN[0]) || b[2] - a[2]);
  return { maxH, minYear, maxYear, uses: order, noYear, noHeight };
}

/** 0..1 along the height ramp: log scale above about four stories, so the many low buildings and the few towers
 *  both read. */
export const heightT = (h: number, maxH: number) => Math.min(1, Math.log1p(Math.max(0, h) / 12) / Math.log1p(maxH / 12));
/** 0..1 along the age ramp: 0 = newest, 1 = oldest. */
export const ageT = (y: number, s: BuildingStats) => (s.maxYear > s.minYear ? Math.min(1, Math.max(0, (s.maxYear - y) / (s.maxYear - s.minYear))) : 0.5);

const ramp = (stops: string[]) => {
  const cs = stops.map((h) => new Color(h));
  return (t: number, out: Color) => {
    const x = Math.min(1, Math.max(0, t)) * (cs.length - 1);
    const i = Math.min(cs.length - 2, Math.floor(x));
    return out.copy(cs[i]).lerp(cs[i + 1], x - i);
  };
};
const heightRamp = ramp(HEIGHT);
const ageRamp = ramp(AGE);

/** One linear RGB colour per building (alpha left for the caller), for the shader's lookup texture. */
export function buildingColors(list: BuildingInfo[], by: ColorBy, s: BuildingStats, out: Float32Array, stride = 4): Float32Array {
  const c = new Color();
  const clay = new Color(CLAY);
  const none = new Color(NO_DATA);
  list.forEach((b, i) => {
    if (by === "height") b.height_m != null && b.height_m > 0 ? heightRamp(heightT(b.height_m, s.maxH), c) : c.copy(none);
    else if (by === "age") b.year_built != null && b.year_built > 1600 ? ageRamp(ageT(b.year_built, s), c) : c.copy(none);
    else if (by === "use") c.set(useClass(b.use)[1]);
    else c.copy(clay);
    // Color keeps linear values internally: exactly what the shader wants
    out[i * stride] = c.r;
    out[i * stride + 1] = c.g;
    out[i * stride + 2] = c.b;
  });
  return out;
}

export type Legend =
  | { kind: "ramp"; gradient: string; ticks: { at: number; label: string }[]; none?: number; noneLabel: string }
  | { kind: "cats"; items: { label: string; color: string; count: number }[] };

const gradient = (stops: string[]) => `linear-gradient(90deg, ${stops.join(", ")})`;

export function legendFor(by: ColorBy, s: BuildingStats): Legend | null {
  if (by === "height") {
    const ticks = [10, 30, 100, 200].filter((h) => h <= s.maxH * 0.9).map((h) => ({ at: heightT(h, s.maxH), label: `${h}` }));
    ticks.unshift({ at: 0, label: "0" });
    ticks.push({ at: 1, label: `${Math.round(s.maxH)} m` });
    // drop a round tick that would crowd the top label
    const shown = ticks.filter((t, i) => i === ticks.length - 1 || 1 - t.at > 0.2);
    return { kind: "ramp", gradient: gradient(HEIGHT), ticks: shown, none: s.noHeight, noneLabel: "No height" };
  }
  if (by === "age") {
    // a timeline: oldest (dark) on the left, newest (light) on the right
    const span = s.maxYear - s.minYear;
    const step = span > 120 ? 50 : span > 40 ? 25 : 10;
    const ticks: { at: number; label: string }[] = [{ at: 0, label: String(s.minYear) }];
    for (let y = Math.ceil((s.minYear + step * 0.4) / step) * step; y <= s.maxYear - step * 0.4; y += step) ticks.push({ at: 1 - ageT(y, s), label: String(y) });
    ticks.push({ at: 1, label: String(s.maxYear) });
    return { kind: "ramp", gradient: gradient([...AGE].reverse()), ticks, none: s.noYear, noneLabel: "No date" };
  }
  if (by === "use") return { kind: "cats", items: s.uses.map(([label, color, count]) => ({ label, color, count })) };
  return null;
}
