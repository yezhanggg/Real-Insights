// Small motion helpers: one easing, a store tween for the site dissolve, and numbers that glide; and spring variants
// (critically damped, dt-based: the same feel at 60 and 120 Hz, and a new goal mid-way keeps the speed it has).
// Everything jumps straight to its end with prefers-reduced-motion. Panel motion belongs on transform and opacity only.
import { useEffect, useRef, useState } from "react";
import { springStep } from "./scene/camera";
import { prefersReducedMotion, useStore } from "./state";

export { springStep };

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOut = (t: number) => 1 - (1 - t) ** 3;

type Tweenable = "out" | "modelIn";
const live: Record<Tweenable, { raf: number; done: (() => void) | null }> = {
  out: { raf: 0, done: null },
  modelIn: { raf: 0, done: null },
};

/** Tween a 0..1 store value (the voxel dissolve `out`, or the model's reveal `modelIn`). A new call on the
 *  same value cancels the last one; whoever waited on that one moves on. */
export function tweenTo(key: Tweenable, to: number, ms: number): Promise<void> {
  const t = live[key];
  cancelAnimationFrame(t.raf);
  const sp = springs[key]; // a spring on the same value stops here (its waiters move on)
  cancelAnimationFrame(sp.raf);
  sp.raf = 0;
  sp.v = 0;
  sp.done.splice(0).forEach((f) => f());
  t.done?.();
  t.done = null;
  const from = useStore.getState()[key];
  const span = Math.abs(to - from);
  if (prefersReducedMotion || span < 1e-3) {
    useStore.getState().set({ [key]: to });
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    t.done = resolve;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / (ms * span));
      useStore.getState().set({ [key]: from + (to - from) * easeInOut(k) });
      if (k < 1) t.raf = requestAnimationFrame(step);
      else {
        t.done = null;
        resolve();
      }
    };
    t.raf = requestAnimationFrame(step);
  });
}

/** Tween the site dissolve (store.out) to 0 (drawn) or 1 (gone). */
export const dissolveTo = (to: number, ms: number) => tweenTo("out", to, ms);

/** Resolves after n painted frames (lets new meshes upload before they dissolve in). */
export const frames = (n: number) =>
  new Promise<void>((resolve) => {
    const tick = () => (--n <= 0 ? resolve() : requestAnimationFrame(tick));
    requestAnimationFrame(tick);
  });

/** A number that glides to each new value instead of jumping. */
export function useTweened(value: number, ms = 650): number {
  const [shown, setShown] = useState(value);
  const at = useRef(value);
  useEffect(() => {
    const from = at.current;
    if (prefersReducedMotion || from === value) {
      at.current = value;
      setShown(value);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      at.current = from + (value - from) * easeOut(k);
      setShown(at.current);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}

const springs: Record<Tweenable, { raf: number; v: number; goal: number; done: (() => void)[] }> = {
  out: { raf: 0, v: 0, goal: NaN, done: [] },
  modelIn: { raf: 0, v: 0, goal: NaN, done: [] },
};

/** Spring a 0..1 store value to `to` (omega 1/s: about 6.6 / omega s to settle). A new call retargets, keeping the
 *  velocity; every caller waiting on the old goal moves on when the new one lands. Cancels a running tweenTo. */
export function springTo(key: Tweenable, to: number, omega = 8): Promise<void> {
  const t = live[key];
  cancelAnimationFrame(t.raf);
  t.done?.();
  t.done = null;
  const sp = springs[key];
  sp.goal = to;
  if (prefersReducedMotion) {
    cancelAnimationFrame(sp.raf);
    sp.v = 0;
    useStore.getState().set({ [key]: to });
    sp.done.splice(0).forEach((f) => f());
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    sp.done.push(resolve);
    if (sp.raf) return; // already running: it now heads for the new goal
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const x0 = useStore.getState()[key];
      const [x, v] = springStep(x0, sp.v, sp.goal, omega, dt);
      sp.v = v;
      const landed = Math.abs(x - sp.goal) < 5e-4 && Math.abs(v) < 5e-3;
      useStore.getState().set({ [key]: landed ? sp.goal : x });
      if (!landed) sp.raf = requestAnimationFrame(step);
      else {
        sp.raf = 0;
        sp.v = 0;
        sp.done.splice(0).forEach((f) => f());
      }
    };
    sp.raf = requestAnimationFrame(step);
  });
}

/** A number that springs to each new value (the spring variant of useTweened). */
export function useSprung(value: number, omega = 14): number {
  const [shown, setShown] = useState(value);
  const st = useRef({ x: value, v: 0 });
  useEffect(() => {
    const S = st.current;
    if (prefersReducedMotion || S.x === value) {
      S.x = value;
      S.v = 0;
      setShown(value);
      return;
    }
    let raf = 0;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      [S.x, S.v] = springStep(S.x, S.v, value, omega, dt);
      const landed = Math.abs(S.x - value) < 1e-3 * Math.max(1, Math.abs(value)) && Math.abs(S.v) < 1e-2 * Math.max(1, Math.abs(value));
      if (landed) {
        S.x = value;
        S.v = 0;
      }
      setShown(S.x);
      if (!landed) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, omega]);
  return shown;
}
