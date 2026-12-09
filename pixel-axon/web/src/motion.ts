// Small motion helpers: one easing, a store tween for the site dissolve, and numbers that glide.
// Everything jumps straight to its end with prefers-reduced-motion.
import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion, useStore } from "./state";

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
