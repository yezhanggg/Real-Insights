// A scenario's numbers, in the right panel's Scenario tab (ui/shell/Details.tsx) while the Edit tool is open, and the
// stage pill that says a scenario is shown and is not real (ScenarioPill, drawn by EditLayer whenever the op list is
// not empty, whatever tool is open). The numbers: each proposal's floor area and FAR against the base district limit, the shadow change for the sun tool's
// day, and what street edits do to traffic (once the traffic layer is there).
import { useMemo } from "react";
import { useSun } from "../../model/tools/sunStore";
import { useStore } from "../../state";
import { buildingTitle } from "../../model/format";
import type { BuildingInfo } from "../../model/info";
import { MethodBadge } from "../../ui/MethodBadge";
import { world } from "../ops";
import { useChangeCount, useEdit } from "../scenarioStore";
import "../edit.css";

const SQFT = 10.763910417;
const fmt = (n: number, d = 0) => n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const CAVEAT = "Base district limit; bonuses and overlays not applied; not a zoning determination.";

export function ScenarioResults() {
  const n = useChangeCount();
  const modelMode = useStore((s) => s.mode === "model");
  const tool = useStore((s) => s.tool);
  if (!n || !modelMode || tool !== "edit") return null;
  return <Results />;
}

/** The stage pill: a scenario is shown and it is not real (or the model as built is shown for comparison). Drawn on
 *  the stage by EditLayer whenever the op list is not empty, whatever tool is open. */
export function ScenarioPill() {
  const n = useChangeCount();
  const modelMode = useStore((s) => s.mode === "model");
  const view = useEdit((s) => s.view);
  const pad = useStore((s) => s.stagePad);
  if (!n || !modelMode) return null;
  return (
    <div
      className={"edit-pill" + (view === "before" ? " before" : "")}
      role="status"
      aria-live="polite"
      style={{ left: `calc(${pad.left}px + (100% - ${pad.left + pad.right}px) / 2)` }}
    >
      <span className="edit-pill-dot" aria-hidden="true" />
      {view === "before" ? "Showing the model as built (scenario hidden)" : `Scenario: ${n} change${n === 1 ? "" : "s"}, not real`}
    </div>
  );
}

type Blds = BuildingInfo[] | undefined;

/** A lot by its street address (the building that stood on it), else the building's name. */
const lotName = (blds: Blds, i: number) => blds?.[i]?.address?.trim() || buildingTitle(blds?.[i], i);

/** "1 building taken down: 1500 Market St, 224 m tall." / "3 buildings taken down, 41 m tall on average." */
function goneLine(gone: number[], blds: Blds): string {
  const hs = gone.map((i) => blds?.[i]?.height_m).filter((h): h is number => h != null && h > 0);
  if (gone.length === 1) {
    const h = hs[0];
    return `1 building taken down: ${lotName(blds, gone[0])}${h != null ? `, ${fmt(h, 0)} m tall` : ""}.`;
  }
  const avg = hs.length ? hs.reduce((a, b) => a + b, 0) / hs.length : null;
  return `${gone.length} buildings taken down${avg != null ? `, ${fmt(avg, 0)} m tall on average` : ""}.`;
}

function Results() {
  const ops = useEdit((s) => s.ops);
  const numbers = useEdit((s) => s.numbers);
  const model = useEdit((s) => s.model);
  const w = useMemo(() => world(ops), [ops]);
  const builds = w.builds.filter((b) => numbers[b.id]);
  return (
    <div className="edit-results" aria-label="Scenario numbers">
      <div className="edit-results-head">
        <h2>Numbers</h2>
        <MethodBadge id="scenario-massing" />
      </div>
      {w.gone.size > 0 && <p className="edit-cap">{goneLine([...w.gone], model?.buildings)}</p>}
      {builds.map((b, k) => {
        const x = numbers[b.id];
        const over = x.far != null && x.farLimit != null && x.far > x.farLimit;
        const tall = x.maxHeight != null && x.height > x.maxHeight;
        return (
          <section className="edit-num-card" key={b.id}>
            <h3>{b.lot != null ? `Proposal ${k + 1} · lot at ${lotName(model?.buildings, b.lot)}` : `Proposal ${k + 1} · drawn outline`}</h3>
            <dl>
              <dt>Floor area (GFA)</dt>
              <dd>
                {fmt(x.gfa)} m² <span className="edit-sub">({fmt(x.gfa * SQFT)} ft²)</span>
              </dd>
              <dt>Floors</dt>
              <dd>
                {x.floorsBuilt} × {b.f2f.toFixed(1)} m = {fmt(x.height, 1)} m
                {x.maxHeight != null && <span className={tall ? "edit-over" : "edit-sub"}> (limit {fmt(x.maxHeight, 1)} m)</span>}
              </dd>
              <dt>Lot</dt>
              <dd>{x.lotM2 != null ? `${fmt(x.lotM2)} m², ${x.lotWords}` : "no lot area"}</dd>
              <dt>FAR</dt>
              <dd>
                {x.far != null ? fmt(x.far, 2) : "—"}
                {x.farLimit != null ? (
                  <span className={over ? "edit-over" : "edit-sub"}>
                    {" "}
                    {over ? "over" : "within"} the {x.district} limit of {fmt(x.farLimit, 2)}
                    {x.farMapLimit != null ? ` (${fmt(x.farMapLimit, 2)} on FAR-map lots)` : ""}
                  </span>
                ) : (
                  <span className="edit-sub"> {x.district ? `${x.district}: no FAR limit stated` : "no zoning found"}</span>
                )}
              </dd>
            </dl>
            {x.rule && (
              <p className="edit-fine">
                {x.district} {x.rule.name ? `(${x.rule.name})` : ""}:{" "}
                {x.rule.code_url ? (
                  <a href={x.rule.code_url} target="_blank" rel="noreferrer">
                    {x.rule.code_section ?? "Philadelphia Code"}
                  </a>
                ) : (
                  (x.rule.code_section ?? "")
                )}
                {x.rule.source ? (
                  <>
                    {" · "}
                    <a href={x.rule.source} target="_blank" rel="noreferrer">
                      Zoning Quick Guide
                    </a>
                  </>
                ) : null}
                . {CAVEAT}
              </p>
            )}
            {!x.rule && <p className="edit-fine">{CAVEAT}</p>}
            {x.notes.map((t) => (
              <p className="edit-fine" key={t}>
                {t}
              </p>
            ))}
          </section>
        );
      })}
      <ShadowChange />
      {w.streets.length > 0 && <StreetResults />}
    </div>
  );
}

function ShadowChange() {
  const shadow = useEdit((s) => s.shadow);
  const rev = useEdit((s) => s.rev);
  const runShadow = useEdit((s) => s.runShadow);
  const showDiff = useEdit((s) => s.showDiff);
  const view = useEdit((s) => s.view);
  const set = useEdit((s) => s.set);
  const date = useSun((s) => s.date);
  const trees = useSun((s) => s.trees);
  const fresh = shadow.status === "done" && shadow.rev === rev && shadow.date === date;
  return (
    <section className="edit-num-card">
      <h3>Shadow change</h3>
      {shadow.status === "running" ? (
        <p className="edit-cap">
          Working out the hours of sun on {shadow.date}, with and without the scenario… {Math.round(shadow.progress * 100)}%
        </p>
      ) : shadow.status === "error" ? (
        <p className="edit-cap edit-warn">{shadow.message}</p>
      ) : fresh ? (
        <>
          <dl>
            <dt>Losing over 1 h of sun</dt>
            <dd>
              <b>{fmt(shadow.lostM2)} m²</b>
            </dd>
            <dt>Gaining over 1 h</dt>
            <dd>{fmt(shadow.gainedM2)} m²</dd>
          </dl>
          <p className="edit-fine">
            Hours of direct sun on {shadow.date} (trees {trees === "leaf" ? "in leaf" : trees === "bare" ? "bare" : "left out"}), on the ground and roofs, with and
            without the scenario. The lots that change themselves ({fmt(shadow.changedM2)} m²) are left out. Cells of {fmt(shadow.cellM2, 2)} m².
          </p>
          <label className="edit-check">
            <input type="checkbox" checked={showDiff} onChange={(e) => set({ showDiff: e.target.checked })} disabled={view !== "after"} /> Show it on the model (violet: less sun, amber: more)
          </label>
        </>
      ) : (
        <p className="edit-cap">For the sun tool's day ({date}).</p>
      )}
      {shadow.status !== "running" && (
        <button type="button" className="edit-btn" disabled={!runShadow} onClick={() => runShadow?.()}>
          {fresh ? "Work it out again" : "Work out the shadow change"}
        </button>
      )}
    </section>
  );
}

function StreetResults() {
  const traffic = useEdit((s) => s.traffic);
  const lots = useEdit((s) => s.lots);
  const ops = useEdit((s) => s.ops);
  const w = useMemo(() => world(ops), [ops]);
  const m2 = w.streets.reduce((s, o) => s + (lots?.streets.find((x) => x.src === o.src && x.id === o.links[0])?.m2 ?? 0), 0);
  return (
    <section className="edit-num-card">
      <h3>Streets</h3>
      <p className="edit-cap">
        {w.streets.length} street piece{w.streets.length === 1 ? "" : "s"} changed, {fmt(m2)} m² of pavement.
      </p>
      <p className="edit-fine">
        {w.streets.some((o) => o.src === "mobility") && (traffic === "sent" || traffic === "unchanged")
          ? "Sent to the traffic layer (closures divert locally there); turn Traffic on to see the flows."
          : "Traffic impact arrives with the traffic layer."}
      </p>
    </section>
  );
}
