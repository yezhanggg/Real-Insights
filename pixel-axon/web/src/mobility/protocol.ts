// Messages between the traffic layer (main thread) and the simulation worker (sim.worker.ts). No
// SharedArrayBuffer (the static host sets no isolation headers): snapshots are transferred Float32Arrays, handed
// back by the main thread for reuse once drawn.
import type { MobilityNet } from "./data";

/** Floats per agent in a snapshot: x, y, z (model space, m), heading (rad, forward = (sin h, 0, cos h)),
 *  kind, phase (walk/pedal, rad), flags (FLAG_*), scale (0..1, fades in and out). kind < 0: the slot is empty. */
export const STRIDE = 8;
export const FLAG_BRAKE = 1;
/** The agent is new in this slot (or jumped): draw it where it is, without blending from the last snapshot. */
export const FLAG_NEW = 2;

export type Caps = { veh: number; ped: number; bike: number };
export const DEFAULT_CAPS: Caps = { veh: 1500, ped: 4000, bike: 400 };
/** Bus slots on top of the vehicle cap (scheduled SEPTA trips in the extent at one time). */
export const BUS_SLOTS = 160; // the first slots of the vehicle buffer

export type Show = { veh: boolean; ped: boolean; bike: boolean; bus: boolean };

/** Ids are street pieces (`edge`, as linkEdge and the link polygons): a patch acts on both directions. */
export type NetworkPatch = {
  /** street pieces closed to vehicles (and bikes); people still walk */
  closed?: number[];
  /** vehicle lanes per direction on these street pieces (fewer than today: the outer lanes close; more: not
   *  supported, clamped to today's) */
  lanes?: Record<number, number>;
  /** street pieces given a painted bike lane */
  bike?: number[];
};

export type Metrics = {
  /** simulated time of day, s */
  t: number;
  /** per link: vehicles per hour over the last 15 simulated minutes, scaled back up by the cap ("1 in N") */
  flow: Float32Array;
  /** per link: vehicles arriving (from upstream or joining it) per hour, about the last 5 simulated minutes, scaled */
  arrivals: Float32Array;
  /** per link: vehicles slower than 1 m/s right now (shown, not scaled) */
  queue: Uint16Array;
  /** journeys from one network edge to another: mean time, s */
  gateways: { from: number; to: number; n: number; meanS: number }[];
  /** how many simulated minutes the flow window holds so far */
  window: number;
  oneIn: { veh: number; ped: number; bike: number };
  patch: { applied: NetworkPatch; notes: string[] };
};

export type ToWorker =
  | { type: "init"; net: MobilityNet; seed?: number }
  | {
      type: "clock";
      /** seconds after midnight, the clock shown (useSun) */
      t: number;
      /** sim seconds per real second; 0 = paused */
      speed: number;
      mode: "sim" | "flow";
      show: Show;
      caps: Caps;
      /** the clock was moved by hand (or jumped): restart the street at that time */
      jump: boolean;
      /** the bus schedule's day: 1 weekday, 2 Saturday, 4 Sunday */
      days: number;
    }
  | { type: "patch"; patch: NetworkPatch; id: number }
  | { type: "metrics"; id: number }
  | { type: "return"; bufs: ArrayBuffer[] };

export type Snapshot = {
  type: "snap";
  seq: number;
  t: number; // simulated time of day, s (flow mode: the clock's)
  mode: "sim" | "flow";
  veh: Float32Array; // (caps.veh + BUS_SLOTS) * STRIDE
  ped: Float32Array;
  bike: Float32Array;
  /** highest used slot + 1, per buffer (draw only that many); buses take the first BUS_SLOTS of veh, cars follow */
  used: { veh: number; ped: number; bike: number; bus: number };
  /** agents alive, buses among the vehicles */
  alive: { veh: number; ped: number; bike: number; bus: number };
  /** demand / cap: 1 when everything shows, else "showing 1 in N" */
  oneIn: { veh: number; ped: number; bike: number };
  stepMs: number; // mean worker time for one 0.1 s step (sim) or one placement (flow)
};

export type FromWorker =
  | Snapshot
  | { type: "ready"; links: number }
  | { type: "patched"; id: number; applied: NetworkPatch; notes: string[] }
  | ({ type: "metrics"; id: number } & Metrics);
