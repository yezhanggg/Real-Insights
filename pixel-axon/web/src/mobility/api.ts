// What other parts of the viewer may ask of the traffic layer (plan C2 api.ts). The knock-down-and-rebuild tool
// (edit/hooks.ts) finds this file with import.meta.glob("../mobility/api.ts") and calls applyNetworkPatch by name.
//
//   applyNetworkPatch({closed, lanes, bike})  street edits; ids are street pieces (`edge`, both directions)
//   metrics()                                 link flows, gateway travel times, queues (null with no simulation)
//   streetPieces()                            the street pieces with their road polygons (model space), names, lanes
import type { MobilityNet } from "./data";
import type { FromWorker, Metrics, NetworkPatch } from "./protocol";
import { useTraffic } from "./store";

type Engine = { post: (m: unknown) => void; on: (f: (m: FromWorker) => void) => () => void };
let engine: Engine | null = null;
let pending: NetworkPatch | null = null;
let seq = 0;

/** Set by MobilityLayer when its worker is up (null when it stops). A patch sent before is applied on start. */
export function _setEngine(e: Engine | null) {
  engine = e;
  if (e && pending) void applyNetworkPatch(pending);
}

/** The patch now in force (the worker reapplies it when it restarts). */
export function currentPatch(): NetworkPatch | null {
  return pending;
}

/** Street edits for the simulation: closed street pieces (vehicles and bikes divert locally), fewer lanes, new bike
 *  lanes. Resolves with what was applied and notes (what is not modelled); with traffic off, the patch is kept and
 *  applied when the layer starts. */
export function applyNetworkPatch(p: NetworkPatch): Promise<{ applied: NetworkPatch; notes: string[] }> {
  pending = { closed: [...(p.closed ?? [])], lanes: { ...(p.lanes ?? {}) }, bike: [...(p.bike ?? [])] };
  const e = engine;
  if (!e) return Promise.resolve({ applied: pending, notes: ["traffic is off: the edit applies when it is turned on"] });
  const id = ++seq;
  return new Promise((resolve) => {
    const off = e.on((m) => {
      if (m.type === "patched" && m.id === id) {
        off();
        resolve({ applied: m.applied, notes: m.notes });
      }
    });
    e.post({ type: "patch", patch: pending, id });
  });
}

/** The simulation's numbers now: per link flow (veh/h, last 15 simulated minutes, scaled to the full demand), queued
 *  vehicles per link, journey times between network edges. Null when traffic is off or in flow mode. */
export function metrics(): Promise<Metrics | null> {
  const e = engine;
  if (!e || useTraffic.getState().running !== "sim") return Promise.resolve(null);
  const id = ++seq;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      off();
      resolve(null);
    }, 3000);
    const off = e.on((m) => {
      if (m.type === "metrics" && m.id === id) {
        clearTimeout(timer);
        off();
        const { type: _t, id: _i, ...rest } = m;
        resolve(rest);
      }
    });
    e.post({ type: "metrics", id });
  });
}

export type StreetPiece = { edge: number; links: number[]; name: string | null; lanes: number; length: number; poly: [number, number][] };

/** The street pieces of the traffic network: road polygon (model space x, z), name, lanes (both directions), length. */
export function streetPieces(net: MobilityNet | null = useTraffic.getState().net): StreetPiece[] {
  if (!net) return [];
  const by = new Map<number, StreetPiece>();
  for (let l = 0; l < net.nLinks; l++) {
    const e = net.linkEdge[l];
    let p = by.get(e);
    if (!p) {
      const s = net.linkPoly[l * 2];
      const c = net.linkPoly[l * 2 + 1];
      const poly: [number, number][] = [];
      for (let i = s; i < s + c; i++) poly.push([net.polyXZ[i * 2], net.polyXZ[i * 2 + 1]]);
      const lane = net.linkLane0[l];
      const a = net.segStart[lane];
      const b = net.segStart[lane + 1] - 1;
      let len = 0;
      for (let i = a + 1; i <= b; i++) len += Math.hypot(net.pts[i * 3] - net.pts[i * 3 - 3], net.pts[i * 3 + 2] - net.pts[i * 3 - 1]);
      p = { edge: e, links: [], name: net.names[net.linkName[l]] || null, lanes: 0, length: len, poly };
      by.set(e, p);
    }
    p.links.push(l);
    p.lanes += net.linkLane0[l + 1] - net.linkLane0[l];
  }
  return [...by.values()];
}
