// Model mode's controls and overlays (main bundle, light): the Voxels | Model switch, the model's layer list,
// Colour by with its legend, the Cut, the pinned-building card and the drawing's layer tags.
import { type CSSProperties, useEffect, useState } from "react";
import { type BuildingStats, type Legend, legendFor } from "../model/colors";
import { buildingRows, buildingTitle } from "../model/format";
import type { BuildingInfo, ModelInfo } from "../model/info";
import { type ColorBy, type Look, type Mode, useStore } from "../state";
import { Seg } from "./Seg";

const n2 = (i: number) => String(i + 1).padStart(2, "0");
const fmt = (n: number) => n.toLocaleString("en-US");

export function ModeSwitch({ value, busy, onChange }: { value: Mode; busy: boolean; onChange: (m: Mode) => void }) {
  return (
    <Seg<Mode>
      id="mode"
      className={"modes" + (busy ? " busy" : "")}
      label="Drawing"
      value={value}
      options={[
        {
          value: "voxels",
          title: "The pixel axon: 1.8 m voxels from the photo and lidar",
          label: (
            <>
              <svg viewBox="0 0 20 20" aria-hidden="true">
                <circle cx="5" cy="5" r="1.6" />
                <circle cx="10" cy="5" r="1.6" />
                <circle cx="15" cy="5" r="1.6" />
                <circle cx="5" cy="10" r="1.6" />
                <circle cx="10" cy="10" r="1.6" />
                <circle cx="15" cy="10" r="1.6" />
                <circle cx="5" cy="15" r="1.6" />
                <circle cx="10" cy="15" r="1.6" />
                <circle cx="15" cy="15" r="1.6" />
              </svg>
              <span>Voxels</span>
            </>
          ),
        },
        {
          value: "model",
          title: "The 3D model: buildings, ground, trees and transit in layers",
          label: (
            <>
              <svg viewBox="0 0 20 20" aria-hidden="true" className="stroke">
                <path d="M3 17.5h14M4.5 17.5V9l3-2 3 2v8.5M10.5 17.5V4.5l2.5-1.5 2.5 1.5v13" />
              </svg>
              <span>3D model</span>
            </>
          ),
        },
      ]}
      onChange={onChange}
    />
  );
}

function ModelLayerRow({ info, i }: { info: ModelInfo; i: number }) {
  const l = info.layers[i];
  const on = useStore((s) => s.modelVisible[i] !== false);
  const toggle = useStore((s) => s.toggleModelLayer);
  const solo = useStore((s) => s.soloModelLayer);
  return (
    <li>
      <button
        type="button"
        className="layer m"
        id={`mlayer-${l.id}`}
        aria-pressed={on}
        title={`${l.source ? `${l.source}. ` : ""}Click to hide or show. Double-click (or Alt-click) to show only this layer.`}
        onClick={(e) => (e.altKey ? solo(i) : toggle(i))}
        onDoubleClick={() => solo(i)}
        style={{ ["--c" as string]: l.color }}
      >
        <span className="chip" />
        <span className="n">{n2(i)}</span>
        <span className="name">{l.label}</span>
        <span className="share">{l.count > 1 ? fmt(l.count) : ""}</span>
      </button>
    </li>
  );
}

export function ModelLayers({ info }: { info: ModelInfo }) {
  const allOn = useStore((s) => s.modelVisible.every(Boolean));
  const showAll = useStore((s) => s.showAllModel);
  // listed top to bottom, the way the stack reads
  const order = info.layers.map((_, i) => i).reverse();
  return (
    <section className="card enter" aria-labelledby="h-mlayers">
      <div className="card-head">
        <div className="head-l">
          <h2 id="h-mlayers">Layers</h2>
          <button type="button" className={"reset" + (allOn ? " hidden" : "")} onClick={showAll} tabIndex={allOn ? -1 : 0} aria-hidden={allOn} title="Show all layers" aria-label="Show all layers">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M4.5 10a5.5 5.5 0 1 0 1.7-4M4.5 3.5V6.6h3.1" />
            </svg>
          </button>
        </div>
        <span className="hint">LOD2 model</span>
      </div>
      <ul className="layers">
        {order.map((i) => (
          <ModelLayerRow key={info.layers[i].id} info={info} i={i} />
        ))}
      </ul>
    </section>
  );
}

function LegendView({ legend }: { legend: Legend }) {
  if (legend.kind === "cats")
    return (
      <ul className="legend cats">
        {legend.items.map((it) => (
          <li key={it.label} title={`${it.label}: ${fmt(it.count)} buildings`}>
            <span className="sw" style={{ background: it.color }} />
            <span className="lbl">{it.label}</span>
            <span className="cnt">{fmt(it.count)}</span>
          </li>
        ))}
      </ul>
    );
  return (
    <div className="legend ramp">
      <div className="bar" style={{ background: legend.gradient }} />
      <div className="ticks">
        {legend.ticks.map((t, i) => (
          <span key={i} style={{ left: `${t.at * 100}%` } as CSSProperties} className={t.at <= 0.001 ? "first" : t.at >= 0.999 ? "last" : undefined}>
            {t.label}
          </span>
        ))}
      </div>
      {!!legend.none && (
        <div className="none">
          <span className="sw" />
          {legend.noneLabel} · {fmt(legend.none)}
        </div>
      )}
    </div>
  );
}

/** The look, kept in the address (?look=real) so a link opens the same view. */
function setLook(look: Look) {
  useStore.getState().set({ look });
  const url = new URL(location.href);
  if (look === "real") url.searchParams.set("look", "real");
  else url.searchParams.delete("look");
  history.replaceState(null, "", url);
}

/** Look, Colour by, its legend, and the Cut: the model's half of the Display card. */
export function ModelDisplay({ info, stats }: { info: ModelInfo; stats: BuildingStats | null }) {
  const look = useStore((s) => s.look);
  const lookBusy = useStore((s) => s.lookBusy);
  const real = (info as { real?: { photo?: string; flown?: string } | null }).real;
  const colorBy = useStore((s) => s.colorBy);
  const cut = useStore((s) => s.cut);
  const set = useStore((s) => s.set);
  const legend = stats ? legendFor(colorBy, stats) : null;
  const top = info.max_height_m || stats?.maxH || 300;
  const cutOn = cut < 0.999;
  return (
    <div className="model-display">
      {real?.photo && (
        <>
          <div className="row-head">
            <span className="cap">Look</span>
            {look === "real" && <span className="hint">{lookBusy ? "Loading the photo…" : `Photo ${real.flown ?? ""} · facades inferred`}</span>}
          </div>
          <Seg<Look>
            id="look"
            className={"look" + (lookBusy ? " busy" : "")}
            label="Look of the model"
            value={look}
            options={[
              { value: "drawing", label: "Drawing", title: "The clay model, in the drawing's violet" },
              {
                value: "real",
                label: "Real",
                title: "The City's 2025 aerial photo on roofs and streets, and facades inferred from each building's use, age and height",
              },
            ]}
            onChange={setLook}
          />
        </>
      )}
      <div className="row-head">
        <span className="cap">Colour by</span>
      </div>
      <Seg<ColorBy>
        id="colorby"
        className="colorby"
        label="Colour buildings by"
        value={colorBy}
        options={[
          { value: "clay", label: "Clay", title: "Plain white, like a model maker's" },
          { value: "height", label: "Height", title: "Height above the ground" },
          { value: "age", label: "Age", title: "Year built" },
          { value: "use", label: "Use", title: "What the building is used for" },
        ]}
        onChange={(v) => set({ colorBy: v })}
      />
      <div className={"legend-wrap" + (legend ? " on" : "")}>
        <div>{legend && <LegendView legend={legend} />}</div>
      </div>
      <div className="cut">
        <label htmlFor="cut" className="cap">
          Cut
        </label>
        <input
          id="cut"
          type="range"
          min={0}
          max={1}
          step={0.002}
          value={cut}
          style={{ ["--fill" as string]: `${cut * 100}%` }}
          onChange={(e) => set({ cut: +e.target.value })}
          onDoubleClick={() => set({ cut: 1 })}
          aria-valuetext={cutOn ? `Cut at ${Math.round(cut * top)} m` : "No cut"}
          title="Slice the model at a height (double-click to clear)"
        />
        <output htmlFor="cut" className={"value" + (cutOn ? "" : " off")}>
          {cutOn ? `${Math.round(cut * top)} m` : "Off"}
        </output>
      </div>
    </div>
  );
}

/** The pinned building, top left of the drawing. Esc or the close button lets go. */
export function PinCard({ buildings }: { buildings: BuildingInfo[] }) {
  const pinned = useStore((s) => s.pinned);
  const mode = useStore((s) => s.mode);
  const set = useStore((s) => s.set);
  const [shown, setShown] = useState<number | null>(pinned);
  useEffect(() => {
    if (pinned != null) setShown(pinned);
  }, [pinned]);
  const on = pinned != null && mode === "model";
  if (shown == null) return null;
  const b = buildings[shown];
  return (
    <div className={"pin-card" + (on ? " on" : "")} role="region" aria-label="Pinned building" aria-hidden={!on} onTransitionEnd={() => !on && setShown(null)}>
      <div className="pin-head">
        <div>
          <p className="kicker">Pinned building</p>
          <h2>{buildingTitle(b, shown)}</h2>
        </div>
        <button type="button" className="close small" onClick={() => set({ pinned: null })} aria-label="Unpin (Esc)" title="Unpin (Esc)" tabIndex={on ? 0 : -1}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M5 5l10 10M15 5 5 15" />
          </svg>
        </button>
      </div>
      <dl>
        {buildingRows(b).map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd className={v === "not recorded" ? "nd" : undefined}>{v}</dd>
          </div>
        ))}
      </dl>
      {b?.source && <p className="src">{b.source}</p>}
    </div>
  );
}

/** The model's layer tags in the drawing, placed each frame by ModelScene. */
export function ModelLabels({ info }: { info: ModelInfo }) {
  const e = useStore((s) => (s.explode > 0.85 ? 2 : s.explode > 0.3 ? 1 : 0));
  const visible = useStore((s) => s.modelVisible);
  const camera = useStore((s) => s.camera);
  const shown = useStore((s) => s.mode === "model" && s.modelIn > 0.9);
  const tags = (camera === "iso" || camera === "section") && shown;
  return (
    <div className="labels" aria-hidden="true">
      {info.layers.map((l, i) => (
        <div key={l.id} id={`mtag-${i}`} className="anchor">
          <div className={"tag fade" + (tags && visible[i] !== false && e >= 1 ? " on" : "")}>
            <span className="tag-n">{n2(i)}</span>
            <span className="tag-name">{l.label}</span>
            {l.count > 1 && <span className="tag-share">{fmt(l.count)}</span>}
          </div>
        </div>
      ))}
    </div>
  );
}
