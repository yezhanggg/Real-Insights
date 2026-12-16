// What the details side shows (the right panel on desktop and laptop, the bottom sheet on tablet and phone): it
// follows the store's `detail` and `tool`. A pinned building brings its dossier tabs; the Edit tool adds a Scenario
// tab and Traffic a Traffic tab (their contents are edit/ui/ScenarioResults and mobility/ui/TrafficReadout).
import { Check, Link2 } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ScenarioResults } from "../../edit/ui/ScenarioResults";
import { TrafficReadout } from "../../mobility/ui/TrafficReadout";
import type { BuildingInfo, ModelRef } from "../../model/info";
import { type Detail, useStore } from "../../state";
import { type Bld, dossierDim, DossierBody, dossierHead, type DossierTab, DOSSIER_TABS, useBuilding } from "../dossier/Dossier";
import type { TabDef } from "./Tabs";

export type DetailTab = DossierTab | "scenario" | "traffic";

export type Details = {
  /** Something to show. */
  has: boolean;
  /** Changes when a new subject is picked (the side opens again, the body scrolls to the top). */
  key: string;
  tab: DetailTab;
  setTab: (t: DetailTab) => void;
  tabs: TabDef<DetailTab>[];
  eyebrow: string;
  title: ReactNode;
  sub: ReactNode;
  building: Bld | null;
  body: ReactNode;
};

/** The building's id in the address (?b=), so Link opens the same building. */
export function buildingLink(id: string | undefined): string {
  const url = new URL(location.href);
  if (id) url.searchParams.set("b", id);
  else url.searchParams.delete("b");
  return url.toString();
}

/** Keep `detail` in step with what was picked: a new pin shows the building, a tool turned on shows its tab, and
 *  when a subject goes the next one left takes over. */
function useDetailSync(pinned: number | null, tool: string) {
  const prev = useRef({ pinned, tool });
  useEffect(() => {
    const p = prev.current;
    prev.current = { pinned, tool };
    const s = useStore.getState();
    const fallback = (): Detail => (pinned != null ? "building" : tool === "edit" ? "scenario" : tool === "traffic" ? "traffic" : null);
    let next: Detail = s.detail;
    if (pinned != null && pinned !== p.pinned) next = "building";
    else if (tool !== p.tool && (tool === "edit" || tool === "traffic")) next = tool === "edit" ? "scenario" : "traffic";
    else if ((s.detail === "building" && pinned == null) || (s.detail === "scenario" && tool !== "edit") || (s.detail === "traffic" && tool !== "traffic")) next = fallback();
    else if (s.detail == null || s.detail === "probe") next = fallback() ?? s.detail;
    if (next !== s.detail) s.set({ detail: next });
  }, [pinned, tool]);
}

export function useDetails(modelRef: ModelRef | null, buildings: BuildingInfo[] | null): Details {
  const mode = useStore((s) => s.mode);
  const pinnedRaw = useStore((s) => s.pinned);
  const toolRaw = useStore((s) => s.tool);
  const detail = useStore((s) => s.detail);
  const inModel = mode === "model" && !!modelRef;
  const pinned = inModel && buildings && pinnedRaw != null && pinnedRaw < buildings.length ? pinnedRaw : null;
  const tool = inModel ? toolRaw : "none";
  useDetailSync(pinned, tool);
  const [dtab, setDtab] = useState<DossierTab>("overview");
  const x = useBuilding(modelRef, buildings ?? [], pinned, (t) => {
    setDtab(t);
    useStore.getState().set({ detail: "building" });
  });

  const tabs: TabDef<DetailTab>[] = [];
  if (x) for (const t of DOSSIER_TABS) tabs.push({ id: t.id, label: t.label, dim: dossierDim(x, t.id) });
  if (tool === "edit") tabs.push({ id: "scenario", label: "Scenario" });
  if (tool === "traffic") tabs.push({ id: "traffic", label: "Traffic" });

  const tab: DetailTab | undefined =
    detail === "scenario" && tool === "edit" ? "scenario" : detail === "traffic" && tool === "traffic" ? "traffic" : x ? dtab : tabs[0]?.id;
  const setTab = (t: DetailTab) => {
    if (t === "scenario" || t === "traffic") useStore.getState().set({ detail: t === "scenario" ? "scenario" : "traffic" });
    else {
      setDtab(t);
      useStore.getState().set({ detail: "building" });
    }
  };

  let eyebrow = "";
  let title: ReactNode = "";
  let sub: ReactNode = null;
  let body: ReactNode = null;
  if (tab === "scenario") {
    eyebrow = "Knock down and rebuild";
    title = "Scenario";
    sub = "A proposal, always marked as one";
    body = (
      <div className="slot" data-empty="Knock down a building or draw a new one with the Edit tool; its numbers show here.">
        <ScenarioResults />
      </div>
    );
  } else if (tab === "traffic") {
    eyebrow = "Traffic";
    title = "Street flows";
    sub = "Counted links show their year";
    body = (
      <div className="slot" data-empty="Click a street to see its flow through the day.">
        <TrafficReadout />
      </div>
    );
  } else if (x && tab) {
    const h = dossierHead(x);
    eyebrow = h.eyebrow;
    title = h.title;
    sub = h.sub;
    body = <DossierBody x={x} tab={tab} />;
  }
  return {
    has: !!tab,
    key: tab === "scenario" || tab === "traffic" ? tab : `b${pinned ?? ""}`,
    tab: tab ?? "overview",
    setTab,
    tabs,
    eyebrow,
    title,
    sub,
    building: x,
    body,
  };
}

/** Link: copies an address that opens this building. */
export function LinkButton({ id }: { id: string | undefined }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setDone(false), 1600);
    return () => clearTimeout(t);
  }, [done]);
  if (!id) return null;
  return (
    <button
      type="button"
      className="icon-btn"
      aria-label={done ? "Link copied" : "Copy a link to this building"}
      title={done ? "Link copied" : "Copy a link to this building"}
      onClick={() => {
        const href = buildingLink(id);
        navigator.clipboard?.writeText(href).then(() => setDone(true), () => setDone(true));
      }}
    >
      {done ? <Check aria-hidden="true" /> : <Link2 aria-hidden="true" />}
    </button>
  );
}
