// The frame loop: frames are drawn only when something changes or moves (plan A2 "Frame pacing"), at a steady rate.
//
// The Canvas runs with frameloop="never"; <FrameLoop> (mounted in Scene) drives R3F's advance() from its own
// requestAnimationFrame, which stops when nothing needs a frame. R3F's own invalidate (drei's controls, prop changes)
// is routed here, so their frames are not lost.
//
// API for everything that animates outside the viewer's store (one import, no React):
//
//   wake(frames = 2)         draw at least this many more frames (a texture arrived, a uniform changed)
//   keepAwake(id, on)        draw every frame while on (a running simulation, a tween); call again with false
//
// Also awake without asking: any change to the viewer's store (useStore) or the sun clock, input on the canvas, an
// open analysis tool (sun, snow, flood, traffic, edit: they animate on their own), the probe marker, the voxels
// (they shimmer), and anything Rig or ModelScene report as moving (camera flights, explode, colour fades, photo
// tiles streaming in). After the last need, two more frames settle shadows and quality.
//
// Pacing: on a fast screen (over 90 Hz) the loop holds the full rate only if it keeps up (95th percentile under one
// vsync, measured over the first 2 s of continuous drawing and kept for the session); otherwise it draws every second
// vsync, so motion is a steady 60 instead of a 60/120 flap. ?fps=full or ?fps=half forces either.
import { advance, useThree } from "@react-three/fiber";
import { useEffect } from "react";
import { useStore } from "../state";

const holds = new Set<string>();
const polls = new Set<() => boolean>();
let pending = 0;
let rafId = 0;
let running = false;

/** Draw at least `frames` more frames. */
export function wake(frames = 2) {
  pending = Math.max(pending, frames);
  start();
}

/** Draw every frame while `on` (id names the holder; call again with false to let go). */
export function keepAwake(id: string, on: boolean) {
  if (on) {
    holds.add(id);
    start();
  } else holds.delete(id);
}

/** A test run each frame: true keeps the loop drawing (Rig, ModelScene: "still moving?"). Returns the remover. */
export function pollAwake(fn: () => boolean): () => void {
  polls.add(fn);
  start();
  return () => void polls.delete(fn);
}

// ---- pacing
const SESSION_KEY = "clm-fps-tier";
const forced = typeof location !== "undefined" ? new URLSearchParams(location.search).get("fps") : null;
let half: boolean | null = forced === "half" ? true : forced === "full" ? false : readTier();
let vsyncMs = 1000 / 60;
const vs: number[] = []; // recent rAF intervals, for the screen's rate
let measure: number[] | null = null; // drawn-frame intervals while choosing the tier
let lastT = 0;
let parity = 0;

function readTier(): boolean | null {
  try {
    const v = sessionStorage.getItem(SESSION_KEY);
    return v === "half" ? true : v === "full" ? false : null;
  } catch {
    return null;
  }
}
function saveTier(h: boolean) {
  try {
    sessionStorage.setItem(SESSION_KEY, h ? "half" : "full");
  } catch {
    /* private mode */
  }
}

/** The screen's refresh interval (ms), as measured; 16.7 until known. */
export const vsyncInterval = () => vsyncMs;
/** Whether the loop draws every second vsync. */
export const halfRate = () => half === true && vsyncMs < 11;

let advanceRoot: ((t: number) => void) | null = null;

function start() {
  if (running || !advanceRoot) return;
  running = true;
  lastT = 0;
  rafId = requestAnimationFrame(tick);
}

function needed(): boolean {
  let busy = holds.size > 0;
  if (!busy) for (const p of polls) if (p()) { busy = true; break; }
  if (busy) pending = Math.max(pending, 2); // and two frames after it stops: shadows and quality settle
  return pending > 0;
}

function tick(t: number) {
  if (lastT) {
    const d = t - lastT;
    if (d > 4 && d < 40) {
      vs.push(d);
      if (vs.length > 30) vs.shift();
      const s = [...vs].sort((a, b) => a - b);
      vsyncMs = s[Math.floor(s.length * 0.25)]; // the screen's interval: a low quantile ignores missed frames
    }
  }
  lastT = t;
  if (!needed()) {
    running = false;
    measure = null;
    return;
  }
  rafId = requestAnimationFrame(tick);
  const fast = vsyncMs < 11;
  if (fast && half === true) {
    parity ^= 1;
    if (parity) return; // every second vsync
  }
  if (pending > 0) pending--;
  advanceRoot?.(t);
  // choose the tier: 2 s of continuous full-rate drawing on a fast screen
  if (fast && half === null) {
    measure ??= [];
    measure.push(t);
    if (measure.length > 1 && t - measure[0] > 2000) {
      const iv = measure.slice(1).map((x, i) => x - measure![i]);
      const s = iv.sort((a, b) => a - b);
      const p95 = s[Math.floor(s.length * 0.95)];
      half = p95 > vsyncMs * 1.25; // missed vsyncs: settle at half rate
      saveTier(half);
      measure = null;
    }
  }
}

/** Mounted once inside the Canvas (frameloop="never"). */
export function FrameLoop() {
  const store = useThree((s) => s.get);
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  // a new canvas size or pixel ratio needs a picture (R3F's own resize render does not run with frameloop="never")
  useEffect(() => wake(2), [size.width, size.height, dpr]);
  useEffect(() => {
    const state = store();
    // R3F's own invalidate (drei's controls, the reconciler) comes here
    state.set({ invalidate: (frames?: number) => wake(Math.max(2, frames ?? 1)) });
    advanceRoot = (t: number) => {
      const st = store();
      const sec = t / 1000;
      // after a pause, the first frame's dt is one vsync, not the time asleep
      if (sec - st.clock.elapsedTime > 0.1 || sec < st.clock.elapsedTime) st.clock.elapsedTime = sec - vsyncMs / 1000;
      advance(sec, true, st);
    };
    // a change to the store needs a picture, except the tooltip's (DOM) moving with the pointer
    const offStore = useStore.subscribe((s, p) => {
      if (s.hover !== p.hover) {
        for (const k in s) if (k !== "hover" && s[k as keyof typeof s] !== p[k as keyof typeof p]) return wake(2);
        return;
      }
      wake(2);
    });
    const el = gl.domElement;
    const input = () => wake(2);
    const opts = { passive: true } as const;
    // (not pointermove: a hover draws only when the highlighted building changes, ModelScene wakes it)
    for (const e of ["pointerdown", "pointerup", "wheel", "keydown"] as const) el.addEventListener(e, input, opts);
    addEventListener("keydown", input, opts);
    addEventListener("resize", input, opts);
    // always-on cases: an open tool, the probe marker, the voxels shimmering
    const offAlways = pollAwake(() => {
      const s = useStore.getState();
      return s.tool !== "none" || s.probe != null || s.playing || s.out < 0.999 || (s.modelIn > 0.001 && s.modelIn < 0.999) || s.lookBusy;
    });
    wake(4);
    return () => {
      offStore();
      offAlways();
      for (const e of ["pointerdown", "pointerup", "wheel", "keydown"] as const) el.removeEventListener(e, input);
      removeEventListener("keydown", input);
      removeEventListener("resize", input);
      cancelAnimationFrame(rafId);
      running = false;
      advanceRoot = null;
    };
  }, [store, gl]);
  return null;
}
