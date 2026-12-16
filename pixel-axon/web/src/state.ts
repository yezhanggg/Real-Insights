import { create } from "zustand";

export type ColorMode = "palette" | "true" | "false";
export type CameraPreset = "iso" | "oblique" | "plan" | "section";
export type SourceKey = "model" | "city";
export type Shape = "dots" | "cubes";
export type Mode = "voxels" | "model";
export type ColorBy = "clay" | "height" | "age" | "use";
/** The live model's look: the clay drawing, or the real look (the aerial photo on roofs and ground, facades). */
export type Look = "drawing" | "real";
/** The analysis tool open in the Tools card (model mode): sun and shadow, snow, flood, traffic (mobility/) and edit
 *  (knock down and rebuild, edit/). */
export type Tool = "none" | "sun" | "snow" | "flood" | "traffic" | "edit";
/** Room the floating panels take over the stage, px (the canvas never resizes; the camera is padded instead). */
export type StagePad = { left: number; right: number; bottom: number };
/** What the right-hand detail panel shows, or nothing. */
export type Detail = "building" | "probe" | "scenario" | "traffic" | null;
/** A spot clicked on the ground (model mode): model space, metres (x east of the box centre, y above the lowest
 *  ground, z = -north). The probe circle and its card (model/tools/Probe.tsx) read the tools at this spot. */
export type ProbePoint = { x: number; y: number; z: number };

/** The tooltip: plain lines (the voxel disagreement layer), or a building with a heading and figures. */
export type Hover = { x: number; y: number; text: string[]; head?: string; rows?: [string, string][] };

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
  out: number; // site switch: 0 = the site is drawn, 1 = dissolved away
  hover: Hover | null;
  // the 3D model (model/): mode, its reveal, layers and building tools
  mode: Mode;
  modelIn: number; // 0 = the model is gone, 1 = fully built
  modelVisible: boolean[]; // one per model.json layer, bottom to top
  colorBy: ColorBy;
  cut: number; // 0..1 of the tallest building; 1 = no cut
  pinned: number | null; // building index in buildings.json
  real: string | null; // the real look's render shown large on the stage (a key of model.json renders), or none
  look: Look; // the live model's look (?look=real)
  lookBusy: boolean; // the real look is being made (photo download, facade coordinates)
  tool: Tool; // the open analysis tool (?tool=sun|snow|flood|traffic|edit)
  probe: ProbePoint | null; // the clicked spot on the ground, or none
  stagePad: StagePad; // written by the panel shell (ui/shell); 0 until it does
  detail: Detail; // the right panel's subject
  set: (p: Partial<State>) => void;
  toggleLayer: (i: number) => void;
  soloLayer: (i: number) => void; // only this layer; again to show all
  showAll: () => void;
  setCamera: (c: CameraPreset) => void;
  toggleModelLayer: (i: number) => void;
  soloModelLayer: (i: number) => void;
  showAllModel: () => void;
};

const solo = (vis: boolean[], i: number) => {
  const only = vis.every((v, k) => v === (k === i));
  return vis.map((_, k) => only || k === i);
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
  out: 0,
  hover: null,
  mode: "voxels",
  modelIn: 0,
  modelVisible: [],
  colorBy: "clay",
  cut: 1,
  pinned: null,
  real: null,
  look: typeof location !== "undefined" && new URLSearchParams(location.search).get("look") === "real" ? "real" : "drawing",
  lookBusy: false,
  tool: ((t) => (t === "sun" || t === "snow" || t === "flood" || t === "traffic" || t === "edit" ? t : "none"))(typeof location !== "undefined" ? new URLSearchParams(location.search).get("tool") : null),
  probe: null,
  stagePad: { left: 0, right: 0, bottom: 0 },
  detail: null,
  set: (p) => set(p),
  toggleLayer: (i) => set((s) => ({ visible: s.visible.map((v, k) => (k === i ? !v : v)) })),
  soloLayer: (i) => set((s) => ({ visible: solo(s.visible, i) })),
  showAll: () => set((s) => ({ visible: s.visible.map(() => true) })),
  setCamera: (c) => set((s) => ({ camera: c, cameraNonce: s.cameraNonce + 1 })),
  toggleModelLayer: (i) => set((s) => ({ modelVisible: s.modelVisible.map((v, k) => (k === i ? !v : v)) })),
  soloModelLayer: (i) => set((s) => ({ modelVisible: solo(s.modelVisible, i) })),
  showAllModel: () => set((s) => ({ modelVisible: s.modelVisible.map(() => true) })),
}));

export const prefersReducedMotion = reduced;
export const isSmallScreen = small;
