// Flood (plan.md, Spec D): the probe card's flood lines at a clicked spot. The FEMA zone there (or none), its base
// flood elevation, the ground's elevation and the water of the tool's current model (bathtub, river by HAND, rain
// ponding), from the same waterSpec and grid the scene draws. FEMA's lines are mapped facts with their effective date;
// the water is modelled (content/methods/flood-depth.md for the bathtub; flood-hand.md, not yet approved, for the rest).
import type { LoadedModel } from "../load";
import type { ProbePoint, ProbeRow, ProbeSection } from "./contract";
import {
  cellAt,
  dateLong,
  fix2,
  type FloodData,
  type FloodZone,
  FT_PER_M,
  loadFlood,
  loadHand,
  NEVER,
  riverOf,
  surfaceAt,
  useFlood,
  waterSpec,
  ZONE_STYLE,
} from "./floodStore";

const elev = (m: number) => `${fix2(m)} m (${(m * FT_PER_M).toFixed(1)} ft)`;
const len = (m: number) => (m < 10 ? `${fix2(m)} m (${(m * FT_PER_M).toFixed(1)} ft)` : `${m.toFixed(1)} m (${Math.round(m * FT_PER_M)} ft)`);

/** Even-odd test of a point against rings of flat [x, z, ...]. */
function inRings(rings: number[][], x: number, z: number): boolean {
  let inside = false;
  for (const r of rings) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const xi = r[i];
      const zi = r[i + 1];
      const xj = r[j];
      const zj = r[j + 1];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
  }
  return inside;
}

/** The worst FEMA zone at a spot (the pipeline lists them worst first), or null. */
export function zoneAt(d: FloodData, x: number, z: number): FloodZone | null {
  return d.zones.find((zn) => zn.polys.some((rings) => inRings(rings, x, z))) ?? null;
}

/** "Zone AE, 1% annual chance (the 100-year floodplain)" and the like. */
export function zoneWords(zn: FloodZone | null): { value: string; note: string } {
  if (!zn) return { value: "Outside FEMA's mapped flood zones", note: "no flood hazard area is mapped here" };
  const sub = (zn.subtype ?? "").toLowerCase();
  switch (zn.cls) {
    case "floodway":
      return { value: `Zone ${zn.zone}, regulatory floodway`, note: "in the 1% annual chance floodplain" };
    case "sfha":
      return { value: `Zone ${zn.zone}, 1% annual chance`, note: "the 100-year floodplain (Special Flood Hazard Area)" };
    case "x02":
      return { value: "Shaded Zone X, 0.2% chance", note: "the 500-year floodplain, outside the 100-year one" };
    case "xlevee":
      return { value: "Zone X, reduced risk behind a levee", note: sub || ZONE_STYLE.xlevee.label };
    case "x":
      return { value: "Zone X, minimal flood hazard", note: "outside the 1% and 0.2% annual chance floodplains" };
    default:
      return { value: `Zone ${zn.zone ?? "?"}`, note: sub };
  }
}

/** The FIRM line for a source: the panel(s) over the box and their effective date. */
export function firmLine(d: FloodData): string {
  const pans = d.nfhl.panels.filter((p) => p.in_box);
  const eff = d.nfhl.effective.map(dateLong).join(", ");
  const via = d.nfhl.via.kind === "live" ? "FEMA's live NFHL service" : "FEMA's county NFHL download (via PASDA)";
  return `FEMA National Flood Hazard Layer, FIRM panel ${pans.map((p) => p.panel).join(", ") || "?"}${eff ? ` effective ${eff}` : ""}; ${via}, read ${dateLong(d.nfhl.fetched)}.`;
}

export async function floodAt(model: LoadedModel, p: ProbePoint): Promise<ProbeSection | null> {
  const d = await loadFlood(model.ref.base);
  if (!d) return null;
  const spec0 = waterSpec();
  if (spec0 && spec0.mode !== "bathtub") await loadHand(model.ref.base);
  const spec = waterSpec() ?? { mode: "bathtub" as const, level: d.frame.ground_min_m, river: "", stage: 0, rain: 0 };
  const level = spec.level;
  const zn = zoneAt(d, p.x, p.z);
  const zw = zoneWords(zn);
  const ground = d.frame.ground_min_m + p.y;
  const rows: ProbeRow[] = [{ label: "FEMA zone", value: zw.value, note: zw.note }];

  // the base flood elevation: FEMA gives one only inside the 1% zone; elsewhere say so, with the nearest line for scale
  const near = d.marks.find((m) => m.id === "bfe_near");
  if (zn && (zn.cls === "sfha" || zn.cls === "floodway")) {
    if (zn.static_bfe_m != null) rows.push({ label: "1% BFE", value: `${elev(zn.static_bfe_m)}`, note: "NAVD88, this zone's base flood elevation" });
    else if (near) rows.push({ label: "1% BFE", value: `about ${elev(near.elev_m)}`, note: "NAVD88; varies along the river, nearest FEMA BFE line" });
  } else if (near) {
    const dz = near.elev_m - ground;
    rows.push({
      label: "1% BFE",
      value: "None here",
      note: `outside the 1% zone; the river's nearest is ${elev(near.elev_m)}, ${len(Math.abs(dz))} ${dz >= 0 ? "above" : "below"} this ground`,
    });
  } else rows.push({ label: "1% BFE", value: "None here", note: "outside the 1% zone" });
  rows.push({ label: "Ground", value: `${elev(ground)} NAVD88`, note: "2024 lidar ground" });

  const { hand: h, grid: g } = useFlood.getState();
  if (spec.mode === "bathtub" || !h || !g) {
    const depth = level - ground;
    rows.push({
      label: "Water",
      value: depth > 0.005 ? `${len(depth)} deep` : `Dry, ${len(-depth)} above it`,
      note: `at ${elev(level)} NAVD88, the tool's level; bathtub model, illustrative`,
      modelled: true,
    });
    return {
      title: "Flood",
      rows,
      source: `${firmLine(d)} Ground: USGS 3DEP lidar 2024. Water: modelled (no river flow, rain or drains), method flood-depth (approved 2026-12-13).`,
    };
  }
  const c = cellAt(g, p.x, p.z);
  const surf = surfaceAt(spec, h, g, c);
  const depth = surf - ground;
  if (spec.mode === "river") {
    const rv = riverOf(h, spec.river);
    let value: string;
    let note: string;
    if (depth > 0.005) {
      value = `${len(depth)} deep`;
      note = `the ${rv.name} at ${elev(spec.stage)} at its gauge; water surface here ${elev(surf)} NAVD88`;
    } else if (c >= 0 && g.on[rv.index][c] !== NEVER) {
      value = "Dry";
      note = `the ${rv.name} reaches this spot at ${elev(g.on[rv.index][c] / 100)} at its gauge (now ${elev(spec.stage)})`;
    } else {
      value = "Dry";
      note = `no path joins this spot to the ${rv.name}`;
    }
    rows.push({ label: "River water", value, note: `${note}; connected model, not yet approved`, modelled: true });
    return {
      title: "Flood",
      rows,
      source: `${firmLine(d)} Ground: USGS 3DEP lidar 2024. River water: modelled, water joined to the river across the 3DEP DEM (NHD rivers, gauge ${rv.gauge}), method flood-hand (not yet approved).`,
    };
  }
  const dp = c >= 0 ? g.dep[c] : 0;
  rows.push({
    label: "Ponding",
    value: depth > 0.005 ? `${len(depth)} deep` : dp ? "Dry" : "No ponding here",
    note: `${spec.rain} mm of rain, no storm drains (an upper bound)${dp ? "" : "; no depression holds water here"}; not yet approved`,
    modelled: true,
  });
  return {
    title: "Flood",
    rows,
    source: `${firmLine(d)} Ponding: modelled on the USGS 3DEP lidar 2024 ground with buildings as walls, method flood-hand (not yet approved).`,
  };
}
