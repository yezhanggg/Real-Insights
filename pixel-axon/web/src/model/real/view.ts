// What the camera sees, for the real look's streaming and shadows: where the view's rays first meet the city (a
// coarse height grid of the buildings), and a sun shadow camera fitted to those points when the view is close, so
// shadows stay crisp up close and the shadow map is still redrawn only when the fit changes.
import * as THREE from "three";

const a = new THREE.Vector3();

/**
 * The buildings as a grid of heights (model space, 4 m cells; each cell the top of whatever covers it), for finding
 * where a ray from the camera first meets the city without testing a million triangles.
 */
export class HeightGrid {
  readonly cell = 4;
  readonly n: number;
  readonly h: Float32Array;
  readonly half: number;
  top = 0;
  constructor(meshes: THREE.Mesh[], size: number) {
    this.half = size / 2;
    this.n = Math.ceil(size / this.cell);
    this.h = new Float32Array(this.n * this.n);
    const n = this.n;
    for (const m of meshes) {
      const geo = (m.userData.axonDrawGeometry ?? m.geometry) as THREE.BufferGeometry;
      const P = geo.attributes.position.array as ArrayLike<number>;
      const idx = geo.index?.array;
      const tris = (idx ? idx.length : P.length / 3) / 3;
      for (let t = 0; t < tris; t++) {
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity, y = -Infinity;
        for (let k = 0; k < 3; k++) {
          const v = idx ? idx[t * 3 + k] : t * 3 + k;
          const px = P[v * 3], py = P[v * 3 + 1], pz = P[v * 3 + 2];
          if (px < x0) x0 = px;
          if (px > x1) x1 = px;
          if (pz < z0) z0 = pz;
          if (pz > z1) z1 = pz;
          if (py > y) y = py;
        }
        const c0 = Math.max(0, Math.floor((x0 + this.half) / this.cell));
        const c1 = Math.min(n - 1, Math.floor((x1 + this.half) / this.cell));
        const r0 = Math.max(0, Math.floor((z0 + this.half) / this.cell));
        const r1 = Math.min(n - 1, Math.floor((z1 + this.half) / this.cell));
        for (let r = r0; r <= r1; r++)
          for (let c = c0; c <= c1; c++) {
            const i = r * n + c;
            if (y > this.h[i]) this.h[i] = y;
          }
        if (y > this.top) this.top = y;
      }
    }
  }

  at(x: number, z: number): number {
    const c = Math.floor((x + this.half) / this.cell);
    const r = Math.floor((z + this.half) / this.cell);
    if (c < 0 || r < 0 || c >= this.n || r >= this.n) return 0;
    return this.h[r * this.n + c];
  }

  /** Where the ray o + t d (model space) first meets the grid's tops or the ground; false if it misses the box. */
  march(o: THREE.Vector3, d: THREE.Vector3, out: THREE.Vector3): boolean {
    if (d.y >= -1e-4) return false;
    // start where the ray comes down through the tallest top
    let t = Math.max(0, (this.top + 1 - o.y) / d.y);
    const hz = Math.hypot(d.x, d.z);
    const step = hz > 1e-6 ? (this.cell * 0.5) / hz : (this.top + 1) / -d.y;
    const tGround = -o.y / d.y;
    for (let i = 0; i < 4000 && t <= tGround; i++, t += step) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (Math.abs(x) > this.half || Math.abs(z) > this.half) {
        if ((x > this.half && d.x > 0) || (x < -this.half && d.x < 0) || (z > this.half && d.z > 0) || (z < -this.half && d.z < 0)) return false;
        continue;
      }
      if (y <= this.at(x, z)) {
        out.set(x, y, z);
        return true;
      }
    }
    if (Math.abs(o.x + d.x * tGround) > this.half || Math.abs(o.z + d.z * tGround) > this.half) return false;
    out.copy(o).addScaledVector(d, tGround);
    return true;
  }
}

const o = new THREE.Vector3();
const dir = new THREE.Vector3();
const hit = new THREE.Vector3();

/** What the view sees: where rays through a grid of screen points first meet the city (world points). Null when the
 *  view looks along the ground. off: the model's offset in the world (its box centre). */
export function visibleSurface(camera: THREE.Camera, grid: HeightGrid, off: THREE.Vector3, out: THREE.Vector3[], k = 7): THREE.Vector3[] | null {
  // the points are reused from call to call (kept past out.length), so a moving view allocates nothing
  const pool = ((out as THREE.Vector3[] & { pool?: THREE.Vector3[] }).pool ??= []);
  out.length = 0;
  for (let i = 0; i < k; i++)
    for (let j = 0; j < k; j++) {
      const x = (i / (k - 1)) * 2 - 1;
      const y = (j / (k - 1)) * 2 - 1;
      o.set(x, y, -1).unproject(camera);
      dir.set(x, y, 1).unproject(camera).sub(o).normalize();
      if (Math.abs(dir.y) < 1e-3) return null;
      o.sub(off);
      if (grid.march(o, dir, hit)) {
        const n = out.length;
        const p = (pool[n] ??= new THREE.Vector3());
        out.push(p.copy(hit).add(off));
      }
    }
  return out;
}

type Rect = { l: number; r: number; b: number; t: number };

/**
 * A directional light's shadow camera fitted to a set of world points (the surfaces in view), in the light's own
 * frame. Kept while the view stays inside it and is not much smaller; refitted with a
 * margin, its edges snapped to whole shadow texels, otherwise. Returns true when the fit changed (redraw the map).
 */
export class ShadowFit {
  rect: Rect | null = null;
  texel = 1;
  private x = new THREE.Vector3();
  private y = new THREE.Vector3();
  private z = new THREE.Vector3();

  update(light: THREE.DirectionalLight, points: THREE.Vector3[] | null, full: Rect, mapSize: number): boolean {
    const eye = light.position;
    const target = light.target.position;
    // the shadow camera's frame, as Object3D.lookAt makes it for a camera
    this.z.subVectors(eye, target).normalize();
    this.x.crossVectors(light.shadow.camera.up, this.z);
    if (this.x.lengthSq() < 1e-8) this.x.set(1, 0, 0);
    this.x.normalize();
    this.y.crossVectors(this.z, this.x);
    let need: Rect = full;
    if (points && points.length) {
      need = { l: Infinity, r: -Infinity, b: Infinity, t: -Infinity };
      for (const p of points) {
        a.subVectors(p, eye);
        const px = a.dot(this.x);
        const py = a.dot(this.y);
        need.l = Math.min(need.l, px);
        need.r = Math.max(need.r, px);
        need.b = Math.min(need.b, py);
        need.t = Math.max(need.t, py);
      }
      // the view is a good part of the box: one fit for the whole box
      if ((need.r - need.l) * (need.t - need.b) > 0.35 * (full.r - full.l) * (full.t - full.b)) need = full;
    }
    const cur = this.rect;
    const inside = cur && need.l >= cur.l && need.r <= cur.r && need.b >= cur.b && need.t <= cur.t;
    const area = (r: Rect) => (r.r - r.l) * (r.t - r.b);
    if (cur && inside && (need === full ? cur === full || area(cur) >= area(full) * 0.999 : area(cur) < 5 * area(need))) return false;
    let next: Rect;
    if (need === full) next = full;
    else {
      const mx = (need.r - need.l) * 0.3 + 12;
      const my = (need.t - need.b) * 0.3 + 12;
      const w = Math.max(need.r - need.l + 2 * mx, need.t - need.b + 2 * my); // square texels
      const texel = w / mapSize;
      const cx = (need.l + need.r) / 2;
      const cy = (need.b + need.t) / 2;
      const snap = (v: number) => Math.round(v / texel) * texel;
      next = { l: snap(cx - w / 2), r: snap(cx - w / 2) + w, b: snap(cy - w / 2), t: snap(cy - w / 2) + w };
    }
    this.rect = next;
    this.texel = (next.r - next.l) / mapSize;
    const c = light.shadow.camera;
    c.left = next.l;
    c.right = next.r;
    c.bottom = next.b;
    c.top = next.t;
    c.updateProjectionMatrix();
    return true;
  }

  reset() {
    this.rect = null;
  }
}
