import { useCallback, useEffect, useRef, useState } from "react";
import { type Data, loadData, loadSites, type Site } from "./data";
import type { LoadedModel } from "./model/load";
import { assetUrl, type ModelRef, probeModel } from "./model/info";
import { dissolveTo, frames, tweenTo } from "./motion";
import { openOnce, Scene } from "./scene/Scene";
import { Labels } from "./scene/Stack";
import { type Mode, prefersReducedMotion, useStore } from "./state";
import { RealCard, RealStage } from "./ui/RealStage";
import { About } from "./ui/About";
import { ModeSwitch, ModelLabels, PinCard } from "./ui/ModelPanel";
import { Panel, SiteSwitch, TitleCard, useVoxelCount } from "./ui/Panel";

function Tooltip() {
  const hover = useStore((s) => s.hover);
  if (!hover) return null;
  // keep it inside the drawing: flip to the pointer's left (or above it) near the right (or bottom) edge
  const stage = document.querySelector(".stage");
  const flip = stage ? `${hover.x > stage.clientWidth - 290 ? " flip-x" : ""}${hover.y > stage.clientHeight - 170 ? " flip-y" : ""}` : "";
  if (hover.head)
    return (
      <div className={"tip tip-b" + flip} style={{ left: hover.x, top: hover.y }}>
        <div className="tip-head">{hover.head}</div>
        <dl>
          {hover.rows?.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd className={v === "not recorded" ? "nd" : undefined}>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    );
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

/** Keep ?site= and ?mode= in the address, so a link opens the same drawing. */
function setParam(key: string, value: string | null) {
  const url = new URL(location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  history.replaceState(null, "", url);
}

const fmt = (n: number) => n.toLocaleString("en-US");
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, prefersReducedMotion ? 0 : ms));

export function App() {
  const [sites, setSites] = useState<Site[]>([]);
  const [data, setData] = useState<Data | null>(null);
  const [progress, setProgress] = useState<[number, number]>([0, 1]);
  const [error, setError] = useState<string | null>(null);
  const [about, setAbout] = useState(false);
  const [pending, setPending] = useState<Site | null>(null); // the site being switched to
  const [switchProgress, setSwitchProgress] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [modelRef, setModelRef] = useState<ModelRef | null>(null); // the current site's model.json, if it has one
  const [model, setModel] = useState<LoadedModel | null>(null); // that model, once loaded
  const [modelLoad, setModelLoad] = useState<number | null>(null); // 0..1 while the model downloads
  const mode = useStore((s) => s.mode);
  const turn = useRef(0); // the latest switch (of place or of mode) wins
  const cur = useRef({ data, modelRef, model }); // for callbacks that outlive a render
  cur.current = { data, modelRef, model };

  const adoptModel = useCallback((ref: ModelRef | null, loaded: LoadedModel | null) => {
    setModelRef(ref);
    setModel(loaded);
    const n = ref?.info.layers.length ?? 0;
    const s = useStore.getState();
    if (s.modelVisible.length !== n) s.set({ modelVisible: Array.from({ length: n }, () => true) });
  }, []);

  /** Voxels -> model: the voxels dissolve while the model downloads (its Blender render stands in), then it rises. */
  const enterModel = useCallback(async () => {
    const ref = cur.current.modelRef;
    if (!ref || !cur.current.data) return;
    const my = ++turn.current;
    const s = useStore.getState();
    s.set({ mode: "model", hover: null, playing: false });
    setParam("mode", "model");
    let loaded = cur.current.model?.ref === ref ? cur.current.model : null;
    try {
      if (!loaded) {
        setModelLoad(0);
        const chunk = import("./model");
        const load = chunk.then((m) => m.loadModel(ref, (f) => my === turn.current && setModelLoad(f)));
        [loaded] = await Promise.all([load, dissolveTo(1, 750)]);
      } else {
        dissolveTo(1, 750);
        await wait(380); // the model starts to rise while the last voxels drift away
      }
    } catch {
      if (my !== turn.current) return;
      setModelLoad(null);
      setNotice("Couldn't load the 3D model. Try again in a moment.");
      useStore.getState().set({ mode: "voxels" });
      setParam("mode", null);
      await dissolveTo(0, 600);
      return;
    }
    if (my !== turn.current) return;
    adoptModel(ref, loaded);
    setModelLoad(null);
    await frames(3); // let the layers upload before they rise
    if (my !== turn.current) return;
    await tweenTo("modelIn", 1, 2200);
  }, [adoptModel]);

  /** Model -> voxels: the buildings sink, then the voxels gather. */
  const exitModel = useCallback(async () => {
    const my = ++turn.current;
    useStore.getState().set({ mode: "voxels", pinned: null, hover: null, real: null });
    setParam("mode", null);
    setModelLoad(null);
    tweenTo("modelIn", 0, 900);
    await wait(450); // the voxels gather while the last buildings sink
    if (my !== turn.current) return;
    await dissolveTo(0, 1100);
  }, []);

  const switchMode = useCallback((m: Mode) => (m === "model" ? enterModel() : exitModel()), [enterModel, exitModel]);

  useEffect(() => {
    let live = true;
    (async () => {
      const list = await loadSites();
      if (!live) return;
      setSites(list);
      const first = pickSite(list);
      const [d, ref] = await Promise.all([loadData(first, (g, t) => live && setProgress([g, t])), probeModel(first.id)]);
      if (!live) return;
      setData(d);
      adoptModel(ref, null);
      cur.current = { data: d, modelRef: ref, model: null };
      if (ref && new URLSearchParams(location.search).get("mode") === "model") {
        useStore.getState().set({ out: 1, explode: 1 });
        enterModel();
      } else if (!prefersReducedMotion) setTimeout(openOnce, 600);
    })().catch((e) => live && setError(String(e instanceof Error ? e.message : e)));
    return () => {
      live = false;
    };
  }, [adoptModel, enterModel]);

  // the tab title follows the place
  useEffect(() => {
    if (data) document.title = `Pixel REAL: ${data.site.name}${data.site.city ? `, ${data.site.city}` : ""} · Vision REAL`;
  }, [data]);

  const switchSite = useCallback(
    async (id: string) => {
      const next = sites.find((s) => s.id === id);
      if (!next || !data) return;
      const my = ++turn.current;
      const inModel = useStore.getState().mode === "model";
      if (next.id === data.site.id) {
        // back to the place on screen before the other one arrived: bring it straight back
        setPending(null);
        if (inModel && cur.current.model) await tweenTo("modelIn", 1, 900);
        else await dissolveTo(0, 700);
        return;
      }
      setPending(next);
      setNotice(null);
      setSwitchProgress(0);
      useStore.getState().set({ hover: null, pinned: null });
      const load = loadData(next, (g, t) => my === turn.current && setSwitchProgress(g / t));
      load.then(() => my === turn.current && setSwitchProgress(1), () => {}); // a cached place reports no bytes
      try {
        // the old place goes (voxels dissolve, or the model sinks) while the new one downloads
        const [d, ref] = await Promise.all([load, probeModel(next.id), inModel ? tweenTo("modelIn", 0, 800) : dissolveTo(1, 750)]);
        if (my !== turn.current) return;
        setParam("site", d.site.id);
        let loaded: LoadedModel | null = null;
        if (inModel && ref) {
          // stay in Model mode: the next place's model, with the pill showing its download
          setSwitchProgress(0);
          const m = await import("./model");
          loaded = await m.loadModel(ref, (f) => my === turn.current && setSwitchProgress(f));
          if (my !== turn.current) return;
        } else if (inModel) {
          useStore.getState().set({ mode: "voxels" });
          setParam("mode", null);
        }
        setData(d);
        adoptModel(ref, loaded);
        const s = useStore.getState();
        s.setCamera(s.camera); // glide to the new place's fit
        await frames(3); // let its meshes build before they gather
        if (my !== turn.current) return;
        setPending(null);
        if (loaded) await tweenTo("modelIn", 1, 2000);
        else await dissolveTo(0, 1100);
      } catch {
        if (my !== turn.current) return;
        setPending(null);
        setNotice(`Couldn't load ${next.name}. Try again in a moment.`);
        if (inModel && cur.current.model) await tweenTo("modelIn", 1, 600);
        else await dissolveTo(0, 600);
      }
    },
    [sites, data, adoptModel],
  );

  const peek = useCallback(
    (id: string) => {
      const s = sites.find((x) => x.id === id);
      if (s && s.id !== data?.site.id) {
        loadData(s).catch(() => {}); // start the download on hover
        probeModel(s.id);
      }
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
      if (e.key === "Escape" && !document.querySelector(".sheet-wrap")) {
        const s = useStore.getState();
        if (s.pinned != null) s.set({ pinned: null });
        return;
      }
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

  const voxelCount = useVoxelCount(data ?? PLACEHOLDER);
  const [got, total] = progress;
  const site = data?.site ?? pending ?? sites[0];
  const modelOn = mode === "model" && !!modelRef;
  const buildings = modelRef?.info.layers.find((l) => l.id === "buildings")?.count;
  const count = modelOn
    ? buildings
      ? `${fmt(buildings)} buildings in ${modelRef!.info.layers.length} layers`
      : `${modelRef!.info.layers.length} model layers`
    : voxelCount;
  const posterFile = modelRef ? (modelRef.info.poster ?? modelRef.info.renders?.assembled) : undefined;
  const poster = modelRef && posterFile ? assetUrl(modelRef, posterFile) : null;
  const loadingModel = modelLoad != null && mode === "model";
  return (
    <div className="app">
      <h1 className="sr-only">Pixel REAL{site ? `: ${site.name}${site.city ? `, ${site.city}` : ""}` : ""}</h1>
      <main className="stage">
        {data ? <Scene data={data} model={model} /> : null}
        {data && <Labels data={data} />}
        {model && <ModelLabels info={model.ref.info} />}
        {poster && mode === "model" && <Poster src={poster} on={loadingModel} />}
        {modelOn && <RealStage model={modelRef!} buildings={model?.buildings ?? null} />}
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
        <div className={"switching" + (pending || loadingModel ? " on" : "")} role="status" aria-live="polite">
          {pending ? (
            <>
              <span className="ring" style={{ ["--p" as string]: `${Math.round(switchProgress * 100)}%` }} />
              {switchProgress >= 1 ? pending.name : `Loading ${pending.name}`}
            </>
          ) : loadingModel ? (
            <>
              <span className="ring" style={{ ["--p" as string]: `${Math.round(modelLoad! * 100)}%` }} />
              Loading the 3D model · {Math.round(modelLoad! * 100)}%
            </>
          ) : null}
        </div>
        {notice && (
          <div className="notice" role="alert">
            {notice}
          </div>
        )}
        <Tooltip />
        {model && <PinCard buildings={model.buildings} />}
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
            {modelRef && <ModeSwitch value={mode} busy={loadingModel} onChange={switchMode} />}
            {modelOn && <RealCard model={modelRef!} />}
            <Panel data={data} model={modelOn ? { info: modelRef!.info, stats: model?.stats ?? null } : null} onAbout={() => setAbout(true)} />
          </div>
        )}
        {data && <TitleCard data={data} count={count} />}
      </aside>
      {data && about && <About data={data} model={modelRef} initial={modelOn ? "model" : "pixels"} onClose={() => setAbout(false)} />}
    </div>
  );
}

/** The model's Blender render, shown while its files download. */
function Poster({ src, on }: { src: string; on: boolean }) {
  const [ok, setOk] = useState(true);
  if (!ok) return null;
  return <img className={"poster" + (on ? " on" : "")} src={src} alt="" aria-hidden="true" onError={() => setOk(false)} />;
}

// useVoxelCount needs a Data before the first one arrives
const PLACEHOLDER = { meta: { count: 0, grid: { voxel_m: 1.8 } } } as unknown as Data;
