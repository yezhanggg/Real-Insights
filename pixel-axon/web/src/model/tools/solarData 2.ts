// The real weather for the solar energy view (model3d/solar.py: solar.json): a typical year of sunlight at the box
// (PVGIS on the NREL NSRDB), as the direct beam in bins of sun position and the diffuse sky per month. And the sky
// patches the diffuse light is counted over (Tregenza 1987, 145 patches). Method: content/methods/solar-irradiance.md.
import { assetUrl, type ModelRef } from "../info";

export type SolarData = {
  source: { what: string; dataset: string; url: string; months_selected: { month: number; year: number }[]; credit: string; fetched: string; sun_position: string };
  lat: number;
  lon: number;
  bins: [number, number, number, number][]; // month 1-12, azimuth (true north), elevation, beam kWh/m² normal to the sun
  monthly_kwh: { ghi: number[]; dni: number[]; dhi: number[]; beam_horizontal: number[] };
  annual_kwh: { ghi: number; dni: number; dhi: number; beam_horizontal: number };
  checks: Record<string, number>;
  comparison_era5?: Record<string, unknown>;
};

export async function loadSolar(ref: ModelRef): Promise<SolarData | null> {
  try {
    const r = await fetch(assetUrl(ref, "solar.json"));
    if (!r.ok) return null;
    const d = (await r.json()) as SolarData;
    return Array.isArray(d.bins) && d.bins.length ? d : null;
  } catch {
    return null;
  }
}

/** The Tregenza sky: 145 patches in 7 bands of 12° (30, 30, 24, 24, 18, 12, 6 patches) and a cap at the zenith.
 *  Each patch: azimuth and elevation of its centre (degrees) and its weight under an even (isotropic) sky, solid
 *  angle / π, scaled so an open horizontal surface (which takes each patch times cos(zenith); the engine takes any
 *  surface's patches times cos(incidence)) gets exactly 1. */
export function tregenzaSky(): { az: number; el: number; w: number }[] {
  const bands = [30, 30, 24, 24, 18, 12, 6];
  const out: { az: number; el: number; w: number }[] = [];
  const rad = Math.PI / 180;
  bands.forEach((count, b) => {
    const lo = b * 12 * rad;
    const hi = (b + 1) * 12 * rad;
    const omega = ((2 * Math.PI) / count) * (Math.sin(hi) - Math.sin(lo));
    const el = b * 12 + 6;
    for (let i = 0; i < count; i++) out.push({ az: (i * 360) / count, el, w: omega / Math.PI });
  });
  out.push({ az: 0, el: 90, w: (2 * Math.PI * (1 - Math.sin(84 * rad))) / Math.PI });
  const sum = out.reduce((a, p) => a + p.w * Math.sin(p.el * rad), 0);
  for (const p of out) p.w /= sum;
  return out;
}

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
