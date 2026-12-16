// The pinned building's dossier in the right panel (or the bottom sheet): a header, five tabs and their bodies.
//   Overview   the answer first (one traced sentence), the figures, the flags; the rest in closed folds
//   Space      reported areas, web space claims, schematic floor plates (modelled), plan links, what is inside
//   Price      assessments and their history, recorded sales (never names), web prices
//   History    the web timeline beside the registers, then permits and certificates
//   Sources    every source with vintage, licence, URL and access date; what was looked for and not found
// The dataset sections are ui/dossier/sections/ (moved unchanged from the old BuildingCard); research comes from
// model/dossier.ts (workstream B) through ./research.ts, and floors.json through the same file.
import { Component, type ReactNode, useEffect, useState } from "react";
import { type Detail, type DetailRec, fixOf, has, mainUse, useDetail, useDetailMore } from "../../model/detail";
import { buildingRows, buildingTitle, tidyUse as tidy } from "../../model/format";
import type { BuildingInfo, ModelRef } from "../../model/info";
import "../building-card.css";
import "./dossier.css";
import { HistoryTab } from "./History";
import { OverviewTab } from "./Overview";
import { PriceTab } from "./Price";
import { type FloorsRec, type SrcRef, useFloors, useResearch, type WebDossier } from "./research";
import { Chip, type Ctx, NAME_HOW, SRC_NAME, srcTitle, wdBuilt } from "./sections/common";
import { SourcesTab } from "./Sources";
import { SpaceTab } from "./Space";

export type DossierTab = "overview" | "space" | "price" | "history" | "sources";
export const DOSSIER_TABS: { id: DossierTab; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "space", label: "Space and floor plan" },
  { id: "price", label: "Price" },
  { id: "history", label: "History" },
  { id: "sources", label: "Sources" },
];

export type Badge = { label: string; k: string; f: string; hot?: boolean };

/** The storey count and where it comes from: k is the source key (the Sources tab), f its field; web: a research
 *  claim (floors_above), with its quote. */
export type Storeys = { n: number; k: string; f: string; web?: SrcRef; note?: string };

/** Everything the tabs read about one building. */
export type Bld = {
  index: number;
  b: BuildingInfo | undefined;
  loaded: Detail | null | undefined;
  d: Detail | null;
  r: DetailRec | undefined;
  more: boolean;
  c: Ctx;
  rows: [string, string][];
  w: WebDossier | null | undefined;
  floors: FloorsRec | null | undefined;
  focus: string | null;
  name: string;
  use: string | undefined;
  year: number | null;
  yearSrc: string | null;
  height: number | undefined;
  storeys: Storeys | null;
  badges: Badge[];
};

/** Storeys, in order of trust: the pipeline's checked fix, OPA, then (when OPA has none) OSM's building:levels,
 *  Wikidata's floors above ground, and last the web research's floors above ground. */
function storeysOf(r: DetailRec | undefined, b: BuildingInfo | undefined, w: WebDossier | null | undefined): Storeys | null {
  const fs = fixOf(r, "stories");
  if (fs && Number(fs[0]) > 0) return { n: Number(fs[0]), k: "checks", f: "stories", note: `From ${fs[1]}: ${fs[2]}` };
  const opa = has(r, "opa");
  if (opa?.stories) return { n: opa.stories, k: "opa", f: "stories" };
  const osm = has(r, "osm");
  if (osm?.building_levels) return { n: osm.building_levels, k: "osm", f: "building_levels" };
  const wd = has(r, "wikidata");
  if (wd?.floors) return { n: wd.floors, k: "wikidata", f: "floors" };
  const web = w && !w.status ? w.space?.floors_above : null;
  if (web && web.value > 0) return { n: web.value, k: "web", f: "floors_above", web: web.src };
  // the model's own copy of OPA's count (buildings.json), while the merged detail is still loading
  if (!r && b?.stories) return { n: b.stories, k: "opa", f: "stories" };
  return null;
}

/** One building's dossier data. `go(k)` opens the Sources tab at source k. */
export function useBuilding(modelRef: ModelRef | null, buildings: BuildingInfo[], index: number | null, setTab: (t: DossierTab) => void): Bld | null {
  const on = index != null;
  const loaded = useDetail(on);
  const d = loaded && loaded.buildings.length === buildings.length ? loaded : null;
  const more = useDetailMore(d, on);
  const b = index != null ? buildings[index] : undefined;
  const w = useResearch(modelRef, b?.id);
  const [focus, setFocus] = useState<string | null>(null);
  useEffect(() => setFocus(null), [index]);
  const floors = useFloors(modelRef, b?.id, on);
  if (index == null) return null;
  const r = d?.buildings[index];
  const go = (k: string) => {
    setFocus(k);
    setTab("sources");
  };
  const c: Ctx = { d, go };
  const opa = has(r, "opa");
  const h = has(r, "historic");
  const v = has(r, "violations");
  const e = has(r, "energy");
  const title = buildingTitle(b, index);
  const fy = fixOf(r, "year_built");
  const fh = fixOf(r, "height_m");
  const wdYear = wdBuilt(r);
  const year = (fy ? Number(fy[0]) : null) ?? wdYear ?? opa?.year_built ?? b?.year_built ?? null;
  const yearSrc = fy ? "checks" : wdYear ? "wikidata" : opa?.year_built ? "opa" : null;

  const badges: Badge[] = [];
  if (h?.nrhp_nhl) badges.push({ label: "National Historic Landmark", k: "historic", f: "nrhp_nhl" });
  else if (h?.nrhp_listed) badges.push({ label: "National Register", k: "historic", f: "nrhp_listed" });
  if (h?.on_philadelphia_register) badges.push({ label: h.phila_register_individual ? "Phila. Register" : "Historic district", k: "historic", f: "on_philadelphia_register" });
  if (v?.imminently_dangerous?.current) badges.push({ label: "Imminently dangerous", k: "violations", f: "imminently_dangerous", hot: true });
  else if (v?.unsafe?.current) badges.push({ label: "Unsafe list", k: "violations", f: "unsafe", hot: true });
  if (v?.violations_open) badges.push({ label: `${v.violations_open} open violation${v.violations_open === 1 ? "" : "s"}`, k: "violations", f: "violations_open", hot: true });
  if (e?.energy_star_score != null) badges.push({ label: `ENERGY STAR ${e.energy_star_score}`, k: "energy", f: "energy_star_score" });
  const ct = has(r, "city");
  if (ct?.facility_city_owned || ct?.public_owner?.includes("City of Philadelphia")) badges.push({ label: "City-owned", k: "city", f: ct.facility_city_owned ? "facility_city_owned" : "public_owner" });
  else if (ct?.public_owner?.length && (ct.public_value_share ?? 0) >= 0.5) badges.push({ label: `Public: ${ct.public_owner[0]}`, k: "city", f: "public_owner" });
  if (ct?.vacant_indicator) badges.push({ label: "Likely vacant (City)", k: "city", f: "vacant_indicator", hot: true });

  return {
    index,
    b,
    loaded,
    d,
    r,
    more,
    c,
    rows: buildingRows(b, index),
    w,
    floors,
    focus,
    name: r?.name.v ?? title,
    use: tidy(d ? mainUse(d, opa) : undefined) ?? b?.use ?? undefined,
    year,
    yearSrc,
    height: fh ? Number(fh[0]) : (b?.height_m ?? undefined),
    storeys: storeysOf(r, b, w),
    badges,
  };
}

/** The header's title and sub line for a building. */
export function dossierHead(x: Bld): { eyebrow: string; title: ReactNode; sub: ReactNode } {
  const { r, c, d } = x;
  const opa = has(r, "opa");
  return {
    eyebrow: x.b?.part_of != null ? "Part of a building" : "Pinned building",
    title: (
      <>
        {x.name}
        {r?.name.src && (
          <Chip c={c} k="name" f="v" tag={r.name.src === "model" ? "City" : r.name.src === "osm" ? "OSM" : "Wikidata"} extra={`This name: ${NAME_HOW[r.name.how ?? ""] ?? SRC_NAME[r.name.src]}`} />
        )}
      </>
    ),
    sub: (
      <>
        {x.use}
        {x.use && x.year ? " · " : ""}
        {x.year ? (
          <span title={x.yearSrc ? srcTitle(d?.sources[x.yearSrc], x.yearSrc === "wikidata" ? "built_year" : "year_built") : undefined}>
            built {x.year}
            {x.yearSrc === "opa" && opa?.year_built_estimated ? " (est.)" : ""}
          </span>
        ) : null}
      </>
    ),
  };
}

/** Tabs with nothing on record show dimmer (once the lists are in). */
export function dossierDim(x: Bld, t: DossierTab): boolean {
  if (!x.more || !x.d || t === "overview" || t === "sources") return false;
  const keys: Record<string, string[]> = { space: ["opa", "energy", "overture_places", "licences", "osm"], price: ["opa", "assessments", "sales"], history: ["historic", "wikidata", "permits", "certificates", "violations"] };
  const any = keys[t].some((k) => has(x.r, k as never));
  return !any && !(x.w && !x.w.status) && !(t === "space" && x.floors);
}

/** A file that does not match what the tabs expect shows a line, never takes the page down. */
class Guard extends Component<{ children: ReactNode; k: string }, { err: string | null; k: string }> {
  state = { err: null as string | null, k: this.props.k };
  static getDerivedStateFromError(e: unknown) {
    return { err: String(e instanceof Error ? e.message : e) };
  }
  static getDerivedStateFromProps(p: { k: string }, s: { err: string | null; k: string }) {
    return p.k !== s.k ? { err: null, k: p.k } : null;
  }
  render() {
    return this.state.err ? <p className="bc-miss">This part of the dossier could not be shown ({this.state.err}).</p> : this.props.children;
  }
}

/** A tab's body. */
export function DossierBody({ x, tab }: { x: Bld; tab: DossierTab }) {
  return (
    <Guard k={`${x.index}|${tab}`}>
      <DossierTabs x={x} tab={tab} />
    </Guard>
  );
}

function DossierTabs({ x, tab }: { x: Bld; tab: DossierTab }) {
  return (
    <div className="bcard dossier">
      {tab === "overview" && <OverviewTab x={x} />}
      {tab === "space" && <SpaceTab x={x} />}
      {tab === "price" && <PriceTab x={x} />}
      {tab === "history" && <HistoryTab x={x} />}
      {tab === "sources" && <SourcesTab x={x} />}
    </div>
  );
}

/** Rows that say the lists are still coming, in the dossier's own shape. */
export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="skel" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} />
      ))}
    </div>
  );
}

/** The dataset sections need the merged detail and its lists: a skeleton until then, or why there is none. */
export function NeedsLists({ x, children }: { x: Bld; children: () => ReactNode }) {
  if (x.loaded === null) return <p className="bc-note">No merged sources for this model.</p>;
  if (!x.d || !x.r || !x.more) return <Skeleton />;
  return <>{children()}</>;
}
