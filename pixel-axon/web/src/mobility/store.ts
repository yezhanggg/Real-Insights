// The traffic layer's own state (plan 1.1.6: new features keep their own store). The clock is not here: it is the sun
// tool's (useSun: date and minutes), the one clock of the viewer.
import { create } from "zustand";
import type { MobilityNet } from "./data";
import { type Caps, DEFAULT_CAPS, type Metrics, type Show } from "./protocol";

export type TrafficMode = "auto" | "sim" | "flow";

type TrafficState = {
  /** the layer is on (cars, people, bikes and buses in the scene) */
  on: boolean;
  show: Show;
  /** the clock runs at this many times real time while traffic plays */
  speed: 1 | 2 | 4 | 8;
  playing: boolean;
  /** auto: live simulation, or flow while the sun tool plays its day or this machine is slow */
  mode: TrafficMode;
  caps: Caps;
  /** the pack: loading, missing (not built yet) or ready */
  data: "idle" | "loading" | "missing" | "ready";
  net: MobilityNet | null;
  /** what the worker last reported */
  running: "sim" | "flow" | null;
  alive: { veh: number; ped: number; bike: number; bus: number };
  oneIn: { veh: number; ped: number; bike: number };
  stepMs: number;
  /** the clicked street (a link), its readout open */
  link: number | null;
  /** show the counted streets on the map */
  counted: boolean;
  metrics: Metrics | null;
  /** the worker fell back to flow because the machine is slow */
  slow: boolean;
  set: (p: Partial<Omit<TrafficState, "set">>) => void;
};

const q = typeof location !== "undefined" ? new URLSearchParams(location.search) : null;
const urlMode = q?.get("traffic");

export const useTraffic = create<TrafficState>((set) => ({
  on: urlMode != null && urlMode !== "0",
  show: { veh: true, ped: true, bike: true, bus: true },
  speed: 1,
  playing: true,
  mode: urlMode === "flow" ? "flow" : urlMode === "sim" ? "sim" : "auto",
  caps: { ...DEFAULT_CAPS },
  data: "idle",
  net: null,
  running: null,
  alive: { veh: 0, ped: 0, bike: 0, bus: 0 },
  oneIn: { veh: 1, ped: 1, bike: 1 },
  stepMs: 0,
  link: null,
  counted: false,
  metrics: null,
  slow: false,
  set: (p) => set(p),
}));

/** "1 in 3" style, or null when everything shows. */
export function oneInLabel(n: number): string | null {
  if (!(n > 1.05)) return null;
  return `1 in ${n < 10 ? n.toFixed(1).replace(/\.0$/, "") : Math.round(n)}`;
}
