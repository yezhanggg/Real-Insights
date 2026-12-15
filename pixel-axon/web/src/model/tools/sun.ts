// Sun and shadow (plan.md, Spec F): the live sun the scene lights with, and the sun's lines on the probe card.
// The sun's place in the sky comes from the NOAA equations (sunMath.ts) for the model's own latitude and longitude;
// hours of direct sun from the GPU shadow analysis (shadowEngine.ts, method content/methods/sunlight-hours.md).
import * as THREE from "three";
import { useStore } from "../../state";
import type { LoadedModel } from "../load";
import type { ProbePoint, ProbeSection, SunLight } from "./contract";
import { canopyAt } from "./canopy";
import { whenShadowEngine } from "./shadowEngine";
import { MONTHS } from "./solarData";
import { clockLabel, dateLabel, hoursLabel, sunAtClock, sunDay, sunVector } from "./sunMath";
import { BARE_TRANSMIT, solstices, useSun } from "./sunStore";

const live: SunLight = { dir: new THREE.Vector3(0, 1, 0), intensity: 0, night: 0 };
let liveKey = "";

/** How strong the direct sun is at an elevation (degrees): none below the horizon, full from about 8 degrees up. */
export function sunStrength(el: number): number {
  const t = Math.min(1, Math.max(0, (el + 0.5) / 8.5));
  return t * t * (3 - 2 * t);
}

/** How dark it is at a sun elevation (degrees): 0 with the sun up, rising through dusk, 1 by the end of civil
 *  twilight (6 degrees down), when a city's lights are all on. */
export function nightness(el: number): number {
  const t = Math.min(1, Math.max(0, (2 - el) / 8));
  return t * t * (3 - 2 * t);
}

/** The live sun, or null for the default light. Called by ModelScene every frame: cached until the day or the clock
 *  moves. On while the sun tool is open. */
export function getSunLight(): SunLight | null {
  const st = useStore.getState();
  if (st.tool !== "sun" || st.mode !== "model") return null;
  const s = useSun.getState();
  if (!s.geo) return null;
  const key = `${s.date}|${s.minutes}`;
  if (key !== liveKey) {
    liveKey = key;
    const pos = sunAtClock(s.date, s.minutes, s.geo);
    live.dir.set(...sunVector(pos, s.geo));
    live.intensity = sunStrength(pos.el);
    live.night = nightness(pos.el);
  }
  return live;
}

const kwh = (v: number) => (v >= 100 ? Math.round(v / 10) * 10 : Math.round(v)).toLocaleString("en-US");

/** The trees in the analysis, in words. */
export function treeWords(trees: boolean | "leaf" | "bare" | "off", source: "canopy" | "crowns" | "none" = "canopy"): string {
  const t = trees === true ? "leaf" : trees === false ? "off" : trees;
  if (t === "off" || source === "none") return "trees not counted";
  const what = source === "canopy" ? "measured tree canopy" : "trees as crowns";
  return t === "leaf" ? `${what} in leaf` : `${what} bare (winter: ${Math.round(BARE_TRANSMIT * 100)}% of the sun through, modelled)`;
}

/** Elevation in metres and feet, rounded to what the lidar supports. */
const elevation = (m: number) => `${m.toFixed(1)} m (${Math.round(m * 3.28084)} ft)`;

/** The sun tool's lines for the probe card at a spot: in sun or shade now, hours of direct sun on the chosen day
 *  and on the solstices, sunrise and sunset, and the ground's elevation. */
export async function sunAt(model: LoadedModel, p: ProbePoint): Promise<ProbeSection | null> {
  const s = useSun.getState();
  const geo = s.geo;
  if (!geo) return null;
  const eng = await whenShadowEngine();
  await eng.settled;
  const { date, minutes, trees } = s;
  const day = sunDay(date, geo);
  const pos = sunAtClock(date, minutes, geo);
  const dir = new THREE.Vector3(...sunVector(pos, geo));
  const sol = solstices(date);
  const top = await eng.topAt(p.x, p.z);
  const n = new THREE.Vector3(top.nx, Math.sqrt(Math.max(0, 1 - top.nx * top.nx - top.nz * top.nz)), top.nz);
  const [lit, today, winter, summer, solar] = await Promise.all([
    pos.el > 0 ? eng.litAt(p, n, dir, trees) : Promise.resolve(-1),
    eng.hoursAt(date, trees, p.x, p.z),
    eng.hoursAt(sol.winter, trees, p.x, p.z),
    eng.hoursAt(sol.summer, trees, p.x, p.z),
    eng.solarAt(trees, p.x, p.z),
  ]);
  const crown = eng.canopy ? canopyAt(eng.canopy, p.x, p.z) : null;
  const sd = eng.solarData;
  // the sunniest and darkest months at the spot
  const months = solar ? solar.months.map((m, i) => ({ i, v: m.total })).sort((a, b) => b.v - a.v) : [];
  const now = lit < 0 ? "Sun below the horizon" : lit > 0.75 ? "In direct sun" : lit > 0.25 ? "Partly shaded" : "In shadow";
  const h = (r: { hours: number } | null) => (r ? `${hoursLabel(r.hours, 15)} of sun` : "–");
  const ground = model.ref.info.ground_min_m + p.y;
  return {
    title: "Sun and shadow",
    rows: [
      { label: clockLabel(minutes), value: now, note: dateLabel(date), modelled: true },
      { label: dateLabel(date, false), value: h(today), note: `of ${hoursLabel(day.length, 5)} of daylight`, modelled: true },
      ...(date !== sol.winter ? [{ label: "Dec 21", value: h(winter), note: "shortest day", modelled: true }] : []),
      ...(date !== sol.summer ? [{ label: "Jun 21", value: h(summer), note: "longest day", modelled: true }] : []),
      ...(solar && sd
        ? [
            {
              label: "Sunlight a year",
              value: `${kwh(solar.year)} kWh/m²`,
              note: `${Math.round((solar.year / sd.annual_kwh.ghi) * 100)}% of open flat ground (${kwh(sd.annual_kwh.ghi)}); typical-year weather, ${treeWords(trees)}`,
              modelled: true,
            },
            {
              label: "By month",
              value: `${MONTHS[months[0].i]} ${kwh(months[0].v)}, ${MONTHS[months[11].i]} ${kwh(months[11].v)}`,
              note: `kWh/m², most and least; sky view ${Math.round(solar.svf * 100)}%`,
              modelled: true,
            },
          ]
        : []),
      ...(crown && crown.top > 0
        ? [{ label: "Tree canopy", value: `crown ${crown.base.toFixed(0)}–${crown.top.toFixed(0)} m up`, note: "over this spot: 2024 lidar, canopy from 2018 land cover and 2022 NAIP" }]
        : []),
      { label: "Sunrise", value: `${clockLabel(day.sunrise)}, sets ${clockLabel(day.sunset)}`, note: "Eastern time" },
      { label: "Ground", value: elevation(ground), note: "above sea level (NAVD88), 2024 lidar" },
    ],
    source:
      `Modelled: 2024 lidar buildings and terrain, ${treeWords(trees, eng.treeSource())}; clear sky; NOAA sun position. Method: sunlight hours (approved 2026-12-13).` +
      (solar && sd ? ` Sunlight energy: ${sd.source.dataset}, typical year; method: solar irradiance (not yet approved).` : ""),
  };
}
