// Proposal massings and the other things an edit puts on the stage, as three.js meshes in the model frame: the
// massing (a lot or a drawn outline extruded floor by floor, stepping in at its setbacks), the cleared lot over a
// building taken down (the aerial photo under it still shows the old roof), and street paint. All share one look:
// pale clay with a violet hatch, floor lines on a massing's walls; never mistaken for the model as built.
import * as THREE from "three";
import { centroid, type P2, type Poly, plates, type Tier, tiers } from "./geom";
import { type Ring3, poly2 } from "./lots";
import type { BuildOp } from "./ops";

export const PROPOSAL_CLAY = "#efe9df";
export const HATCH = "#7c3aed";

const VS_HEAD = /* glsl */ `
varying vec3 vEditPos;
`;
const FS_HEAD = /* glsl */ `
uniform vec3 uHatch;
uniform float uHatchA;
uniform float uBase;
uniform float uF2F;
uniform float uLineA;
varying vec3 vEditPos;
`;
const FS_BODY = /* glsl */ `
{
  vec3 fn = normalize(cross(dFdx(vEditPos), dFdy(vEditPos)));
  float wall = 1.0 - smoothstep(0.35, 0.65, abs(fn.y));
  // the proposal hatch: thin diagonal stripes every 2.4 m, the same on walls and roofs
  float h = (vEditPos.x + vEditPos.z + vEditPos.y) / 2.4;
  float hw = fwidth(h);
  float hd = abs(fract(h) - 0.5);
  float hatch = smoothstep(0.40 - hw, 0.40 + hw, hd);
  diffuseColor.rgb = mix(diffuseColor.rgb, uHatch, hatch * uHatchA);
  // floor lines on the walls
  if (uF2F > 0.0) {
    float fy = (vEditPos.y - uBase) / uF2F;
    float fw = fwidth(fy);
    float fd = abs(fract(fy + 0.5) - 0.5);
    float line = (1.0 - smoothstep(fw * 0.6, fw * 1.6, fd)) * wall * step(0.5, fy);
    diffuseColor.rgb = mix(diffuseColor.rgb, uHatch * 0.75, line * uLineA);
  }
}`;

export type ProposalMaterial = THREE.MeshStandardMaterial & { userData: { u: Record<string, { value: unknown }> } };

/** The proposal look. base / f2f: the floor lines (f2f 0: none). */
export function proposalMaterial(o: { color?: string; hatchA?: number; base?: number; f2f?: number; lineA?: number; opacity?: number; offset?: boolean } = {}): ProposalMaterial {
  const u = {
    uHatch: { value: new THREE.Color(HATCH) },
    uHatchA: { value: o.hatchA ?? 0.42 },
    uBase: { value: o.base ?? 0 },
    uF2F: { value: o.f2f ?? 0 },
    uLineA: { value: o.lineA ?? 0.55 },
  };
  const mat = new THREE.MeshStandardMaterial({
    color: o.color ?? PROPOSAL_CLAY,
    roughness: 0.88,
    metalness: 0,
    transparent: (o.opacity ?? 1) < 1,
    opacity: o.opacity ?? 1,
    side: THREE.FrontSide,
    ...(o.offset ? { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, depthWrite: (o.opacity ?? 1) >= 1 } : {}),
  }) as ProposalMaterial;
  mat.userData.u = u;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>\n${VS_HEAD}`).replace("#include <begin_vertex>", "#include <begin_vertex>\nvEditPos = transformed;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${FS_HEAD}`).replace("#include <color_fragment>", `#include <color_fragment>\n${FS_BODY}`);
  };
  mat.customProgramCacheKey = () => "edit-proposal";
  return mat;
}

// ---------------------------------------------------------------- geometry

/** Triangles of a polygon with holes at a height per vertex (east/north points; y from `yAt`), facing up. */
function cap(p: Poly, yAt: (q: P2, ring: number, k: number) => number, out: number[]) {
  const contour = p.outer.map(([e, n]) => new THREE.Vector2(e, n));
  const holes = p.holes.map((h) => h.map(([e, n]) => new THREE.Vector2(e, n)));
  const all: [P2, number, number][] = [...p.outer.map((q, k) => [q, 0, k] as [P2, number, number]), ...p.holes.flatMap((h, r) => h.map((q, k) => [q, r + 1, k] as [P2, number, number]))];
  const tris = THREE.ShapeUtils.triangulateShape(contour, holes);
  for (const t of tris) {
    let [a, b, c] = t.map((i) => all[i]);
    // counter-clockwise in east/north faces up (+y) in the model frame (z = -north)
    const cross = (b[0][0] - a[0][0]) * (c[0][1] - a[0][1]) - (b[0][1] - a[0][1]) * (c[0][0] - a[0][0]);
    if (cross < 0) [b, c] = [c, b];
    for (const v of [a, b, c]) out.push(v[0][0], yAt(v[0], v[1], v[2]), -v[0][1]);
  }
}

function walls(ring: P2[], y0: number, y1: number, out: number[]) {
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    const a = ring[i];
    const b = ring[(i + 1) % n];
    const A0 = [a[0], y0, -a[1]];
    const B0 = [b[0], y0, -b[1]];
    const A1 = [a[0], y1, -a[1]];
    const B1 = [b[0], y1, -b[1]];
    out.push(...A0, ...B0, ...A1, ...B0, ...B1, ...A1);
  }
}

function geometryOf(pos: number[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export type Massing = {
  op: BuildOp;
  parts: Poly[]; // the base outline(s), east/north
  baseY: number; // the ground under it (lowest corner), model frame
  tiers: Tier[];
  plates: number[]; // m² per floor
  height: number; // m above baseY
  top: [number, number, number]; // where its tag goes (model frame)
  geometry: THREE.BufferGeometry;
};

/**
 * The massing of a build op on its base outline(s) (east/north) standing on the ground at baseY. Walls start 0.6 m
 * below the ground so a sloping site never shows a gap.
 */
export function massing(op: BuildOp, parts: Poly[], baseY: number): Massing {
  const t = tiers(parts, op.floors, op.setbacks);
  const pos: number[] = [];
  for (const tier of t) {
    const y0 = baseY + tier.from * op.f2f - (tier.from === 0 ? 0.6 : 0);
    const y1 = baseY + tier.to * op.f2f;
    for (const p of tier.parts) {
      walls(p.outer, y0, y1, pos);
      for (const h of p.holes) walls(h, y0, y1, pos);
      cap(p, () => y1, pos);
    }
  }
  const pl = plates(t);
  const height = (t.length ? t[t.length - 1].to : 0) * op.f2f;
  const big = [...parts].sort((a, b) => Math.abs(area(b.outer)) - Math.abs(area(a.outer)))[0];
  const topTier = t.length ? t[t.length - 1].parts[0] : big;
  const c = centroid((topTier ?? big).outer);
  return { op, parts, baseY, tiers: t, plates: pl, height, top: [c[0], baseY + height + 2, -c[1]], geometry: geometryOf(pos) };
}

const area = (r: P2[]) => {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
  return a / 2;
};

/** A flat patch over model-frame rings (each vertex at its own ground height), lifted a little. */
export function patchGeometry(rings: Ring3[], lift = 0.06): THREE.BufferGeometry {
  const pos: number[] = [];
  for (const r of rings) {
    const p = poly2(r);
    const ys = [r.outer.map((v) => v[1]), ...r.holes.map((h) => h.map((v) => v[1]))];
    cap(p, (_, ring, k) => ys[ring][k] + lift, pos);
  }
  return geometryOf(pos);
}

/** The base outline(s) and ground height of a massing on a lot / footprint (rings from lots.json). */
export function baseOf(rings: Ring3[]): { parts: Poly[]; baseY: number } {
  const parts = rings.map(poly2).filter((p) => Math.abs(area(p.outer)) > 1);
  const ys = rings.flatMap((r) => r.outer.map((v) => v[1]));
  return { parts, baseY: ys.length ? Math.min(...ys) : 0 };
}

/** The middle of some rings at their ground, lifted (a tag's place). */
export function tagAt(rings: Ring3[], lift: number): [number, number, number] {
  const big = [...rings].sort((a, b) => Math.abs(area(poly2(b).outer)) - Math.abs(area(poly2(a).outer)))[0];
  if (!big) return [0, 0, 0];
  const c = centroid(poly2(big).outer);
  const y = Math.max(...big.outer.map((v) => v[1]));
  return [c[0], y + lift, -c[1]];
}
