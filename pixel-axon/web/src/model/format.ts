// Words for one building: the tooltip and the pinned card share them.
import type { BuildingInfo, TreeInfo } from "./info";

const ft = (m: number) => Math.round(m * 3.28084).toLocaleString("en-US");

export function buildingTitle(b: BuildingInfo | undefined, id: number): string {
  return b?.name?.trim() || b?.address?.trim() || `Building ${id + 1}`;
}

/** Label / value rows; missing values are said, not hidden, so a blank is never read as zero. */
export function buildingRows(b: BuildingInfo | undefined): [string, string][] {
  const rows: [string, string][] = [];
  if (b?.name?.trim() && b.address?.trim()) rows.push(["Address", b.address.trim()]);
  const h = b?.height_m;
  rows.push(["Height", h != null && h > 0 ? `${h.toFixed(h < 100 ? 1 : 0)} m (${ft(h)} ft)` : "not recorded"]);
  rows.push(["Stories", b?.stories != null && b.stories > 0 ? String(b.stories) : "not recorded"]);
  rows.push(["Built", b?.year_built ? String(b.year_built) : "not recorded"]);
  rows.push(["Use", b?.use?.trim() || "not recorded"]);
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
