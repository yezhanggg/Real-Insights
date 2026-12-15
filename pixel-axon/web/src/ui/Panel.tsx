import type { ReactElement, ReactNode } from "react";
import type { Data, Site } from "../data";
import type { BuildingStats } from "../model/colors";
import type { ModelInfo } from "../model/info";
import { useTweened } from "../motion";
import { startPlay } from "../scene/Scene";
import { layerName, layerShare } from "../scene/Stack";
import { type CameraPreset, type ColorMode, LAYER_KEYS, type Shape, type SourceKey, useStore } from "../state";
import { ModelDisplay, ModelLayers } from "./ModelPanel";
import { Seg } from "./Seg";

// The controls column: place, explode, layers (with the two class maps), display. Few words.

const VIEW_ICON: Record<CameraPreset, ReactElement> = {
  iso: <path d="M10 2.5 16.5 6.25v7.5L10 17.5l-6.5-3.75v-7.5L10 2.5Zm-6.5 3.75L10 10l6.5-3.75M10 10v7.5" />,
  oblique: <path d="M3.5 8.5h9v9h-9v-9Zm0 0 4-5h9l-4 5m4-5v9l-4 5" />,
  plan: <path d="M3.5 3.5h13v13h-13v-13ZM3.5 10h13M10 3.5v13" />,
  section: <path d="M2 16.5h16M4 16.5V10h3.5v6.5M9.5 16.5V5H13v11.5M15 16.5v-4h2.5v4" />,
};
const VIEWS: [CameraPreset, string, string][] = [
  ["iso", "Iso", "Isometric, from the north-east"],
  ["oblique", "Oblique", "Plan oblique: true plan, heights drawn straight up"],
  ["plan", "Plan", "Plan, from straight above"],
  ["section", "Section", "Section, looking south"],
];

function chip(data: Data, i: number): string {
  if (i === 0) return "linear-gradient(135deg,#6f7a5a,#a69c86 55%,#5c6f86)";
  if (i === 6) return data.meta.disagree.core;
  return data.meta.layers[i - 1].palette[2];
}

function LayerRow({ data, i, max }: { data: Data; i: number; max: number }) {
  const on = useStore((s) => s.visible[i]);
  const source = useStore((s) => s.source);
  const toggle = useStore((s) => s.toggleLayer);
  const solo = useStore((s) => s.soloLayer);
  const share = layerShare(data, i, source);
  const shown = useTweened(share ?? 0);
  const colour = chip(data, i);
  return (
    <li>
      <button
        type="button"
        className="layer"
        id={`layer-${LAYER_KEYS[i]}`}
        aria-pressed={on}
        title="Click to hide or show. Double-click (or Alt-click) to show only this layer."
        onClick={(e) => (e.altKey ? solo(i) : toggle(i))}
        onDoubleClick={() => solo(i)}
        style={{ ["--c" as string]: colour }}
      >
        <span className="chip" />
        <span className="n">{String(i).padStart(2, "0")}</span>
        <span className="name">{layerName(data, i)}</span>
        <span className={share == null ? undefined : "meter"} aria-hidden="true">
          {share != null && <span style={{ width: `${((share / max) * 100).toFixed(2)}%` }} />}
        </span>
        <span className="share">{share == null ? "photo" : `${(shown * 100).toFixed(1)}%`}</span>
      </button>
    </li>
  );
}

function Explode() {
  const explode = useStore((s) => s.explode);
  const playing = useStore((s) => s.playing);
  const set = useStore((s) => s.set);
  const pct = Math.round(explode * 100);
  return (
    <section className="card" aria-labelledby="h-explode">
      <div className="card-head">
        <h2 id="h-explode">Explode</h2>
        <output htmlFor="explode" className="value">
          {pct}%
        </output>
      </div>
      <div className="explode">
        <button
          type="button"
          className={"play" + (playing ? " on" : "")}
          aria-label={playing ? "Pause" : "Play the explode"}
          title={playing ? "Pause (Space)" : "Play (Space)"}
          onClick={() => (playing ? set({ playing: false }) : startPlay())}
        >
          {playing ? (
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <rect x="5" y="4" width="3.5" height="12" rx="1" />
              <rect x="11.5" y="4" width="3.5" height="12" rx="1" />
            </svg>
          ) : (
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M6.5 4.2v11.6a.8.8 0 0 0 1.2.7l9.3-5.8a.8.8 0 0 0 0-1.4L7.7 3.5a.8.8 0 0 0-1.2.7Z" />
            </svg>
          )}
        </button>
        <input
          id="explode"
          type="range"
          min={0}
          max={1}
          step={0.001}
          value={explode}
          style={{ ["--fill" as string]: `${explode * 100}%` }}
          onChange={(e) => set({ explode: +e.target.value, playing: false })}
          aria-label="Explode"
          aria-valuetext={`${pct}%`}
        />
      </div>
    </section>
  );
}

function Layers({ data }: { data: Data }) {
  const source = useStore((s) => s.source);
  const allOn = useStore((s) => s.visible.every(Boolean));
  const set = useStore((s) => s.set);
  const showAll = useStore((s) => s.showAll);
  const { model, city } = data.meta.sources;
  const max = Math.max(...LAYER_KEYS.map((_, i) => layerShare(data, i, "model") ?? 0), ...LAYER_KEYS.map((_, i) => layerShare(data, i, "city") ?? 0));
  return (
    <section className="card" aria-labelledby="h-layers">
      <div className="card-head">
        <div className="head-l">
          <h2 id="h-layers">Layers</h2>
          <button type="button" className={"reset" + (allOn ? " hidden" : "")} onClick={showAll} tabIndex={allOn ? -1 : 0} aria-hidden={allOn} title="Show all layers" aria-label="Show all layers">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M4.5 10a5.5 5.5 0 1 0 1.7-4M4.5 3.5V6.6h3.1" />
            </svg>
          </button>
        </div>
        {model && city && (
          <Seg<SourceKey>
            id="source"
            className="classes"
            label="Classes from"
            value={source}
            options={[
              { value: "model", label: model.label, title: `Classes: ${model.what}` },
              { value: "city", label: city.label, title: `Classes: ${city.what}` },
            ]}
            onChange={(v) => set({ source: v })}
          />
        )}
      </div>
      <ul className="layers">
        {LAYER_KEYS.map((key, i) => (
          <LayerRow key={key} data={data} i={i} max={max} />
        ))}
      </ul>
    </section>
  );
}

function Views() {
  const camera = useStore((s) => s.camera);
  const setCamera = useStore((s) => s.setCamera);
  return (
    <Seg<CameraPreset>
      id="camera"
      className="views"
      label="View"
      value={camera}
      options={VIEWS.map(([v, text, title]) => ({
        value: v,
        title,
        label: (
          <>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              {VIEW_ICON[v]}
            </svg>
            <span>{text}</span>
          </>
        ),
      }))}
      onChange={(v) => setCamera(v)}
    />
  );
}

function Display({ model }: { model?: { info: ModelInfo; stats: BuildingStats | null } | null }) {
  const color = useStore((s) => s.color);
  const shape = useStore((s) => s.shape);
  const set = useStore((s) => s.set);
  return (
    <section className={"card" + (model ? " enter" : "")} aria-labelledby="h-display">
      <div className="card-head">
        <h2 id="h-display">Display</h2>
      </div>
      <Views />
      {model ? (
        <ModelDisplay info={model.info} stats={model.stats} />
      ) : (
        <div className="pair">
          <Seg<ColorMode>
            id="colour"
            label="Colour"
            value={color === "false" ? "true" : color}
            options={[
              { value: "palette", label: "Classes", title: "Class colours, shaded by the photo" },
              { value: "true", label: "Photo", title: "The photo's own colours" },
            ]}
            onChange={(v) => set({ color: v })}
          />
          <Seg<Shape>
            id="shape"
            label="Pixels as"
            value={shape}
            options={[
              { value: "dots", label: "Dots", title: "A dot at the top of each pixel, like a lidar point cloud" },
              { value: "cubes", label: "Cubes", title: "Full-height columns" },
            ]}
            onChange={(v) => set({ shape: v })}
          />
        </div>
      )}
    </section>
  );
}

export function SiteSwitch({ sites, value, busy, onChange, onPeek }: { sites: Site[]; value: string; busy: boolean; onChange: (id: string) => void; onPeek: (id: string) => void }) {
  if (sites.length < 2) return null;
  return (
    <Seg<string>
      id="site"
      className={"sites" + (busy ? " busy" : "")}
      label="Place"
      value={value}
      options={sites.map((s) => ({
        value: s.id,
        label: (
          <>
            <span className="site-name">{s.name}</span>
            {s.city && <span className="site-city">{s.city}</span>}
          </>
        ),
      }))}
      onChange={onChange}
      onPeek={onPeek}
    />
  );
}

/** The controls under the place switch. With a model open, its layers and Display tools take the voxels' place.
 *  tools: more cards (the model's Tools card), placed after Display and before the About link. */
export function Panel({
  data,
  model,
  onAbout,
  tools,
}: {
  data: Data;
  model: { info: ModelInfo; stats: BuildingStats | null } | null;
  onAbout: () => void;
  tools?: ReactNode;
}) {
  return (
    <>
      <Explode />
      {model ? <ModelLayers key="layers-m" info={model.info} /> : <Layers key="layers-v" data={data} />}
      <Display key={model ? "display-m" : "display-v"} model={model} />
      {tools}
      <button type="button" className="about-link" onClick={onAbout}>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="10" cy="10" r="7.25" />
          <path d="M10 9v4.5M10 6.4v.1" />
        </svg>
        {model ? "How the model was made" : "How the pixels were made"}
      </button>
    </>
  );
}

/** Place, size, north and scale: the drawing's title block, at the foot of the column. */
export function TitleCard({ data, count }: { data: Data; count: string }) {
  const { meta, site } = data;
  const side = meta.grid.cols * meta.grid.voxel_m;
  return (
    <section className="card titlecard" aria-label="Title block">
      <div className="tc-text">
        <div className="tb-title" key={site.id}>
          {site.name}
          {site.city && <span>, {site.city}</span>}
        </div>
        <div className="tb-sub">
          {side >= 998 && side <= 1002 ? "1 km" : `${Math.round(side)} m`} square · {count}
        </div>
      </div>
      <div className="tc-north" title="North">
        <svg id="north-needle" viewBox="-12 -12 24 24" aria-hidden="true">
          <path d="M0 -10 L5 6 L0 3 L-5 6 Z" />
        </svg>
        <span>N</span>
      </div>
      <div className="tc-scale" title="Scale at the centre of the drawing">
        <div id="scale-bar" className="bar" />
        <span id="scale-label">100 m</span>
      </div>
    </section>
  );
}

export function useVoxelCount(data: Data): string {
  const n = useTweened(data.meta.count, 900);
  return `${Math.round(n).toLocaleString("en-US")} voxels of ${data.meta.grid.voxel_m.toFixed(1)} m`;
}
