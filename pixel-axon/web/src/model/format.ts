// Words for one building: the tooltip and the pinned card share them.
import { detailNow, fixOf, has, mainUse } from "./detail";
import type { BuildingInfo, TreeInfo } from "./info";

/** "OFFICE BLDNG - High Rise" -> "Office building, high rise" */
export function tidyUse(s?: string): string | undefined {
  if (!s) return s;
  const t = s
    .toLowerCase()
    .replace(/\bbldng\b|\bbldg\b/g, "building")
    .replace(/\s+-\s+/g, ", ")
    .replace(/\bres\b/g, "residential")
    .replace(/\bblt\b/g, "built")
    .replace(/\bcom\b/g, "commercial")
    .replace(/\/(?=\S)/g, " / ")
    .trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const ft = (m: number) => Math.round(m * 3.28084).toLocaleString("en-US");

/** The name to show: the merged display name (buildings_detail.json, once a pin has loaded it; it corrects some
 *  City names and records its source), else buildings.json's name, else the address. */
export function buildingTitle(b: BuildingInfo | undefined, id: number): string {
  const d = detailNow();
  const merged = d?.buildings[id]?.name?.v;
  const whole = b?.part_of != null ? d?.buildings[b.part_of]?.name?.v?.trim() || b.part_of_name?.trim() : undefined;
  const part = b?.part_of != null ? `Part of ${whole || `building ${b.part_of + 1}`}` : undefined;
  return merged?.trim() || b?.name?.trim() || b?.address?.trim() || part || `Building ${id + 1}`;
}

/** Where a building's outline came from, for the buildings the City footprints miss (model3d/footprints.py). */
export function footprintWords(b: BuildingInfo | undefined): string | undefined {
  if (!b?.footprint) return undefined;
  const what = b.footprint === "overture" ? "Overture outline" : b.footprint === "osm" ? "OpenStreetMap outline" : "Outline from the lidar";
  return `${what}; not in the City's footprints`;
}

/** Label / value rows; missing values are said, not hidden, so a blank is never read as zero. */
export function buildingRows(b: BuildingInfo | undefined, id?: number): [string, string][] {
  const rows: [string, string][] = [];
  if (b?.name?.trim() && b.address?.trim()) rows.push(["Address", b.address.trim()]);
  // values the cross-source checks corrected (buildings_detail.json "checks"), when loaded
  const r = id != null ? detailNow()?.buildings[id] : undefined;
  const fh = fixOf(r, "height_m");
  const fs = fixOf(r, "stories");
  const fy = fixOf(r, "year_built");
  const h = fh ? Number(fh[0]) : b?.height_m;
  rows.push(["Height", h != null && h > 0 ? `${h.toFixed(h < 100 ? 1 : 0)} m (${ft(h)} ft)` : "not recorded"]);
  const st = fs ? Number(fs[0]) : b?.stories;
  rows.push(["Stories", st != null && st > 0 ? String(st) : "not recorded"]);
  const yr = fy ? fy[0] : b?.year_built;
  rows.push(["Built", yr ? String(yr) : "not recorded"]);
  // The OPA use carrying the most market value (buildings_detail.json) when loaded, else buildings.json's (the
  // same rule since 2026-12-13, but buildings.json matches OPA records to footprints more loosely).
  const d = detailNow();
  const opa = d && id != null ? has(d.buildings[id], "opa") : undefined;
  const use = d && opa ? mainUse(d, opa) : undefined;
  rows.push(["Use", tidyUse(use?.trim()) || b?.use?.trim() || "not recorded"]);
  const fp = footprintWords(b);
  if (fp) rows.push(["Footprint", fp]);
  return rows;
}

/** "Aesculus Hippocastanum - Horsechestnut" -> "Horsechestnut" (the common name, else the whole string). */
export function treeTitle(t: TreeInfo | undefined): string {
  const sp = t?.species?.trim();
  if (!sp) return "Tree";
  const [latin, common] = sp.split(/\s+-\s+/);
  return (common || latin).trim();
}

export function treeRows(t: TreeInfo | undefined): [string, string][] {
  const rows: [string, string][] = [];
  const sp = t?.species?.trim();
  const latin = sp?.split(/\s+-\s+/)[0];
  if (sp && latin && latin !== treeTitle(t)) rows.push(["Species", latin.charAt(0) + latin.slice(1).toLowerCase()]);
  const h = t?.height_m;
  rows.push(["Height", h != null && h > 0 ? `${h.toFixed(1)} m (${ft(h)} ft)` : "not recorded"]);
  const d = t?.dbh_in;
  rows.push(["Trunk", d != null && d > 0 ? `${Math.round(d * 2.54)} cm (${d} in) across` : "not recorded"]);
  if (!sp) rows.push(["Source", t?.source === "lidar" ? "lidar crown, not in the city's inventory" : t?.source || "not recorded"]);
  return rows;
}
