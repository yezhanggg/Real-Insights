// Trees in the real look: branching trees with leaf cards (real/treegen.ts, after EZ-Tree, MIT), one per tree in the
// layer, each sized to its own crown and height (trees.py: height from the 2024 lidar, crown from the inventory's
// trunk size or the lidar peak) and planted where the layer's trunk stands. Four forms, picked by species: broad
// (planes, oaks, maples, lindens, elms), fine (honeylocust, pagoda tree), upright (Callery pear, ginkgo, hornbeam)
// and conifer. Each form is grown twice: full detail for close views and a light one (fewer, larger cards) for the
// whole box; only the trees in view are drawn, at the detail the zoom needs.
// Where the measured canopy is loaded (model3d/canopy.py: 1 m, leaf-on extent, 2024 lidar tops), each tree's height
// and crown radius are taken from it around the trunk (when they agree with the layer to within half: a neighbour's
// crown is not taken for its own).
// The layer's own crowns and trunks stay in the scene for picking (their material is invisible), so hover and click
// give the same tree in both looks.
// Leaves: one procedural leaf-cluster image (drawn here, no image file), alpha-tested (coverage kept far away); their
// normals bent toward the outside of the crown, so a crown shades as a volume; a tint per tree.
import * as THREE from "three";
import type { InstanceUniforms } from "../materials";
import { patchInstance } from "../materials";
import { type Canopy, canopyAt } from "../tools/canopy";
import { growTree, type TreeOptions } from "./treegen";

type Form = "broad" | "fine" | "upright" | "conifer";
const FORMS: Form[] = ["broad", "fine", "upright", "conifer"];

/** The form a species grows in (null: a lidar tree with no species, mostly park and street trees: broad). */
export function formOf(species: string | null | undefined): Form {
  const s = (species ?? "").toLowerCase();
  if (/pine|spruce|fir\b|hemlock|cedar|juniper|arborvitae|yew/.test(s)) return "conifer";
  if (/pear|ginkgo|hornbeam|columnar|fastigiat|cypress|sweetgum|tulip/.test(s)) return "upright";
  if (/honeylocust|honey locust|pagoda|locust|zelkova|cherry|crape|redbud|serviceberry|dogwood/.test(s)) return "fine";
  return "broad";
}

const lv = (...a: number[]) => a;

// Alpha that keeps its coverage far away: the leaf image's alpha grows with its mip level (a mipmapped cut-out
// otherwise thins to nothing), then is sharpened to about a pixel.
const LEAF_ALPHA = /* glsl */ `
#ifdef USE_MAP
{
  vec2 tx = vMapUv * 256.0;
  float lod = max(0.0, 0.5 * log2(max(dot(dFdx(tx), dFdx(tx)), dot(dFdy(tx), dFdy(tx)))));
  diffuseColor.a *= 1.0 + 0.33 * lod;
  diffuseColor.a = clamp((diffuseColor.a - 0.45) / max(fwidth(diffuseColor.a), 1e-4) + 0.5, 0.0, 1.0);
  if (diffuseColor.a < 0.02) discard;
}
#endif
`;
/** Where the limbs start up the trunk (share of its length): three crown bases per form, the nearest to each tree's
 *  measured crown base is drawn. */
const RAISE = [0.18, 0.4, 0.62];

function options(form: Form, lite: boolean, seed: number, raise: number): TreeOptions {
  const base: TreeOptions = {
    seed,
    type: "deciduous",
    levels: 3,
    angle: lv(0, 46, 60, 55),
    children: lv(7, 4, 3),
    force: 0.02,
    gnarliness: lv(0.03, 0.2, 0.18, 0.09),
    length: lv(40, 26, 10, 5),
    radius: lv(1.6, 0.62, 0.7, 0.7),
    sections: lv(6, 4, 2, 1),
    segments: lv(6, 4, 3, 3),
    start: lv(0, 0.3, 0.3, 0),
    taper: lv(0.7, 0.7, 0.7, 0.7),
    twist: lv(0.09, -0.07, 0, 0),
    leaves: { angle: 50, count: 5, start: 0.15, size: 4.4, sizeVariance: 0.35, double: true },
  };
  if (form === "fine") {
    Object.assign(base, { children: lv(6, 4, 3), angle: lv(0, 52, 58, 50), length: lv(36, 28, 11, 5), force: 0.0 });
    base.leaves = { ...base.leaves, size: 3.6, count: 5 };
  } else if (form === "upright") {
    Object.assign(base, { children: lv(8, 4, 3), angle: lv(0, 24, 40, 45), length: lv(46, 22, 8, 4), force: 0.06, start: lv(0, 0.2, 0.25, 0) });
    base.leaves = { ...base.leaves, size: 3.8, count: 5, angle: 35 };
  } else if (form === "conifer") {
    Object.assign(base, {
      type: "evergreen",
      levels: 1,
      children: lv(38),
      angle: lv(0, 105),
      length: lv(48, 16),
      radius: lv(1.3, 0.4),
      sections: lv(10, 3),
      segments: lv(6, 3),
      start: lv(0, 0.22),
      force: -0.02,
      gnarliness: lv(0.0, 0.05),
    });
    base.leaves = { angle: 40, count: 9, start: 0.1, size: 5.5, sizeVariance: 0.3, double: true };
  }
  base.start = [...base.start];
  base.start[1] = form === "conifer" ? raise * 0.6 : raise;
  if (lite) {
    // the whole box: no twigs; the leaves grow on the second level, fewer and larger
    if (base.type === "deciduous") {
      // (each of the trunk's limbs runs on into one leafy shoot: about 330 triangles a tree)
      base.levels = 2;
      base.children = lv(6, 0);
      base.sections = lv(4, 2, 2);
      base.segments = lv(4, 3, 3);
      base.leaves = { ...base.leaves, count: 4, size: base.leaves.size * 3.2, start: 0.0 };
    } else {
      base.children = lv(12);
      base.sections = lv(5, 2);
      base.segments = lv(4, 3);
      base.leaves = { ...base.leaves, count: 3, size: base.leaves.size * 2.2 };
    }
  }
  return base;
}

/** A form's geometry, scaled so its crown (the leaves) is 1 across at its widest (radius 1) and the tree 1 tall from
 *  the ground; leaf normals bent outward from the crown's centre. */
function grow(form: Form, lite: boolean, raise: number) {
  const { branches, leaves } = growTree(options(form, lite, form === "broad" ? 36330 : form === "fine" ? 4127 : form === "upright" ? 9071 : 5513, raise));
  leaves.computeBoundingBox();
  branches.computeBoundingBox();
  const lb = leaves.boundingBox!;
  const top = Math.max(lb.max.y, branches.boundingBox!.max.y);
  const rx = Math.max(Math.abs(lb.min.x), Math.abs(lb.max.x), Math.abs(lb.min.z), Math.abs(lb.max.z)) * 0.85; // the bulk of the crown, not the odd card that pokes out
  const m = new THREE.Matrix4().makeScale(1 / rx, 1 / top, 1 / rx);
  branches.applyMatrix4(m);
  leaves.applyMatrix4(m);
  // crown-volume normals: from the crown's centre (its shape squashed to a sphere), mixed with a little noise
  const P = leaves.attributes.position.array as Float32Array;
  const cy = ((lb.min.y + lb.max.y) / 2) / top;
  const hy = Math.max(0.15, (lb.max.y - lb.min.y) / top / 2);
  const N = new Float32Array(P.length);
  const v = new THREE.Vector3();
  for (let i = 0; i < P.length; i += 12) {
    // one normal per card (its centre), so a card is evenly lit
    let x = 0, y = 0, z = 0;
    for (let k = 0; k < 4; k++) {
      x += P[i + k * 3] / 4;
      y += P[i + k * 3 + 1] / 4;
      z += P[i + k * 3 + 2] / 4;
    }
    v.set(x, ((y - cy) / hy) * 0.8 + 0.25, z).normalize();
    for (let k = 0; k < 4; k++) N.set([v.x, v.y, v.z], i + k * 3);
  }
  leaves.setAttribute("normal", new THREE.BufferAttribute(N, 3));
  leaves.computeBoundingSphere();
  branches.computeBoundingSphere();
  // the crown's base as a share of the height (the lowest tenth of the leaves aside)
  const ys: number[] = [];
  for (let i = 1; i < P.length; i += 12) ys.push(P[i]);
  ys.sort((a, b) => a - b);
  return { branches, leaves, base: ys[Math.floor(ys.length * 0.1)] ?? 0.3 };
}

/** The leaf image: a cluster of small leaves on a twig, drawn once (256 px, RGBA). */
function leafTexture(): THREE.Texture {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d")!;
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.strokeStyle = "rgb(70,55,40)";
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(S / 2, S);
  g.quadraticCurveTo(S * 0.45, S * 0.55, S * 0.52, S * 0.12);
  g.stroke();
  for (let i = 0; i < 26; i++) {
    const t = rnd();
    const ax = S * (0.5 + (rnd() - 0.5) * 0.5 * (1 - t * 0.4));
    const ay = S * (0.95 - t * 0.85);
    const ang = (rnd() - 0.5) * 2.6 + (ax < S / 2 ? -0.6 : 0.6);
    const len = S * (0.16 + rnd() * 0.08);
    const wid = len * (0.38 + rnd() * 0.15);
    const l = 0.8 + rnd() * 0.4;
    const r = Math.round(93 * l + rnd() * 12), gr = Math.round(122 * l + rnd() * 14), b = Math.round(69 * l); // #5d7a45, Blender's olive
    g.save();
    g.translate(ax, ay);
    g.rotate(ang);
    const grad = g.createLinearGradient(-wid, 0, wid, 0);
    grad.addColorStop(0, `rgb(${Math.round(r * 0.8)},${Math.round(gr * 0.8)},${Math.round(b * 0.8)})`);
    grad.addColorStop(0.5, `rgb(${r},${gr},${b})`);
    grad.addColorStop(1, `rgb(${Math.round(r * 0.9)},${Math.round(gr * 0.92)},${Math.round(b * 0.9)})`);
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(wid, -len * 0.25, wid * 0.7, -len * 0.85, 0, -len);
    g.bezierCurveTo(-wid * 0.7, -len * 0.85, -wid, -len * 0.25, 0, 0);
    g.fill();
    g.strokeStyle = `rgba(30,45,20,0.35)`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -len * 0.9);
    g.stroke();
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.anisotropy = 4;
  return tex;
}

export type TreeSpot = { x: number; z: number; y0: number; h: number; r: number; form: Form; tint: number; base: number | null };

/** Each tree of the layer from its crown and trunk meshes (featureId = tree index): where it stands, its height above
 *  the ground and its crown radius. Ids, not vertex counts, tie them together. */
export function treeSpots(meshes: THREE.Mesh[], species: (i: number) => string | null | undefined, canopy: Canopy | null = null): TreeSpot[] {
  type Acc = { x0: number; x1: number; z0: number; z1: number; top: number; base: number };
  const acc = new Map<number, Acc>();
  for (const m of meshes) {
    const ids = m.geometry.attributes.featureId?.array as ArrayLike<number> | undefined;
    if (!ids || !m.isMesh) continue;
    const P = m.geometry.attributes.position.array as ArrayLike<number>;
    const trunk = /trunk|bark/i.test(((m.userData.axonDraw ?? m.material) as THREE.Material).name ?? "");
    for (let v = 0; v < ids.length; v++) {
      const id = Math.round(ids[v]);
      let a = acc.get(id);
      if (!a) acc.set(id, (a = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, top: -Infinity, base: Infinity }));
      const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
      if (y > a.top) a.top = y;
      if (trunk) {
        if (y < a.base) a.base = y;
      } else {
        if (x < a.x0) a.x0 = x;
        if (x > a.x1) a.x1 = x;
        if (z < a.z0) a.z0 = z;
        if (z > a.z1) a.z1 = z;
      }
    }
  }
  const out: TreeSpot[] = [];
  for (const [id, a] of [...acc].sort((p, q) => p[0] - q[0])) {
    if (!Number.isFinite(a.x0)) continue;
    const base = Number.isFinite(a.base) ? a.base : a.top - 10;
    let h = Math.max(2, a.top - base);
    let r = Math.max(1, Math.min(h * 0.75, Math.max(a.x1 - a.x0, a.z1 - a.z0) / 2));
    let crownBase: number | null = null;
    if (canopy) {
      const cx = (a.x0 + a.x1) / 2, cz = (a.z0 + a.z1) / 2;
      const res = canopy.res;
      // the canopy's top over the crown, then the area around it at more than half that height
      let top = 0;
      for (let dz = -r; dz <= r; dz += res)
        for (let dx = -r; dx <= r; dx += res) if (dx * dx + dz * dz <= r * r) top = Math.max(top, canopyAt(canopy, cx + dx, cz + dz)?.top ?? 0);
      if (top > 2 && Math.abs(top - h) < 0.5 * h) {
        h = top;
        const R = 1.6 * r;
        let cells = 0;
        for (let dz = -R; dz <= R; dz += res)
          for (let dx = -R; dx <= R; dx += res) if (dx * dx + dz * dz <= R * R && (canopyAt(canopy, cx + dx, cz + dz)?.top ?? 0) > 0.5 * top) cells++;
        if (cells > 0) r = Math.min(r, Math.max(0.7 * r, Math.sqrt((cells * res * res) / Math.PI))); // a closed canopy is shared: never wider than the layer's crown
        // the crown's measured base (lidar, the bottom of the branches): the median over the crown
        const bs: number[] = [];
        for (let dz = -r; dz <= r; dz += res)
          for (let dx = -r; dx <= r; dx += res) {
            const c = dx * dx + dz * dz <= r * r ? canopyAt(canopy, cx + dx, cz + dz) : null;
            if (c && c.top > 0.5 * top && c.base > 0) bs.push(c.base);
          }
        if (bs.length) crownBase = Math.min(0.75, bs.sort((p, q) => p - q)[bs.length >> 1] / h);
      }
    }
    const tint = (Math.sin(id * 12.9898 + 1.7) * 43758.5453) % 1;
    out.push({ x: (a.x0 + a.x1) / 2, z: (a.z0 + a.z1) / 2, y0: base, h, r, form: formOf(species(id)), tint: Math.abs(tint), base: crownBase });
  }
  return out;
}

type Set_ = { leaves: THREE.InstancedMesh; branches: THREE.InstancedMesh; trees: number[] };

/** The whole sphere is inside the frustum (every plane has it on the inner side). */
function sphereInside(f: THREE.Frustum, s: THREE.Sphere): boolean {
  for (const p of f.planes) if (p.distanceToPoint(s.center) < s.radius) return false;
  return true;
}

/**
 * The real look's trees. Add `group` beside the layer's meshes (model space); call `update` every frame with the
 * camera: the trees in view go into the instanced meshes at the detail the zoom needs (only when the view or the
 * trees' visibility changed).
 */
export class RealTrees {
  readonly group = new THREE.Group();
  readonly materials: THREE.Material[] = [];
  private sets: Record<string, Set_> = {};
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4();
  private variant: number[];
  private drawn = -1;
  // the view the trees were last culled for: camera, projection, the layer's lift, lite, squash (numbers, no string)
  private last = new Float64Array(16 + 16 + 3).fill(NaN);
  // culling: each tree's padded bounds and its two sets (full and lite), and a coarse grid of cells over them, so a
  // view tests a cell before the trees in it
  private padded: THREE.Sphere[] = [];
  private setOf: [Set_, Set_][] = [];
  private cells: { sphere: THREE.Sphere; trees: number[] }[] = [];
  private matrices: THREE.Matrix4[];
  private spheres: THREE.Sphere[];
  private colors: THREE.Color[];

  constructor(
    readonly spots: TreeSpot[],
    u: InstanceUniforms,
    clip: THREE.Plane[],
  ) {
    this.group.name = "real-trees";
    const map = leafTexture();
    const leafMat = new THREE.MeshStandardMaterial({ map, color: "#ffffff", roughness: 0.92, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.45 });
    // no alpha to coverage: with the screen-space AO pass it leaves a grey sparkle over the crowns
    leafMat.onBeforeCompile = (sh) => {
      patchInstance(sh, u, false);
      // leaves are matte and many: little sheen, or the crowns sparkle blue-grey
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <aomap_fragment>", "reflectedLight.directSpecular *= 0.15;\nreflectedLight.indirectSpecular *= 0.1;\n#include <aomap_fragment>")
        .replace("#include <alphatest_fragment>", LEAF_ALPHA)
        // the crown's normals, not the card's side: a card seen from behind is lit as the crown is there
        .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);")
        // light through the outer leaves: where the crown faces the sun, a little of it comes through to the eye
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directDiffuse *= 1.25;");
    };
    leafMat.customProgramCacheKey = () => "axon-real-leaves";
    const leafDepth = new THREE.MeshDepthMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide });
    leafDepth.onBeforeCompile = (sh) => {
      patchInstance(sh, u, false);
      sh.fragmentShader = sh.fragmentShader.replace("#include <alphatest_fragment>", LEAF_ALPHA);
    };
    leafDepth.customProgramCacheKey = () => "axon-real-leaves-depth";
    const barkMat = new THREE.MeshStandardMaterial({ color: "#56493e", roughness: 0.92, metalness: 0 });
    barkMat.onBeforeCompile = (sh) => patchInstance(sh, u, false);
    barkMat.customProgramCacheKey = () => "axon-real-bark";
    const barkDepth = new THREE.MeshDepthMaterial();
    barkDepth.onBeforeCompile = (sh) => patchInstance(sh, u, false);
    barkDepth.customProgramCacheKey = () => "axon-real-bark-depth";
    for (const m of [leafMat, barkMat]) {
      m.userData.clip = clip; // attached while the Cut is on (realLook.ts setCut)
      m.clippingPlanes = [];
      m.clipShadows = true;
    }
    this.materials.push(leafMat, barkMat);
    // each form with three crown bases; each tree takes the one nearest its measured base (the middle one without)
    const bases: Record<string, number[]> = {};
    const grown: Record<string, ReturnType<typeof grow>> = {};
    for (const form of FORMS)
      for (const lite of [false, true])
        RAISE.forEach((raise, v) => {
          if (!spots.some((s) => s.form === form)) return;
          const g = grow(form, lite, raise);
          grown[`${form}|${v}|${lite}`] = g;
          if (!lite) (bases[form] ??= [])[v] = g.base;
        });
    this.variant = spots.map((s) => {
      if (s.base == null) return 1;
      const b = bases[s.form];
      let best = 1;
      b.forEach((x, v) => Math.abs(x - s.base!) < Math.abs(b[best] - s.base!) && (best = v));
      return best;
    });
    const count: Record<string, number> = {};
    spots.forEach((s, i) => (count[`${s.form}|${this.variant[i]}`] = (count[`${s.form}|${this.variant[i]}`] ?? 0) + 1));
    for (const form of FORMS)
      for (let v = 0; v < RAISE.length; v++) {
      const n = count[`${form}|${v}`];
      if (!n) continue;
      for (const lite of [false, true]) {
        const g = grown[`${form}|${v}|${lite}`];
        const leaves = new THREE.InstancedMesh(g.leaves, leafMat, n);
        const branches = new THREE.InstancedMesh(g.branches, barkMat, n);
        leaves.customDepthMaterial = leafDepth;
        branches.customDepthMaterial = barkDepth;
        for (const im of [leaves, branches]) {
          im.castShadow = im.receiveShadow = true;
          im.frustumCulled = false; // culled per tree in update()
          im.count = 0;
          this.group.add(im);
        }
        leaves.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
        this.sets[`${form}|${v}|${lite}`] = { leaves, branches, trees: [] };
      }
    }
    // each tree's place, size and turn; its bounds for culling; its leaf tint
    const q = new THREE.Quaternion();
    this.matrices = spots.map((s, i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), (i * 2.399963) % (2 * Math.PI));
      return new THREE.Matrix4().compose(new THREE.Vector3(s.x, s.y0, s.z), q, new THREE.Vector3(s.r, s.h, s.r));
    });
    this.spheres = spots.map((s) => new THREE.Sphere(new THREE.Vector3(s.x, s.y0 + s.h / 2, s.z), Math.hypot(s.r, s.h / 2)));
    // a tint per tree over the leaf image's own greens: a little yellower or bluer, lighter or darker
    this.colors = spots.map((s) => {
      const t = (s.tint * 7.31) % 1;
      const k = 0.9 + 0.3 * ((s.tint * 3.17) % 1);
      return new THREE.Color((1.02 + 0.18 * t) * k, k, (0.85 - 0.15 * t) * k); // toward olive
    });
  }

  /** The view changed enough to cull again (the old string key's precision: 1e-3 view, 1e-4 projection). */
  private viewChanged(camera: THREE.Camera, parent: THREE.Object3D, lite: boolean, squash: number): boolean {
    const L = this.last;
    const v = camera.matrixWorldInverse.elements;
    const p = camera.projectionMatrix.elements;
    let changed = false;
    for (let i = 0; i < 16; i++) {
      if (!(Math.abs(v[i] - L[i]) < 5e-4)) changed = true;
      if (!(Math.abs(p[i] - L[16 + i]) < 5e-5)) changed = true;
    }
    const lift = parent.matrixWorld.elements[13];
    if (!(Math.abs(lift - L[32]) < 5e-3) || (lite ? 1 : 0) !== L[33] || !(Math.abs(squash - L[34]) < 5e-4)) changed = true;
    if (!changed) return false;
    for (let i = 0; i < 16; i++) {
      L[i] = v[i];
      L[16 + i] = p[i];
    }
    L[32] = lift;
    L[33] = lite ? 1 : 0;
    L[34] = squash;
    return true;
  }

  /** The padded bounds, each tree's sets and the grid, built on the first update. */
  private index() {
    const CELL = 60; // m
    const byCell = new Map<number, number[]>();
    this.spots.forEach((t, i) => {
      // exploded, heights ease down: the bounds only get smaller, so the unsquashed ones are safe
      // with a margin: a tree just out of view still casts its shadow into it
      const pad = this.spheres[i].clone();
      pad.radius += 4 + t.h * 0.8;
      this.padded.push(pad);
      this.setOf.push([this.sets[`${t.form}|${this.variant[i]}|false`], this.sets[`${t.form}|${this.variant[i]}|true`]]);
      const k = Math.floor(t.x / CELL) * 100003 + Math.floor(t.z / CELL);
      let c = byCell.get(k);
      if (!c) byCell.set(k, (c = []));
      c.push(i);
    });
    const box = new THREE.Box3();
    const b = new THREE.Box3();
    for (const trees of byCell.values()) {
      box.makeEmpty();
      for (const i of trees) box.union(this.padded[i].getBoundingBox(b));
      this.cells.push({ sphere: box.getBoundingSphere(new THREE.Sphere()), trees });
    }
  }

  /** Fill the instanced meshes with the trees in view. pxPerM: device pixels per metre (orthographic zoom). */
  update(camera: THREE.Camera, parent: THREE.Object3D, pxPerM: number, squash: number): boolean {
    parent.updateWorldMatrix(true, false);
    const lite = pxPerM * 14 < 70; // a 14 m tree under ~70 px: the light trees
    if (!this.viewChanged(camera, parent, lite, squash)) return false;
    if (!this.cells.length) this.index();
    this.m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(parent.matrixWorld);
    this.frustum.setFromProjectionMatrix(this.m4);
    for (const s of Object.values(this.sets)) s.trees.length = 0;
    const li = lite ? 1 : 0;
    for (const c of this.cells) {
      const inside = sphereInside(this.frustum, c.sphere);
      if (!inside && !this.frustum.intersectsSphere(c.sphere)) continue;
      for (const i of c.trees) if (inside || this.frustum.intersectsSphere(this.padded[i])) this.setOf[i][li].trees.push(i);
    }
    // what is drawn: unchanged (only the view moved) means the shadow map need not be redrawn
    let h = lite ? 1 : 0;
    for (const s of Object.values(this.sets)) for (const ti of s.trees) h = (h * 31 + ti + 1) % 2147483647;
    if (h === this.drawn) return false;
    this.drawn = h;
    for (const s of Object.values(this.sets)) {
      s.trees.forEach((ti, k) => {
        s.leaves.setMatrixAt(k, this.matrices[ti]);
        s.branches.setMatrixAt(k, this.matrices[ti]);
        s.leaves.setColorAt(k, this.colors[ti]);
      });
      s.leaves.count = s.branches.count = s.trees.length;
      s.leaves.instanceMatrix.needsUpdate = s.branches.instanceMatrix.needsUpdate = true;
      if (s.leaves.instanceColor) s.leaves.instanceColor.needsUpdate = true;
    }
    return true;
  }

  /** In leaf or bare (branches only), and whether the trees cast shadows: the sun tool's trees setting while its live
   *  sun is on, so what is drawn agrees with the shade it reports. Returns true when it changed. */
  setMode(leaves: boolean, cast: boolean): boolean {
    const k = `${leaves}|${cast}`;
    if (k === this.mode) return false;
    this.mode = k;
    for (const s of Object.values(this.sets)) {
      s.leaves.visible = leaves;
      s.leaves.castShadow = s.branches.castShadow = cast;
    }
    return true;
  }
  private mode = "";

  /** Triangles drawn now (for the look-dev checks). */
  triangles(): number {
    let n = 0;
    for (const s of Object.values(this.sets)) n += s.trees.length * ((s.leaves.geometry.index!.count + s.branches.geometry.index!.count) / 3);
    return n;
  }
}

/** The layer's own crowns and trunks in the real look: not drawn (the trees above stand in their place), still
 *  picked (the picking pass swaps in its own material). */
export const hiddenTreeMaterial = () => new THREE.MeshBasicMaterial({ visible: false });
