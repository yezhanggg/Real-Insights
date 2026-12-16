import { useCallback, useEffect, useRef, useState } from "react";
import { type Data, loadData, loadMeta, loadSites, pickSite, shellData, shownSites, type Site } from "./data";
import type { LoadedModel } from "./model/load";
import { assetUrl, type ModelRef, probeModel } from "./model/info";
import { dissolveTo, frames, tweenTo } from "./motion";
import { openOnce, Scene } from "./scene/Scene";
import { Labels } from "./scene/Stack";
import { type Look, type Mode, prefersReducedMotion, useStore } from "./state";
import { RealStage } from "./ui/RealStage";
import { About } from "./ui/About";
import { ModelLabels } from "./ui/ModelPanel";
import { TitleCard, useVoxelCount } from "./ui/Panel";
import { Controls } from "./ui/shell/Controls";
import { Shell } from "./ui/shell/Shell";

function Tooltip() {
  const hover = useStore((s) => s.hover);
  const pad = useStore((s) => s.stagePad);
  if (!hover) return null;
  // keep it inside the open part of the drawing: flip to the pointer's left (or above it) near the right panel (or
  // the bottom sheet)
  const stage = document.querySelector(".stage");
  const flip = stage ? `${hover.x > stage.clientWidth - pad.right - 290 ? " flip-x" : ""}${hover.y > stage.clientHeight - pad.bottom - 170 ? " flip-y" : ""}` : "";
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

/** The product's mark: CLM, City Large Model, with a small stack of layers (the exploded axon it draws). */
function Wordmark() {
  return (
    <div className="brand" aria-hidden="true">
      <svg className="brand-glyph" viewBox="0 0 24 24">
        <path className="lid" d="M12 3.2 20 7.6 12 12 4 7.6Z" />
        <path d="M4 11.6 12 16l8-4.4M4 15.6 12 20l8-4.4" />
      </svg>
      <span className="brand-mark">CLM</span>
      <span className="brand-name">City Large Model</span>
    </div>
  );
}

const PRODUCT = "CLM";

/** Keep ?site=, ?mode= and ?look= in the address, so a link opens the same view. */
function setParam(key: string, value: string | null) {
  const url = new URL(location.href);
  if (value) url.searchParams.set(key, value);
  else url.searchParams.delete(key);
  history.replaceState(null, "", url);
}

/** A place with a 3D model opens in it, so ?mode= is only written for its voxels (old ?mode=model links still work). */
const modeParam = (mode: Mode, hasModel: boolean) => (mode === "voxels" && hasModel ? "voxels" : null);

/** The model's look: the real look wherever the model has its photo, unless the link asks for the drawing. */
function startLook(ref: ModelRef | null): Look {
  const photo = !!(ref?.info as { real?: { photo?: string } | null } | undefined)?.real?.photo;
  return photo && new URLSearchParams(location.search).get("look") !== "drawing" ? "real" : "drawing";
}

/** Resolves once the model's layers hang in the drawn scene (ModelScene has mounted: its lazy chunk wrapper holds the
 *  first render back a few hundred ms), so the rise starts when it can be seen. At most 1.5 s. */
function inScene(m: LoadedModel): Promise<void> {
  const t0 = performance.now();
  return new Promise((resolve) => {
    const tick = () => {
      let o = m.layers[0]?.group as { parent: unknown; isScene?: boolean } | undefined;
      while (o?.parent) o = o.parent as typeof o;
      if (!o || o.isScene || performance.now() - t0 > 1500) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

const fmt = (n: number) => n.toLocaleString("en-US");
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, prefersReducedMotion ? 0 : ms));

export function App() {
  const [sites, setSites] = useState<Site[]>([]);
  const [data, setData] = useState<Data | null>(null); // the place on screen: its voxels, or only its meta.json (a shell)
  const [progress, setProgress] = useState<[number, number]>([0, 1]);
  const [error, setError] = useState<string | null>(null);
  const [about, setAbout] = useState(false);
  const [pending, setPending] = useState<Site | null>(null); // the site being switched to
  const [switchProgress, setSwitchProgress] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [modelRef, setModelRef] = useState<ModelRef | null>(null); // the current site's model.json, if it has one
  const [model, setModel] = useState<LoadedModel | null>(null); // that model, once loaded
  const [modelLoad, setModelLoad] = useState<number | null>(null); // 0..1 while the model downloads
  const [voxLoad, setVoxLoad] = useState<number | null>(null); // 0..1 while the voxels download for a switch to them
  const [posterOn, setPosterOn] = useState(false); // the Blender render stands in until the model starts to rise
  const mode = useStore((s) => s.mode);
  const look = useStore((s) => s.look);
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
    setVoxLoad(null);
    const s = useStore.getState();
    s.set({ mode: "model", hover: null, playing: false });
    setParam("mode", null);
    let loaded = cur.current.model?.ref === ref ? cur.current.model : null;
    try {
      if (!loaded) {
        setModelLoad(0);
        setPosterOn(true);
        const chunk = import("./model");
        const load = chunk.then((m) => m.loadModel(ref, (f) => my === turn.current && setModelLoad(f)));
        [loaded] = await Promise.all([load, dissolveTo(1, 750)]); // no voxels on screen (a shell): no wait
      } else {
        dissolveTo(1, 750);
        await wait(380); // the model starts to rise while the last voxels drift away
      }
    } catch {
      if (my !== turn.current) return;
      setModelLoad(null);
      setPosterOn(false);
      setNotice("Couldn't load the 3D model. Try again in a moment.");
      if (cur.current.data?.shell) return; // no voxels to fall back on: the switch stays, to try again
      useStore.getState().set({ mode: "voxels" });
      setParam("mode", "voxels");
      await dissolveTo(0, 600);
      return;
    }
    if (my !== turn.current) return;
    adoptModel(ref, loaded);
    setModelLoad(null);
    await inScene(loaded);
    await frames(2); // let the layers upload before they rise
    if (my !== turn.current) return;
    setPosterOn(false); // the render fades as the model rises in its place
    await tweenTo("modelIn", 1, 2200);
  }, [adoptModel]);

  /** Model -> voxels: the buildings sink, then the voxels gather. A place opened in its model fetches its voxels first,
   *  with the model still on screen and the pill counting the download. */
  const exitModel = useCallback(async () => {
    const my = ++turn.current;
    setPosterOn(false);
    const shell = cur.current.data?.shell ? cur.current.data : null;
    if (shell) {
      setVoxLoad(0);
      let full: Data;
      try {
        full = await loadData(shell.site, (g, t) => my === turn.current && setVoxLoad(g / t));
      } catch {
        if (my !== turn.current) return;
        setVoxLoad(null);
        setNotice("Couldn't load the voxels. Try again in a moment.");
        return;
      }
      if (my !== turn.current) return;
      setData(full);
      cur.current = { ...cur.current, data: full };
      setVoxLoad(null);
      await frames(3); // let the voxels upload before they gather
      if (my !== turn.current) return;
    }
    useStore.getState().set({ mode: "voxels", pinned: null, hover: null, real: null, probe: null });
    setParam("mode", modeParam("voxels", !!cur.current.modelRef));
    setModelLoad(null);
    tweenTo("modelIn", 0, 900);
    await wait(450); // the voxels gather while the last buildings sink
    if (my !== turn.current) return;
    await dissolveTo(0, 1100);
  }, []);

  const switchMode = useCallback((m: Mode) => (m === "model" ? enterModel() : exitModel()), [enterModel, exitModel]);

  /** Hovering Voxels on a place opened in its model starts the voxels' download. */
  const peekMode = useCallback((m: Mode) => {
    const d = cur.current.data;
    if (m === "voxels" && d?.shell) loadData(d.site).catch(() => {});
  }, []);

  useEffect(() => {
    let live = true;
    const q = new URLSearchParams(location.search);
    if (q.get("mode") !== "voxels") import("./model").catch(() => {}); // most places open in the model: fetch its code now
    (async () => {
      const list = await loadSites();
      if (!live) return;
      setSites(list);
      const first = pickSite(list, q.get("site"));
      const [meta, ref] = await Promise.all([loadMeta(first), probeModel(first.id)]);
      if (!live) return;
      useStore.getState().set({ look: startLook(ref) });
      if (ref && q.get("mode") !== "voxels") {
        // straight into the 3D model, assembled: the voxels (8 MB) wait until they are asked for
        useStore.getState().set({ out: 1, explode: 0 });
        const d = shellData(first, meta);
        setData(d);
        adoptModel(ref, null);
        cur.current = { data: d, modelRef: ref, model: null };
        enterModel();
        return;
      }
      const d = await loadData(first, (g, t) => live && setProgress([g, t]));
      if (!live) return;
      setData(d);
      adoptModel(ref, null);
      cur.current = { data: d, modelRef: ref, model: null };
      if (!prefersReducedMotion) setTimeout(openOnce, 600);
    })().catch((e) => live && setError(String(e instanceof Error ? e.message : e)));
    return () => {
      live = false;
    };
  }, [adoptModel, enterModel]);

  // the layers seen only as the stack opens (land cover, parcels, transit) follow the first picture: once the real
  // look's photo is in (it is on screen; they are not), or at once in the drawing look, or when the stack opens
  useEffect(() => {
    if (!model || model.complete) return;
    let seen = false;
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      stop();
      clearTimeout(timer);
      model.rest().catch(() => {}); // a failed layer is fetched again the next time the stack opens
    };
    const check = (s: ReturnType<typeof useStore.getState>) => {
      if (s.lookBusy) seen = true;
      if (s.mode === "model" && (s.look !== "real" || (seen && !s.lookBusy) || s.explode > 0.01)) go();
    };
    const stop = useStore.subscribe(check);
    const timer = setTimeout(go, 5000);
    check(useStore.getState());
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [model]);
  // ...and again, if that failed, whenever the stack opens
  useEffect(() => {
    if (!model) return;
    return useStore.subscribe((s, p) => {
      if (!model.complete && s.explode > 0.01 && p.explode <= 0.01) model.rest().catch(() => {});
    });
  }, [model]);

  // a link to a building (?b=<id>, the details panel's Link) pins it once the model is in
  useEffect(() => {
    if (!model) return;
    const id = new URLSearchParams(location.search).get("b");
    if (!id) return;
    const i = model.buildings.findIndex((b) => b.id === id);
    if (i >= 0) useStore.getState().set({ pinned: i });
  }, [model]);

  // the tab title follows the place
  useEffect(() => {
    if (data) document.title = `${PRODUCT} · ${data.site.name}${data.site.city ? `, ${data.site.city}` : ""} · Vision REAL`;
  }, [data]);

  const switchSite = useCallback(
    async (id: string) => {
      const next = sites.find((s) => s.id === id);
      if (!next || !data) return;
      const my = ++turn.current;
      setVoxLoad(null);
      setPosterOn(false);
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
      useStore.getState().set({ hover: null, pinned: null, probe: null });
      const probe = probeModel(next.id);
      // in the 3D model, the next place opens in its model too (its voxels wait); otherwise in its voxels
      const load = probe.then(async (r) =>
        inModel && r ? shellData(next, await loadMeta(next)) : loadData(next, (g, t) => my === turn.current && setSwitchProgress(g / t)),
      );
      load.then(() => my === turn.current && setSwitchProgress(1), () => {}); // a cached place reports no bytes
      try {
        // the old place goes (voxels dissolve, or the model sinks) while the new one downloads
        const [d, ref] = await Promise.all([load, probe, inModel ? tweenTo("modelIn", 0, 800) : dissolveTo(1, 750)]);
        if (my !== turn.current) return;
        setParam("site", d.site.id);
        if (ref) useStore.getState().set({ look: startLook(ref) });
        let loaded: LoadedModel | null = null;
        if (inModel && ref) {
          // stay in Model mode: the next place's model, with the pill showing its download
          setSwitchProgress(0);
          const m = await import("./model");
          loaded = await m.loadModel(ref, (f) => my === turn.current && setSwitchProgress(f));
          if (my !== turn.current) return;
        } else if (inModel) {
          useStore.getState().set({ mode: "voxels" });
        }
        setParam("mode", modeParam(useStore.getState().mode, !!ref));
        setData(d);
        adoptModel(ref, loaded);
        const s = useStore.getState();
        s.setCamera(s.camera); // glide to the new place's fit
        if (loaded) await inScene(loaded);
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
      if (!s || s.id === data?.site.id) return;
      probeModel(s.id);
      if (useStore.getState().mode === "model") loadMeta(s).catch(() => {});
      else loadData(s).catch(() => {}); // start the download on hover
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
  const site = data?.site ?? pending ?? sites.find((s) => !s.hidden) ?? sites[0];
  const modelOn = mode === "model" && !!modelRef;
  const buildings = modelRef?.info.layers.find((l) => l.id === "buildings")?.count;
  const count = modelOn
    ? buildings
      ? `${fmt(buildings)} buildings in ${modelRef!.info.layers.length} layers`
      : `${modelRef!.info.layers.length} model layers`
    : voxelCount;
  // the stand-in while the model downloads: a Blender render in the look it will open in
  const renders = modelRef?.info.renders;
  const posterFile = modelRef ? ((look === "real" && renders?.drawing ? renders.assembled : undefined) ?? modelRef.info.poster ?? renders?.assembled) : undefined;
  const poster = modelRef && posterFile ? assetUrl(modelRef, posterFile) : null;
  const loadingModel = modelLoad != null && mode === "model";
  const place = site ? `${site.name}${site.city ? `, ${site.city}` : ""}` : "";
  return (
    <Shell
      heading={
        <h1 className="sr-only">
          {PRODUCT}, City Large Model{place ? `: ${place}` : ""}
        </h1>
      }
      brand={<Wordmark />}
      modelRef={modelOn ? modelRef : null}
      buildings={modelOn ? (model?.buildings ?? null) : null}
      stage={
        <>
          {data ? <Scene data={data} model={model} /> : null}
          {data && <Labels data={data} />}
          {model && <ModelLabels info={model.ref.info} />}
          {poster && mode === "model" && <Poster src={poster} on={posterOn} />}
          {modelOn && <RealStage model={modelRef!} buildings={model?.buildings ?? null} />}
          {!data && (
            <div className="loading" role="status">
              {error ? (
                <p>
                  Could not load {site?.name ?? "the city"}: {error}
                </p>
              ) : (
                <>
                  <div className="load-bar">
                    <div style={{ width: `${Math.min(100, (got / total) * 100)}%` }} />
                  </div>
                  <p>
                    Loading {site?.name ?? "the city"}
                    {total > 1 ? ` · ${(got / 1e6).toFixed(1)} of ${(total / 1e6).toFixed(1)} MB` : "…"}
                  </p>
                </>
              )}
            </div>
          )}
          <div className={"switching" + (pending || loadingModel || voxLoad != null ? " on" : "")} role="status" aria-live="polite">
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
            ) : voxLoad != null ? (
              <>
                <span className="ring" style={{ ["--p" as string]: `${Math.round(voxLoad * 100)}%` }} />
                Loading the voxels · {Math.round(voxLoad * 100)}%
              </>
            ) : null}
          </div>
          {notice && (
            <div className="notice" role="alert">
              {notice}
            </div>
          )}
          <Tooltip />
        </>
      }
      controls={
        data ? (
          <Controls
            data={data}
            sites={shownSites(sites, data.site.id)}
            siteValue={pending?.id ?? data.site.id}
            siteBusy={!!pending}
            onSite={switchSite}
            onPeekSite={peek}
            modelRef={modelRef}
            modelOn={modelOn}
            modelLoaded={!!model}
            stats={model?.stats ?? null}
            mode={voxLoad != null ? "voxels" : mode}
            modeBusy={loadingModel || voxLoad != null}
            onMode={switchMode}
            onPeekMode={peekMode}
            onAbout={() => setAbout(true)}
          />
        ) : (
          <div className="skel" role="status" aria-label="Loading the controls">
            <span />
            <span />
            <span />
          </div>
        )
      }
      foot={data && <TitleCard data={data} count={count} />}
    >
      {data && about && <About data={data} model={modelRef} initial={modelOn ? "model" : "pixels"} onClose={() => setAbout(false)} />}
    </Shell>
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
