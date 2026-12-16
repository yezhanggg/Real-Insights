// The Edit tool's controls (knock down and rebuild), in the tool rail's panel (ui/tools/ToolRail.tsx houses it while
// the Edit tool is on). Where nothing houses it outside the tool, a small card opens the tool (EditPanel with any
// other tool). Take a building down, put a proposal up on its lot or on an
// outline drawn on the ground, change a street; undo and redo; before/after; save, open and share scenarios.
import { useEffect, useMemo, useState } from "react";
import { buildingTitle } from "../../model/format";
import { type Tool, useStore } from "../../state";
import { Seg } from "../../ui/Seg";
import { type BuildOp, F2F, FLOORS, INSET, type StreetChange, USES, type Use, newId, world } from "../ops";
import {
  addBuild,
  clearAll,
  demolish,
  type EditMode,
  finishDraft,
  loadOps,
  redo,
  removeBuild,
  restore,
  setStreet,
  undo,
  updateBuild,
  useChangeCount,
  useEdit,
} from "../scenarioStore";
import { deleteNamed, listSaved, saveNamed, type Saved } from "../url";
import "../edit.css";

function setTool(tool: Tool) {
  useStore.getState().set({ tool });
  const url = new URL(location.href);
  if (tool === "none") url.searchParams.delete("tool");
  else url.searchParams.set("tool", tool);
  history.replaceState(history.state, "", url);
}

const fmt = (n: number, d = 0) => n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });

export function EditPanel() {
  const modelMode = useStore((s) => s.mode === "model");
  const model = useEdit((s) => s.model);
  const tool = useStore((s) => s.tool);
  const n = useChangeCount();
  if (!modelMode || !model) return null;
  if (tool !== "edit")
    return (
      <section className="card enter edit-card edit-entry" aria-labelledby="h-edit">
        <div className="card-head">
          <div className="head-l">
            <h2 id="h-edit">Knock down and rebuild</h2>
          </div>
          {n > 0 && <span className="hint">{n} change{n === 1 ? "" : "s"}</span>}
        </div>
        <p className="edit-cap">Take buildings down, put proposals up, change streets. Everything you change is marked as a proposal.</p>
        <button type="button" className="edit-btn edit-primary" onClick={() => setTool("edit")}>
          {n > 0 ? "Edit the scenario" : "Start editing"}
        </button>
      </section>
    );
  return <EditTool />;
}

function EditTool() {
  const mode = useEdit((s) => s.mode);
  const view = useEdit((s) => s.view);
  const past = useEdit((s) => s.past.length);
  const future = useEdit((s) => s.future.length);
  const lotsStatus = useEdit((s) => s.lotsStatus);
  const set = useEdit((s) => s.set);
  const n = useChangeCount();
  return (
    <section className="edit-card edit-tool" aria-label="Knock down and rebuild">
      <Seg<EditMode>
        id="edit-mode"
        label="What a click does"
        value={mode}
        options={[
          { value: "select", label: "Buildings", title: "Click a building to select it" },
          { value: "draw", label: "Draw", title: "Click the ground to draw a new building's outline" },
          { value: "street", label: "Streets", title: "Click a street to change it" },
        ]}
        onChange={(m) => set({ mode: m, draft: [], selStreet: null })}
      />
      <div className="edit-row edit-history">
        <button type="button" className="edit-btn" disabled={!past} onClick={undo} title="Undo (Cmd/Ctrl+Z)">
          Undo
        </button>
        <button type="button" className="edit-btn" disabled={!future} onClick={redo} title="Redo (Shift+Cmd/Ctrl+Z)">
          Redo
        </button>
        <Seg<"after" | "before">
          id="edit-view"
          className="edit-view"
          label="Before or after"
          value={view}
          options={[
            { value: "before", label: "Before", title: "The model as built (or hold B)" },
            { value: "after", label: "After", title: "With the scenario" },
          ]}
          onChange={(v) => set({ view: v })}
        />
      </div>
      {lotsStatus === "loading" && <p className="edit-cap">Loading the lots…</p>}
      {lotsStatus === "error" && <p className="edit-cap edit-warn">The lots file (lots.json) is missing; run model3d/lots.py.</p>}
      {mode === "select" && <SelectPane />}
      {mode === "draw" && <DrawPane />}
      {mode === "street" && <StreetPane />}
      <Proposals />
      <Saves />
      {n > 0 && (
        <button type="button" className="edit-link edit-clear" onClick={clearAll}>
          Clear the scenario ({n} change{n === 1 ? "" : "s"})
        </button>
      )}
    </section>
  );
}

function SelectPane() {
  const pinned = useStore((s) => s.pinned);
  const model = useEdit((s) => s.model);
  const lots = useEdit((s) => s.lots);
  const ops = useEdit((s) => s.ops);
  const w = useMemo(() => world(ops), [ops]);
  const rec = pinned != null ? lots?.buildings[pinned] : null;
  const gone = useMemo(() => [...w.gone], [w]);
  const builtOn = new Set(w.builds.map((b) => b.lot).filter((x) => x != null));
  const name = (i: number) => buildingTitle(model?.buildings[i], i);
  const others = rec ? rec.on_lot.filter((j) => !w.gone.has(j)) : [];
  return (
    <div className="edit-pane">
      {pinned == null || w.gone.has(pinned) ? (
        <p className="edit-cap">Click a building to select it.</p>
      ) : (
        <div className="edit-sel">
          <b>{name(pinned)}</b>
          {rec && (
            <span className="edit-sub">
              {rec.zoning ?? "no zoning found"}
              {rec.lot_m2 ? ` · lot ${fmt(rec.lot_m2)} m² (${fmt(rec.lot_sqft ?? rec.lot_m2 * 10.7639)} ft²)` : " · no DOR lot found"}
            </span>
          )}
          <div className="edit-row">
            <button
              type="button"
              className="edit-btn edit-primary"
              onClick={() => {
                demolish(pinned);
                useStore.getState().set({ pinned: null });
              }}
            >
              Take down
            </button>
            {others.length > 0 && (
              <button
                type="button"
                className="edit-btn"
                title={`Also ${others.map(name).join(", ")}`}
                onClick={() => {
                  demolish([pinned, ...others]);
                  useStore.getState().set({ pinned: null });
                }}
              >
                Clear the lot ({others.length + 1})
              </button>
            )}
          </div>
        </div>
      )}
      {gone.length > 0 && (
        <ul className="edit-list" aria-label="Taken down">
          {gone.map((i) => (
            <li key={i}>
              <span className="edit-name" title={name(i)}>
                {name(i)}
              </span>
              {!builtOn.has(i) && (
                <button
                  type="button"
                  className="edit-link"
                  onClick={() => addBuild({ k: "build", id: newId(), lot: i, base: lots?.buildings[i]?.lot ? "lot" : "footprint", floors: 6, f2f: 3.5, setbacks: [], use: "mixed" })}
                >
                  Build on the lot
                </button>
              )}
              <button type="button" className="edit-link" onClick={() => restore(i)}>
                Put back
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function DrawPane() {
  const draft = useEdit((s) => s.draft);
  const set = useEdit((s) => s.set);
  return (
    <div className="edit-pane">
      <p className="edit-cap">
        Click the ground to place corners ({draft.length} so far). Enter finishes, Backspace takes the last corner back, Esc stops.
      </p>
      <div className="edit-row">
        <button type="button" className="edit-btn edit-primary" disabled={draft.length < 3} onClick={finishDraft}>
          Finish the outline
        </button>
        <button type="button" className="edit-btn" disabled={!draft.length} onClick={() => set({ draft: [] })}>
          Start again
        </button>
      </div>
    </div>
  );
}

const CHANGES: { value: StreetChange; label: string }[] = [
  { value: "close", label: "Close" },
  { value: "bike", label: "Bike lane" },
  { value: "plaza", label: "Plaza" },
  { value: "lanes", label: "Lanes" },
];

function StreetPane() {
  const sel = useEdit((s) => s.selStreet);
  const lots = useEdit((s) => s.lots);
  const ops = useEdit((s) => s.ops);
  const traffic = useEdit((s) => s.traffic);
  const st = sel && lots ? lots.streets.find((s) => s.src === sel.src && s.id === sel.id) : null;
  const op = useMemo(() => (sel ? world(ops).streets.find((o) => o.src === sel.src && o.links[0] === sel.id) : undefined), [ops, sel]);
  const lanesNow = op?.change === "lanes" ? (op.lanes ?? 1) : st?.lanes ? Math.max(1, Math.ceil(st.lanes / 2)) : 1;
  return (
    <div className="edit-pane">
      {!lots?.streets.length ? (
        <p className="edit-cap">No street polygons in this model yet.</p>
      ) : !st ? (
        <p className="edit-cap">Click a street.</p>
      ) : (
        <div className="edit-sel">
          <b>{st.name ?? "Street"}</b>
          <span className="edit-sub">
            {fmt(st.m2)} m² of pavement{st.length_m ? ` · ${fmt(st.length_m)} m` : ""} · {st.src === "mobility" ? "traffic link" : "City centreline segment"}
          </span>
          <div className="edit-row edit-wrap">
            {CHANGES.map((c) => (
              <button
                key={c.value}
                type="button"
                className={"edit-btn" + (op?.change === c.value ? " on" : "")}
                aria-pressed={op?.change === c.value}
                onClick={() => setStreet(st.src, st.id, c.value === op?.change && c.value !== "lanes" ? null : c.value, c.value === "lanes" ? lanesNow : undefined)}
              >
                {c.label}
              </button>
            ))}
          </div>
          {op?.change === "lanes" && (
            <div className="edit-row">
              <button type="button" className="edit-btn" disabled={lanesNow <= 0} onClick={() => setStreet(st.src, st.id, "lanes", lanesNow - 1)}>
                −
              </button>
              <span className="edit-num">{lanesNow} each way</span>
              <button type="button" className="edit-btn" disabled={lanesNow >= 8} onClick={() => setStreet(st.src, st.id, "lanes", lanesNow + 1)}>
                +
              </button>
            </div>
          )}
          {op && (
            <button type="button" className="edit-link" onClick={() => setStreet(st.src, st.id, null)}>
              Put the street back
            </button>
          )}
          {traffic === "none" || st.src !== "mobility" ? <p className="edit-cap">Traffic impact arrives with the traffic layer.</p> : null}
        </div>
      )}
    </div>
  );
}

function Proposals() {
  const ops = useEdit((s) => s.ops);
  const sel = useEdit((s) => s.selBuild);
  const model = useEdit((s) => s.model);
  const numbers = useEdit((s) => s.numbers);
  const set = useEdit((s) => s.set);
  const builds = useMemo(() => world(ops).builds, [ops]);
  if (!builds.length) return null;
  const label = (b: BuildOp, k: number) => (b.lot != null ? `On the lot of ${buildingTitle(model?.buildings[b.lot], b.lot)}` : `Drawn outline ${k + 1}`);
  const cur = builds.find((b) => b.id === sel);
  return (
    <div className="edit-pane">
      <h3 className="edit-h">Proposals</h3>
      <ul className="edit-list">
        {builds.map((b, k) => (
          <li key={b.id} className={b.id === sel ? "on" : ""}>
            <button type="button" className="edit-name edit-pick" onClick={() => set({ selBuild: b.id === sel ? null : b.id })} aria-expanded={b.id === sel}>
              {label(b, k)}
            </button>
            <span className="edit-sub">{numbers[b.id] ? `${fmt(numbers[b.id].gfa)} m²` : ""}</span>
          </li>
        ))}
      </ul>
      {cur && <BuildEditor op={cur} />}
    </div>
  );
}

function BuildEditor({ op }: { op: BuildOp }) {
  const lots = useEdit((s) => s.lots);
  const hasLot = op.lot != null && !!lots?.buildings[op.lot]?.lot;
  const sb = op.setbacks;
  return (
    <div className="edit-editor">
      <label className="edit-slider">
        <span>
          Floors <b>{op.floors}</b>
        </span>
        <input type="range" min={FLOORS.min} max={FLOORS.max} step={1} value={op.floors} onChange={(e) => updateBuild(op.id, { floors: +e.target.value }, "floors")} />
      </label>
      <label className="edit-slider">
        <span>
          Floor to floor <b>{op.f2f.toFixed(1)} m</b>
        </span>
        <input type="range" min={F2F.min} max={F2F.max} step={F2F.step} value={op.f2f} onChange={(e) => updateBuild(op.id, { f2f: +e.target.value }, "f2f")} />
      </label>
      {op.lot != null && (
        <Seg<"lot" | "footprint">
          label="Stands on"
          className="edit-base"
          value={op.base === "footprint" || !hasLot ? "footprint" : "lot"}
          options={[
            { value: "lot", label: "Whole lot", title: hasLot ? "The DOR parcel(s) under the old building" : "No DOR lot found" },
            { value: "footprint", label: "Old footprint", title: "The old building's outline" },
          ]}
          onChange={(v) => hasLot && updateBuild(op.id, { base: v })}
        />
      )}
      <label className="edit-field">
        <span>Use</span>
        <select value={op.use} onChange={(e) => updateBuild(op.id, { use: e.target.value as Use })}>
          {USES.map((u) => (
            <option key={u.value} value={u.value}>
              {u.label}
            </option>
          ))}
        </select>
      </label>
      <div className="edit-setbacks">
        <span className="edit-sub">Setbacks</span>
        {sb.map((s, k) => (
          <div className="edit-row" key={k}>
            <label className="edit-mini">
              from floor
              <input
                type="number"
                min={2}
                max={Math.max(2, op.floors)}
                value={s.at + 1}
                onChange={(e) => updateBuild(op.id, { setbacks: sb.map((x, j) => (j === k ? { ...x, at: Math.max(1, Math.round(+e.target.value) - 1) } : x)) }, `sb${k}at`)}
              />
            </label>
            <label className="edit-mini">
              in by
              <input
                type="number"
                min={INSET.min}
                max={INSET.max}
                step={0.5}
                value={s.inset}
                onChange={(e) => updateBuild(op.id, { setbacks: sb.map((x, j) => (j === k ? { ...x, inset: Math.min(INSET.max, Math.max(0, +e.target.value)) } : x)) }, `sb${k}in`)}
              />
              m
            </label>
            <button type="button" className="edit-link" onClick={() => updateBuild(op.id, { setbacks: sb.filter((_, j) => j !== k) })} aria-label="Remove this setback">
              ×
            </button>
          </div>
        ))}
        {sb.length < 3 && (
          <button
            type="button"
            className="edit-link"
            onClick={() => updateBuild(op.id, { setbacks: [...sb, { at: Math.min(op.floors - 1, Math.max(1, (sb[sb.length - 1]?.at ?? 0) + Math.ceil(op.floors / 3))), inset: 3 }] })}
          >
            Add a setback
          </button>
        )}
      </div>
      <button type="button" className="edit-link edit-clear" onClick={() => removeBuild(op.id)}>
        Remove this proposal
      </button>
    </div>
  );
}

function Saves() {
  const ops = useEdit((s) => s.ops);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [name, setName] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => setSaved(listSaved()), []);
  return (
    <div className="edit-pane">
      <h3 className="edit-h">Scenarios</h3>
      <form
        className="edit-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim() || !ops.length) return;
          saveNamed(name.trim(), ops);
          setSaved(listSaved());
          setName("");
        }}
      >
        <input className="edit-input" placeholder="Name this scenario" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} aria-label="Scenario name" />
        <button type="submit" className="edit-btn" disabled={!name.trim() || !ops.length}>
          Save
        </button>
      </form>
      <button
        type="button"
        className="edit-link"
        disabled={!ops.length}
        onClick={() => {
          // the address already holds the scenario (?sc=); give it a moment to catch up with the last change
          setTimeout(() => {
            void navigator.clipboard?.writeText(location.href).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            });
          }, 450);
        }}
      >
        {copied ? "Link copied" : "Copy a link to this scenario"}
      </button>
      {saved.length > 0 && (
        <ul className="edit-list">
          {saved.map((s) => (
            <li key={s.name}>
              <span className="edit-name" title={s.saved ? `Saved ${new Date(s.saved).toLocaleString()}` : undefined}>
                {s.name}
              </span>
              <button type="button" className="edit-link" onClick={() => loadOps(s.ops)}>
                Open
              </button>
              <button
                type="button"
                className="edit-link"
                onClick={() => {
                  deleteNamed(s.name);
                  setSaved(listSaved());
                }}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
