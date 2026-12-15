import { useCallback, useEffect, useRef, useState } from "react";
import { buildingRows, buildingTitle } from "../model/format";
import { type IdMap, idAt, loadIds, paintBuilding } from "../model/ids";
import { assetUrl, type BuildingInfo, type ModelRef } from "../model/info";
import { useStore } from "../state";
import { Seg } from "./Seg";

// The real look's Blender renders, large on the stage: tabs, scroll to zoom (towards the pointer), drag to pan,
// double-click to zoom in or back out, arrow keys to step through, Esc to go back to the live model.
// Buildings are live on the renders: each view has an ID pass (the building at each pixel, same camera), so hovering
// outlines a building and shows its tooltip, and a click pins it (the same pinned card as the live model).

const NAMES: Record<string, string> = {
  aerial: "Aerial",
  assembled: "Assembled",
  exploded: "Exploded",
  section: "Section",
  cityhall: "City Hall",
  drawing: "Drawing",
};
const MAX = 6;

export function realViews(model: ModelRef | null): [string, string][] {
  const r = model?.info.renders;
  if (!r?.drawing) return []; // only when the real renders are there (the manifest adds "drawing" with them)
  return Object.keys(r)
    .filter((k) => r[k])
    .map((k) => [k, NAMES[k] ?? k] as [string, string]);
}

type View = { s: number; x: number; y: number };
const HOME: View = { s: 1, x: 0, y: 0 };
const VIOLET: [number, number, number] = [124, 58, 237];

export function RealStage({ model, buildings }: { model: ModelRef; buildings: BuildingInfo[] | null }) {
  const real = useStore((s) => s.real);
  const pinned = useStore((s) => s.pinned);
  const set = useStore((s) => s.set);
  const views = realViews(model);
  const box = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; vx: number; vy: number; moved: boolean } | null>(null);
  const [view, setView] = useState<View>(HOME);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [ids, setIds] = useState<IdMap | null>(null);
  const [hover, setHover] = useState<number | null>(null);

  const key = real && views.some(([k]) => k === real) ? real : null;
  const file = key ? (model.info.renders_large?.[key] ?? model.info.renders?.[key]) : undefined;
  const src = file ? assetUrl(model, file) : null;
  const idFile = key ? model.info.renders_ids?.[key] : undefined;
  const idUrl = idFile ? assetUrl(model, idFile) : null;
  const live = !!(ids && buildings);

  useEffect(() => setView(HOME), [key]);

  // the view's ID pass: fetched once, kept; none for the drawing render
  useEffect(() => {
    setIds(null);
    setHover(null);
    if (!idUrl) return;
    let on = true;
    loadIds(idUrl).then(
      (m) => on && setIds(m),
      (e) => console.warn("ID pass", idUrl, e),
    );
    return () => {
      on = false;
    };
  }, [idUrl]);

  // the hovered and pinned buildings, painted at the ID pass's resolution on a canvas laid over the render
  const painted = useRef<ImageData | null>(null);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !ids) return;
    if (c.width !== ids.w || c.height !== ids.h) {
      c.width = ids.w;
      c.height = ids.h;
    }
    const ctx = c.getContext("2d");
    if (!ctx) return;
    if (!painted.current || painted.current.width !== ids.w || painted.current.height !== ids.h) painted.current = ctx.createImageData(ids.w, ids.h);
    const d = painted.current.data;
    d.fill(0);
    if (pinned != null) paintBuilding(ids, d, pinned, VIOLET, 0.3, 1);
    if (hover != null && hover !== pinned) paintBuilding(ids, d, hover, VIOLET, 0.16, 0.85);
    ctx.putImageData(painted.current, 0, 0);
  }, [ids, hover, pinned]);

  /** Client coordinates -> the building under them, through the zoom and pan and the image's fit in its box. */
  const pickAt = useCallback(
    (cx: number, cy: number): number | null => {
      const el = box.current;
      const im = img.current;
      if (!el || !im || !ids) return null;
      const r = el.getBoundingClientRect();
      const st = getComputedStyle(im);
      const pl = parseFloat(st.paddingLeft) || 0;
      const pr = parseFloat(st.paddingRight) || 0;
      const pt = parseFloat(st.paddingTop) || 0;
      const pb = parseFloat(st.paddingBottom) || 0;
      // undo translate(x, y) scale(s) about the box centre
      const qx = r.width / 2 + (cx - r.left - r.width / 2 - view.x) / view.s;
      const qy = r.height / 2 + (cy - r.top - r.height / 2 - view.y) / view.s;
      const cw = r.width - pl - pr;
      const ch = r.height - pt - pb;
      const ar = im.naturalWidth && im.naturalHeight ? im.naturalWidth / im.naturalHeight : ids.w / ids.h;
      const dw = Math.min(cw, ch * ar);
      const dh = dw / ar;
      const u = (qx - pl - (cw - dw) / 2) / dw;
      const v = (qy - pt - (ch - dh) / 2) / dh;
      if (u < 0 || v < 0 || u >= 1 || v >= 1) return null;
      return idAt(ids, u * ids.w, v * ids.h);
    },
    [ids, view],
  );

  const showHover = useCallback(
    (cx: number, cy: number, id: number | null) => {
      setHover(id);
      const stage = box.current?.closest(".stage");
      if (id == null || !buildings || !stage) {
        if (useStore.getState().hover) set({ hover: null });
        return;
      }
      const r = stage.getBoundingClientRect();
      const b = buildings[id];
      set({ hover: { x: cx - r.left, y: cy - r.top, text: [], head: buildingTitle(b, id), rows: buildingRows(b, id) } });
    },
    [buildings, set],
  );

  // leaving the render (another view, back to the live model) takes the tooltip with it
  useEffect(() => {
    if (!key) return;
    return () => {
      if (useStore.getState().hover) useStore.getState().set({ hover: null });
    };
  }, [key]);

  const step = useCallback(
    (d: number) => {
      const i = views.findIndex(([k]) => k === key);
      if (i < 0) return;
      set({ real: views[(i + d + views.length) % views.length][0] });
    },
    [views, key, set],
  );

  useEffect(() => {
    if (!key) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input, textarea, select")) return;
      if (e.key === "Escape") {
        if (document.querySelector(".sheet-wrap")) return;
        e.stopImmediatePropagation(); // one step at a time: unpin, then leave the render
        if (useStore.getState().pinned != null) set({ pinned: null });
        else set({ real: null });
      }
      else if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
      else if (e.key === "0") setView(HOME);
    };
    addEventListener("keydown", onKey, true);
    return () => removeEventListener("keydown", onKey, true);
  }, [key, step, set]);

  // zoom about a point (client coordinates), keeping that point fixed on screen
  const zoomAt = useCallback((cx: number, cy: number, f: number) => {
    const el = box.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const px = cx - r.left - r.width / 2;
    const py = cy - r.top - r.height / 2;
    setView((v) => {
      const s = Math.min(MAX, Math.max(1, v.s * f));
      if (s === 1) return HOME;
      const k = s / v.s;
      return clamp({ s, x: px - (px - v.x) * k, y: py - (py - v.y) * k }, r.width, r.height);
    });
  }, []);

  useEffect(() => {
    const el = box.current;
    if (!el || !key) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022)));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [key, zoomAt]);

  if (!key || !src) return null;
  const current = views.find(([k]) => k === key)!;
  return (
    <div className="real-stage" role="region" aria-label={`Real look render: ${current[1]}`}>
      <div
        ref={box}
        className={"real-view" + (view.s > 1 ? " zoomed" : "") + (hover != null ? " on-building" : "")}
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
          drag.current = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d) {
            const dx = e.clientX - d.x;
            const dy = e.clientY - d.y;
            if (Math.abs(dx) + Math.abs(dy) > 3) d.moved = true;
            if (d.moved && hover != null) showHover(e.clientX, e.clientY, null);
            if (view.s === 1) return;
            const r = box.current!.getBoundingClientRect();
            setView((v) => clamp({ s: v.s, x: d.vx + dx, y: d.vy + dy }, r.width, r.height));
            return;
          }
          if (e.pointerType === "touch" || !live) return; // touch: tap to pin, no hover
          const id = pickAt(e.clientX, e.clientY);
          if (id !== hover || id != null) showHover(e.clientX, e.clientY, id);
        }}
        onPointerLeave={() => showHover(0, 0, null)}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (!d || d.moved || !live) return;
          const id = pickAt(e.clientX, e.clientY); // a click (not a drag): pin the building, or let go on open ground
          set({ pinned: id });
        }}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={(e) => (view.s > 1 ? setView(HOME) : zoomAt(e.clientX, e.clientY, 2.5))}
      >
        <img
          ref={img}
          key={src}
          src={src}
          alt={`Blender render of the Center City model in the real look, ${current[1].toLowerCase()}`}
          draggable={false}
          onLoad={() => setLoaded(src)}
          className={loaded === src ? "on" : ""}
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}
        />
        <canvas
          ref={canvas}
          className={"real-ids" + (ids && loaded === src ? " on" : "")}
          aria-hidden="true"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}
        />
        {loaded !== src && (
          <div className="real-wait" role="status">
            <span className="ring spin" /> Loading the render
          </div>
        )}
      </div>
      <div className="real-bar">
        <Seg<string> label="Render" className="real-tabs" value={key} options={views.map(([k, l]) => ({ value: k, label: l }))} onChange={(v) => set({ real: v })} />
        <button type="button" className="real-close" onClick={() => set({ real: null })}>
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="m5.5 5.5 9 9m0-9-9 9" />
          </svg>
          Live 3D model
        </button>
      </div>
      <p className="real-note">
        {key === "drawing"
          ? "The drawing look: clay and violet linework."
          : "Rendered in Blender from the model's own files, with the City's 2025 aerial photo on roofs and ground. Facades are inferred from each building's use, age and height."}{" "}
        <span className="real-hint">{live ? "Click a building · " : ""}Scroll to zoom · drag to pan · double-click · ← → · Esc</span>
      </p>
      <div className="real-zoom" aria-hidden={view.s === 1}>
        {view.s > 1 && (
          <button type="button" onClick={() => setView(HOME)}>
            {view.s.toFixed(1)}× · Fit
          </button>
        )}
      </div>
    </div>
  );
}

function clamp(v: View, w: number, h: number): View {
  // keep the image covering the view: it may move at most half of its extra size each way
  const mx = (w * (v.s - 1)) / 2;
  const my = (h * (v.s - 1)) / 2;
  return { s: v.s, x: Math.max(-mx, Math.min(mx, v.x)), y: Math.max(-my, Math.min(my, v.y)) };
}

/** The side-column card that opens the stage viewer. hold: the live model is still downloading, so the thumbnail
 *  (a full render) waits instead of taking its bandwidth. */
export function RealCard({ model, hold = false }: { model: ModelRef; hold?: boolean }) {
  const real = useStore((s) => s.real);
  const set = useStore((s) => s.set);
  const views = realViews(model);
  if (!views.length) return null;
  const thumb = model.info.renders?.aerial ?? model.info.renders?.[views[0][0]];
  return (
    <section className="card real-card enter" aria-labelledby="h-real">
      <div className="card-head">
        <h2 id="h-real">Real look</h2>
        <span className="hint">Blender renders</span>
      </div>
      <button type="button" className={"real-open" + (real ? " on" : "")} onClick={() => set({ real: real ? null : views[0][0] })} aria-pressed={!!real}>
        {thumb && <img src={hold ? undefined : assetUrl(model, thumb)} alt="" />}
        <span>{real ? "Back to the live 3D model" : "View the city as a photograph"}</span>
      </button>
    </section>
  );
}
