// Small motion helpers: one easing, a store tween for the site dissolve, and numbers that glide.
// Everything jumps straight to its end with prefers-reduced-motion.
import { useEffect, useRef, useState } from "react";
import { prefersReducedMotion, useStore } from "./state";

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const easeOut = (t: number) => 1 - (1 - t) ** 3;

let outRaf = 0;
let outDone: (() => void) | null = null;

/** Tween the site dissolve (store.out) to 0 (drawn) or 1 (gone). A new call cancels the last one. */
export function dissolveTo(to: number, ms: number): Promise<void> {
  cancelAnimationFrame(outRaf);
  outDone?.(); // let whoever waited on the cancelled tween move on
  outDone = null;
  const from = useStore.getState().out;
  const span = Math.abs(to - from);
  if (prefersReducedMotion || span < 1e-3) {
    useStore.getState().set({ out: to });
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    outDone = resolve;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / (ms * span));
      useStore.getState().set({ out: from + (to - from) * easeInOut(k) });
      if (k < 1) outRaf = requestAnimationFrame(step);
      else {
        outDone = null;
        resolve();
      }
    };
    outRaf = requestAnimationFrame(step);
  });
}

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
