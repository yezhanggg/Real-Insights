// Plane geometry for proposals (no three.js here, so the numbers can be checked outside the viewer). Points are
// [east, north] in metres (model x, and -z); outer rings counter-clockwise, holes clockwise.

export type P2 = [number, number];
/** A polygon: its outer ring and any holes (no closing point repeated). */
export type Poly = { outer: P2[]; holes: P2[][] };

/** Signed area (counter-clockwise positive), m². */
export function ringArea(r: P2[]): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
  return a / 2;
}

/** Area of a polygon with holes, m². */
export const polyArea = (p: Poly) => Math.abs(ringArea(p.outer)) - p.holes.reduce((s, h) => s + Math.abs(ringArea(h)), 0);

/** Counter-clockwise copy of a ring. */
export const ccw = (r: P2[]): P2[] => (ringArea(r) < 0 ? [...r].reverse() : r);

/** Drop repeated and collinear points (within tol metres). */
export function clean(r: P2[], tol = 0.01): P2[] {
  let out = r.filter((p, i) => {
    const q = r[(i + r.length - 1) % r.length];
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > tol;
  });
  for (let pass = 0; pass < 2 && out.length > 3; pass++)
    out = out.filter((p, i) => {
      const a = out[(i + out.length - 1) % out.length];
      const b = out[(i + 1) % out.length];
      const cross = (p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0]);
      return Math.abs(cross) / Math.max(1e-9, Math.hypot(b[0] - a[0], b[1] - a[1])) > tol;
    });
  return out;
}

/**
 * The ring moved inward by d metres (a setback): every edge offset along its inward normal, corners where neighbours
 * meet (mitred, as a drawn setback is). Done the straight-skeleton way, so it is exact for any simple ring: corners
 * travel in straight lines; an edge that shrinks to nothing on the way in is dropped (its neighbours meet); a reflex
 * corner that reaches the opposite side splits the ring in two, and each goes on. The result is the ring(s) left,
 * none when the setback is deeper than the ring is wide.
 */
export function insetAll(ring: P2[], d: number): P2[][] {
  const start = ccw(clean(ring));
  if (start.length < 3) return [];
  if (d <= 0) return [start];
  const done: P2[][] = [];
  const work: { r: P2[]; left: number }[] = [{ r: start, left: d }];
  for (let guard = 0; work.length && guard < 64 * ring.length + 64; guard++) {
    const item = work.pop()!;
    let r = item.r;
    let left = item.left;
    if (r.length < 3 || ringArea(r) <= 0.05) continue;
    if (left <= 1e-9) {
      done.push(r);
      continue;
    }
    const n = r.length;
    const dir = r.map((a, i) => {
      const b = r[(i + 1) % n];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [(b[0] - a[0]) / len, (b[1] - a[1]) / len] as P2;
    });
    // each corner's velocity when every edge moves inward at 1 m per unit of time
    const vel = r.map((_, i) => {
      const t0 = dir[(i + n - 1) % n];
      const t1 = dir[i];
      const n0: P2 = [-t0[1], t0[0]];
      const n1: P2 = [-t1[1], t1[0]];
      const den = t0[0] * t1[1] - t0[1] * t1[0];
      if (Math.abs(den) < 1e-9) return n1;
      const s = ((n1[0] - n0[0]) * t1[1] - (n1[1] - n0[1]) * t1[0]) / den;
      return [n0[0] + t0[0] * s, n0[1] + t0[1] * s] as P2;
    });
    // the first event: an edge shrinking to nothing, or a reflex corner reaching another edge
    let next = left;
    let kind: "edge" | "split" | null = null;
    let at = -1;
    let onEdge = -1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const L0 = (r[j][0] - r[i][0]) * dir[i][0] + (r[j][1] - r[i][1]) * dir[i][1];
      const k = (vel[j][0] - vel[i][0]) * dir[i][0] + (vel[j][1] - vel[i][1]) * dir[i][1];
      if (k < -1e-12) {
        const t = Math.max(0, -L0 / k);
        if (t < next - 1e-12) [next, kind, at] = [t, "edge", i];
      }
    }
    for (let v = 0; v < n; v++) {
      const t0 = dir[(v + n - 1) % n];
      const t1 = dir[v];
      if (t0[0] * t1[1] - t0[1] * t1[0] >= -1e-9) continue; // convex corner: it cannot split anything
      for (let e = 0; e < n; e++) {
        const e1 = (e + 1) % n;
        if (e === v || e1 === v || e === (v + n - 1) % n) continue;
        // the edge's line moves inward at 1: nn . x = c + t; the corner moves p + w t
        const nn: P2 = [-dir[e][1], dir[e][0]];
        const c = nn[0] * r[e][0] + nn[1] * r[e][1];
        const den = nn[0] * vel[v][0] + nn[1] * vel[v][1] - 1;
        if (den >= -1e-12) continue; // moving away from (or along with) that side
        const t = (c - nn[0] * r[v][0] - nn[1] * r[v][1]) / den;
        if (t < 0 || t >= next - 1e-12) continue;
        // inside the edge as it is at that moment
        const x: P2 = [r[v][0] + vel[v][0] * t, r[v][1] + vel[v][1] * t];
        const a: P2 = [r[e][0] + vel[e][0] * t, r[e][1] + vel[e][1] * t];
        const b: P2 = [r[e1][0] + vel[e1][0] * t, r[e1][1] + vel[e1][1] * t];
        const u = ((x[0] - a[0]) * (b[0] - a[0]) + (x[1] - a[1]) * (b[1] - a[1])) / Math.max(1e-12, (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2);
        if (u <= 1e-9 || u >= 1 - 1e-9) continue;
        [next, kind, at, onEdge] = [t, "split", v, e];
      }
    }
    r = r.map((p, i) => [p[0] + vel[i][0] * next, p[1] + vel[i][1] * next] as P2);
    left -= next;
    if (kind === "split") {
      // the corner meets the edge (onEdge, onEdge+1): two rings, both through the meeting point
      const X = r[at];
      const one: P2[] = [X];
      for (let i = (onEdge + 1) % n; i !== at; i = (i + 1) % n) one.push(r[i]);
      const two: P2[] = [X];
      for (let i = (at + 1) % n; i !== (onEdge + 1) % n; i = (i + 1) % n) two.push(r[i]);
      for (const q of [one, two]) {
        const c = clean(q, 1e-6);
        if (c.length >= 3 && ringArea(c) > 0.05) work.push({ r: c, left });
      }
      continue;
    }
    if (kind === "edge") r = clean(r, 1e-6); // the edge (and any corner it leaves pointing back) is gone
    if (r.length >= 3 && ringArea(r) > 0.05) work.push({ r, left });
  }
  return done.filter((q) => ringArea(q) > 0.5);
}

/** The biggest ring left after a setback, or null (kept for single-ring callers). */
export function inset(ring: P2[], d: number): P2[] | null {
  const all = insetAll(ring, d);
  return all.length ? all.reduce((a, b) => (ringArea(b) > ringArea(a) ? b : a)) : null;
}

/** A setback: from floor `at` (1 = the second floor) up, the plate steps in by `inset` metres from the one below. */
export type Setback = { at: number; inset: number };

/** One floor plate per floor: which tier it is in and its polygons. Holes are kept only on the tier at the base. */
export type Tier = { from: number; to: number; parts: Poly[] }; // floors from..to-1 (0 = ground floor)

/**
 * The tiers of a massing: the base polygons, then each setback stepping in by its inset from the tier below (the
 * insets add up). A setback too deep for a part ends that part there (no plate above it).
 */
export function tiers(base: Poly[], floors: number, setbacks: Setback[]): Tier[] {
  const steps = setbacks
    .filter((s) => s.at > 0 && s.at < floors && s.inset > 0)
    .sort((a, b) => a.at - b.at);
  const out: Tier[] = [];
  let parts = base.map((p) => ({ outer: ccw(clean(p.outer)), holes: p.holes }));
  let from = 0;
  for (const s of steps) {
    if (s.at > from) out.push({ from, to: s.at, parts });
    from = Math.max(from, s.at);
    parts = parts.flatMap((p) => insetAll(p.outer, s.inset)).map((outer) => ({ outer, holes: [] }));
    if (!parts.length) return out;
  }
  if (floors > from) out.push({ from, to: floors, parts });
  return out;
}

/** Plate area of each floor, m² (ground floor first). */
export function plates(t: Tier[]): number[] {
  const out: number[] = [];
  for (const tier of t) {
    const a = tier.parts.reduce((s, p) => s + polyArea(p), 0);
    for (let f = tier.from; f < tier.to; f++) out[f] = a;
  }
  return out;
}

/** Point in polygon (outer minus holes). */
export function inside(p: P2, poly: Poly): boolean {
  const inRing = (r: P2[]) => {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if (r[i][1] > p[1] !== r[j][1] > p[1] && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
    return c;
  };
  return inRing(poly.outer) && !poly.holes.some(inRing);
}

/** Distance from a point to a polygon's outline, m (0 inside). */
export function distTo(p: P2, poly: Poly): number {
  if (inside(p, poly)) return 0;
  let best = Infinity;
  for (const r of [poly.outer, ...poly.holes])
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[j];
      const [bx, by] = r[i];
      const dx = bx - ax;
      const dy = by - ay;
      const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / Math.max(1e-12, dx * dx + dy * dy)));
      best = Math.min(best, Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy));
    }
  return best;
}

/** Centroid of a ring (area-weighted). */
export function centroid(r: P2[]): P2 {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const f = r[j][0] * r[i][1] - r[i][0] * r[j][1];
    a += f;
    cx += (r[j][0] + r[i][0]) * f;
    cy += (r[j][1] + r[i][1]) * f;
  }
  if (Math.abs(a) < 1e-9) return r.reduce<P2>((s, q) => [s[0] + q[0] / r.length, s[1] + q[1] / r.length], [0, 0]);
  return [cx / (3 * a), cy / (3 * a)];
}
