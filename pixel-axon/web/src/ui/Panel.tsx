import type { Data } from "../data";
import { type CameraPreset, type ColorMode, LAYER_KEYS, type Shape, useStore } from "../state";
import { startPlay } from "../scene/Scene";
import { layerName, layerShare } from "../scene/Stack";

function Seg<T extends string>({ id, label, value, options, onChange }: { id: string; label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <fieldset className="seg" id={id}>
      <legend>{label}</legend>
      <div className="seg-row">
        {options.map(([v, text]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
            {text}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function chip(data: Data, i: number): string {
  if (i === 0) return "linear-gradient(135deg,#6f7a5a,#a69c86 55%,#5c6f86)";
  if (i === 6) return data.meta.disagree.core;
  return data.meta.layers[i - 1].palette[2];
}

export function Panel({ data, onAbout }: { data: Data; onAbout: () => void }) {
  const s = useStore();
  const { meta } = data;
  const model = meta.sources.model;
  const city = meta.sources.city;
  const standin = [model, city].some((x) => x?.kind === "standin");
  const pct = Math.round(s.explode * 100);

  return (
    <aside className="panel">
      <section className="block">
        <div className="row-head">
          <h2>Explode</h2>
          <output htmlFor="explode">{pct}%</output>
        </div>
        <div className="explode">
          <button
            type="button"
            className="play"
            aria-label={s.playing ? "Pause" : "Play the explode"}
            onClick={() => (s.playing ? s.set({ playing: false }) : startPlay())}
          >
            {s.playing ? (
              <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4" y="3" width="4" height="14" /><rect x="12" y="3" width="4" height="14" /></svg>
            ) : (
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3l12 7-12 7z" /></svg>
            )}
          </button>
          <input
            id="explode"
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={s.explode}
            style={{ ["--fill" as string]: `${pct}%` }}
            onChange={(e) => s.set({ explode: +e.target.value, playing: false })}
            aria-label="Explode"
          />
        </div>
        <p className="hint">0: the assembled city on the hillside. 1: six floating slabs, like an architecture drawing.</p>
      </section>

      <section className="block">
        <h2>Layers</h2>
        <ul className="layers">
          {LAYER_KEYS.map((key, i) => {
            const share = layerShare(data, i, s.source);
            return (
              <li key={key}>
                <button type="button" className="layer" aria-pressed={s.visible[i]} onClick={() => s.toggleLayer(i)} id={`layer-${key}`}>
                  <span className="chip" style={{ background: chip(data, i) }} />
                  <span className="n">{String(i).padStart(2, "0")}</span>
                  <span className="name">{layerName(data, i)}</span>
                  <span className="share">{share == null ? "photo" : `${(share * 100).toFixed(1)}%`}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="hint">Share of pixels in the box. Disagreement: {(meta.stats.disagreement.core * 100).toFixed(1)}% core, {(meta.stats.disagreement.edge * 100).toFixed(1)}% on the 1-pixel edge band.</p>
      </section>

      <section className="block grid2">
        <Seg<"model" | "city">
          id="source"
          label="Classes from"
          value={s.source}
          options={[
            ["model", model?.label ?? "Model 2022"],
            ["city", city?.label ?? "City map 2019"],
          ]}
          onChange={(v) => s.set({ source: v })}
        />
        <Seg<ColorMode>
          id="colour"
          label="Colour"
          value={s.color}
          options={[
            ["palette", "Palette"],
            ["true", "True"],
            ["false", "False"],
          ]}
          onChange={(v) => s.set({ color: v })}
        />
        <Seg<Shape>
          id="shape"
          label="Pixels as"
          value={s.shape}
          options={[
            ["dots", "Dots"],
            ["cubes", "Cubes"],
          ]}
          onChange={(v) => s.set({ shape: v })}
        />
      </section>

      <section className="block">
        <Seg<CameraPreset>
          id="camera"
          label="View"
          value={s.camera}
          options={[
            ["iso", "Isometric"],
            ["oblique", "Plan oblique"],
            ["plan", "Plan"],
            ["section", "Section"],
          ]}
          onChange={(v) => s.setCamera(v)}
        />
      </section>

      <section className="block">
        <div className="row-head">
          <h2>Noise</h2>
          <output htmlFor="dissolve">{Math.round(s.dissolve)} m</output>
        </div>
        <label className="slider-label" htmlFor="dissolve">Dissolve on explode</label>
        <input
          id="dissolve"
          type="range"
          min={0}
          max={140}
          step={1}
          value={s.dissolve}
          style={{ ["--fill" as string]: `${(s.dissolve / 140) * 100}%` }}
          onChange={(e) => s.set({ dissolve: +e.target.value })}
        />
        <div className="checks">
          <label><input id="jitter" type="checkbox" checked={s.jitter} onChange={(e) => s.set({ jitter: e.target.checked })} /> Height jitter</label>
          <label><input id="crunch" type="checkbox" checked={s.crunch} onChange={(e) => s.set({ crunch: e.target.checked })} /> Screen dither</label>
        </div>
      </section>

      <section className="block note">
        {standin && (
          <p className="standin">
            <strong>Stand-in classes.</strong> Photo and heights are real. The classes come from a rule classifier ({model?.label} and {city?.label}), standing in for the U-Net and the UVM city map until those run.
          </p>
        )}
        <p>
          Three dates in one picture: NAIP {meta.stats.dates.naip}, lidar {meta.stats.dates.lidar}, classes {meta.stats.dates.model} and {meta.stats.dates.city}. Disagreement is not "where the model is wrong": some is real change, some is alignment, some is error.
        </p>
        <button type="button" className="linkish" onClick={onAbout}>How the pixels were made, and credits</button>
      </section>
    </aside>
  );
}
