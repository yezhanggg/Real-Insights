// The flood tool's controls in the Tools card: FEMA's flood zones (legend, what the box holds, the map's source and
// effective date) and the water, by one of three models: the bathtub (a level everywhere; method approved), the river
// (the Schuylkill or the Delaware at a level at its gauge, water joined to the river across the ground) and rain
// ponding (mm of rain filling the ground's hollows). Each has a slider, reference levels with their sources, what the
// water reaches (ground and buildings) and its caveats. The river and rain models are not yet approved.
import { type CSSProperties, useEffect, useMemo } from "react";
import { buildingTitle } from "../../model/format";
import type { ModelInfo } from "../../model/info";
import { modelBase } from "../../model/info";
import { firmLine } from "../../model/tools/flood";
import {
  buildingsBelow,
  buildingsWet,
  type FloodMode,
  type FloodPreset,
  type HandData,
  type HandGrid,
  loadHand,
  riverOf,
  setModel,
  waterGrid,
  waterSpec,
  dateLong,
  DRAWN,
  fix2,
  type FloodData,
  type FloodMark,
  FT_PER_M,
  LEVEL_MIN,
  levelMax,
  loadFlood,
  RING_COLOR,
  sameLevel,
  setLevel,
  shareBelow,
  useFlood,
  ZONE_STYLE,
} from "../../model/tools/floodStore";
import "../../model/tools/floodTool.css";
import { useStore } from "../../state";

const area = (m2: number) => (m2 >= 1e5 ? `${(m2 / 1e6).toFixed(2)} km²` : `${Math.round(m2).toLocaleString("en-US")} m²`);
const pct = (f: number) => (f <= 0 ? "none" : f < 0.001 ? "under 0.1%" : f < 0.1 ? `${(f * 100).toFixed(1)}%` : `${Math.round(f * 100)}%`);

/** What the box holds, in one or two sentences. */
function finding(d: FloodData): string {
  const inBox = d.summary.zones_in_box_m2;
  const sfha = (inBox.sfha ?? 0) + (inBox.floodway ?? 0);
  const x02 = inBox.x02 ?? 0;
  const n02 = d.summary.buildings_by_zone.x02 ?? 0;
  const nS = (d.summary.buildings_by_zone.sfha ?? 0) + (d.summary.buildings_by_zone.floodway ?? 0);
  const parts: string[] = [];
  if (sfha > 1) parts.push(`${area(sfha)} of the 1% annual chance floodplain lies in the box; ${nS} building${nS === 1 ? "" : "s"} touch it.`);
  else parts.push("No 1% annual chance (100-year) floodplain lies in the box.");
  if (x02 > 1) {
    const toward = d.summary.x02_in_box_toward;
    const where = toward && x02 < 0.02 * d.frame.size_m ** 2 ? ` at its ${toward} edge` : "";
    parts.push(`${area(x02)} is in the 0.2% (500-year) zone${where}; ${n02} building${n02 === 1 ? "" : "s"} touch it.`);
  } else parts.push("None of it is in the 0.2% (500-year) zone either.");
  const near = d.summary.nearest_sfha;
  if (near && sfha <= 1)
    parts.push(`The 1% floodplain${near.stream ? ` of the ${near.stream}` : ""} comes within ${Math.round(near.dist_m / 10) * 10} m of the box, to the ${near.toward}.`);
  return parts.join(" ");
}

function Legend({ d }: { d: FloodData }) {
  const classes = DRAWN.filter((c) => (d.classes[c]?.area_in_box_m2 ?? 0) + (d.classes[c]?.area_in_margin_m2 ?? 0) > 1);
  return (
    <ul className="flood-legend">
      {classes.map((c) => {
        const st = ZONE_STYLE[c];
        const inBox = d.classes[c]?.area_in_box_m2 ?? 0;
        return (
          <li key={c} title={st.label}>
            <span
              className={`sw${st.hatch ? " hatch" : ""}`}
              style={{ background: st.fill, opacity: 0.4 + st.opacity, "--fill": st.fill, "--line": st.line } as CSSProperties}
            />
            <span className="lbl">{st.short}</span>
            <span className="cnt">{inBox > 1 ? `${area(inBox)} in box` : "not in box"}</span>
          </li>
        );
      })}
      {d.bfe.length > 0 && (
        <li title="FEMA's base flood elevation lines: the 1% annual chance flood's water surface along the river">
          <span className="sw sw-bfe" />
          <span className="lbl">1% base flood elevation line</span>
          <span className="cnt" />
        </li>
      )}
      <li title="Buildings whose lowest ground, along the footprint's edge, is below the water">
        <span className="sw sw-ring" style={{ "--ring": RING_COLOR } as CSSProperties} />
        <span className="lbl">Building the water reaches</span>
        <span className="cnt" />
      </li>
    </ul>
  );
}

function Marks({ d, level }: { d: FloodData; level: number }) {
  const on = d.marks.find((m) => sameLevel(m.elev_m, level)) ?? null;
  return (
    <>
      <ul className="flood-marks" aria-label="Named water levels">
        {d.marks.map((m) => (
          <li key={m.id}>
            <button
              type="button"
              aria-pressed={on?.id === m.id}
              title={`${m.label}${m.date ? `, ${dateLong(m.date)}` : ""}: ${fix2(m.elev_m)} m (${m.elev_ft.toFixed(1)} ft) NAVD88. ${m.where}. Source: ${m.source}`}
              onClick={() => setLevel(m.elev_m)}
            >
              <span className="nm">{m.short}</span>
              <span className="el">{fix2(m.elev_m)} m</span>
            </button>
          </li>
        ))}
      </ul>
      {on && <MarkNote m={on} ground={d.summary.lowest_ground_m} />}
    </>
  );
}

function MarkNote({ m, ground }: { m: FloodMark; ground: number }) {
  const below = m.elev_m < ground;
  return (
    <p className="flood-mark-note">
      <b>{m.label}</b>
      {m.date ? `, ${dateLong(m.date)}` : ""}. {m.where}.{m.note ? ` ${m.note}.` : ""}
      {below ? ` ${fix2(ground - m.elev_m)} m below the lowest ground in the box.` : ""} Source:{" "}
      {m.url ? (
        <a href={m.url} target="_blank" rel="noreferrer">
          {m.source}
        </a>
      ) : (
        m.source
      )}
      .
    </p>
  );
}

/** The buildings the water reaches, one line per name, deepest first; a click shows the building. */
function BuildingList({ below }: { below: [number, number][] }) {
  const names = useFlood((s) => s.names);
  const pinned = useStore((s) => s.pinned);
  const rows = useMemo(() => {
    const seen = new Map<string, { i: number; dep: number; n: number }>();
    for (const [i, dep] of below) {
      const name = buildingTitle(names[i], i);
      const r = seen.get(name);
      if (r) r.n++;
      else seen.set(name, { i, dep, n: 1 });
    }
    return [...seen.entries()];
  }, [below, names]);
  if (!below.length) return null;
  return (
    <ul className="flood-blds" aria-label="Buildings the water reaches">
      {rows.slice(0, 60).map(([name, { i, dep, n }]) => (
        <li key={i}>
          <button
            type="button"
            aria-pressed={pinned === i}
            onClick={() => useStore.getState().set({ pinned: pinned === i ? null : i })}
            title={`Show this building: water ${fix2(dep)} m deep at its edge${n > 1 ? ` (${n} buildings share this address; the deepest is shown)` : ""}`}
          >
            <span className="dot" style={{ "--ring": RING_COLOR } as CSSProperties} />
            <span className="nm">
              {name}
              {n > 1 ? <span className="n"> ×{n}</span> : null}
            </span>
            <span className="d">{dep < 10 ? fix2(dep) : dep.toFixed(1)} m</span>
          </button>
        </li>
      ))}
      {rows.length > 60 && <li className="flood-cap">and {rows.length - 60} more addresses</li>}
    </ul>
  );
}

const MODES: { id: FloodMode; label: string; hint: string }[] = [
  { id: "bathtub", label: "Bathtub", hint: "One water level everywhere (approved method)" },
  { id: "river", label: "River", hint: "A river's level at its gauge; water joined to the river across the ground (not yet approved)" },
  { id: "rain", label: "Rain", hint: "Rain ponding in the ground's hollows, drains blocked (not yet approved)" },
];

function ModeSwitch({ mode, ready }: { mode: FloodMode; ready: boolean }) {
  return (
    <div className="flood-modes" role="group" aria-label="Flood model">
      {MODES.map((m) => (
        <button
          key={m.id}
          type="button"
          aria-pressed={mode === m.id}
          disabled={m.id !== "bathtub" && !ready}
          title={m.hint}
          onClick={() => setModel({ mode: m.id })}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}

function PresetNote({ p, unit }: { p: FloodPreset; unit: string }) {
  return (
    <p className="flood-mark-note">
      <b>{p.label}</b>
      {p.date ? `, ${dateLong(p.date)}` : ""}
      {unit}. {p.where}.{p.note ? ` ${p.note}.` : ""} Source:{" "}
      {p.url ? (
        <a href={p.url} target="_blank" rel="noreferrer">
          {p.source}
        </a>
      ) : (
        p.source
      )}
      .
    </p>
  );
}

const shareTxt = (f: number) => pct(f);

function RiverWater({ d, h, g }: { d: FloodData; h: HandData; g: HandGrid }) {
  const river = useFlood((s) => s.river);
  const stageAll = useFlood((s) => s.stage);
  const rv = riverOf(h, river);
  const stage = stageAll[rv.key] ?? rv.surface_m;
  const ps = h.presets.filter((p) => p.model === "river" && p.river === rv.key && p.at_main_m != null);
  const lo = Math.floor(Math.min(rv.surface_m, ...ps.map((p) => p.at_main_m ?? 0)) * 2) / 2;
  const hi = Math.max(levelMax(d), Math.ceil(((rv.first_in_box?.gauge_level_m ?? 0) + 3) * 2) / 2);
  const at = (m: number) => `${(((Math.min(hi, Math.max(lo, m)) - lo) / (hi - lo)) * 100).toFixed(2)}%`;
  const spec = waterSpec();
  const wet = useMemo(() => (spec ? waterGrid(spec, h, g).wet : 0), [spec?.mode, spec?.river, spec?.stage, h, g]);
  const blds = useMemo(() => (spec ? buildingsWet(spec, h, g) : []), [spec?.mode, spec?.river, spec?.stage, h, g]);
  const on = ps.find((p) => sameLevel(p.at_main_m ?? -99, stage)) ?? null;
  const first = rv.first_in_box;
  const gaugeShort = rv.key === "schuylkill" ? "30th St gauge" : "Pier 12 tide gauge";
  return (
    <>
      <div className="flood-modes sub" role="group" aria-label="River">
        {h.rivers.map((r) => (
          <button key={r.key} type="button" aria-pressed={r.key === rv.key} onClick={() => setModel({ river: r.key })}>
            {r.name.replace(" River", "")}
          </button>
        ))}
      </div>
      <div className="flood-level">
        <span className="m">{fix2(stage)} m NAVD88</span>
        <span className="ft">
          {(stage * FT_PER_M).toFixed(1)} ft, {gaugeShort}
        </span>
      </div>
      <div className="flood-slider">
        <div className="flood-ticks" aria-hidden="true">
          {ps.map((p) => (
            <span key={p.id} className={on?.id === p.id ? "on" : ""} style={{ left: at(p.at_main_m ?? 0) }} title={p.short} />
          ))}
          {first && <span className="ground" style={{ left: at(first.gauge_level_m) }} title="First water in the box" />}
        </div>
        <input
          type="range"
          min={lo}
          max={hi}
          step={0.05}
          value={stage}
          aria-label={`${rv.name} level at its gauge, metres NAVD88`}
          aria-valuetext={`${fix2(stage)} metres, ${(stage * FT_PER_M).toFixed(1)} feet NAVD88`}
          style={{ "--fill": at(stage) } as CSSProperties}
          onChange={(e) => setModel({ stage: +e.target.value })}
        />
      </div>
      <div className="flood-axis" aria-hidden="true">
        <span>{lo} m</span>
        <span>{first ? `reaches the box at ${fix2(first.gauge_level_m)} m` : "never reaches the box"}</span>
        <span>{hi} m</span>
      </div>
      <ul className="flood-marks" aria-label={`Reference levels, ${rv.name}`}>
        {ps.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              aria-pressed={on?.id === p.id}
              title={`${p.label}${p.date ? `, ${dateLong(p.date)}` : ""}: ${fix2(p.elev_m ?? 0)} m NAVD88${p.ref !== p.river ? " where measured" : ""}. Source: ${p.source}`}
              onClick={() => setModel({ stage: p.at_main_m ?? stage })}
            >
              <span className="nm">{p.short}</span>
              <span className="el">{fix2(p.at_main_m ?? 0)} m</span>
            </button>
          </li>
        ))}
      </ul>
      {on && <PresetNote p={on} unit={`: ${fix2(on.elev_m ?? 0)} m (${(on.elev_ft ?? 0).toFixed(1)} ft) NAVD88${on.ref !== on.river ? ` where measured, ${fix2(on.at_main_m ?? 0)} m at the ${gaugeShort}` : ""}`} />}
      <p className="flood-read" role="status" aria-live="polite">
        {wet <= 0 ? (
          <>
            At this level the {rv.name} <b>does not reach the box</b>
            {first ? ` (it first does at ${fix2(first.gauge_level_m)} m at the ${gaugeShort})` : ""}.
          </>
        ) : (
          <>
            Water joined to the {rv.name} would stand on <b>{shareTxt(wet)}</b> of the box's ground;{" "}
            <b>
              {blds.length} building{blds.length === 1 ? "" : "s"}
            </b>{" "}
            {blds.length === 1 ? "has" : "have"} water at {blds.length === 1 ? "its" : "their"} edge{blds.length ? ":" : "."}
          </>
        )}
      </p>
      <BuildingList below={blds} />
      <p className="flood-cap">
        Modelled: water spreads from the river to every spot it can reach across the 2024 lidar ground below its level
        (the bathtub, minus hollows with no way in). Above Fairmount Dam the pool's level comes from a fit to {rv.pool?.n ?? 0} floods
        at both gauges{rv.pool ? ` (±${fix2(rv.pool.loo_rmse_m)} m)` : ""}. No flow, timing, drains, walls or rain. Method:
        flood-hand, <b>not yet approved</b>.
      </p>
    </>
  );
}

function RainWater({ h, g }: { h: HandData; g: HandGrid }) {
  const rain = useFlood((s) => s.rain);
  const ps = h.presets.filter((p) => p.model === "rain" && p.mm != null);
  const st = h.pond.steps_mm;
  const lo = st[0];
  const hi = st[st.length - 1];
  const at = (mm: number) => `${(((Math.min(hi, Math.max(lo, mm)) - lo) / (hi - lo)) * 100).toFixed(2)}%`;
  const spec = waterSpec();
  const wet = useMemo(() => (spec ? waterGrid(spec, h, g).wet : 0), [spec?.mode, spec?.rain, h, g]);
  const blds = useMemo(() => (spec ? buildingsWet(spec, h, g) : []), [spec?.mode, spec?.rain, h, g]);
  const on = ps.find((p) => Math.round(p.mm ?? -1) === Math.round(rain)) ?? null;
  return (
    <>
      <div className="flood-level">
        <span className="m">{Math.round(rain)} mm of rain</span>
        <span className="ft">{(rain / 25.4).toFixed(1)} in</span>
      </div>
      <div className="flood-slider">
        <div className="flood-ticks" aria-hidden="true">
          {ps.map((p) => (
            <span key={p.id} className={on?.id === p.id ? "on" : ""} style={{ left: at(p.mm ?? 0) }} title={p.short} />
          ))}
        </div>
        <input
          type="range"
          min={lo}
          max={hi}
          step={1}
          value={rain}
          aria-label="Rain, millimetres"
          aria-valuetext={`${Math.round(rain)} millimetres`}
          style={{ "--fill": at(rain) } as CSSProperties}
          onChange={(e) => setModel({ rain: +e.target.value })}
        />
      </div>
      <div className="flood-axis" aria-hidden="true">
        <span>{lo} mm</span>
        <span>{h.pond.count} hollows hold {Math.round(h.pond.storage_m3).toLocaleString("en-US")} m³</span>
        <span>{hi} mm</span>
      </div>
      <ul className="flood-marks" aria-label="Reference rainfalls">
        {ps.map((p) => (
          <li key={p.id}>
            <button type="button" aria-pressed={on?.id === p.id} title={`${p.label}: ${p.mm} mm. Source: ${p.source}`} onClick={() => setModel({ rain: p.mm ?? rain })}>
              <span className="nm">{p.short}</span>
              <span className="el">{Math.round(p.mm ?? 0)} mm</span>
            </button>
          </li>
        ))}
      </ul>
      {on && <PresetNote p={on} unit={`: ${on.mm} mm`} />}
      <p className="flood-read" role="status" aria-live="polite">
        {wet <= 0 ? (
          <>No water stands in the box.</>
        ) : (
          <>
            With the drains blocked, water would pond on <b>{shareTxt(wet)}</b> of the box's ground;{" "}
            <b>
              {blds.length} building{blds.length === 1 ? "" : "s"}
            </b>{" "}
            {blds.length === 1 ? "has" : "have"} water deeper than a curb (15 cm) at {blds.length === 1 ? "its" : "their"} edge
            {blds.length ? ":" : "."}
          </>
        )}
      </p>
      <BuildingList below={blds} />
      <p className="flood-cap">
        Modelled upper bound: rain on the open ground runs downhill into the lidar ground's hollows (buildings are walls,
        roofs drain to the sewer), a full hollow spills to the next. No storm drains, soaking in or timing: real drains
        take most of it. Method: flood-hand, <b>not yet approved</b>.
      </p>
    </>
  );
}

function Reach({ d, level }: { d: FloodData; level: number }) {
  const names = useFlood((s) => s.names);
  const pinned = useStore((s) => s.pinned);
  const below = useMemo(() => buildingsBelow(d, level), [d, level]);
  // one line per name: several footprints often share an address (the deepest one is listed, with a count)
  const rows = useMemo(() => {
    const seen = new Map<string, { i: number; dep: number; n: number }>();
    for (const [i, dep] of below) {
      const name = buildingTitle(names[i], i);
      const r = seen.get(name);
      if (r) r.n++;
      else seen.set(name, { i, dep, n: 1 });
    }
    return [...seen.entries()];
  }, [below, names]);
  const share = shareBelow(d, level);
  const lowest = d.summary.lowest_ground_m;
  const nws = d.notes.nws_30th;
  const levelFt = level * FT_PER_M;
  const impact = nws?.impacts
    .map((x) => ({ ...x, at: x.stage_ft_navd88 ?? x.stage_ft }))
    .filter((x) => x.at <= levelFt + 0.05)
    .sort((a, b) => b.at - a.at)[0];
  return (
    <>
      <p className="flood-read" role="status" aria-live="polite">
        {level <= lowest ? (
          <>
            Below the lowest ground in the box ({fix2(lowest)} m): <b>no water reaches the box</b>.
          </>
        ) : (
          <>
            Water would stand on <b>{pct(share)}</b> of the box's ground, up to {fix2(level - lowest)} m deep;{" "}
            <b>
              {below.length} building{below.length === 1 ? "" : "s"}
            </b>{" "}
            {below.length === 1 ? "has" : "have"} ground below it{below.length ? ":" : "."}
          </>
        )}
      </p>
      {below.length > 0 && (
        <ul className="flood-blds" aria-label="Buildings with ground below the water">
          {rows.slice(0, 60).map(([name, { i, dep, n }]) => (
            <li key={i}>
              <button
                type="button"
                aria-pressed={pinned === i}
                onClick={() => useStore.getState().set({ pinned: pinned === i ? null : i })}
                title={`Show this building: its lowest ground is ${fix2(dep)} m under the water${n > 1 ? ` (${n} buildings share this address; the deepest is shown)` : ""}`}
              >
                <span className="dot" style={{ "--ring": RING_COLOR } as CSSProperties} />
                <span className="nm">
                  {name}
                  {n > 1 ? <span className="n"> ×{n}</span> : null}
                </span>
                <span className="d">{dep < 10 ? fix2(dep) : dep.toFixed(1)} m</span>
              </button>
            </li>
          ))}
          {rows.length > 60 && <li className="flood-cap">and {rows.length - 60} more addresses</li>}
        </ul>
      )}
      {nws && impact && (
        <p className="flood-nws">
          <b>With the Schuylkill at this level at 30th St</b> ({impact.at.toFixed(1)} ft or more), the NWS notes: {impact.text}{" "}
          <a href={nws.url} target="_blank" rel="noreferrer">
            NWS gauge PHDP1
          </a>
        </p>
      )}
    </>
  );
}

export function FloodPanel({ info }: { info: ModelInfo }) {
  const data = useFlood((s) => s.data);
  const status = useFlood((s) => s.status);
  const level = useFlood((s) => s.level);
  const zones = useFlood((s) => s.zones);
  const water = useFlood((s) => s.water);
  const set = useFlood((s) => s.set);
  const mode = useFlood((s) => s.mode);
  const hand = useFlood((s) => s.hand);
  const grid = useFlood((s) => s.grid);
  useFlood((s) => `${s.river}|${s.stage[s.river]}|${s.rain}`); // re-render as the river and rain controls move
  useEffect(() => {
    void loadFlood(modelBase(info.site));
    void loadHand(modelBase(info.site));
  }, [info.site]);

  if (!data) return <p className="flood-wait">{status === "missing" ? "This model has no flood data yet (model3d/flood.py writes it)." : "Loading FEMA's flood zones..."}</p>;

  const lo = LEVEL_MIN;
  const hi = levelMax(data);
  const lv = level ?? data.frame.ground_min_m;
  const at = (m: number) => `${(((Math.min(hi, Math.max(lo, m)) - lo) / (hi - lo)) * 100).toFixed(2)}%`;
  const shift = data.nfhl.datum_shift;
  return (
    <div className="flood-panel">
      <section className="flood-sec" aria-labelledby="h-flood-zones">
        <div className="flood-head">
          <h3 id="h-flood-zones">FEMA flood zones</h3>
          <label className="flood-toggle">
            <input type="checkbox" checked={zones} onChange={(e) => set({ zones: e.target.checked })} /> Show
          </label>
        </div>
        <Legend d={data} />
        <p className="flood-find">{finding(data)}</p>
        <p className="flood-src">
          {firmLine(data)}
          {shift
            ? ` Elevations on this FIRM are in NGVD29; shown here in NAVD88 (${shift.ft.toFixed(2)} ft at the box${shift.source ? `, ${shift.source.replace(/ \(.*\)$/, "")}` : ""}).`
            : ""}{" "}
          {data.nfhl.via.live_tried ? "FEMA's live map service did not answer when this was built. " : ""}
          {data.nfhl.check?.result ? `Checked against ${data.nfhl.check.what}: ${data.nfhl.check.result}.` : ""}
        </p>
      </section>

      <section className="flood-sec" aria-labelledby="h-flood-water">
        <div className="flood-head">
          <h3 id="h-flood-water">
            Water level<span className="flood-tag">modelled</span>
          </h3>
          <label className="flood-toggle">
            <input type="checkbox" checked={water} onChange={(e) => set({ water: e.target.checked })} /> Show
          </label>
        </div>
        <ModeSwitch mode={hand && grid ? mode : "bathtub"} ready={!!(hand && grid)} />
        {hand && grid && mode === "river" ? (
          <RiverWater d={data} h={hand} g={grid} />
        ) : hand && grid && mode === "rain" ? (
          <RainWater h={hand} g={grid} />
        ) : (
          <>
        <div className="flood-level">
          <span className="m">{fix2(lv)} m NAVD88</span>
          <span className="ft">{(lv * FT_PER_M).toFixed(1)} ft</span>
        </div>
        <div className="flood-slider">
          <div className="flood-ticks" aria-hidden="true">
            {data.marks.map((m) => (
              <span key={m.id} className={sameLevel(m.elev_m, lv) ? "on" : ""} style={{ left: at(m.elev_m) }} title={m.short} />
            ))}
            <span className="ground" style={{ left: at(data.summary.lowest_ground_m) }} title="Lowest ground in the box" />
          </div>
          <input
            type="range"
            min={lo}
            max={hi}
            step={0.05}
            value={lv}
            aria-label="Water surface elevation, metres NAVD88"
            aria-valuetext={`${fix2(lv)} metres, ${(lv * FT_PER_M).toFixed(1)} feet NAVD88`}
            style={{ "--fill": at(lv) } as CSSProperties}
            onChange={(e) => setLevel(+e.target.value)}
          />
        </div>
        <div className="flood-axis" aria-hidden="true">
          <span>{lo} m</span>
          <span>lowest ground {fix2(data.summary.lowest_ground_m)} m</span>
          <span>{hi} m</span>
        </div>
        <Marks d={data} level={lv} />
        <Reach d={data} level={lv} />
        <p className="flood-cap">
          A bathtub model, illustrative only: every spot whose lidar ground is below the level is drawn under water, joined
          to the river or not. No river flow, rain, storm drains, flood walls or timing. Building ground is the lowest
          point along each footprint's edge. Method: flood depth (approved 2026-12-13).
        </p>
          </>
        )}
      </section>
    </div>
  );
}
