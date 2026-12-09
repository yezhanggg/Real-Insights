import { useEffect, useState } from "react";
import { type Data, loadData } from "./data";
import { openOnce, Scene } from "./scene/Scene";
import { Labels } from "./scene/Stack";
import { prefersReducedMotion, useStore } from "./state";
import { About } from "./ui/About";
import { Panel } from "./ui/Panel";

function Tooltip() {
  const hover = useStore((s) => s.hover);
  if (!hover) return null;
  return (
    <div className="tip" style={{ left: hover.x, top: hover.y }}>
      {hover.text.map((t, i) => (
        <div key={i} className={i === 2 ? "tip-sub" : undefined}>
          {t}
        </div>
      ))}
    </div>
  );
}

function TitleBlock({ data }: { data: Data }) {
  const { meta } = data;
  return (
    <div className="titleblock" aria-label="Title block">
      <div className="tb-main">
        <div className="tb-title">Mount Washington, Pittsburgh</div>
        <div className="tb-sub">
          {meta.grid.cols * meta.grid.voxel_m >= 998 ? "1 km" : `${Math.round(meta.grid.cols * meta.grid.voxel_m)} m`} square ·{" "}
          {meta.count.toLocaleString("en-US")} voxels of {meta.grid.voxel_m.toFixed(1)} m
        </div>
      </div>
      <div className="tb-north" title="North">
        <svg id="north-needle" viewBox="-12 -12 24 24" aria-hidden="true">
          <path d="M0 -10 L5 6 L0 3 L-5 6 Z" />
        </svg>
        <span>N</span>
      </div>
      <div className="tb-scale">
        <div id="scale-bar" className="bar" />
        <span>100 m</span>
      </div>
    </div>
  );
}

export function App() {
  const [data, setData] = useState<Data | null>(null);
  const [progress, setProgress] = useState<[number, number]>([0, 1]);
  const [error, setError] = useState<string | null>(null);
  const [about, setAbout] = useState(false);

  useEffect(() => {
    loadData((g, t) => setProgress([g, t]))
      .then((d) => {
        setData(d);
        if (!prefersReducedMotion) setTimeout(openOnce, 600);
      })
      .catch((e) => setError(String(e)));
  }, []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type !== "range") return;
      if (e.code === "Space") {
        e.preventDefault();
        const s = useStore.getState();
        s.set({ playing: !s.playing });
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const [got, total] = progress;
  return (
    <div className="app">
      <header className="head">
        <a className="brand" href="/" aria-label="Vision REAL home">
          Vision <span>REAL</span>
        </a>
        <div className="head-text">
          <h1>Pixel Axon</h1>
          <p>One square kilometre of Pittsburgh, built from aerial-photo pixels lifted to their lidar height and pulled apart by land cover.</p>
        </div>
        <a className="back" href="/">
          ← Back to site
        </a>
      </header>
      <main className="stage">
        {data ? <Scene data={data} /> : null}
        {data && <Labels data={data} />}
        {!data && (
          <div className="loading" role="status">
            {error ? (
              <p>Could not load the voxels: {error}</p>
            ) : (
              <>
                <div className="load-bar">
                  <div style={{ width: `${Math.min(100, (got / total) * 100)}%` }} />
                </div>
                <p>
                  Loading voxels · {(got / 1e6).toFixed(1)} of {(total / 1e6).toFixed(1)} MB
                </p>
              </>
            )}
          </div>
        )}
        {data && <TitleBlock data={data} />}
        <Tooltip />
      </main>
      {data && <Panel data={data} onAbout={() => setAbout(true)} />}
      {data && about && <About data={data} onClose={() => setAbout(false)} />}
    </div>
  );
}
