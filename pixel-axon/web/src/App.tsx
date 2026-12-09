import { useCallback, useEffect, useRef, useState } from "react";
import { type Data, loadData, loadSites, type Site } from "./data";
import { dissolveTo, frames, useTweened } from "./motion";
import { openOnce, Scene } from "./scene/Scene";
import { Labels } from "./scene/Stack";
import { prefersReducedMotion, useStore } from "./state";
import { About } from "./ui/About";
import { Panel, SiteSwitch } from "./ui/Panel";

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
  const { meta, site } = data;
  const side = meta.grid.cols * meta.grid.voxel_m;
  const count = useTweened(meta.count, 900);
  return (
    <div className="titleblock" aria-label="Title block">
      <div className="tb-main">
        <div className="tb-title" key={site.id}>
          {site.name}
          {site.city && <span>, {site.city}</span>}
        </div>
        <div className="tb-sub">
          {side >= 998 && side <= 1002 ? "1 km" : `${Math.round(side)} m`} square · {Math.round(count).toLocaleString("en-US")} voxels of {meta.grid.voxel_m.toFixed(1)} m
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

function Wordmark() {
  return (
    <div className="wordmark" aria-hidden="true">
      Pixel <span>REAL</span>
    </div>
  );
}

const pickSite = (sites: Site[]) => {
  const want = new URLSearchParams(location.search).get("site");
  return sites.find((s) => s.id === want) ?? sites[0];
};

export function App() {
  const [sites, setSites] = useState<Site[]>([]);
  const [data, setData] = useState<Data | null>(null);
  const [progress, setProgress] = useState<[number, number]>([0, 1]);
  const [error, setError] = useState<string | null>(null);
  const [about, setAbout] = useState(false);
  const [pending, setPending] = useState<Site | null>(null); // the site being switched to
  const [switchProgress, setSwitchProgress] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const turn = useRef(0); // the latest switch wins

  useEffect(() => {
    let live = true;
    (async () => {
      const list = await loadSites();
      if (!live) return;
      setSites(list);
      const d = await loadData(pickSite(list), (g, t) => live && setProgress([g, t]));
      if (!live) return;
      setData(d);
      if (!prefersReducedMotion) setTimeout(openOnce, 600);
    })().catch((e) => live && setError(String(e instanceof Error ? e.message : e)));
    return () => {
      live = false;
    };
  }, []);

  // the tab title follows the place
  useEffect(() => {
    if (data) document.title = `Pixel REAL: ${data.site.name}${data.site.city ? `, ${data.site.city}` : ""} · Vision REAL`;
  }, [data]);

  const switchSite = useCallback(
    async (id: string) => {
      const next = sites.find((s) => s.id === id);
      if (!next || !data) return;
      const my = ++turn.current;
      if (next.id === data.site.id) {
        // back to the place on screen before the other one arrived: bring it straight back
        setPending(null);
        await dissolveTo(0, 700);
        return;
      }
      setPending(next);
      setNotice(null);
      setSwitchProgress(0);
      useStore.getState().set({ hover: null });
      const load = loadData(next, (g, t) => my === turn.current && setSwitchProgress(g / t));
      load.then(() => my === turn.current && setSwitchProgress(1), () => {}); // a cached place reports no bytes
      try {
        // dissolve the old place while the new one downloads
        const [d] = await Promise.all([load, dissolveTo(1, 750)]);
        if (my !== turn.current) return;
        const url = new URL(location.href);
        url.searchParams.set("site", d.site.id);
        history.replaceState(null, "", url);
        setData(d);
        const s = useStore.getState();
        s.setCamera(s.camera); // glide to the new place's fit
        await frames(3); // let its meshes build before they gather
        if (my !== turn.current) return;
        setPending(null);
        await dissolveTo(0, 1100);
      } catch {
        if (my !== turn.current) return;
        setPending(null);
        setNotice(`Couldn't load ${next.name}. Try again in a moment.`);
        await dissolveTo(0, 600);
      }
    },
    [sites, data],
  );

  const peek = useCallback(
    (id: string) => {
      const s = sites.find((x) => x.id === id);
      if (s && s.id !== data?.site.id) loadData(s).catch(() => {}); // start the download on hover
    },
    [sites, data],
  );

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 5000);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type !== "range") return;
      if (e.code === "Space" && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        const s = useStore.getState();
        s.set({ playing: !s.playing });
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const [got, total] = progress;
  const site = data?.site ?? pending ?? sites[0];
  return (
    <div className="app">
      <h1 className="sr-only">Pixel REAL{site ? `: ${site.name}${site.city ? `, ${site.city}` : ""}` : ""}</h1>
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
                  Loading {site?.name ?? "the voxels"} · {(got / 1e6).toFixed(1)} of {(total / 1e6).toFixed(1)} MB
                </p>
              </>
            )}
          </div>
        )}
        {data && <TitleBlock data={data} />}
        <div className={"switching" + (pending ? " on" : "")} role="status" aria-live="polite">
          {pending && (
            <>
              <span className="ring" style={{ ["--p" as string]: `${Math.round(switchProgress * 100)}%` }} />
              {switchProgress >= 1 ? pending.name : `Loading ${pending.name}`}
            </>
          )}
        </div>
        {notice && (
          <div className="notice" role="alert">
            {notice}
          </div>
        )}
        <Tooltip />
        <a className="back" href="/">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M12.5 4.5 7 10l5.5 5.5" />
          </svg>
          Back
        </a>
      </main>
      <aside className="side" aria-label="Controls">
        <Wordmark />
        {data && (
          <div className="controls">
            <SiteSwitch sites={sites} value={pending?.id ?? data.site.id} busy={!!pending} onChange={switchSite} onPeek={peek} />
            <Panel data={data} onAbout={() => setAbout(true)} />
          </div>
        )}
      </aside>
      {data && about && <About data={data} onClose={() => setAbout(false)} />}
    </div>
  );
}
