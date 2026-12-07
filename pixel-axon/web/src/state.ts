import { create } from "zustand";

export type ColorMode = "palette" | "true" | "false";
export type CameraPreset = "iso" | "oblique" | "plan" | "section";
export type SourceKey = "model" | "city";
export type Shape = "dots" | "cubes";

// layers 0..6: base plate, water, hard, open, tree, building, disagreement
export const LAYER_KEYS = ["base", "water", "hard", "open", "tree", "building", "disagree"] as const;

type State = {
  explode: number;
  playing: boolean;
  source: SourceKey;
  color: ColorMode;
  shape: Shape;
  dissolve: number; // m
  jitter: boolean;
  crunch: boolean; // screen-space Bayer dither
  camera: CameraPreset;
  cameraNonce: number; // bumps to re-apply the same preset
  visible: boolean[];
  hover: { x: number; y: number; text: string[] } | null;
  set: (p: Partial<State>) => void;
  toggleLayer: (i: number) => void;
  setCamera: (c: CameraPreset) => void;
};

const reduced = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;
const small = typeof matchMedia !== "undefined" && matchMedia("(max-width: 700px)").matches;

export const useStore = create<State>((set) => ({
  explode: reduced ? 1 : 0,
  playing: false,
  source: "model",
  color: "palette",
  shape: "dots",
  dissolve: reduced || small ? 0 : 60,
  jitter: true,
  crunch: false,
  camera: "iso",
  cameraNonce: 0,
  visible: [true, true, true, true, true, true, true],
  hover: null,
  set: (p) => set(p),
  toggleLayer: (i) => set((s) => ({ visible: s.visible.map((v, k) => (k === i ? !v : v)) })),
  setCamera: (c) => set((s) => ({ camera: c, cameraNonce: s.cameraNonce + 1 })),
}));

export const prefersReducedMotion = reduced;
export const isSmallScreen = small;
