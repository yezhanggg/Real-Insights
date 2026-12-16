// One grid for every panel (ported from the MUSA Test Site's tool/layout.ts). The canvas always fills the window; the
// panels float over it and the camera is padded instead (store `stagePad`).
//   desktop >= 1440: left 300 and the right panel side by side
//   laptop 1024-1439: left 300 fixed; the right panel opens as a drawer over the drawing (closable)
//   tablet 768-1023 and phone < 768: the controls in a drawer from the left, the details in one bottom sheet
// On desktop and laptop the right panel can be dragged wider or narrower (ResizeHandle). The width the user wants is
// kept in localStorage; the width shown is that, kept between RIGHT_MIN and what leaves STAGE_MIN of drawing open.
import { useEffect, useState } from "react";
import { create } from "zustand";

export type LayoutMode = "desktop" | "laptop" | "tablet" | "phone";

export const GUTTER = 12;
export const LEFT_W = 300;
/** Right panel default (owner's decision 6: narrower than the reference's 630, for a 3D stage). */
export const RIGHT_DEFAULT = 520;
export const RIGHT_MIN = 360;
/** Drawing the panels always leave open between them. */
export const STAGE_MIN = 480;
/** Arrow keys on the handle move it this far. */
export const RIGHT_STEP = 16;
/** Height of the bottom sheet when it only peeks (tablet, phone). */
export const SHEET_PEEK = 136;
/** Tablet sheet width cap. */
export const SHEET_MAX = 720;
export const DESKTOP_MIN = 1440;
/** Top bar height on tablet and phone (back pill, the controls button, the mark). */
export const TOP_NARROW = 60;

export const sheetOpenHeight = (vh: number) => Math.min(Math.round(vh * 0.62), 640);

export function modeOf(w: number): LayoutMode {
  return w >= DESKTOP_MIN ? "desktop" : w >= 1024 ? "laptop" : w >= 768 ? "tablet" : "phone";
}
export const narrow = (m: LayoutMode) => m === "tablet" || m === "phone";
export const rightDrawer = (m: LayoutMode) => m === "laptop";

const WIDTH_KEY = "clm.rightPanelWidth";
const SIDES_KEY = "clm.sides";

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, v: string) {
  try {
    window.localStorage.setItem(key, v);
  } catch {
    /* storage blocked: the setting lasts for this visit only */
  }
}

/** Widest the right panel may be: the viewport less the left panel, the gutters and STAGE_MIN of drawing. */
export const rightMax = (vw: number) => Math.max(RIGHT_MIN, vw - LEFT_W - GUTTER * 4 - STAGE_MIN);
export const clampRight = (w: number, vw: number) => Math.round(Math.min(rightMax(vw), Math.max(RIGHT_MIN, w)));

function savedWidth(): number {
  const v = Number(read(WIDTH_KEY));
  return Number.isFinite(v) && v > 0 ? v : RIGHT_DEFAULT;
}
export const saveRightWidth = (w: number) => write(WIDTH_KEY, String(Math.round(w)));

/** The width the user asked for (before it is fitted to the viewport), and whether the handle is being dragged. */
export const usePanelWidth = create<{ want: number; dragging: boolean; setWant: (w: number) => void; setDragging: (d: boolean) => void }>((set) => ({
  want: typeof window === "undefined" ? RIGHT_DEFAULT : savedWidth(),
  dragging: false,
  setWant: (want) => set({ want }),
  setDragging: (dragging) => set({ dragging }),
}));

/** Desktop and laptop: each side can be hidden (a hide button in its header, a show button at that edge). Both are
 *  remembered. The right side opens again by itself when something new is picked. Tablet and phone: `drawer` is the
 *  controls drawer, `sheet` whether the bottom sheet is open (neither is remembered). */
type Sides = { left: boolean; right: boolean; drawer: boolean; sheet: boolean };
function savedSides(): Sides {
  try {
    const v = JSON.parse(read(SIDES_KEY) ?? "{}") as { left?: boolean; right?: boolean };
    return { left: v.left !== false, right: v.right !== false, drawer: false, sheet: false };
  } catch {
    return { left: true, right: true, drawer: false, sheet: false };
  }
}
export const useSides = create<Sides & { setSide: (p: Partial<Sides>) => void }>((set, get) => ({
  ...(typeof window === "undefined" ? { left: true, right: true, drawer: false, sheet: false } : savedSides()),
  setSide: (p) => {
    set(p);
    if ("left" in p || "right" in p) write(SIDES_KEY, JSON.stringify({ left: get().left, right: get().right }));
  },
}));

/** The viewport, kept up to date (one listener per hook). */
export function useViewport(): { vw: number; vh: number } {
  const [v, setV] = useState(() => (typeof window === "undefined" ? { vw: 1440, vh: 900 } : { vw: window.innerWidth, vh: window.innerHeight }));
  useEffect(() => {
    const on = () => setV((o) => (o.vw === window.innerWidth && o.vh === window.innerHeight ? o : { vw: window.innerWidth, vh: window.innerHeight }));
    addEventListener("resize", on);
    return () => removeEventListener("resize", on);
  }, []);
  return v;
}

export function useRightWidth(vw: number) {
  return usePanelWidth((s) => clampRight(s.want, vw));
}
