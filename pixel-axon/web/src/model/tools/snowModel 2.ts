// The snow melt model (method: content/methods/snow-melt.md). Pure: no three, no React, so the panel, the map, the
// probe card and the checks all run the same numbers. The weather is real (model3d/snow_climate.py writes
// snow_climate.json: NOAA GHCN-Daily and 1991-2020 normals at PHL, NASA POWER sky); the melt is modelled.
//
// An enhanced temperature-index model (Pellicciotti and others 2005, J. Glaciol. 51(175), Eq. 3, model D), its
// radiation term widened from shortwave to all-wave (net longwave added), hour by hour:
//   melt = max(0, TF * T + SRF * ((1 - albedo) * G + L_sky - L_snow))    when T > TT, else 0
// T: the hour's air temperature, from the day's observed high and low. G: sunlight reaching the spot: the diffuse sky
// everywhere, the direct beam only while the spot is in sun. L_sky: longwave from the sky (NASA POWER); L_snow: what
// melting snow gives off (0 °C, emissivity 0.99). Albedo falls as the snow ages (Brock and others 2000).
// A spot is described by f, the share of the day's direct sun that reaches it (its hours of direct sun from the shadow
// engine over the hours of daylight). An hour's melt is max(0, c + k f); a day's and a storm's are sums of those.
import { localToUtc, solarPosition } from "./sunMath";

// ------------------------------------------------------------------ the data (snow_climate.json)

/** [date, tmax °C, tmin °C, snow cm, snow depth cm, precipitation mm, all-sky kWh/m², diffuse kWh/m², clear-sky kWh/m²,
 *  longwave from the sky kWh/m²] (a day; sky values a day's total on flat ground) */
export type ClimateDay = [string, number | null, number | null, number | null, number | null, number | null, number | null, number | null, number | null, number | null];

export type ClimateStorm = {
  id: string;
  winter: string;
  start: string;
  end: string;
  storm_days: number;
  snow_cm: number;
  water_mm: number;
  water_src: "gauge" | "ratio10";
  prcp_mm: number;
  wesd: { date: string; mm: number } | null;
  depth_max_cm: number | null;
  observed_clear_day: number | null;
  later_snow_day: number | null;
  sky_missing_days: number;
  days: ClimateDay[];
};

export type ClimateMonth = {
  month: number;
  tmax_c: number;
  tmin_c: number;
  snow_cm: number;
  snow_in: number;
  days_snwd_ge1in: number | null;
  ghi: number;
  dhi: number;
  clear: number;
  lw: number;
};

export type SnowClimate = {
  version: number;
  retrieved: string;
  station: { id: string; name: string; lat: number; lon: number };
  point: { lon: number; lat: number };
  sources: { id: string; name: string; url: string; vintage: string }[];
  normals: { period: string; months: ClimateMonth[] };
  typical: { end: string; days: ClimateDay[]; note: string };
  storms: ClimateStorm[];
};

// ------------------------------------------------------------------ the model's settings (all cited in the method)

export const MELT2 = {
  /** temperature factor, mm of water per hour per °C (Pellicciotti and others 2005, Table 2, model D). */
  tf: 0.05,
  /** radiation factor, mm of water per hour per W/m² absorbed (same; 0.01078 would be the pure physics of melting). */
  srf: 0.0094,
  /** no melt in an hour at or below this air temperature, °C (same). */
  tt: 1,
  /** snow albedo, deep snow: p1 - p2 log10(accumulated daily highs above 0 °C since the snowfall) (Brock and others
   *  2000, J. Glaciol. 46(155); coefficients as in crampon, github.com/jlandmann/crampon). */
  albedoP1: 0.713,
  albedoP2: 0.112,
  /** longwave given off by melting snow, W/m²: emissivity 0.99 (as the Town Energy Balance model, TEB) x the
   *  Stefan-Boltzmann constant x 273.15 K to the fourth. */
  lwSnow: 0.99 * 5.670374e-8 * 273.15 ** 4,
  /** the hour of the day's high, local clock (a cosine day: the low 12 hours earlier). An assumption. */
  peakHour: 15,
  /** cm of new snow per cm of water, for the typical scenario's chosen depth (NWS rule of thumb). */
  ratio: 10,
};

export type MeltDay = {
  /** day after the storm, 1 = the first day after it ended */
  n: number;
  date: string;
  /** observed at PHL (null: not reported; the model then carries the day before) */
  tmax: number | null;
  tmin: number | null;
  /** the sky on flat ground, kWh/m² a day (NASA POWER); skyFromAverage: the month's average stood in */
  ghi: number;
  dhi: number;
  clear: number;
  lw: number;
  skyFromAverage: boolean;
  albedo: number;
  /** the day's melting hours: melt in hour = max(0, c + k f), mm */
  hours: [number, number][];
  /** mm melted this day in all-day shade (f = 0) and in all-day sun (f = 1) */
  shade: number;
  sun: number;
  /** new snow that day at PHL, cm (not added to the pack: see the method), and the morning's snow depth, cm */
  snow: number | null;
  depth: number | null;
  gap: boolean;
};

export type Scenario = {
  id: string;
  kind: "storm" | "typical";
  label: string;
  /** the sun map's day (YYYY-MM-DD): the day the storm ended */
  sunDate: string;
  /** cm of snow and mm of water in it */
  depthCm: number;
  waterMm: number;
  waterNote: string;
  storm?: ClimateStorm;
  days: MeltDay[];
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Jan 22–23, 2016", "Jan 31 – Feb 3, 2021" */
export function stormLabel(s: Pick<ClimateStorm, "start" | "end">): string {
  const [y0, m0, d0] = s.start.split("-").map(Number);
  const [, m1, d1] = s.end.split("-").map(Number);
  if (s.start === s.end) return `${MONTHS[m0 - 1]} ${d0}, ${y0}`;
  if (m0 === m1) return `${MONTHS[m0 - 1]} ${d0}–${d1}, ${y0}`;
  return `${MONTHS[m0 - 1]} ${d0} – ${MONTHS[m1 - 1]} ${d1}, ${y0}`;
}

/** Hourly weights of the day's sunlight on flat ground: the sine of the sun's height, normalised (hour h runs from
 *  h:00 to h+1:00, local clock). */
function sunWeights(date: string, lat: number, lon: number): number[] {
  const w: number[] = [];
  let sum = 0;
  for (let h = 0; h < 24; h++) {
    let s = 0;
    for (const m of [10, 30, 50]) s += Math.max(0, Math.sin((solarPosition(localToUtc(date, h * 60 + m), lat, lon).el * Math.PI) / 180));
    w.push(s);
    sum += s;
  }
  return w.map((x) => (sum > 0 ? x / sum : 0));
}

/** The air temperature in hour h: a cosine between the day's low and high, the high at MELT2.peakHour. */
const hourTemp = (tmax: number, tmin: number, h: number) => (tmax + tmin) / 2 + ((tmax - tmin) / 2) * Math.cos((2 * Math.PI * (h + 0.5 - MELT2.peakHour)) / 24);

/** Albedo of the snow after `acc` °C of accumulated daily highs above freezing. */
export const albedoOf = (acc: number) => Math.min(MELT2.albedoP1, MELT2.albedoP1 - MELT2.albedoP2 * Math.log10(Math.max(1, acc)));

const dayMelt = (hours: [number, number][], f: number) => hours.reduce((s, [c, k]) => s + Math.max(0, c + k * f), 0);

/** Day-by-day melt after a storm. rows: the climate rows from the storm's last day on (row 0 = the day it ended). */
function meltDays(rows: ClimateDay[], year: number | null, months: ClimateMonth[], lat: number, lon: number): MeltDay[] {
  const out: MeltDay[] = [];
  let acc = 0;
  let lastT: [number, number] | null = null;
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const date = year == null ? r[0] : `${year}-${r[0]}`;
    const month = months[Number(date.slice(5, 7)) - 1];
    const gap = r[1] == null || r[2] == null;
    const tmax: number = r[1] ?? lastT?.[0] ?? month.tmax_c;
    const tmin: number = r[2] ?? lastT?.[1] ?? month.tmin_c;
    lastT = [tmax, tmin];
    const skyFromAverage = r[6] == null || r[7] == null || r[9] == null;
    const ghi = r[6] ?? month.ghi;
    const dhi = Math.min(r[7] ?? month.dhi, ghi);
    const clear = r[8] ?? month.clear;
    const lw = r[9] ?? month.lw;
    acc += Math.max(0, tmax);
    const albedo = albedoOf(acc);
    const w = sunWeights(date, lat, lon);
    const lwNet = (lw * 1000) / 24 - MELT2.lwSnow; // W/m², the day's mean
    const hours: [number, number][] = [];
    for (let h = 0; h < 24; h++) {
      const T = hourTemp(tmax, tmin, h);
      if (T <= MELT2.tt) continue;
      const diffuse = dhi * 1000 * w[h]; // W/m² over the hour
      const beam = (ghi - dhi) * 1000 * w[h];
      hours.push([MELT2.tf * T + MELT2.srf * ((1 - albedo) * diffuse + lwNet), MELT2.srf * (1 - albedo) * beam]);
    }
    out.push({ n: i, date, tmax: r[1], tmin: r[2], ghi, dhi, clear, lw, skyFromAverage, albedo, hours, shade: dayMelt(hours, 0), sun: dayMelt(hours, 1), snow: r[3], depth: r[4], gap });
  }
  return out;
}

/** A real storm, as it happened. */
export function stormScenario(c: SnowClimate, s: ClimateStorm, lat: number, lon: number): Scenario {
  return {
    id: s.id,
    kind: "storm",
    label: stormLabel(s),
    sunDate: s.end,
    depthCm: s.snow_cm,
    waterMm: s.water_mm,
    waterNote: s.water_src === "gauge" ? "the water the PHL gauge caught over the storm" : "snowfall ÷ 10: sleet or rain fell with it, so the gauge's water is not all snow",
    storm: s,
    days: meltDays(s.days.slice(s.storm_days - 1), null, c.normals.months, lat, lon),
  };
}

/** A storm of `depthCm` ending on the typical day, then normal weather (1991-2020 normals, the month's average sky). */
export function typicalScenario(c: SnowClimate, depthCm: number, lat: number, lon: number, year = new Date().getFullYear()): Scenario {
  return {
    id: "typical",
    kind: "typical",
    label: "Typical late January",
    sunDate: `${year}-${c.typical.end}`,
    depthCm,
    waterMm: (depthCm * 10) / MELT2.ratio,
    waterNote: "snow depth ÷ 10 (NWS rule of thumb)",
    days: meltDays(c.typical.days, year, c.normals.months, lat, lon),
  };
}

/** mm melted by day `d` (fractional: part of the next day) at a spot with share f of the direct sun. */
export function meltBy(sc: Scenario, d: number, f: number): number {
  let m = 0;
  for (const day of sc.days) {
    if (day.n <= d) m += dayMelt(day.hours, f);
    else {
      if (d > day.n - 1) m += (d - (day.n - 1)) * dayMelt(day.hours, f);
      break;
    }
  }
  return m;
}

/** Days after the storm until its snow is gone at a spot with share f of the direct sun (fractional, linear within a
 *  day); null when it outlasts the days on record after the storm. */
export function daysToClear(sc: Scenario, f: number): number | null {
  const W = sc.waterMm;
  if (W <= 0) return 0;
  let prev = 0;
  for (const day of sc.days) {
    const m = prev + dayMelt(day.hours, f);
    if (m >= W) return day.n - 1 + (m > prev ? (W - prev) / (m - prev) : 1);
    prev = m;
  }
  return null;
}

/** Share of the storm's water still lying at a spot on day d (0..1). */
export const leftShare = (sc: Scenario, d: number, f: number) => (sc.waterMm > 0 ? Math.max(0, 1 - meltBy(sc, d, f) / sc.waterMm) : 0);

/** "about 4 days", "under a day", "more than 45 days". */
export function clearLabel(d: number | null, recordDays: number): string {
  if (d == null) return `more than ${recordDays} days`;
  if (d < 0.75) return "under a day";
  const n = Math.round(d);
  return `about ${n} day${n === 1 ? "" : "s"}`;
}

/** The overlay shader draws melt as a straight line in a spot's hours of sun (shadowOverlay.ts): melt by day d =
 *  uDays * (uAir + uSunK * hours). These are the line through the exact values in all-day shade and all-day sun
 *  (the probe card gives the exact value at a spot). dayLength: hours of daylight on the sun map's day. */
export function coverLine(sc: Scenario, d: number, dayLength: number): { air: number; sunK: number } {
  const shade = meltBy(sc, d, 0);
  const sun = meltBy(sc, d, 1);
  return { air: Math.max(1e-6, shade), sunK: Math.max(0, sun - shade) / Math.max(dayLength, 1e-3) };
}
