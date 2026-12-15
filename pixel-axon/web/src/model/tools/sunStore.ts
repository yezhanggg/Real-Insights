// The sun tool's own state (its panel, the scene's live sun, the hours-of-sun overlay, the probe card): the day,
// the clock, play, the view, and whether trees cast shade. Light: the Tools card in the main bundle reads it.
// The day and clock are kept in the address as ?t=2026-06-21T14:30 (plan.md 4.5), so a view is a link.
import { create } from "zustand";
import { useStore } from "../../state";
import type { TreeMode } from "./canopy";
import { easternNow, type Geo, geoOf, isoDate, sunDay, validDate, ymd } from "./sunMath";

/** time: shadows at the chosen moment; hours: hours of direct sun over the chosen day; solar: sunlight energy over a
 *  typical year (or one month of it), kWh/m². */
export type SunView = "time" | "hours" | "solar";
export type { TreeMode };

type SunState = {
  date: string; // YYYY-MM-DD, Eastern time
  minutes: number; // local clock, minutes after midnight
  playing: boolean;
  /** day: sunrise to sunset; year: the same clock time, day after day through the year */
  playMode: "day" | "year";
  view: SunView;
  trees: TreeMode; // trees in the shade: crowns in leaf (solid), bare (winter, modelled light through), or none
  solarMonth: number; // the solar view's period: 0 the year, 1-12 a month
  geo: Geo | null; // the open model's place
  set: (p: Partial<Omit<SunState, "set">>) => void;
};

function initial(): { date: string; minutes: number } {
  const now = easternNow();
  const t = typeof location !== "undefined" ? new URLSearchParams(location.search).get("t") : null;
  const m = t ? /^(\d{4}-\d{2}-\d{2})(?:T(\d{1,2}):(\d{2}))?$/.exec(t) : null;
  if (m && validDate(m[1])) return { date: m[1], minutes: m[2] ? Math.min(1439, +m[2] * 60 + +m[3]) : 12 * 60 };
  return now;
}

function urlView(): SunView {
  const v = typeof location !== "undefined" ? new URLSearchParams(location.search).get("sun") : null;
  return v === "hours" || v === "solar" ? v : "time";
}

export const useSun = create<SunState>((set) => ({
  ...initial(),
  playing: false,
  playMode: "day",
  view: urlView(),
  trees: "leaf",
  solarMonth: 0,
  geo: null,
  set: (p) => set(p),
}));

/** The model's place, set when a model opens (SunTool) or the panel shows (SunPanel). */
export function setSunGeo(info: { crs?: string; origin_xy?: [number, number] }) {
  const geo = geoOf(info);
  const cur = useSun.getState().geo;
  if (geo && (!cur || cur.lat !== geo.lat || cur.lon !== geo.lon)) {
    useSun.getState().set({ geo });
    clampToDay(!cur); // first time: a night-time clock goes to solar noon
  }
}

/** Minutes of the clock before sunrise and after sunset: dawn and dusk, into the dark (when the buildings light up). */
export const TWILIGHT_MIN = 120;

/** The clock's range on a day: from TWILIGHT_MIN before sunrise to TWILIGHT_MIN after sunset, within the day. */
export function clockRange(d: { sunrise: number; sunset: number }): { lo: number; hi: number } {
  return { lo: Math.max(0, Math.ceil(d.sunrise - TWILIGHT_MIN)), hi: Math.min(1439, Math.floor(d.sunset + TWILIGHT_MIN)) };
}

/** Keep the clock in the day's range, dawn to dark (or, nightToNoon, move a clock outside it to noon). */
export function clampToDay(nightToNoon = false) {
  const s = useSun.getState();
  if (!s.geo) return;
  const d = sunDay(s.date, s.geo);
  if (!Number.isFinite(d.sunrise)) return;
  const { lo, hi } = clockRange(d);
  if (s.minutes < lo || s.minutes > hi) s.set({ minutes: nightToNoon ? Math.round(d.noon) : Math.min(hi, Math.max(lo, s.minutes)) });
}

/** Pick a day; the clock stays at the same time when it can. */
export function setSunDate(date: string, minutes?: number) {
  if (!validDate(date)) return;
  useSun.getState().set({ date, ...(minutes != null ? { minutes } : {}) });
  clampToDay();
}

export type Season = "winter" | "equinox" | "summer" | "today";
/** The season presets: the solstices and the March equinox of the chosen year, and today. */
export function seasonDate(season: Season, year: number): string {
  if (season === "today") return easternNow().date;
  return season === "winter" ? isoDate(year, 12, 21) : season === "summer" ? isoDate(year, 6, 21) : isoDate(year, 3, 20);
}
export function seasonOf(date: string): Season | null {
  const [y] = ymd(date);
  if (date === easternNow().date) return "today";
  for (const s of ["winter", "equinox", "summer"] as const) if (seasonDate(s, y) === date) return s;
  return null;
}

/** The winter and summer solstices of a date's year (the probe card's two reference days). */
export const solstices = (date: string): { winter: string; summer: string } => {
  const [y] = ymd(date);
  return { winter: isoDate(y, 12, 21), summer: isoDate(y, 6, 21) };
};

// the day and clock in the address while the sun tool is open (written at most every 400 ms)
let urlTimer = 0;
function writeUrl() {
  urlTimer = 0;
  if (typeof location === "undefined") return;
  const s = useSun.getState();
  const tool = useStore.getState().tool;
  const url = new URL(location.href);
  if (tool === "sun") {
    const m = Math.round(s.minutes);
    url.searchParams.set("t", `${s.date}T${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
    if (s.view !== "time") url.searchParams.set("sun", s.view);
    else url.searchParams.delete("sun");
  } else {
    url.searchParams.delete("t");
    url.searchParams.delete("sun");
  }
  if (url.href !== location.href) history.replaceState(history.state, "", url);
}
const queueUrl = () => {
  if (!urlTimer && typeof window !== "undefined") urlTimer = window.setTimeout(writeUrl, 400);
};
useSun.subscribe((s, p) => {
  if (s.date !== p.date || Math.round(s.minutes) !== Math.round(p.minutes) || s.view !== p.view) queueUrl();
});
useStore.subscribe((s, p) => {
  if (s.tool !== p.tool) {
    queueUrl();
    if (s.tool !== "sun" && useSun.getState().playing) useSun.getState().set({ playing: false });
  }
});

// ---------------------------------------------------------------- hours-of-sun maps being made (shadowEngine.ts)

/** One day's map: its date and the trees in it (true: in leaf, false: none; keys as before for those two). */
export const jobKey = (date: string, trees: boolean | TreeMode) => {
  const m = trees === true ? "leaf" : trees === false ? "off" : trees;
  return `${date}|${m === "leaf" ? "trees" : m === "off" ? "bare" : "leafoff"}`;
};

type Jobs = {
  /** 0..1 while a day's map is being made, 1 when ready; missing when not asked for (or dropped). */
  progress: Record<string, number>;
  report: (key: string, p: number | null) => void;
};
export const useSunJobs = create<Jobs>((set) => ({
  progress: {},
  report: (key, p) =>
    set((s) => {
      if (s.progress[key] === p || (p == null && !(key in s.progress))) return s;
      const progress = { ...s.progress };
      if (p == null) delete progress[key];
      else progress[key] = p;
      return { progress };
    }),
}));

// ---------------------------------------------------------------- the day of the year (the date scrubber)

/** Day of the year, 1-365 or 366. */
export function dayOfYear(date: string): number {
  const [y, m, d] = ymd(date);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 1)) / 86400000) + 1;
}
export const daysInYear = (y: number) => (Date.UTC(y + 1, 0, 1) - Date.UTC(y, 0, 1)) / 86400000;
/** The date of a day of the year. */
export function dateOfDay(year: number, day: number): string {
  const t = new Date(Date.UTC(year, 0, 1) + (Math.min(daysInYear(year), Math.max(1, Math.round(day))) - 1) * 86400000);
  return isoDate(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

/** Share of the direct sun a bare (leafless) crown lets through: Heisler (1986), a leafless sugar maple cut clear-sky
 *  irradiance by nearly 40% (in leaf, by about 80%). Method: content/methods/sunlight-hours.md (modelled). */
export const BARE_TRANSMIT = 0.6;

/** The solar job's key in useSunJobs (shadowEngine.ts: solar). */
export const solarKey = (trees: boolean | TreeMode) => `solar|${trees === true ? "leaf" : trees === false ? "off" : trees}`;

/** What the open model's weather and canopy say, for the panel's legends and notes (set by SunTool). */
export type SunSources = {
  solar: { ghi: number[]; dhi: number[]; annualGhi: number; dataset: string; credit: string; years: string } | null;
  canopy: { area: number; share: number; extent: string; height: string } | null;
};
export const useSunSources = create<SunSources>(() => ({ solar: null, canopy: null }));
