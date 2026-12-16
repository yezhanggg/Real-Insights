// The street network the traffic runs on, as the viewer uses it: one flat set of typed arrays (cheap to copy to the
// simulation worker, no objects per lane). This is the only file that knows the format of MODEL/mobility.json +
// mobility.bin (written by pixel-axon/model3d/mobility/pack.py, schema in its docstring): if the pack changes, only
// this file changes.
//
// Model space, as everywhere in the viewer: metres, x east of the box centre, y up from the lowest ground, z = -north.
//
// Segments: every polyline (vehicle lanes, then turn connectors, then walkways, then bus route patterns) is a run of
// points in `pts` (x, y, z), segment s spanning points segStart[s] .. segStart[s+1]-1.

export type ModeKey = "veh" | "bike" | "ped";
export const MODES: ModeKey[] = ["veh", "bike", "ped"];

export type CountRef = { num: number | string; mode: ModeKey; year: number | null; date?: string | null; type?: string | null; source?: string | null };

/** The volume model's held-out error for one mode, as pack.py carries it (shape kept loose: shown, not computed). */
export type Heldout = { daily?: Record<string, unknown> | null; daily_by_class?: Record<string, unknown> | null; hourly?: Record<string, unknown> | null; rows?: number | null; years?: unknown };

export type MobilityNet = {
  version: string;
  half: number; // the box's half size, m: agents are drawn inside it
  ext: number; // the network's half extent (box + margin), m
  nLinks: number;
  nLanes: number;
  nTurns: number;
  nWalk: number;
  nWalkNodes: number;
  nSignals: number; // signal ids are node indices (linkSig, walkSig)
  nShapes: number;
  nTrips: number;
  seg: { lane0: number; turn0: number; walk0: number; bus0: number };
  segStart: Uint32Array;
  pts: Float32Array;
  // directed links (one direction of one street piece); lane 0 is the kerb-side (rightmost) lane
  linkLane0: Uint32Array; // nLinks + 1
  linkFrom: Int32Array;
  linkTo: Int32Array;
  linkEdge: Int32Array; // the undirected street piece (street edits and the link polygons are per edge)
  linkName: Uint16Array; // into names (65535 = no name: shown as "Street piece N")
  linkSpeed: Float32Array; // m/s
  linkClass: Uint8Array; // 0 expressway, 1 arterial, 2 collector, 3 local, 4 service/alley
  linkBike: Uint8Array; // 0 none, 1 shared, 2 painted lane, 3 separated
  linkCtrl: Uint8Array; // control at the link's end: 0 none, 1 signal, 2 all-way stop, 3 stop
  linkSig: Int32Array; // the signal (its node) at the link's end, -1 none
  linkGroup: Uint8Array; // the link's phase group at that signal (0 or 1; assumed timing)
  linkGateIn: Uint8Array; // starts at the network's edge (vehicles enter here)
  linkGateOut: Uint8Array; // ends at the network's edge
  linkInBox: Uint8Array; // touches the box
  linkPoly: Uint32Array; // per link (start, count) into polyXZ: its street piece's road polygon
  polyXZ: Float32Array; // x, z pairs
  // turn connectors: lane to lane through a node
  turnFrom: Uint32Array; // lane index
  turnTo: Uint32Array; // lane index
  turnKind: Uint8Array; // 0 straight, 1 left, 2 right, 3 U
  turnRatio: Float32Array; // share of the from-link's vehicles that take the to-link (modelled), -1 not given
  // walkways (sidewalks, crossings, footways)
  walkU: Int32Array;
  walkV: Int32Array;
  walkKind: Uint8Array; // 0 sidewalk, 1 crossing, 2 footway/plaza/path, 3 steps
  walkSig: Int32Array; // a signalised crossing's signal, -1 none
  walkGroup: Uint8Array; // the phase group whose green the crossing walks with
  walkNodeGate: Uint8Array; // walk node at the walk extent's edge
  // hourly volumes, [i * 24 + hour]: vehicles/h and bikes/h per link (its direction), people/h per walkway
  volVeh: Float32Array;
  volBike: Float32Array;
  volPed: Float32Array;
  /** people/h on the sidewalk along each link [l * 24 + hour] (the pack's per-link pedestrian volume) */
  volPedLink: Float32Array;
  /** per link and mode [l * 3 + m] (veh, bike, ped): 0 modelled, 1 measured hours, 2 measured daily with modelled hours */
  volFlag: Uint8Array;
  /** per link and mode: row of counts, 65535 none */
  cntRef: Uint16Array;
  /** per link: modelled daily 10% and 90% quantiles [l * 6 + m * 2 + (0 lo, 1 hi)] */
  volQ: Float32Array;
  counts: CountRef[];
  /** per link and mode: row of profileKeys ("mode|class group|in/out"; the volume model's street group) */
  volProfile: Uint8Array;
  profileKeys: string[];
  // SEPTA buses (GTFS schedule): pattern s is segment bus0 + s, shapeD its points' distance along it (m)
  shapeD: Float32Array;
  tripShape: Uint32Array;
  tripRoute: Uint16Array; // into routes
  tripDays: Uint8Array; // bit 0 weekday, 1 Saturday, 2 Sunday
  tripStop0: Uint32Array; // nTrips + 1: the trip's stops in stopD / stopT
  stopD: Float32Array; // distance along the pattern, m
  stopT: Float32Array; // seconds after midnight (may pass 24 h)
  names: string[];
  routes: string[];
  signal: { cycle: number; assumed: boolean; note: string };
  heldout: Partial<Record<ModeKey, Heldout>>;
  credits: string[];
  notes: string[];
};

type Arr = { offset: number; dtype: string; count: number; comp?: number };
type HeadV1 = {
  version: number | string;
  built?: string;
  frame: { quant_xz: number; quant_y: number };
  extent_half_m: number;
  box_half_m: number;
  bin: { arrays: Record<string, Arr> };
  counts?: { num: number | string; mode: ModeKey; year: number | null; date?: string; type?: string; source?: string }[];
  profiles: { key: string; share: number[] }[];
  model?: { heldout?: Partial<Record<ModeKey, Heldout>> };
  classes: { link: string[]; walk: string[] };
  walk_gateways?: { node: number }[];
  buses?: { routes: { route: string; pts: [number, number]; stops: { at: number }[] }[] };
  signal_timing?: string;
  notes?: string[];
  credits?: string[];
  names?: string[]; // street names, if the pack carries them (link_name indexes them)
};

const CTOR = { uint8: Uint8Array, uint16: Uint16Array, uint32: Uint32Array, int16: Int16Array, int32: Int32Array, float32: Float32Array } as const;
type Typed = InstanceType<(typeof CTOR)[keyof typeof CTOR]>;

function reader(arrays: Record<string, Arr>, bin: ArrayBuffer) {
  return (name: string): Typed => {
    const a = arrays[name];
    if (!a) return new Uint8Array(0);
    const C = CTOR[a.dtype as keyof typeof CTOR];
    if (!C) throw new Error(`mobility.bin: ${name} has dtype ${a.dtype}`);
    return new C(bin.slice(a.offset, a.offset + a.count * C.BYTES_PER_ELEMENT));
  };
}

const HIGHWAY_CLASS: Record<string, number> = {
  motorway: 0, motorway_link: 0, trunk: 0, trunk_link: 0, primary: 1, primary_link: 1, secondary: 1, secondary_link: 1,
  tertiary: 2, tertiary_link: 2, unclassified: 3, residential: 3, living_street: 3, service: 4, busway: 4,
};
const WALK_KIND: Record<string, number> = { sidewalk: 0, sidewalk_city: 0, crossing: 1, steps: 3 };

/** pack.py version 1 and 1.x. */
function parseV1(h: HeadV1, bin: ArrayBuffer): MobilityNet {
  const r = reader(h.bin.arrays, bin);
  const q = h.frame.quant_xz;
  const qy = h.frame.quant_y;
  const pxz = r("pts_xz") as Int16Array;
  const py = r("pts_y") as Int16Array;
  const lanePts = r("lane_pts") as Uint32Array;
  const turnPts = r("turn_pts") as Uint32Array;
  const walkPts = r("walk_pts") as Uint32Array;
  const routes = h.buses?.routes ?? [];
  const nLanes = lanePts.length / 2;
  const nTurns = turnPts.length / 2;
  const nWalk = walkPts.length / 2;
  // segments: our own point array, in segment order
  const runs: [number, number][] = [];
  for (let i = 0; i < nLanes; i++) runs.push([lanePts[i * 2], lanePts[i * 2 + 1]]);
  for (let i = 0; i < nTurns; i++) runs.push([turnPts[i * 2], turnPts[i * 2 + 1]]);
  for (let i = 0; i < nWalk; i++) runs.push([walkPts[i * 2], walkPts[i * 2 + 1]]);
  for (const ro of routes) runs.push([ro.pts[0], ro.pts[1]]);
  let total = 0;
  for (const [, c] of runs) total += c;
  const segStart = new Uint32Array(runs.length + 1);
  const pts = new Float32Array(total * 3);
  let k = 0;
  runs.forEach(([s, c], i) => {
    segStart[i] = k;
    for (let j = s; j < s + c; j++, k++) {
      pts[k * 3] = pxz[j * 2] * q;
      pts[k * 3 + 1] = py[j] * qy;
      pts[k * 3 + 2] = pxz[j * 2 + 1] * q;
    }
  });
  segStart[runs.length] = k;
  const seg = { lane0: 0, turn0: nLanes, walk0: nLanes + nTurns, bus0: nLanes + nTurns + nWalk };

  // links
  const from = r("link_from") as Uint16Array;
  const to = r("link_to") as Uint16Array;
  const nL = from.length;
  const lane0 = r("link_lane0") as Uint16Array;
  const nlanes = r("link_nlanes") as Uint8Array;
  const linkLane0 = new Uint32Array(nL + 1);
  for (let l = 0; l < nL; l++) linkLane0[l] = lane0[l];
  linkLane0[nL] = nL ? lane0[nL - 1] + nlanes[nL - 1] : 0;
  const nodeCtrl = r("node_ctrl") as Uint8Array;
  const nodeGw = r("node_gw") as Uint8Array;
  const nodeXZ = r("node_xz") as Int16Array;
  const cls = r("link_class") as Uint8Array;
  const flags = r("link_flags") as Uint8Array;
  const sg = r("link_sig_group") as Uint8Array;
  const spd = r("link_speed") as Uint8Array;
  const linkClass = new Uint8Array(nL);
  const linkCtrl = new Uint8Array(nL);
  const linkSig = new Int32Array(nL).fill(-1);
  const linkGroup = new Uint8Array(nL);
  const linkSpeed = new Float32Array(nL);
  const linkGateIn = new Uint8Array(nL);
  const linkGateOut = new Uint8Array(nL);
  const linkInBox = new Uint8Array(nL);
  for (let l = 0; l < nL; l++) {
    linkClass[l] = HIGHWAY_CLASS[h.classes.link[cls[l]]] ?? 4;
    const c = nodeCtrl[to[l]];
    linkCtrl[l] = c <= 3 ? c : 0;
    if (c === 1) linkSig[l] = to[l];
    linkGroup[l] = sg[l] === 255 ? 0 : sg[l];
    linkSpeed[l] = Math.max(2, spd[l] / 3.6);
    linkGateIn[l] = nodeGw[from[l]];
    linkGateOut[l] = nodeGw[to[l]];
    linkInBox[l] = (flags[l] >> 6) & 1;
  }
  const pxz2 = r("poly_xz") as Int16Array;
  const polyXZ = new Float32Array(pxz2.length);
  for (let i = 0; i < pxz2.length; i++) polyXZ[i] = pxz2[i] * q;

  // turns
  const tk = r("turn_kind") as Uint8Array;
  const turnKind = new Uint8Array(nTurns);
  for (let i = 0; i < nTurns; i++) turnKind[i] = [0, 2, 1, 3][tk[i]] ?? 0; // pack: S, R, L, U
  const tr = r("turn_ratio") as Uint16Array;
  const turnRatio = new Float32Array(nTurns).fill(-1);
  for (let i = 0; i < tr.length; i++) turnRatio[i] = tr[i] / 1e4;

  // volumes by hour
  const daily = r("vol_daily") as Float32Array;
  const flag = r("vol_flag") as Uint8Array;
  const prof = r("vol_profile") as Uint8Array;
  const meas = r("meas_hours") as Uint16Array;
  const vol = [new Float32Array(nL * 24), new Float32Array(nL * 24), new Float32Array(nL * 24)];
  let row = 0;
  for (let l = 0; l < nL; l++)
    for (let m = 0; m < 3; m++) {
      const o = l * 24;
      if (flag[l * 3 + m] === 1) {
        for (let hh = 0; hh < 24; hh++) vol[m][o + hh] = meas[row * 24 + hh];
        row++;
      } else {
        const share = h.profiles[prof[l * 3 + m]]?.share;
        for (let hh = 0; hh < 24; hh++) vol[m][o + hh] = daily[l * 3 + m] * (share ? share[hh] : 1 / 24);
      }
    }

  // walkways: kinds, the street each lies along (its pedestrian volume), signalised crossings
  const wu = r("walk_u") as Uint16Array;
  const wv = r("walk_v") as Uint16Array;
  const wk = r("walk_kind") as Uint8Array;
  const walkKind = new Uint8Array(nWalk);
  for (let e = 0; e < nWalk; e++) walkKind[e] = WALK_KIND[h.classes.walk[wk[e]]] ?? 2;
  const walkXZ = r("walk_xz") as Int16Array;
  const nWalkNodes = walkXZ.length / 2;
  const walkNodeGate = new Uint8Array(nWalkNodes);
  for (const g of h.walk_gateways ?? []) walkNodeGate[g.node] = 1;
  // a grid of the kerb-side lane points (link ids), 25 m cells
  const CELL = 25;
  const grid = new Map<number, number[]>();
  const key = (x: number, z: number) => Math.floor(x / CELL) * 100003 + Math.floor(z / CELL);
  for (let l = 0; l < nL; l++) {
    const s = linkLane0[l];
    for (let i = segStart[s]; i < segStart[s + 1]; i++) {
      const kk = key(pts[i * 3], pts[i * 3 + 2]);
      const a = grid.get(kk);
      if (a) a.push(l, i);
      else grid.set(kk, [l, i]);
    }
  }
  const nearestLink = (x: number, z: number, max: number): number => {
    let best = -1;
    let bd = max * max;
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        const a = grid.get((cx + dx) * 100003 + cz + dz);
        if (!a) continue;
        for (let j = 0; j < a.length; j += 2) {
          const i = a[j + 1];
          const d = (pts[i * 3] - x) ** 2 + (pts[i * 3 + 2] - z) ** 2;
          if (d < bd) {
            bd = d;
            best = a[j];
          }
        }
      }
    return best;
  };
  const volPed = new Float32Array(nWalk * 24);
  const walkSig = new Int32Array(nWalk).fill(-1);
  const walkGroup = new Uint8Array(nWalk);
  const inLinks = new Map<number, number[]>();
  for (let l = 0; l < nL; l++) {
    const a = inLinks.get(to[l]);
    if (a) a.push(l);
    else inLinks.set(to[l], [l]);
  }
  const sigNodes: number[] = [];
  for (let n = 0; n < nodeCtrl.length; n++) if (nodeCtrl[n] === 1) sigNodes.push(n);
  // v1.1: each walkway's signal, street and stand-in daily volume come with the pack
  const wSignal = r("walk_signal") as Uint16Array;
  const wLink = r("walk_link") as Uint16Array;
  const wDaily = r("walk_ped_daily") as Float32Array;
  const v11 = wSignal.length === nWalk && wLink.length === nWalk && wDaily.length === nWalk;
  const pedShare = (l: number): number[] | null => {
    if (l >= 0 && l < nL) return h.profiles[prof[l * 3 + 2]]?.share ?? null;
    return h.profiles.find((p) => p.key.startsWith("ped|"))?.share ?? null;
  };
  for (let e = 0; e < nWalk; e++) {
    const s = seg.walk0 + e;
    const a = segStart[s];
    const b = segStart[s + 1] - 1;
    const mx = (pts[a * 3] + pts[b * 3]) / 2;
    const mz = (pts[a * 3 + 2] + pts[b * 3 + 2]) / 2;
    if (v11) {
      // the pack's stand-in daily volume (modelled) spread by its street's pedestrian hour profile
      const l = wLink[e] === 65535 ? -1 : wLink[e];
      const share = pedShare(l);
      for (let hh = 0; hh < 24; hh++) volPed[e * 24 + hh] = wDaily[e] * (share ? share[hh] : 1 / 24);
    } else {
      const l = nearestLink(mx, mz, 30);
      if (l >= 0) for (let hh = 0; hh < 24; hh++) volPed[e * 24 + hh] = vol[2][l * 24 + hh];
      else for (let hh = 0; hh < 24; hh++) volPed[e * 24 + hh] = 2; // a footway away from any street: a trickle
    }
    if (walkKind[e] !== 1 && !(v11 && wSignal[e] !== 65535)) continue;
    // a signalised crossing walks with the approaches running along it (v1: the nearest signal within 30 m)
    let sn = v11 ? (wSignal[e] === 65535 ? -1 : wSignal[e]) : -1;
    let sd = 30 * 30;
    if (!v11) for (const n of sigNodes) {
      const d = (nodeXZ[n * 2] * q - mx) ** 2 + (nodeXZ[n * 2 + 1] * q - mz) ** 2;
      if (d < sd) {
        sd = d;
        sn = n;
      }
    }
    if (sn < 0) continue;
    walkSig[e] = sn;
    const cx = pts[b * 3] - pts[a * 3];
    const cz = pts[b * 3 + 2] - pts[a * 3 + 2];
    const cl = Math.hypot(cx, cz) || 1;
    let bestCos = -1;
    for (const li of inLinks.get(sn) ?? []) {
      const ls = linkLane0[li];
      const p1 = segStart[ls + 1] - 1;
      const p0 = Math.max(segStart[ls], p1 - 1);
      const lx = pts[p1 * 3] - pts[p0 * 3];
      const lz = pts[p1 * 3 + 2] - pts[p0 * 3 + 2];
      const c = Math.abs(lx * cx + lz * cz) / ((Math.hypot(lx, lz) || 1) * cl);
      if (c > bestCos) {
        bestCos = c;
        walkGroup[e] = linkGroup[li];
      }
    }
  }

  // buses: pattern distances in metres along our own points; trips' stop times
  const shapeD = new Float32Array(total);
  routes.forEach((_, i) => {
    const s = seg.bus0 + i;
    let d = 0;
    for (let j = segStart[s]; j < segStart[s + 1]; j++) {
      if (j > segStart[s]) d += Math.hypot(pts[j * 3] - pts[j * 3 - 3], pts[j * 3 + 2] - pts[j * 3 - 1]);
      shapeD[j] = d;
    }
  });
  const tRoute = r("trip_route") as Uint16Array;
  const tDays = r("trip_days") as Uint8Array;
  const tT = r("trip_t") as Uint32Array;
  const tTimes = r("trip_times") as Uint32Array;
  const nTrips = tRoute.length;
  const tripStop0 = new Uint32Array(nTrips + 1);
  const stopD: number[] = [];
  const stopT: number[] = [];
  const routeNames: string[] = [];
  const rIdx = new Map<string, number>();
  const tripRoute = new Uint16Array(nTrips);
  for (let i = 0; i < nTrips; i++) {
    const p = routes[tRoute[i]];
    tripStop0[i] = stopD.length;
    const [s, c] = [tT[i * 2], tT[i * 2 + 1]];
    for (let j = 0; j < c && p; j++) {
      stopD.push(p.stops[j]?.at ?? 0);
      stopT.push(tTimes[s + j]);
    }
    const name = p?.route ?? "";
    if (!rIdx.has(name)) {
      rIdx.set(name, routeNames.length);
      routeNames.push(name);
    }
    tripRoute[i] = rIdx.get(name)!;
  }
  tripStop0[nTrips] = stopD.length;

  const names = (h.names ?? []).map(streetName);
  const ln = r("link_name");
  return {
    version: `pack v${h.version}${h.built ? `, ${h.built}` : ""}`,
    half: h.box_half_m,
    ext: h.extent_half_m,
    nLinks: nL,
    nLanes,
    nTurns,
    nWalk,
    nWalkNodes,
    nSignals: nodeCtrl.length,
    nShapes: routes.length,
    nTrips,
    seg,
    segStart,
    pts,
    linkLane0,
    linkFrom: Int32Array.from(from),
    linkTo: Int32Array.from(to),
    linkEdge: Int32Array.from(r("link_edge")),
    linkName: ln.length === nL ? Uint16Array.from(ln) : new Uint16Array(nL).fill(65535),
    linkSpeed,
    linkClass,
    linkBike: Uint8Array.from(r("link_bike")),
    linkCtrl,
    linkSig,
    linkGroup,
    linkGateIn,
    linkGateOut,
    linkInBox,
    linkPoly: Uint32Array.from(r("link_poly")),
    polyXZ,
    turnFrom: Uint32Array.from(r("turn_from")),
    turnTo: Uint32Array.from(r("turn_to")),
    turnKind,
    turnRatio,
    walkU: Int32Array.from(wu),
    walkV: Int32Array.from(wv),
    walkKind,
    walkSig,
    walkGroup,
    walkNodeGate,
    volVeh: vol[0],
    volBike: vol[1],
    volPed,
    volPedLink: vol[2],
    volFlag: flag,
    cntRef: Uint16Array.from(r("cnt_ref")),
    volQ: Float32Array.from(r("vol_q")),
    volProfile: prof,
    profileKeys: h.profiles.map((p) => p.key),
    counts: (h.counts ?? []).map((c) => ({ num: c.num, mode: c.mode, year: c.year, date: c.date ?? null, type: c.type ?? null, source: c.source ?? null })),
    shapeD,
    tripShape: Uint32Array.from(tRoute),
    tripRoute,
    tripDays: tDays,
    tripStop0,
    stopD: Float32Array.from(stopD),
    stopT: Float32Array.from(stopT),
    names,
    routes: routeNames,
    signal: { cycle: 90, assumed: true, note: h.signal_timing ?? "assumed" },
    heldout: h.model?.heldout ?? {},
    credits: h.credits ?? [],
    notes: h.notes ?? [],
  };
}

const SUFFIX: Record<string, string> = {
  St: "Street", Ave: "Avenue", Av: "Avenue", Blvd: "Boulevard", Pkwy: "Parkway", Expy: "Expressway", Rd: "Road",
  Pl: "Place", Sq: "Square", Dr: "Drive", Ln: "Lane", Ct: "Court", Ter: "Terrace", Hwy: "Highway", Aly: "Alley",
  N: "North", S: "South", E: "East", W: "West",
};
/** One style for street names: the City's short forms ("Vine St", "N 15th St") spelled out as OSM writes them. */
export function streetName(n: string): string {
  return n
    .split(/\s+/)
    .map((w, i, all) => {
      const k = w.replace(/\.$/, "");
      const full = SUFFIX[k];
      if (!full) return w;
      // compass letters only as a leading or trailing word ("N 15th St", "Broad St S"), never inside a name
      if (k.length === 1 && i !== 0 && i !== all.length - 1) return w;
      return full;
    })
    .join(" ");
}

const cache = new Map<string, Promise<MobilityNet | null>>();
/** The model's mobility pack, once; null when the model has none yet. `base` is the model folder URL. */
export function loadMobility(base: string): Promise<MobilityNet | null> {
  let p = cache.get(base);
  if (!p) {
    p = (async () => {
      const h = await fetch(`${base}mobility.json`);
      if (!h.ok || !(h.headers.get("content-type") ?? "").includes("json")) return null;
      const head = (await h.json()) as HeadV1 & { schema?: string };
      const b = await fetch(`${base}mobility.bin`);
      if (!b.ok) return null;
      return parsePack(head, await b.arrayBuffer());
    })().catch((e) => {
      console.warn("mobility pack:", e);
      return null;
    });
    cache.set(base, p);
  }
  return p;
}

/** Read a pack (its JSON head and binary). */
export function parsePack(head: HeadV1 & { schema?: string }, bin: ArrayBuffer): MobilityNet {
  // 1: the first pack; 1.1 adds street names (`names` + `link_name`), read when present
  if (Math.floor(Number(head.version)) === 1) return parseV1(head, bin);
  throw new Error(`mobility.json: unknown pack version ${String(head.version ?? head.schema)}`);
}

/** Volume of a link (veh/bike) or walkway (ped) at a fractional hour, blended between hour centres. */
export function volAt(v: Float32Array, i: number, hour: number): number {
  const h = hour - 0.5;
  const h0 = Math.floor(h);
  const f = h - h0;
  const a = v[i * 24 + (((h0 % 24) + 24) % 24)];
  const b = v[i * 24 + ((((h0 + 1) % 24) + 24) % 24)];
  return a + (b - a) * f;
}

export const CLASS_NAMES = ["expressway", "arterial", "collector", "local street", "alley or service road"];
export const BIKE_NAMES = ["no bike facility", "shared lane", "painted bike lane", "separated bike lane"];
