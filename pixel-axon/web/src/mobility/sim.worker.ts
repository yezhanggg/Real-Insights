/// <reference lib="webworker" />
// The street simulation, off the main thread (plan C2). Method: content/methods/street-microsim.md (modelled, not
// yet approved).
//
// Live mode, a fixed 0.1 s step:
//   - vehicles: IDM car following on the lane graph; simplified MOBIL lane changes within a street piece; turn
//     choice at each lane in proportion to the hour's volume on the next street ("local" routing, no trips);
//     fixed-time signals with an ASSUMED cycle (two phase groups, offsets from a hash: no City timing is public);
//     stop signs: stop, wait a second, go. Crossing paths inside a junction are not checked (signals separate them).
//   - the hour's volume sets how many vehicles each street holds (q x length / speed): streets with too few gain one
//     (a car pulling out), streets with too many lose one (a car parking), and cars enter at the network's edge at
//     the street's hourly rate.
//   - bikes: the same rules on their own (bike lanes, else the kerb side of the right lane); they and cars ignore
//     each other.
//   - people: walk the sidewalk graph, choosing ways by the hour's pedestrian volume; wait for the walk phase at
//     signalised crossings and a short gap at others.
//   - SEPTA buses: placed by the GTFS schedule (stop times, along the route shape); not in the car following.
// Flow mode (the sun tool's fast day play, and the fallback for slow machines): no state. Each lane has fixed
// candidate places moving at the street's speed; a candidate shows when its hash is under the hour's density. Any
// clock jump is instant.
//
// Snapshots (protocol.ts) are posted 10 times a second and drawn by MobilityLayer, which blends the last two.
import type { MobilityNet } from "./data";
import { volAt } from "./data";
import {
  BUS_SLOTS,
  type Caps,
  DEFAULT_CAPS,
  FLAG_BRAKE,
  FLAG_NEW,
  type FromWorker,
  type Metrics,
  type NetworkPatch,
  type Show,
  STRIDE,
  type Snapshot,
  type ToWorker,
} from "./protocol";

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const post = (m: FromWorker, t?: Transferable[]) => ctx.postMessage(m, t ?? []);

const DT = 0.1; // s, the fixed step
const TICK_MS = 100; // a snapshot every 100 ms of real time
const MAX_STEPS = 40; // per tick (8x at 100 ms needs 8)
/** m beyond the box that is simulated: the whole network (box + 300 m), so the counted streets in the margin carry
 *  traffic too (the GEH check) and queues reach in from outside. Tests may set self.__mobilityPad. */
const ACTIVE_PAD = (self as unknown as { __mobilityPad?: number }).__mobilityPad ?? null;
const DAY = 86400;

// ---------------------------------------------------------------- random numbers
let seed = 0x9e3779b9;
function rnd(): number {
  // mulberry32
  seed = (seed + 0x6d2b79f5) | 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
/** A stable hash in [0, 1) of two integers. */
function hash2(a: number, b: number): number {
  let h = Math.imul(a ^ 0x27d4eb2d, 0x165667b1) ^ Math.imul(b + 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 15;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

// ---------------------------------------------------------------- the network, prepared
let N: MobilityNet;
let segLen: Float32Array; // per segment
let cum: Float32Array; // per point: distance from its segment's start
let laneLink: Int32Array;
let laneIdx: Uint8Array; // the lane's place in its link, 0 = kerb side
let laneOn: Uint8Array; // 0 = closed by a patch
let turnsOf0: Uint32Array; // CSR: turns leaving each lane
let turnsOf: Uint32Array;
let mergeOf0: Uint32Array; // CSR: turns entering each lane (merge siblings)
let mergeOf: Uint32Array;
let linkActive: Uint8Array;
let linkEntry: Uint8Array; // vehicles may enter here from outside the simulated area
let linkClosed: Uint8Array;
let linkBikeNow: Uint8Array;
let linkLen: Float32Array;
let sigOffset: Float32Array;
let walkAdj0: Uint32Array; // CSR: walk node -> (edge * 2 + (start ? 0 : 1))
let walkAdj: Uint32Array;
let walkLen: Float32Array;
let busT0: Float32Array;
let busT1: Float32Array;
let patchNow: { applied: NetworkPatch; notes: string[] } = { applied: {}, notes: [] };

function prepare(net: MobilityNet) {
  N = net;
  const nSeg = net.segStart.length - 1;
  segLen = new Float32Array(nSeg);
  cum = new Float32Array(net.pts.length / 3);
  for (let s = 0; s < nSeg; s++) {
    const a = net.segStart[s];
    const b = net.segStart[s + 1];
    let d = 0;
    cum[a] = 0;
    for (let i = a + 1; i < b; i++) {
      const dx = net.pts[i * 3] - net.pts[i * 3 - 3];
      const dy = net.pts[i * 3 + 1] - net.pts[i * 3 - 2];
      const dz = net.pts[i * 3 + 2] - net.pts[i * 3 - 1];
      d += Math.sqrt(dx * dx + dy * dy + dz * dz);
      cum[i] = d;
    }
    segLen[s] = Math.max(d, 0.01);
  }
  const nL = net.nLinks;
  laneLink = new Int32Array(net.nLanes);
  laneIdx = new Uint8Array(net.nLanes);
  laneOn = new Uint8Array(net.nLanes).fill(1);
  linkLen = new Float32Array(nL);
  for (let l = 0; l < nL; l++) {
    for (let j = net.linkLane0[l]; j < net.linkLane0[l + 1]; j++) {
      laneLink[j] = l;
      laneIdx[j] = j - net.linkLane0[l];
    }
    linkLen[l] = segLen[net.linkLane0[l]];
  }
  const csr = (n: number, keys: Uint32Array) => {
    const o = new Uint32Array(n + 1);
    for (let i = 0; i < keys.length; i++) o[keys[i] + 1]++;
    for (let i = 0; i < n; i++) o[i + 1] += o[i];
    const fill = o.slice(0, n);
    const list = new Uint32Array(keys.length);
    for (let i = 0; i < keys.length; i++) list[fill[keys[i]]++] = i;
    return [o, list] as const;
  };
  [turnsOf0, turnsOf] = csr(net.nLanes, net.turnFrom);
  [mergeOf0, mergeOf] = csr(net.nLanes, net.turnTo);
  // the simulated area: the box and ACTIVE_PAD around it
  const lim = ACTIVE_PAD == null ? net.ext + 1 : net.half + ACTIVE_PAD;
  linkActive = new Uint8Array(nL);
  for (let l = 0; l < nL; l++) {
    const s = net.linkLane0[l];
    for (let i = net.segStart[s]; i < net.segStart[s + 1]; i++) {
      if (Math.abs(net.pts[i * 3]) <= lim && Math.abs(net.pts[i * 3 + 2]) <= lim) {
        linkActive[l] = 1;
        break;
      }
    }
  }
  linkEntry = new Uint8Array(nL);
  for (let l = 0; l < nL; l++) {
    if (!linkActive[l]) continue;
    if (net.linkGateIn[l]) {
      linkEntry[l] = 1;
      continue;
    }
    let fed = false;
    const lane = net.linkLane0[l];
    for (let k = mergeOf0[lane]; k < mergeOf0[lane + 1] && !fed; k++) if (linkActive[laneLink[net.turnFrom[mergeOf[k]]]]) fed = true;
    if (!fed) linkEntry[l] = 1;
  }
  linkClosed = new Uint8Array(nL);
  linkBikeNow = net.linkBike.slice();
  sigOffset = new Float32Array(net.nSignals);
  for (let i = 0; i < net.nSignals; i++) sigOffset[i] = hash2(i, 77) * net.signal.cycle;
  // walk graph
  const nW = net.nWalk;
  walkLen = new Float32Array(nW);
  for (let e = 0; e < nW; e++) walkLen[e] = segLen[net.seg.walk0 + e];
  const ends = new Uint32Array(nW * 2);
  for (let e = 0; e < nW; e++) {
    ends[e * 2] = net.walkU[e];
    ends[e * 2 + 1] = net.walkV[e];
  }
  [walkAdj0, walkAdj] = csr(net.nWalkNodes, ends); // walkAdj[k] = e * 2 + end (0: the edge starts here)
  // bus trips' time spans
  busT0 = new Float32Array(net.nTrips);
  busT1 = new Float32Array(net.nTrips);
  for (let k = 0; k < net.nTrips; k++) {
    busT0[k] = net.stopT[net.tripStop0[k]];
    busT1[k] = net.stopT[net.tripStop0[k + 1] - 1];
  }
}

/** A point on segment s at distance d: writes x, y, z, heading into out; returns the point index hint. */
const P = new Float32Array(4);
function at(s: number, d: number, hint: number): number {
  const a = N.segStart[s];
  const b = N.segStart[s + 1];
  const pts = N.pts;
  if (b - a < 2) {
    P[0] = pts[a * 3];
    P[1] = pts[a * 3 + 1];
    P[2] = pts[a * 3 + 2];
    return a;
  }
  let i = hint >= a && hint < b - 1 ? hint : a;
  if (d < cum[i]) i = a;
  while (i < b - 2 && cum[i + 1] < d) i++;
  const L = cum[i + 1] - cum[i];
  const f = L > 1e-6 ? Math.min(1, Math.max(0, (d - cum[i]) / L)) : 0;
  const dx = pts[i * 3 + 3] - pts[i * 3];
  const dz = pts[i * 3 + 5] - pts[i * 3 + 2];
  P[0] = pts[i * 3] + dx * f;
  P[1] = pts[i * 3 + 1] + (pts[i * 3 + 4] - pts[i * 3 + 1]) * f;
  P[2] = pts[i * 3 + 2] + dz * f;
  P[3] = Math.atan2(dx, dz);
  return i;
}

// ---------------------------------------------------------------- signals (assumed fixed time)
/** 0 green, 1 amber, 2 red, for a phase group at a signal at time t. */
function sigState(sig: number, group: number, t: number): number {
  const c = N.signal.cycle;
  const half = c / 2;
  let u = (t + sigOffset[sig] + (group ? half : 0)) % c;
  if (u < 0) u += c;
  if (u < half - 5) return 0;
  if (u < half - 2) return 1;
  return 2;
}
/** People may start across: the group's green, but not in its last 8 s. */
function walkOk(sig: number, group: number, t: number): boolean {
  const c = N.signal.cycle;
  const half = c / 2;
  let u = (t + sigOffset[sig] + (group ? half : 0)) % c;
  if (u < 0) u += c;
  return u < half - 13;
}

// ---------------------------------------------------------------- vehicles and bikes on lanes
type FleetKind = "veh" | "bike";
const IDM = {
  veh: { a: 1.8, b: 2.2, s0: 1.6, T: 1.0, len: 4.6 },
  bike: { a: 1.0, b: 1.8, s0: 1.0, T: 1.0, len: 1.8 },
};

class LaneFleet {
  cap: number;
  kind: FleetKind;
  alive: Uint8Array;
  seg: Int32Array;
  d: Float32Array;
  v: Float32Array;
  v0: Float32Array;
  len: Float32Array;
  vk: Uint8Array;
  next: Int32Array; // the turn segment after this lane; -1: leave at the lane's end
  exitD: Float32Array; // leave (park) here on this lane; -1 none
  lat: Float32Array; // lateral offset still being eased out after a lane change, m (+ = right)
  hint: Int32Array;
  fade: Float32Array;
  dying: Uint8Array;
  stopT: Float32Array;
  cleared: Uint8Array;
  born: Float32Array;
  bornLink: Int32Array;
  lc: Float32Array; // lane-change cooldown, s
  brake: Uint8Array;
  isNew: Uint8Array;
  phase: Float32Array;
  occ: number[][]; // per lane/turn segment: agents, front first
  busy: number[] = []; // segments with agents on them
  inBusy: Uint8Array;
  count: Int32Array; // per link: agents on it now
  /** per link: arrivals (entering from upstream or appearing on it) in the last ~5 minutes, decaying (ARR_TAU) */
  arr: Float32Array;
  /** the same, only those coming from upstream (what the street receives without joiners) */
  arrUp: Float32Array;
  free: number[] = [];
  n = 0;
  scale = 1;
  oneIn = 1;
  vol: Float32Array;
  // metrics (vehicles only)
  bins: Uint16Array; // per link, 15 one-minute bins of passes
  binMin = -1;
  binsFilled = 0;
  journeys: { from: number; to: number; s: number }[] = [];

  constructor(kind: FleetKind, cap: number) {
    this.kind = kind;
    this.cap = cap;
    this.vol = kind === "veh" ? N.volVeh : N.volBike;
    this.alive = new Uint8Array(cap);
    this.seg = new Int32Array(cap);
    this.d = new Float32Array(cap);
    this.v = new Float32Array(cap);
    this.v0 = new Float32Array(cap);
    this.len = new Float32Array(cap);
    this.vk = new Uint8Array(cap);
    this.next = new Int32Array(cap);
    this.exitD = new Float32Array(cap);
    this.lat = new Float32Array(cap);
    this.hint = new Int32Array(cap);
    this.fade = new Float32Array(cap);
    this.dying = new Uint8Array(cap);
    this.stopT = new Float32Array(cap);
    this.cleared = new Uint8Array(cap);
    this.born = new Float32Array(cap);
    this.bornLink = new Int32Array(cap);
    this.lc = new Float32Array(cap);
    this.brake = new Uint8Array(cap);
    this.isNew = new Uint8Array(cap);
    this.phase = new Float32Array(cap);
    this.occ = Array.from({ length: N.seg.walk0 }, () => [] as number[]);
    this.inBusy = new Uint8Array(N.seg.walk0);
    this.count = new Int32Array(N.nLinks);
    this.arr = new Float32Array(N.nLinks);
    this.arrUp = new Float32Array(N.nLinks);
    this.bins = new Uint16Array(N.nLinks * 15);
    for (let i = cap - 1; i >= 0; i--) this.free.push(i);
  }

  clear() {
    this.alive.fill(0);
    for (const o of this.occ) o.length = 0;
    this.busy = [];
    this.inBusy.fill(0);
    this.count.fill(0);
    this.arr.fill(0);
    this.arrUp.fill(0);
    this.free = [];
    for (let i = this.cap - 1; i >= 0; i--) this.free.push(i);
    this.n = 0;
  }

  mark(s: number) {
    if (!this.inBusy[s]) {
      this.inBusy[s] = 1;
      this.busy.push(s);
    }
  }

  /** How many agents a link should hold at this hour (unscaled): q x its travel time, the time at free speed plus
   *  the mean wait at the control at its end (half an assumed red at a signal, a few seconds at a stop). */
  target(l: number, hour: number): number {
    if (!linkActive[l] || linkClosed[l]) return 0;
    if (this.kind === "bike" && N.linkClass[l] === 0) return 0;
    const q = volAt(this.vol, l, hour);
    const v = this.kind === "veh" ? Math.max(3, N.linkSpeed[l] * 0.85) : 4.4;
    const c = N.linkCtrl[l];
    const wait = c === 1 ? 14 : c === 2 || c === 3 ? (this.kind === "veh" ? 5 : 1) : 0;
    return (q * (linkLen[l] / v + wait)) / 3600;
  }

  /** The scale that keeps the expected total under the cap. */
  rescale(hour: number) {
    let dem = 0;
    for (let l = 0; l < N.nLinks; l++) dem += this.target(l, hour);
    this.scale = dem > this.cap * 0.92 ? (this.cap * 0.92) / dem : 1;
    this.oneIn = 1 / this.scale;
  }

  /** The expected total is an estimate (queues hold more): every 10 s, a fleet at its cap draws fewer (1 in N
   *  grows), one well under it draws more again. Flows in metrics() are scaled back up. */
  adapt() {
    if (this.n > this.cap * 0.96) this.scale *= 0.93;
    else if (this.n < this.cap * 0.8 && this.scale < 1) this.scale = Math.min(1, this.scale * 1.04);
    this.oneIn = 1 / this.scale;
  }

  lanePicks(l: number): number {
    const a = N.linkLane0[l];
    const b = N.linkLane0[l + 1];
    if (this.kind === "bike") return a; // bikes keep to the kerb-side lane
    let k = 0;
    for (let j = a; j < b; j++) if (laneOn[j]) k++;
    if (!k) return -1;
    let r = Math.floor(rnd() * k);
    for (let j = a; j < b; j++) if (laneOn[j] && r-- === 0) return j;
    return -1;
  }

  spawn(lane: number, d: number, v: number, t: number, entry: boolean): number {
    const i = this.free.pop();
    if (i == null) return -1;
    const l = laneLink[lane];
    this.alive[i] = 1;
    this.seg[i] = lane;
    this.d[i] = d;
    this.v[i] = v;
    const bike = this.kind === "bike";
    const r = rnd();
    const vk = bike ? 0 : r < 0.86 ? 0 : r < 0.97 ? 2 : 3; // car, van or SUV, truck
    this.vk[i] = vk;
    this.len[i] = bike ? IDM.bike.len : vk === 3 ? 8.5 : vk === 2 ? 5.4 : IDM.veh.len;
    this.v0[i] = bike ? 3.6 + rnd() * 2.2 : Math.max(4, N.linkSpeed[l] * (0.85 + rnd() * 0.25));
    this.v[i] = Math.min(v, this.v0[i]);
    this.exitD[i] = -1;
    this.lat[i] = 0;
    this.hint[i] = N.segStart[lane];
    this.fade[i] = entry ? 1 : 0.01;
    this.dying[i] = 0;
    this.stopT[i] = 0;
    this.cleared[i] = 0;
    this.born[i] = t;
    this.bornLink[i] = entry ? l : -1;
    this.lc[i] = 2 + rnd() * 3;
    this.isNew[i] = 1;
    this.phase[i] = rnd() * 6.283;
    this.next[i] = this.choose(lane, t);
    // insert by position, front first
    const o = this.occ[lane];
    let k = 0;
    while (k < o.length && this.d[o[k]] > d) k++;
    o.splice(k, 0, i);
    this.mark(lane);
    this.count[l]++;
    this.arr[l]++;
    this.n++;
    return i;
  }

  kill(i: number) {
    const s = this.seg[i];
    const o = this.occ[s];
    const k = o.indexOf(i);
    if (k >= 0) o.splice(k, 1);
    if (s < N.seg.turn0) this.count[laneLink[s]]--;
    this.alive[i] = 0;
    this.free.unshift(i); // reused last, so a slot is not refilled in the snapshot it was emptied
    this.n--;
  }

  /** The turn to take at the end of this lane, in proportion to the next street's volume; -1 to leave. */
  choose(lane: number, t: number): number {
    const a = turnsOf0[lane];
    const b = turnsOf0[lane + 1];
    if (a === b) return -1;
    const hour = (t / 3600) % 24;
    let sum = 0;
    const w = CHOICE;
    for (let k = a; k < b; k++) {
      const tr = turnsOf[k];
      const to = N.turnTo[tr];
      const l = laneLink[to];
      let x = 0;
      if (laneOn[to] && !linkClosed[l] && !(this.kind === "bike" && N.linkClass[l] === 0)) {
        // the pack's turn ratio (modelled) for vehicles where it has one, else the next street's volume now
        const ratio = this.kind === "veh" ? N.turnRatio[tr] : -1;
        x = ratio > 0 ? ratio * 1000 : Math.max(1, volAt(this.vol, l, hour)) * (N.turnKind[tr] === 3 ? 0.02 : 1);
        if (!linkActive[l]) x *= 0.5;
      }
      w[k - a] = x;
      sum += x;
    }
    if (sum <= 0) return -1;
    let r = rnd() * sum;
    for (let k = a; k < b; k++) {
      r -= w[k - a];
      if (r <= 0 && w[k - a] > 0) return N.seg.turn0 + turnsOf[k];
    }
    return -1;
  }

  /** IDM acceleration for agent i towards a gap (m) and closing speed dv (m/s). */
  idm(i: number, gap: number, dv: number): number {
    const p = IDM[this.kind];
    const v = this.v[i];
    const s = Math.max(0.1, gap);
    const ss = p.s0 + Math.max(0, v * p.T + (v * dv) / (2 * Math.sqrt(p.a * p.b)));
    const r = v / this.v0[i];
    return p.a * (1 - r * r * r * r - (ss / s) * (ss / s));
  }

  /** The free-road and leader acceleration of agent i, with the stop line. */
  accel(i: number, t: number, front: number): number {
    const s = this.seg[i];
    const d = this.d[i];
    const L = segLen[s];
    let acc = this.idm(i, 1e4, 0);
    // the agent ahead on this segment
    if (front >= 0) {
      const g = this.d[front] - this.len[front] - d;
      acc = Math.min(acc, this.idm(i, g, this.v[i] - this.v[front]));
    } else {
      // ahead on the next one or two segments
      let ahead = L - d;
      let ns = s < N.seg.turn0 ? this.next[i] : N.turnTo[s - N.seg.turn0];
      for (let hop = 0; hop < 2 && ns >= 0 && ahead < 90; hop++) {
        const o = this.occ[ns];
        if (o.length) {
          const j = o[o.length - 1];
          acc = Math.min(acc, this.idm(i, ahead + this.d[j] - this.len[j], this.v[i] - this.v[j]));
          break;
        }
        ahead += segLen[ns];
        ns = ns < N.seg.turn0 ? -1 : N.turnTo[ns - N.seg.turn0];
      }
    }
    // merging inside a junction: another connector into the same lane, further along
    if (s >= N.seg.turn0) {
      const tr = s - N.seg.turn0;
      const to = N.turnTo[tr];
      const rem = L - d;
      let best = -1;
      let bestRem = -1;
      for (let k = mergeOf0[to]; k < mergeOf0[to + 1]; k++) {
        const ss = N.seg.turn0 + mergeOf[k];
        if (ss === s) continue;
        for (const j of this.occ[ss]) {
          const r = segLen[ss] - this.d[j];
          if (r < rem && r > bestRem) {
            bestRem = r;
            best = j;
          }
        }
      }
      if (best >= 0) acc = Math.min(acc, this.idm(i, rem - bestRem - this.len[best], this.v[i] - this.v[best]));
    }
    // the stop line at the end of a lane
    if (s < N.seg.turn0 && this.next[i] >= 0) {
      const l = laneLink[s];
      const c = N.linkCtrl[l];
      const toLine = L - d - 0.5;
      let stop = false;
      if (c === 1 && N.linkSig[l] >= 0) {
        const st = sigState(N.linkSig[l], N.linkGroup[l], t);
        if (st === 2) stop = toLine > -0.5;
        else if (st === 1) {
          const v = this.v[i];
          stop = toLine > (v * v) / (2 * 3.5); // can stop comfortably: does
        }
      } else if ((c === 2 || c === 3) && !this.cleared[i]) {
        if (this.kind === "bike") {
          if (toLine < 6) acc = Math.min(acc, this.v[i] > 2.2 ? -1.5 : acc); // bikes slow and roll through
        } else {
          stop = true;
          if (toLine < 3.5 && this.v[i] < 0.6) {
            this.stopT[i] += DT;
            if (this.stopT[i] > 1.0) {
              this.cleared[i] = 1;
              stop = false;
            }
          }
        }
      }
      if (stop && toLine < 80) acc = Math.min(acc, this.idm(i, Math.max(0.1, toLine + 2.0), this.v[i]));
    }
    // parking here: slow to a stop at exitD
    if (this.exitD[i] >= 0) acc = Math.min(acc, this.idm(i, Math.max(0.1, this.exitD[i] - d + 2.0), this.v[i]));
    return Math.max(-8, acc);
  }

  step(t: number) {
    const turn0 = N.seg.turn0;
    const minute = Math.floor(t / 60);
    if (minute !== this.binMin) {
      if (this.binMin >= 0 && minute - this.binMin < 15)
        for (let m = this.binMin + 1; m <= minute; m++) for (let l = 0; l < N.nLinks; l++) this.bins[l * 15 + (m % 15)] = 0;
      else this.bins.fill(0);
      this.binsFilled = this.binMin < 0 ? 0 : Math.min(15, this.binsFilled + (minute - this.binMin));
      this.binMin = minute;
    }
    const moved: number[] = MOVED;
    moved.length = 0;
    const busy = this.busy;
    for (let b = 0; b < busy.length; b++) {
      const s = busy[b];
      const o = this.occ[s];
      for (let k = 0; k < o.length; k++) {
        const i = o[k];
        if (this.dying[i]) {
          this.v[i] = 0;
          this.fade[i] -= DT / 0.8;
          continue;
        }
        if (this.fade[i] < 1) this.fade[i] = Math.min(1, this.fade[i] + DT / 0.8);
        const a = this.accel(i, t, k > 0 ? o[k - 1] : -1);
        const v = this.v[i];
        const nv = Math.max(0, v + a * DT);
        const dd = Math.max(0, v * DT + 0.5 * a * DT * DT);
        this.d[i] += nv === 0 ? Math.min(dd, v * DT) : dd;
        this.v[i] = nv;
        this.brake[i] = a < -1.2 || (nv < 0.3 && v < 0.3) ? 1 : 0;
        if (this.lat[i] !== 0) {
          const e = this.lat[i] * Math.min(1, DT / 1.4) * 2;
          this.lat[i] = Math.abs(this.lat[i]) < 0.03 ? 0 : this.lat[i] - e;
        }
        this.phase[i] = (this.phase[i] + (nv * DT) / 0.32) % 6.2832;
        if (this.exitD[i] >= 0 && this.d[i] >= this.exitD[i] - 0.5 && nv < 0.5) this.dying[i] = 1;
        if (this.d[i] >= segLen[s]) moved.push(i);
      }
    }
    // to the next segment
    for (const i of moved) {
      if (!this.alive[i]) continue;
      let s = this.seg[i];
      while (this.alive[i] && this.d[i] >= segLen[s]) {
        const over = this.d[i] - segLen[s];
        let ns: number;
        if (s < turn0) {
          const l = laneLink[s];
          if (this.kind === "veh") this.bins[l * 15 + (Math.floor(t / 60) % 15)]++;
          ns = this.next[i];
          if (ns < 0) {
            // leaving at the network's edge (or a dead end): a journey ends
            if (this.kind === "veh" && this.bornLink[i] >= 0 && N.linkGateOut[l]) {
              this.journeys.push({ from: this.bornLink[i], to: l, s: t - this.born[i] });
              if (this.journeys.length > 600) this.journeys.splice(0, 100);
            }
            this.kill(i);
            break;
          }
        } else {
          ns = N.turnTo[s - turn0];
          const l = laneLink[ns];
          if (!linkActive[l] || linkClosed[l] || !laneOn[ns]) {
            this.kill(i);
            break;
          }
        }
        // move between the occupancy lists (the agent was the front one)
        const o = this.occ[s];
        const k = o.indexOf(i);
        if (k >= 0) o.splice(k, 1);
        if (s < turn0) this.count[laneLink[s]]--;
        this.occ[ns].push(i);
        this.mark(ns);
        this.seg[i] = ns;
        this.d[i] = over;
        this.hint[i] = N.segStart[ns];
        if (ns < turn0) {
          const l = laneLink[ns];
          this.count[l]++;
          this.cleared[i] = 0;
          this.stopT[i] = 0;
          this.next[i] = this.choose(ns, t);
          this.exitD[i] = -1;
          this.arr[l]++;
          this.arrUp[l]++;
          // a street receiving more than its hour's volume from upstream: this one parks somewhere along it
          const hour = (t / 3600) % 24;
          const q = volAt(this.vol, l, hour) * this.scale;
          const rate = (this.arrUp[l] / ARR_TAU) * 3600;
          if (rate > q * 1.1 && rnd() < (rate - q) / rate) this.exitD[i] = segLen[ns] * (0.3 + rnd() * 0.6);
          if (this.kind === "veh") this.v0[i] = Math.max(4, N.linkSpeed[l] * (0.85 + rnd() * 0.25));
        }
        s = ns;
      }
    }
    // the dead and the faded
    for (let i = 0; i < this.cap; i++) if (this.alive[i] && this.dying[i] && this.fade[i] <= 0) this.kill(i);
    // keep each list front first (overtaking is impossible within a lane, but spawns and merges insert)
    let w = 0;
    for (let b = 0; b < busy.length; b++) {
      const s = busy[b];
      const o = this.occ[s];
      if (!o.length) {
        this.inBusy[s] = 0;
        continue;
      }
      busy[w++] = s;
      for (let k = 1; k < o.length; k++) {
        const x = o[k];
        let j = k - 1;
        while (j >= 0 && this.d[o[j]] < this.d[x]) {
          o[j + 1] = o[j];
          j--;
        }
        o[j + 1] = x;
      }
    }
    busy.length = w;
  }

  /** Simplified MOBIL: change to a neighbouring lane of the same street when it is clearly better and safe. */
  laneChanges(t: number) {
    if (this.kind !== "veh") return;
    const pol = 0.3;
    const thr = 0.25;
    const bSafe = 3.5;
    for (let i = 0; i < this.cap; i++) {
      if (!this.alive[i] || this.dying[i]) continue;
      this.lc[i] -= DT;
      if (this.lc[i] > 0) continue;
      this.lc[i] = 1.0 + rnd() * 0.6;
      const s = this.seg[i];
      if (s >= N.seg.turn0) continue;
      const l = laneLink[s];
      const a0 = N.linkLane0[l];
      const n = N.linkLane0[l + 1] - a0;
      if (n < 2 || segLen[s] - this.d[i] < 25 || this.d[i] < 5) continue;
      const nt = this.next[i];
      const toLink = nt >= 0 ? laneLink[N.turnTo[nt - N.seg.turn0]] : -1;
      const own = this.occ[s];
      const k = own.indexOf(i);
      const aNow = this.accel(i, t, k > 0 ? own[k - 1] : -1);
      for (let dir = 1; dir >= -1; dir -= 2) {
        const ts = s + dir;
        if (ts < a0 || ts >= a0 + n || !laneOn[ts]) continue;
        // the new lane must still lead to the chosen street
        let tn = -1;
        if (toLink >= 0) {
          for (let q = turnsOf0[ts]; q < turnsOf0[ts + 1]; q++) if (laneLink[N.turnTo[turnsOf[q]]] === toLink) tn = N.seg.turn0 + turnsOf[q];
          if (tn < 0) continue;
        }
        const d2 = (this.d[i] * segLen[ts]) / segLen[s];
        const o = this.occ[ts];
        let lead = -1;
        let fol = -1;
        for (const j of o) {
          if (this.d[j] >= d2) lead = j;
          else {
            fol = j;
            break;
          }
        }
        // room, and the new follower need not brake hard
        if (lead >= 0 && this.d[lead] - this.len[lead] - d2 < 3) continue;
        if (fol >= 0 && d2 - this.len[i] - this.d[fol] < 3) continue;
        let folNew = 0;
        let folOld = 0;
        if (fol >= 0) {
          const v = this.v[fol];
          const save = this.v[i];
          folNew = this.idm(fol, d2 - this.len[i] - this.d[fol], v - save);
          folOld = lead >= 0 ? this.idm(fol, this.d[lead] - this.len[lead] - this.d[fol], v - this.v[lead]) : this.idm(fol, 1e4, 0);
          if (folNew < -bSafe) continue;
        }
        const aNew = lead >= 0 ? this.idm(i, this.d[lead] - this.len[lead] - d2, this.v[i] - this.v[lead]) : this.idm(i, 1e4, 0);
        const keepRight = dir === -1 ? 0.1 : -0.1; // a small bias to the kerb side lanes
        if (aNew - aNow + pol * (folNew - folOld) + keepRight <= thr) continue;
        // change
        own.splice(k, 1);
        let p = 0;
        while (p < o.length && this.d[o[p]] > d2) p++;
        o.splice(p, 0, i);
        this.mark(ts);
        this.seg[i] = ts;
        this.d[i] = d2;
        this.hint[i] = N.segStart[ts];
        this.lat[i] += dir === 1 ? 3.0 : -3.0; // lane dir+1 is to the left: the old lane lies to the right
        if (tn >= 0) this.next[i] = tn;
        this.lc[i] = 4 + rnd() * 3;
        break;
      }
    }
  }

  /** Streets short of their hour's agents gain one; entries at the edge at the street's rate. Every second. */
  /** Each street receives its hour's volume: where fewer arrive from upstream than the volume, vehicles join near
   *  its start (from the network's edge, a side street, a garage or the kerb) at the shortfall's rate; where more
   *  arrive from upstream, some park (on entry, above). Every second per link (a tenth of the links each step). */
  balance(t: number, sub: number) {
    const hour = (t / 3600) % 24;
    const decay = Math.exp(-1 / ARR_TAU);
    for (let l = sub; l < N.nLinks; l += 10) {
      this.arr[l] *= decay;
      this.arrUp[l] *= decay;
      if (!linkActive[l] || linkClosed[l]) continue;
      const q = volAt(this.vol, l, hour) * this.scale;
      if (this.kind === "bike" && q < 0.5) continue;
      // join at the shortfall of what comes from upstream (not of all arrivals: that would settle half way)
      const rate = (this.arrUp[l] / ARR_TAU) * 3600;
      const p = Math.max(0, q - rate) / 3600;
      if (!(rnd() < p)) continue;
      const lane = this.lanePicks(l);
      if (lane < 0) continue;
      const o = this.occ[lane];
      const last = o.length ? o[o.length - 1] : -1;
      const room = last < 0 || this.d[last] - this.len[last] > 8;
      if (!room) continue;
      const edge = linkEntry[l] === 1;
      this.spawn(lane, 0, edge ? (last < 0 ? 12 : Math.min(this.v[last], 10)) : Math.min(4, last < 0 ? 4 : this.v[last]), t, edge);
    }
  }

  /** Fill the streets at once (a jump of the clock): each link its hour's share, spaced along its lanes. */
  seed(t: number) {
    this.clear();
    const hour = (t / 3600) % 24;
    this.rescale(hour);
    for (let l = 0; l < N.nLinks; l++) {
      this.arr[l] = ((volAt(this.vol, l, hour) * this.scale) / 3600) * ARR_TAU;
      this.arrUp[l] = linkEntry[l] ? 0 : this.arr[l] * 0.7; // a first guess, learnt within minutes
      const tg = this.target(l, hour) * this.scale;
      let n = Math.floor(tg) + (rnd() < tg - Math.floor(tg) ? 1 : 0);
      if (!n) continue;
      const a = N.linkLane0[l];
      const b = this.kind === "bike" ? a + 1 : N.linkLane0[l + 1];
      for (let tries = 0; n > 0 && tries < n * 4; tries++) {
        const lane = a + Math.floor(rnd() * (b - a));
        if (!laneOn[lane]) continue;
        const L = segLen[lane];
        const d = L * rnd();
        let ok = true;
        for (const j of this.occ[lane]) if (Math.abs(this.d[j] - d) < 10) ok = false;
        if (!ok) continue;
        const i = this.spawn(lane, d, 0, t, true);
        if (i < 0) return;
        this.v[i] = this.v0[i] * 0.6;
        n--;
      }
    }
  }

  write(buf: Float32Array, kindBase: number, base = 0): number {
    let used = 0;
    const turn0 = N.seg.turn0;
    for (let i = 0; i < this.cap; i++) {
      const o = (base + i) * STRIDE;
      if (!this.alive[i]) {
        buf[o + 4] = -1;
        continue;
      }
      const s = this.seg[i];
      this.hint[i] = at(s, Math.min(this.d[i], segLen[s]), this.hint[i]);
      let lat = this.lat[i];
      if (this.kind === "bike") {
        const l = s < turn0 ? laneLink[s] : laneLink[N.turnTo[s - turn0]];
        lat += linkBikeNow[l] >= 3 ? 1.6 : 1.0;
      }
      const h = P[3];
      // right of the heading: (-cos h, sin h) in (x, z)
      buf[o] = P[0] - Math.cos(h) * lat;
      buf[o + 1] = P[1];
      buf[o + 2] = P[2] + Math.sin(h) * lat;
      buf[o + 3] = h;
      buf[o + 4] = kindBase + this.vk[i];
      buf[o + 5] = this.phase[i];
      buf[o + 6] = (this.brake[i] ? FLAG_BRAKE : 0) | (this.isNew[i] ? FLAG_NEW : 0);
      buf[o + 7] = Math.max(0, Math.min(1, this.fade[i]));
      this.isNew[i] = 0;
      used = base + i + 1;
    }
    return used;
  }
}
const CHOICE = new Float64Array(64);
const ARR_TAU = 300; // s, the memory of a link's arrival rate
const MOVED: number[] = [];

// ---------------------------------------------------------------- people
class Walkers {
  cap: number;
  alive: Uint8Array;
  e: Int32Array;
  dir: Int8Array;
  d: Float32Array;
  v: Float32Array;
  side: Float32Array;
  left: Float32Array;
  wait: Float32Array; // waiting until (sim s); -1 not waiting
  waitSig: Int32Array;
  waitGroup: Uint8Array;
  phase: Float32Array;
  fade: Float32Array;
  dying: Uint8Array;
  hint: Int32Array;
  vk: Uint8Array;
  isNew: Uint8Array;
  free: number[] = [];
  n = 0;
  scale = 1;
  oneIn = 1;
  goal = 0;
  cdf = new Float64Array(0);
  cdfHour = -1;

  constructor(cap: number) {
    this.cap = cap;
    this.alive = new Uint8Array(cap);
    this.e = new Int32Array(cap);
    this.dir = new Int8Array(cap);
    this.d = new Float32Array(cap);
    this.v = new Float32Array(cap);
    this.side = new Float32Array(cap);
    this.left = new Float32Array(cap);
    this.wait = new Float32Array(cap);
    this.waitSig = new Int32Array(cap);
    this.waitGroup = new Uint8Array(cap);
    this.phase = new Float32Array(cap);
    this.fade = new Float32Array(cap);
    this.dying = new Uint8Array(cap);
    this.hint = new Int32Array(cap);
    this.vk = new Uint8Array(cap);
    this.isNew = new Uint8Array(cap);
    for (let i = cap - 1; i >= 0; i--) this.free.push(i);
  }

  clear() {
    this.alive.fill(0);
    this.free = [];
    for (let i = this.cap - 1; i >= 0; i--) this.free.push(i);
    this.n = 0;
  }

  /** People on the ways at this hour: sum of q x length / (walking speed x 3600), and where to place new ones. */
  plan(hour: number) {
    const nW = N.nWalk;
    if (this.cdf.length !== nW) this.cdf = new Float64Array(nW);
    let dem = 0;
    for (let e = 0; e < nW; e++) {
      const x = N.walkKind[e] === 1 ? 0 : (volAt(N.volPed, e, hour) * walkLen[e]) / (1.35 * 3600);
      dem += x;
      this.cdf[e] = dem;
    }
    this.scale = dem > this.cap * 0.92 ? (this.cap * 0.92) / dem : 1;
    this.oneIn = 1 / this.scale;
    this.goal = dem * this.scale;
    this.cdfHour = hour;
  }

  spawnOne(t: number, fresh: boolean) {
    const i = this.free.pop();
    if (i == null) return;
    const tot = this.cdf[this.cdf.length - 1];
    if (!(tot > 0)) {
      this.free.push(i);
      return;
    }
    const r = rnd() * tot;
    let lo = 0;
    let hi = this.cdf.length - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (this.cdf[m] < r) lo = m + 1;
      else hi = m;
    }
    this.alive[i] = 1;
    this.e[i] = lo;
    this.dir[i] = rnd() < 0.5 ? 1 : -1;
    this.d[i] = rnd() * walkLen[lo];
    this.v[i] = 1.15 + rnd() * 0.4;
    this.side[i] = 0.35 + rnd() * 0.9;
    this.left[i] = 150 + rnd() * 650;
    this.wait[i] = -1;
    this.phase[i] = rnd() * 6.283;
    this.fade[i] = fresh ? 1 : 0.01;
    this.dying[i] = 0;
    this.hint[i] = N.segStart[N.seg.walk0 + lo];
    this.vk[i] = Math.floor(rnd() * 8);
    this.isNew[i] = 1;
    this.n++;
    void t;
  }

  kill(i: number) {
    this.alive[i] = 0;
    this.free.unshift(i);
    this.n--;
  }

  seed(t: number) {
    this.clear();
    this.plan((t / 3600) % 24);
    const n = Math.min(this.cap, Math.round(this.goal));
    for (let k = 0; k < n; k++) this.spawnOne(t, true);
  }

  /** At a node: the next way, by the hour's pedestrian volume, not straight back unless it is a dead end. */
  onward(i: number, t: number) {
    const e = this.e[i];
    const node = this.dir[i] > 0 ? N.walkV[e] : N.walkU[e];
    this.left[i] -= walkLen[e];
    if (N.walkNodeGate[node] || this.left[i] <= 0) {
      this.dying[i] = 1;
      return;
    }
    const a = walkAdj0[node];
    const b = walkAdj0[node + 1];
    const hour = (t / 3600) % 24;
    let sum = 0;
    for (let k = a; k < b; k++) {
      const ne = walkAdj[k] >> 1;
      const w = ne === e ? 0 : Math.max(1, volAt(N.volPed, ne, hour));
      CHOICE[k - a] = w;
      sum += w;
    }
    let pick = e;
    let start = this.dir[i] > 0 ? 1 : 0; // turn back: the end we arrived at
    if (sum > 0) {
      let r = rnd() * sum;
      for (let k = a; k < b; k++) {
        r -= CHOICE[k - a];
        if (r <= 0 && CHOICE[k - a] > 0) {
          pick = walkAdj[k] >> 1;
          start = walkAdj[k] & 1;
          break;
        }
      }
    }
    this.e[i] = pick;
    this.dir[i] = start === 0 ? 1 : -1;
    this.d[i] = 0;
    this.hint[i] = N.segStart[N.seg.walk0 + pick];
    // a crossing: wait for the walk phase, or a short gap where there is no signal
    if (N.walkKind[pick] === 1) {
      if (N.walkSig[pick] >= 0) {
        this.waitSig[i] = N.walkSig[pick];
        this.waitGroup[i] = N.walkGroup[pick];
        this.wait[i] = walkOk(this.waitSig[i], this.waitGroup[i], t) ? -1 : 1e9;
      } else this.wait[i] = rnd() < 0.5 ? t + 0.5 + rnd() * 3 : -1;
    }
  }

  step(t: number) {
    for (let i = 0; i < this.cap; i++) {
      if (!this.alive[i]) continue;
      if (this.dying[i]) {
        this.fade[i] -= DT / 0.8;
        if (this.fade[i] <= 0) this.kill(i);
        continue;
      }
      if (this.fade[i] < 1) this.fade[i] = Math.min(1, this.fade[i] + DT / 0.8);
      if (this.wait[i] >= 0) {
        if (this.wait[i] >= 1e9 ? walkOk(this.waitSig[i], this.waitGroup[i], t) : t >= this.wait[i]) this.wait[i] = -1;
        else continue;
      }
      const v = this.v[i];
      this.d[i] += v * DT;
      this.phase[i] = (this.phase[i] + (v * DT * Math.PI) / 0.72) % 6.2832;
      let guard = 0;
      while (this.d[i] >= walkLen[this.e[i]] && !this.dying[i] && guard++ < 4) {
        const over = this.d[i] - walkLen[this.e[i]];
        this.onward(i, t);
        this.d[i] = over;
        if (this.wait[i] >= 0) {
          this.d[i] = 0;
          break;
        }
      }
      if (this.dying[i]) this.d[i] = Math.min(this.d[i], walkLen[this.e[i]]);
    }
  }

  balance(t: number) {
    const hour = (t / 3600) % 24;
    if (Math.abs(hour - this.cdfHour) > 1 / 60) this.plan(hour);
    // a few new walkers a second where the hour wants more (people leaving buildings)
    const short = this.goal - this.n;
    for (let k = 0; k < Math.min(12, short); k++) this.spawnOne(t, false);
  }

  write(buf: Float32Array): number {
    let used = 0;
    const w0 = N.seg.walk0;
    for (let i = 0; i < this.cap; i++) {
      const o = i * STRIDE;
      if (!this.alive[i]) {
        buf[o + 4] = -1;
        continue;
      }
      const e = this.e[i];
      const L = walkLen[e];
      const d = Math.min(L, Math.max(0, this.d[i]));
      this.hint[i] = at(w0 + e, this.dir[i] > 0 ? d : L - d, this.hint[i]);
      let h = P[3];
      if (this.dir[i] < 0) h += Math.PI;
      const side = this.side[i];
      buf[o] = P[0] - Math.cos(h) * side;
      buf[o + 1] = P[1];
      buf[o + 2] = P[2] + Math.sin(h) * side;
      buf[o + 3] = h;
      buf[o + 4] = this.vk[i];
      buf[o + 5] = this.wait[i] >= 0 ? 0 : this.phase[i];
      buf[o + 6] = this.isNew[i] ? FLAG_NEW : 0;
      buf[o + 7] = Math.max(0, Math.min(1, this.fade[i]));
      this.isNew[i] = 0;
      used = i + 1;
    }
    return used;
  }
}

// ---------------------------------------------------------------- SEPTA buses by the schedule
class Buses {
  slotOf = new Map<number, number>();
  free: number[] = [];
  hint: Int32Array;
  n = 0;
  constructor() {
    for (let i = BUS_SLOTS - 1; i >= 0; i--) this.free.push(i);
    this.hint = new Int32Array(BUS_SLOTS);
  }
  write(buf: Float32Array, base: number, t: number): { used: number; n: number } {
    const live = new Set<number>();
    for (let k = 0; k < N.nTrips; k++) {
      if (N.tripDays.length && !(N.tripDays[k] & dayBits)) continue;
      let tt = t;
      if (tt < busT0[k] && tt + DAY <= busT1[k]) tt += DAY; // after-midnight trips (times past 24:00)
      if (tt < busT0[k] || tt > busT1[k]) continue;
      // the distance along the route now, between the stops either side
      const a = N.tripStop0[k];
      const b = N.tripStop0[k + 1];
      let j = a;
      while (j < b - 2 && N.stopT[j + 1] <= tt) j++;
      const t0 = N.stopT[j];
      const t1 = N.stopT[j + 1];
      const f = t1 > t0 ? Math.min(1, Math.max(0, (tt - t0 - 12) / Math.max(1, t1 - t0 - 12))) : 0; // ~12 s at a stop
      const sd = N.stopD[j] + (N.stopD[j + 1] - N.stopD[j]) * (f * f * (3 - 2 * f));
      // to metres along the shape: the shape's own distances
      const s = N.seg.bus0 + N.tripShape[k];
      const pa = N.segStart[s];
      const pb = N.segStart[s + 1];
      if (sd < N.shapeD[pa] || sd > N.shapeD[pb - 1]) continue;
      let i = pa;
      while (i < pb - 2 && N.shapeD[i + 1] < sd) i++;
      const span = N.shapeD[i + 1] - N.shapeD[i];
      const g = span > 0 ? (sd - N.shapeD[i]) / span : 0;
      const dm = cum[i] + (cum[i + 1] - cum[i]) * g;
      live.add(k);
      let slot = this.slotOf.get(k);
      let fresh = false;
      if (slot == null) {
        slot = this.free.pop();
        if (slot == null) continue;
        this.slotOf.set(k, slot);
        this.hint[slot] = pa;
        fresh = true;
      }
      this.hint[slot] = at(s, dm, this.hint[slot]);
      const o = (base + slot) * STRIDE;
      const h = P[3];
      const lat = 1.6; // the kerb-side lane
      buf[o] = P[0] - Math.cos(h) * lat;
      buf[o + 1] = P[1];
      buf[o + 2] = P[2] + Math.sin(h) * lat;
      buf[o + 3] = h;
      buf[o + 4] = 1; // bus
      buf[o + 5] = N.tripRoute[k];
      buf[o + 6] = (fresh ? FLAG_NEW : 0) | (f <= 0 || f >= 1 ? FLAG_BRAKE : 0);
      buf[o + 7] = 1;
    }
    for (const [k, slot] of this.slotOf) {
      if (live.has(k)) continue;
      this.slotOf.delete(k);
      this.free.unshift(slot);
    }
    let used = 0;
    for (const slot of this.slotOf.values()) used = Math.max(used, slot + 1);
    this.n = this.slotOf.size;
    return { used: used ? base + used : 0, n: this.n };
  }
}

// ---------------------------------------------------------------- flow mode (stateless)
type FlowSet = {
  seg: Int32Array; // segment of each candidate
  off: Float32Array; // its place on the ring, m
  speed: Float32Array; // m/s along the segment (negative: walking the other way)
  h: Float32Array; // its hash (shows when under the density)
  lat: Float32Array;
  owner: Int32Array; // link (veh, bike) or walkway (ped)
  slot: Int32Array; // -1 hidden
  prevS: Float32Array;
  hint: Int32Array;
  gap: number;
  free: number[];
  cap: number;
};

class Flow {
  veh!: FlowSet;
  bike!: FlowSet;
  ped!: FlowSet;
  oneIn = { veh: 1, ped: 1, bike: 1 };
  built = false;

  build(caps: Caps) {
    const mk = (cands: { seg: number; off: number; speed: number; lat: number; owner: number }[], gap: number, cap: number): FlowSet => {
      const n = cands.length;
      const f: FlowSet = {
        seg: new Int32Array(n),
        off: new Float32Array(n),
        speed: new Float32Array(n),
        h: new Float32Array(n),
        lat: new Float32Array(n),
        owner: new Int32Array(n),
        slot: new Int32Array(n).fill(-1),
        prevS: new Float32Array(n),
        hint: new Int32Array(n),
        gap,
        free: [],
        cap,
      };
      cands.forEach((c, i) => {
        f.seg[i] = c.seg;
        f.off[i] = c.off;
        f.speed[i] = c.speed;
        f.h[i] = hash2(c.seg, i * 7 + 3);
        f.lat[i] = c.lat;
        f.owner[i] = c.owner;
        f.hint[i] = N.segStart[c.seg];
      });
      for (let i = cap - 1; i >= 0; i--) f.free.push(i);
      return f;
    };
    const veh: Parameters<typeof mk>[0] = [];
    const bike: Parameters<typeof mk>[0] = [];
    for (let l = 0; l < N.nLinks; l++) {
      if (!linkActive[l]) continue;
      const sp = Math.max(3, N.linkSpeed[l] * 0.75);
      for (let s = N.linkLane0[l]; s < N.linkLane0[l + 1]; s++) {
        const L = segLen[s];
        const n = Math.floor(L / 9);
        for (let j = 0; j < n; j++) veh.push({ seg: s, off: j * 9 + hash2(s, j) * 4, speed: sp * (0.9 + 0.2 * hash2(j, s)), lat: 0, owner: l });
      }
      const s0 = N.linkLane0[l];
      const n = Math.floor(segLen[s0] / 14);
      if (N.linkClass[l] !== 0) for (let j = 0; j < n; j++) bike.push({ seg: s0, off: j * 14 + hash2(j, s0) * 6, speed: 4.4, lat: N.linkBike[l] >= 3 ? 1.6 : 1.0, owner: l });
    }
    const ped: Parameters<typeof mk>[0] = [];
    for (let e = 0; e < N.nWalk; e++) {
      const s = N.seg.walk0 + e;
      const L = segLen[s];
      const n = Math.floor(L / 3.5);
      for (let j = 0; j < n; j++) {
        const back = hash2(e, j + 11) < 0.5;
        ped.push({ seg: s, off: j * 3.5 + hash2(j, e) * 2, speed: (back ? -1 : 1) * (1.15 + 0.4 * hash2(e, j)), lat: 0.35 + 0.9 * hash2(j + 5, e), owner: e });
      }
    }
    this.veh = mk(veh, 9, caps.veh);
    this.bike = mk(bike, 14, caps.bike);
    this.ped = mk(ped, 3.5, caps.ped);
    this.built = true;
  }

  /** Density as the share of candidates shown: q / (v x 3600) agents per metre, times the candidate gap. */
  private cache = new Map<string, { hour: number; out: Float32Array }>();
  shares(f: FlowSet, vol: Float32Array, hour: number, perLane: boolean, kind: "veh" | "bike" | "ped"): Float32Array {
    const c = this.cache.get(kind);
    if (c && Math.abs(c.hour - hour) < 0.01 && c.out.length === f.seg.length) return c.out;
    const out = c && c.out.length === f.seg.length ? c.out : new Float32Array(f.seg.length);
    out.fill(0);
    this.cache.set(kind, { hour, out });
    let expected = 0;
    for (let i = 0; i < f.seg.length; i++) {
      const o = f.owner[i];
      if (kind !== "ped" && linkClosed[o]) continue;
      if (kind === "veh" && !laneOn[f.seg[i]]) continue;
      const q = volAt(vol, o, hour);
      const lanes = perLane ? N.linkLane0[o + 1] - N.linkLane0[o] : 1;
      // agents per metre: q x travel time / length (with the mean wait at the street's end, as the live mode)
      const L = segLen[f.seg[i]];
      const ctl = kind === "ped" ? 0 : N.linkCtrl[o];
      const wait = ctl === 1 ? 14 : ctl === 2 || ctl === 3 ? (kind === "veh" ? 5 : 1) : 0;
      const share = ((q / lanes) * (L / Math.abs(f.speed[i]) + wait) / 3600 / L) * f.gap;
      out[i] = share;
      expected += Math.min(1, share);
    }
    const sc = expected > f.cap * 0.95 ? (f.cap * 0.95) / expected : 1;
    this.oneIn[kind] = 1 / sc;
    for (let i = 0; i < out.length; i++) out[i] *= sc;
    return out;
  }

  write(f: FlowSet, buf: Float32Array, share: Float32Array, wall: number, kindBase: (i: number) => number, phaseOn: boolean, base = 0): { used: number; n: number } {
    let n = 0;
    let used = 0;
    for (let i = 0; i < f.seg.length; i++) {
      const show = f.h[i] < share[i];
      if (!show) {
        if (f.slot[i] >= 0) {
          buf[(base + f.slot[i]) * STRIDE + 4] = -1;
          f.free.unshift(f.slot[i]);
          f.slot[i] = -1;
        }
        continue;
      }
      let fresh = false;
      if (f.slot[i] < 0) {
        const sl = f.free.pop();
        if (sl == null) continue;
        f.slot[i] = sl;
        fresh = true;
      }
      const s = f.seg[i];
      const L = segLen[s];
      let pos = (f.off[i] + f.speed[i] * wall) % L;
      if (pos < 0) pos += L;
      if (Math.abs(pos - f.prevS[i]) > L * 0.5) fresh = true; // wrapped round
      f.prevS[i] = pos;
      f.hint[i] = at(s, pos, f.hint[i]);
      let h = P[3];
      if (f.speed[i] < 0) h += Math.PI;
      const o = (base + f.slot[i]) * STRIDE;
      const lat = f.lat[i];
      buf[o] = P[0] - Math.cos(h) * lat;
      buf[o + 1] = P[1];
      buf[o + 2] = P[2] + Math.sin(h) * lat;
      buf[o + 3] = h;
      buf[o + 4] = kindBase(i);
      buf[o + 5] = phaseOn ? ((Math.abs(f.speed[i]) * wall) / 0.23 + i) % 6.2832 : 0;
      buf[o + 6] = fresh ? FLAG_NEW : 0;
      // fade at the ends of the ring, so the wrap does not pop
      buf[o + 7] = Math.min(1, pos / 4, (L - pos) / 4);
      n++;
      used = Math.max(used, base + f.slot[i] + 1);
    }
    return { used, n };
  }

  clearSlots() {
    this.cache.clear();
    for (const f of [this.veh, this.bike, this.ped]) {
      if (!f) continue;
      f.slot.fill(-1);
      f.free = [];
      for (let i = f.cap - 1; i >= 0; i--) f.free.push(i);
    }
  }
}

// ---------------------------------------------------------------- the loop
let cars: LaneFleet | null = null;
let bikes: LaneFleet | null = null;
let people: Walkers | null = null;
let buses: Buses | null = null;
const flow = new Flow();
let caps: Caps = { ...DEFAULT_CAPS };
let show: Show = { veh: true, ped: true, bike: true, bus: true };
let mode: "sim" | "flow" = "sim";
let speed = 0;
let dayBits = 1; // the schedule's day: 1 weekday, 2 Saturday, 4 Sunday
let simT = 12 * 3600;
let wall = 0;
let lastReal = 0;
let acc = 0;
let seq = 0;
let stepMs = 0;
let steps = 0;
let lastMode: "sim" | "flow" | null = null;
let pool: ArrayBuffer[] = [];
/** Per-part step timings, ms (set self.__mobilityProf = {} before init; tests only). */
const PROF = (self as unknown as { __mobilityProf?: Record<string, number> }).__mobilityProf ?? null;
let timer = 0;
let dirty = true;

function buffer(n: number): Float32Array {
  const bytes = n * 4;
  const k = pool.findIndex((b) => b.byteLength === bytes);
  if (k >= 0) return new Float32Array(pool.splice(k, 1)[0]);
  return new Float32Array(n);
}

function reseed(t: number) {
  seed = (Math.floor(t) * 2654435761) | 0;
  cars = new LaneFleet("veh", caps.veh);
  bikes = new LaneFleet("bike", caps.bike);
  people = new Walkers(caps.ped);
  buses = buses ?? new Buses();
  cars.seed(t);
  bikes.seed(t);
  people.seed(t);
  // a short warm-up, so queues form at the lights before the first picture
  for (let k = 0; k < 120; k++) simStep(t - 12 + k * DT, false);
  simT = t;
}

function simStep(t: number, timed = true) {
  const t0 = timed ? performance.now() : 0;
  if (!cars || !bikes || !people) return;
  const T = PROF ? performance.now : null;
  let a = T ? T.call(performance) : 0;
  const lap = (k: string) => {
    if (!T) return;
    const b = T.call(performance);
    PROF![k] = (PROF![k] ?? 0) + b - a;
    a = b;
  };
  if (show.veh) {
    cars.step(t);
    lap("cars.step");
    cars.laneChanges(t);
    lap("cars.lc");
  }
  if (show.bike) bikes.step(t);
  lap("bikes");
  if (show.ped) people.step(t);
  lap("people");
  // once a second, the balance (a tenth of the links each step)
  const sub = steps % 10;
  if (show.veh) cars.balance(t, sub);
  if (show.bike) bikes.balance(t, sub);
  if (show.ped && sub === 0) people.balance(t);
  if (sub === 0 && steps % 100 === 0) {
    cars.adapt();
    bikes.adapt();
  }
  lap("balance");
  steps++;
  if (timed) {
    const ms = performance.now() - t0;
    stepMs = stepMs ? stepMs * 0.95 + ms * 0.05 : ms;
  }
}

function tick() {
  timer = 0;
  if (!N) return;
  const now = performance.now();
  const dtReal = lastReal ? Math.min(0.5, (now - lastReal) / 1000) : TICK_MS / 1000;
  lastReal = now;
  wall += dtReal;
  let changed = dirty;
  dirty = false;
  if (mode === "sim") {
    if (lastMode !== "sim" || !cars) {
      flow.clearSlots();
      reseed(simT);
      changed = true;
    }
    if (speed > 0) {
      acc += dtReal * speed;
      let n = 0;
      while (acc >= DT && n < MAX_STEPS) {
        simStep(simT);
        simT = (simT + DT) % DAY;
        acc -= DT;
        n++;
      }
      if (n === MAX_STEPS) acc = 0;
      if (n) changed = true;
    }
  } else {
    if (!flow.built) flow.build(caps);
    if (lastMode !== "flow") {
      flow.clearSlots();
      changed = true;
    }
    changed = true; // flow agents always move (at the street's speed, whatever the clock does)
  }
  lastMode = mode;
  if (changed) snapshot();
  schedule();
}

function schedule() {
  if (!timer) timer = setTimeout(tick, TICK_MS) as unknown as number;
}

function snapshot() {
  const vehN = (caps.veh + BUS_SLOTS) * STRIDE;
  const veh = buffer(vehN);
  const ped = buffer(caps.ped * STRIDE);
  const bike = buffer(caps.bike * STRIDE);
  veh.fill(-1); // kind -1 everywhere (other fields are overwritten where used)
  ped.fill(-1);
  bike.fill(-1);
  const used = { veh: 0, ped: 0, bike: 0, bus: 0 };
  const alive = { veh: 0, ped: 0, bike: 0, bus: 0 };
  let oneIn = { veh: 1, ped: 1, bike: 1 };
  const t0 = performance.now();
  if (mode === "sim" && cars && bikes && people) {
    if (show.veh) {
      used.veh = cars.write(veh, 0, BUS_SLOTS);
      alive.veh = cars.n;
    }
    if (show.bike) {
      used.bike = bikes.write(bike, 0);
      alive.bike = bikes.n;
    }
    if (show.ped) {
      used.ped = people.write(ped);
      alive.ped = people.n;
    }
    oneIn = { veh: cars.oneIn, ped: people.oneIn, bike: bikes.oneIn };
  } else if (flow.built) {
    const hour = (simT / 3600) % 24;
    if (show.veh) {
      const sh = flow.shares(flow.veh, N.volVeh, hour, true, "veh");
      const r = flow.write(flow.veh, veh, sh, wall, (i) => (hash2(i, 5) < 0.86 ? 0 : hash2(i, 6) < 0.8 ? 2 : 3), false, BUS_SLOTS);
      used.veh = r.used;
      alive.veh = r.n;
    }
    if (show.bike) {
      const sh = flow.shares(flow.bike, N.volBike, hour, false, "bike");
      const r = flow.write(flow.bike, bike, sh, wall, () => 0, true);
      used.bike = r.used;
      alive.bike = r.n;
    }
    if (show.ped) {
      const sh = flow.shares(flow.ped, N.volPed, hour, false, "ped");
      const r = flow.write(flow.ped, ped, sh, wall, (i) => Math.floor(hash2(i, 9) * 8), true);
      used.ped = r.used;
      alive.ped = r.n;
    }
    oneIn = { ...flow.oneIn };
    const ms = performance.now() - t0;
    stepMs = stepMs ? stepMs * 0.9 + ms * 0.1 : ms;
  }
  if (show.bus && buses && N.nTrips) {
    const r = buses.write(veh, 0, simT);
    used.bus = r.used;
    if (!used.veh) used.veh = r.used;
    alive.bus = r.n;
  }
  const snap: Snapshot = { type: "snap", seq: seq++, t: simT, mode, veh, ped, bike, used, alive, oneIn, stepMs };
  post(snap, [veh.buffer, ped.buffer, bike.buffer]);
}

// ---------------------------------------------------------------- street edits (workstream D)
function applyPatch(p: NetworkPatch): { applied: NetworkPatch; notes: string[] } {
  const notes: string[] = [];
  linkClosed.fill(0);
  laneOn.fill(1);
  linkBikeNow = N.linkBike.slice();
  const byEdge = new Map<number, number[]>();
  for (let l = 0; l < N.nLinks; l++) {
    const e = N.linkEdge[l];
    const a = byEdge.get(e);
    if (a) a.push(l);
    else byEdge.set(e, [l]);
  }
  const applied: NetworkPatch = {};
  for (const e of p.closed ?? []) {
    const ls = byEdge.get(e);
    if (!ls) {
      notes.push(`street piece ${e} is not in the network`);
      continue;
    }
    for (const l of ls) linkClosed[l] = 1;
    (applied.closed ??= []).push(e);
  }
  for (const [k, want] of Object.entries(p.lanes ?? {})) {
    const e = Number(k);
    const ls = byEdge.get(e);
    if (!ls) {
      notes.push(`street piece ${e} is not in the network`);
      continue;
    }
    for (const l of ls) {
      const a = N.linkLane0[l];
      const n = N.linkLane0[l + 1] - a;
      const keep = Math.max(1, Math.min(n, Math.floor(want)));
      if (want > n) notes.push(`street piece ${e}: ${want} lanes asked, ${n} exist; adding lanes is not modelled`);
      for (let j = 0; j < n; j++) laneOn[a + j] = j < keep ? 1 : 0;
    }
    (applied.lanes ??= {})[e] = want;
  }
  for (const e of p.bike ?? []) {
    const ls = byEdge.get(e);
    if (!ls) continue;
    for (const l of ls) linkBikeNow[l] = Math.max(2, linkBikeNow[l]);
    (applied.bike ??= []).push(e);
  }
  if (applied.bike?.length) notes.push("a new bike lane changes where bikes ride, not how many: bike demand is the volume model's");
  notes.push("diversion is local: drivers choose among the open streets at each junction (no trip routing)");
  // agents now on closed streets or lanes leave
  for (const f of [cars, bikes]) {
    if (!f) continue;
    for (let i = 0; i < f.cap; i++) {
      if (!f.alive[i]) continue;
      const s = f.seg[i];
      const lane = s < N.seg.turn0 ? s : N.turnTo[s - N.seg.turn0];
      if (linkClosed[laneLink[lane]] || !laneOn[lane]) f.dying[i] = 1;
      else if (s < N.seg.turn0) f.next[i] = f.choose(s, simT);
    }
  }
  return { applied, notes };
}

function metrics(): Metrics {
  const flowA = new Float32Array(N.nLinks);
  const arrivals = new Float32Array(N.nLinks);
  const queue = new Uint16Array(N.nLinks);
  const win = cars ? Math.max(1, cars.binsFilled) : 1;
  if (cars) {
    const sc = cars.scale || 1;
    // completed minutes only (the current one is partial)
    const cur = cars.binMin % 15;
    const full = Math.max(1, Math.min(14, win)); // completed minutes held (the 15th bin is the current one)
    for (let l = 0; l < N.nLinks; l++) {
      let s = 0;
      for (let k = 0; k < 15; k++) if (k !== cur) s += cars.bins[l * 15 + k];
      flowA[l] = ((s / full) * 60) / sc;
      arrivals[l] = ((cars.arr[l] / ARR_TAU) * 3600) / sc;
    }
    for (let i = 0; i < cars.cap; i++) {
      if (!cars.alive[i] || cars.v[i] >= 1) continue;
      const s = cars.seg[i];
      if (s < N.seg.turn0) queue[laneLink[s]]++;
    }
  }
  const pairs = new Map<string, { from: number; to: number; n: number; sum: number }>();
  for (const j of cars?.journeys ?? []) {
    const k = `${j.from}>${j.to}`;
    const p = pairs.get(k) ?? { from: j.from, to: j.to, n: 0, sum: 0 };
    p.n++;
    p.sum += j.s;
    pairs.set(k, p);
  }
  const gateways = [...pairs.values()].sort((a, b) => b.n - a.n).slice(0, 60).map((p) => ({ from: p.from, to: p.to, n: p.n, meanS: p.sum / p.n }));
  return {
    t: simT,
    flow: flowA,
    arrivals,
    queue,
    gateways,
    window: cars?.binsFilled ?? 0,
    oneIn: { veh: cars?.oneIn ?? 1, ped: people?.oneIn ?? 1, bike: bikes?.oneIn ?? 1 },
    patch: patchNow,
  };
}

ctx.onmessage = (ev: MessageEvent<ToWorker>) => {
  const m = ev.data;
  if (m.type === "init") {
    prepare(m.net);
    buses = new Buses();
    cars = null;
    flow.built = false;
    lastMode = null;
    post({ type: "ready", links: N.nLinks });
    schedule();
  } else if (m.type === "clock") {
    if (!N) return;
    const capsChanged = m.caps.veh !== caps.veh || m.caps.ped !== caps.ped || m.caps.bike !== caps.bike;
    const showChanged = m.show.veh !== show.veh || m.show.ped !== show.ped || m.show.bike !== show.bike || m.show.bus !== show.bus;
    caps = m.caps;
    show = m.show;
    dayBits = m.days;
    speed = m.speed;
    if (capsChanged) {
      cars = null;
      flow.built = false;
      lastMode = null;
    }
    if (m.mode !== mode) {
      mode = m.mode;
      if (mode === "sim") simT = m.t;
    }
    if (mode === "flow") simT = m.t;
    else if (m.jump) {
      simT = m.t;
      if (cars) reseed(simT);
      dirty = true;
    }
    if (showChanged) dirty = true;
    schedule();
  } else if (m.type === "patch") {
    if (!N) return;
    patchNow = applyPatch(m.patch);
    flow.built = false;
    lastMode = mode === "flow" ? null : lastMode;
    dirty = true;
    post({ type: "patched", id: m.id, applied: patchNow.applied, notes: patchNow.notes });
  } else if (m.type === "metrics") {
    if (!N) return;
    const r = metrics();
    post({ type: "metrics", id: m.id, ...r }, [r.flow.buffer, r.arrivals.buffer, r.queue.buffer]);
  } else if (m.type === "return") {
    pool.push(...m.bufs);
    if (pool.length > 12) pool = pool.slice(-12);
  }
};
