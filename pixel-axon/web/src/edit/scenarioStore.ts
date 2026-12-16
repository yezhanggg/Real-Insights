// The edit tool's own state (knock down and rebuild): the scenario's op list with undo and redo, what is selected,
// the drawing in progress, before/after, and the loaded lots. The 3D layer (EditLayer) and the panels read it.
import { create } from "zustand";
import type { P2 } from "./geom";
import type { LoadedModel } from "../model/load";
import type { BuildNumbers } from "./impact";
import type { LotsData } from "./lots";
import { type BuildOp, changeCount, newId, type Op, world } from "./ops";

/** select: pick buildings to take down; draw: click points on the ground for a new outline; street: pick a street. */
export type EditMode = "select" | "draw" | "street";

export type ShadowImpact =
  | { status: "idle" }
  | { status: "running"; date: string; progress: number }
  | { status: "done"; date: string; trees: string; lostM2: number; gainedM2: number; lostHours: number; cellM2: number; changedM2: number; rev: number }
  | { status: "error"; message: string };

type EditState = {
  ops: Op[];
  past: Op[][];
  future: Op[][];
  rev: number; // bumps on every change of ops
  lastKey: string | null; // the last commit's coalescing key (a slider drag is one undo step)
  lastAt: number;
  view: "after" | "before";
  mode: EditMode;
  draft: { x: number; y: number; z: number }[]; // the outline being drawn (model frame)
  selBuild: string | null; // a build op's id
  selStreet: { src: "mobility" | "city"; id: number } | null;
  lots: LotsData | null;
  lotsStatus: "idle" | "loading" | "ready" | "error";
  shadow: ShadowImpact;
  showDiff: boolean; // the shadow difference drawn on the ground
  traffic: "sent" | "unchanged" | "none" | null; // what the traffic layer made of the street edits (none: not there yet)
  model: LoadedModel | null; // the open model (EditLayer); the panels read buildings from it
  numbers: Record<string, BuildNumbers>; // per proposal (build op id), worked out in the scene (EditLayer)
  runShadow: (() => void) | null; // work out the shadow change (EditLayer, which has the renderer)
  set: (p: Partial<Omit<EditState, "set">>) => void;
};

export const useEdit = create<EditState>((set) => ({
  ops: [],
  past: [],
  future: [],
  rev: 0,
  lastKey: null,
  lastAt: 0,
  view: "after",
  mode: "select",
  draft: [],
  selBuild: null,
  selStreet: null,
  lots: null,
  lotsStatus: "idle",
  shadow: { status: "idle" },
  showDiff: true,
  traffic: null,
  model: null,
  numbers: {},
  runShadow: null,
  set: (p) => set(p),
}));

const MAX_UNDO = 200;
const COALESCE_MS = 900;

/** Replace the op list (one undo step; commits with the same `key` within a moment are one step: a slider drag). */
export function commit(next: Op[], key?: string) {
  const s = useEdit.getState();
  const now = performance.now();
  const merge = !!key && key === s.lastKey && now - s.lastAt < COALESCE_MS && s.past.length > 0;
  useEdit.setState({
    ops: next,
    past: merge ? s.past : [...s.past, s.ops].slice(-MAX_UNDO),
    future: [],
    rev: s.rev + 1,
    lastKey: key ?? null,
    lastAt: now,
    shadow: { status: "idle" },
  });
}

export function undo() {
  const s = useEdit.getState();
  if (!s.past.length) return;
  const prev = s.past[s.past.length - 1];
  useEdit.setState({ ops: prev, past: s.past.slice(0, -1), future: [s.ops, ...s.future].slice(0, MAX_UNDO), rev: s.rev + 1, lastKey: null, shadow: { status: "idle" } });
  fixSelection();
}

export function redo() {
  const s = useEdit.getState();
  if (!s.future.length) return;
  const [next, ...rest] = s.future;
  useEdit.setState({ ops: next, past: [...s.past, s.ops].slice(-MAX_UNDO), future: rest, rev: s.rev + 1, lastKey: null, shadow: { status: "idle" } });
  fixSelection();
}

/** Open a scenario (a link, a saved one): replaces the list, keeps undo (it can be undone). */
export function loadOps(ops: Op[]) {
  commit(ops);
  useEdit.setState({ selBuild: null, selStreet: null, lastKey: null });
}

function fixSelection() {
  const s = useEdit.getState();
  if (s.selBuild && !s.ops.some((o) => o.k === "build" && o.id === s.selBuild)) useEdit.setState({ selBuild: null });
}

// ---------------------------------------------------------------- edits

export function demolish(b: number | number[]) {
  const list = (Array.isArray(b) ? b : [b]).filter((x) => !world(useEdit.getState().ops).gone.has(x));
  if (!list.length) return;
  commit([...useEdit.getState().ops, ...list.map((x) => ({ k: "demolish", b: x }) as Op)]);
}

/** Put a building taken down back (removes its demolish op). */
export function restore(b: number) {
  commit(useEdit.getState().ops.filter((o) => !(o.k === "demolish" && o.b === b)));
}

export function addBuild(op: BuildOp) {
  commit([...useEdit.getState().ops, op]);
  useEdit.setState({ selBuild: op.id });
}

export function updateBuild(id: string, patch: Partial<BuildOp>, key?: string) {
  const ops = useEdit.getState().ops.map((o) => (o.k === "build" && o.id === id ? ({ ...o, ...patch } as BuildOp) : o));
  commit(ops, key ? `${id}:${key}` : undefined);
}

export function removeBuild(id: string) {
  commit(useEdit.getState().ops.filter((o) => !(o.k === "build" && o.id === id)));
  if (useEdit.getState().selBuild === id) useEdit.setState({ selBuild: null });
}

export function setStreet(src: "mobility" | "city", id: number, change: "close" | "bike" | "plaza" | "lanes" | null, lanes?: number) {
  const ops = useEdit.getState().ops.filter((o) => !(o.k === "street" && o.src === src && o.links.length === 1 && o.links[0] === id));
  commit(change ? [...ops, { k: "street", src, links: [id], change, ...(change === "lanes" ? { lanes } : {}) }] : ops, change === "lanes" ? `street:${src}:${id}:lanes` : undefined);
}

export function clearAll() {
  if (useEdit.getState().ops.length) commit([]);
  useEdit.setState({ selBuild: null, selStreet: null, draft: [], mode: "select" });
}

/** The number of changes on the stage pill. */
export const useChangeCount = () => useEdit((s) => changeCount(world(s.ops)));

/** End the outline being drawn: a new proposal on it (three corners or more). */
export function finishDraft() {
  const ed = useEdit.getState();
  if (ed.draft.length < 3) return;
  const ring: P2[] = ed.draft.map((p) => [Math.round(p.x * 100) / 100, Math.round(-p.z * 100) / 100]);
  ed.set({ draft: [], mode: "select" });
  addBuild({ k: "build", id: newId(), ring, floors: 6, f2f: 3.5, setbacks: [], use: "mixed" });
}
