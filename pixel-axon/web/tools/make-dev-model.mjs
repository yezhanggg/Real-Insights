// A stand-in for the Center City LOD2 model, so the viewer's Model mode can be built and tested
// before the real files exist. Everything follows the model contract (see src/model/types.ts):
// per-layer meshopt-compressed .glb files, Y-up, +X east, -Z north, metres, origin at the box
// centre, y = 0 at the box's lowest ground, buildings with a _FEATURE_ID per vertex indexing
// buildings.json, trees with EXT_mesh_gpu_instancing.
//
// The massing is made from the site's baked voxels (city land cover + lidar height), lot by lot,
// so the towers stand roughly where the real ones do. It is not real building data: the names,
// addresses, years and uses are invented, and the viewer must never ship it.
//
//   node tools/make-dev-model.mjs [site] [out]   (defaults: center-city, public/data/_dev/model)
import { Document, Logger, NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshGPUInstancing } from "@gltf-transform/extensions";
import { meshopt } from "@gltf-transform/functions";
import { MeshoptEncoder } from "meshoptimizer";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const here = path.dirname(new URL(import.meta.url).pathname);
const site = process.argv[2] ?? "center-city";
const out = path.resolve(process.argv[3] ?? path.join(here, "../public/data/_dev/model"));
const src = path.join(here, "../public/data", site);
const meta = JSON.parse(fs.readFileSync(path.join(src, "meta.json"), "utf8"));
const bin = fs.readFileSync(path.join(src, "voxels.bin"));
const field = (name, Ctor) => {
  const f = meta.fields.find((x) => x.name === name);
  return new Ctor(bin.buffer.slice(bin.byteOffset + f.offset, bin.byteOffset + f.offset + f.bytes));
};

const N = meta.grid.cols;
const V = meta.grid.voxel_m;
const SIZE = N * V;
const HALF = SIZE / 2;
const cls = new Uint8Array(N * N);
const top = new Float32Array(N * N); // city-map height above ground, m
const gnd = new Float32Array(N * N); // ground above the box's lowest ground, m
{
  const cell = field("cell", Uint16Array);
  const c = field("cls_city", Uint8Array);
  const hag = field("hag", Uint16Array);
  const ground = field("ground", Uint16Array);
  for (let i = 0; i < meta.count; i++) {
    const k = cell[i * 2 + 1] * N + cell[i * 2];
    cls[k] = c[i];
    top[k] = hag[i] / 100;
    gnd[k] = ground[i] / 100;
  }
}
const TREE = meta.classes.indexOf("tree");
const BLDG = meta.classes.indexOf("building");
const X = (col) => (col + 0.5) * V - HALF; // model space: origin at the box centre
const Z = (row) => (row + 0.5) * V - HALF;
const ground = (x, z) => {
  const c = Math.max(0, Math.min(N - 1, Math.floor((x + HALF) / V)));
  const r = Math.max(0, Math.min(N - 1, Math.floor((z + HALF) / V)));
  return gnd[r * N + c];
};

let seed = 7;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const pct = (a, p) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(p * a.length))] : 0);

// ---- a tiny mesh builder: flat-shaded triangles with optional ids and uvs ---------------------
class Mesh {
  constructor() {
    this.p = [];
    this.n = [];
    this.uv = [];
    this.id = [];
    this.i = [];
  }
  get count() {
    return this.p.length / 3;
  }
  vert(x, y, z, nx, ny, nz, id = 0, u = 0, v = 0) {
    this.p.push(x, y, z);
    this.n.push(nx, ny, nz);
    this.id.push(id);
    this.uv.push(u, v);
    return this.count - 1;
  }
  /** a quad from four corners, counter-clockwise seen from the outside */
  quad(a, b, c, d, id) {
    const nrm = normal(a, b, c);
    const k = [a, b, c, d].map((q) => this.vert(q[0], q[1], q[2], ...nrm, id));
    this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]);
  }
  tri(a, b, c, id) {
    const nrm = normal(a, b, c);
    const k = [a, b, c].map((q) => this.vert(q[0], q[1], q[2], ...nrm, id));
    this.i.push(...k);
  }
  /** a closed box from y0 to y1 */
  box(x0, z0, x1, z1, y0, y1, id) {
    const A = [x0, y0, z0], B = [x1, y0, z0], C = [x1, y0, z1], D = [x0, y0, z1];
    const a = [x0, y1, z0], b = [x1, y1, z0], c = [x1, y1, z1], d = [x0, y1, z1];
    this.quad(d, c, b, a, id); // top
    this.quad(A, B, C, D, id); // bottom
    this.quad(D, C, c, d, id); // south (+z)
    this.quad(B, A, a, b, id); // north (-z)
    this.quad(C, B, b, c, id); // east
    this.quad(A, D, d, a, id); // west
  }
  /** walls from y0 to y1 and a gable roof rising `rise` along the longer side */
  gable(x0, z0, x1, z1, y0, y1, rise, id) {
    const alongX = x1 - x0 >= z1 - z0;
    const A = [x0, y0, z0], B = [x1, y0, z0], C = [x1, y0, z1], D = [x0, y0, z1];
    const a = [x0, y1, z0], b = [x1, y1, z0], c = [x1, y1, z1], d = [x0, y1, z1];
    this.quad(A, B, C, D, id);
    this.quad(D, C, c, d, id);
    this.quad(B, A, a, b, id);
    this.quad(C, B, b, c, id);
    this.quad(A, D, d, a, id);
    const r = y1 + rise;
    if (alongX) {
      const zm = (z0 + z1) / 2;
      const p = [x0, r, zm], q = [x1, r, zm];
      this.quad(d, c, q, p, id); // south slope
      this.quad(b, a, p, q, id); // north slope
      this.tri(a, d, p, id);
      this.tri(c, b, q, id);
    } else {
      const xm = (x0 + x1) / 2;
      const p = [xm, r, z0], q = [xm, r, z1];
      this.quad(c, b, p, q, id); // east slope
      this.quad(a, d, q, p, id); // west slope
      this.tri(b, a, p, id);
      this.tri(d, c, q, id);
    }
  }
}
function normal(a, b, c) {
  const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const l = Math.hypot(...n) || 1;
  return n.map((x) => x / l);
}

// ---- buildings: one per 12 x 12 voxel lot that is mostly building in the city map ----------------
const LOT = 12;
const USES = ["Residential", "Residential", "Residential", "Office", "Mixed use", "Retail", "Institutional", "Hotel", "Parking", "Religious"];
const STREETS = ["Arch", "Cherry", "Race", "Market", "Chestnut", "Sansom", "Walnut", "Locust", "Spruce", "Ludlow"];
const bm = new Mesh();
const buildings = [];
const lots = []; // parcels: every lot's rectangle
for (let lr = 0; lr < N; lr += LOT) {
  for (let lc = 0; lc < N; lc += LOT) {
    const r1 = Math.min(N, lr + LOT);
    const c1 = Math.min(N, lc + LOT);
    lots.push([X(lc) - V / 2, Z(lr) - V / 2, X(c1 - 1) + V / 2, Z(r1 - 1) + V / 2]);
    const hs = [];
    let minc = N, maxc = -1, minr = N, maxr = -1, gmin = Infinity, gsum = 0;
    for (let r = lr; r < r1; r++)
      for (let c = lc; c < c1; c++) {
        const k = r * N + c;
        gmin = Math.min(gmin, gnd[k]);
        if (cls[k] !== BLDG) continue;
        hs.push(top[k]);
        gsum += gnd[k];
        minc = Math.min(minc, c);
        maxc = Math.max(maxc, c);
        minr = Math.min(minr, r);
        maxr = Math.max(maxr, r);
      }
    if (hs.length < 0.35 * (r1 - lr) * (c1 - lc)) continue;
    const h = pct(hs, 0.9);
    if (h < 3) continue;
    const id = buildings.length;
    const g = gsum / hs.length;
    const inset = 0.8;
    const x0 = X(minc) - V / 2 + inset, x1 = X(maxc) + V / 2 - inset;
    const z0 = Z(minr) - V / 2 + inset, z1 = Z(maxr) + V / 2 - inset;
    const base = gmin - 1;
    if (h > 50) {
      // a podium and a tower on the cells that rise above 60% of the top
      const podium = Math.max(12, pct(hs, 0.35));
      bm.box(x0, z0, x1, z1, base, g + podium, id);
      let tc0 = N, tc1 = -1, tr0 = N, tr1 = -1;
      for (let r = lr; r < r1; r++)
        for (let c = lc; c < c1; c++)
          if (cls[r * N + c] === BLDG && top[r * N + c] > 0.6 * h) {
            tc0 = Math.min(tc0, c);
            tc1 = Math.max(tc1, c);
            tr0 = Math.min(tr0, r);
            tr1 = Math.max(tr1, r);
          }
      const t = Math.max(h, pct(hs, 0.97));
      if (tc1 >= 0) bm.box(X(tc0) - V / 2 + 1.5, Z(tr0) - V / 2 + 1.5, X(tc1) + V / 2 - 1.5, Z(tr1) + V / 2 - 1.5, g + podium - 0.5, g + t, id);
      if (rand() < 0.5 && tc1 > tc0 + 3 && tr1 > tr0 + 3) {
        const cx = (X(tc0) + X(tc1)) / 2, cz = (Z(tr0) + Z(tr1)) / 2;
        bm.box(cx - 4, cz - 4, cx + 4, cz + 4, g + t - 0.5, g + t + 6, id); // rooftop plant
      }
    } else if (h < 18 && rand() < 0.45) {
      bm.gable(x0, z0, x1, z1, base, g + h - 2.5, 3.5, id);
    } else {
      bm.box(x0, z0, x1, z1, base, g + h, id);
      if (h > 22 && rand() < 0.35) {
        const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
        bm.box(cx - 3, cz - 3, cx + 3, cz + 3, g + h - 0.5, g + h + 4, id);
      }
    }
    const tall = h > 120;
    const year = tall ? 1975 + Math.floor(rand() * 45) : 1850 + Math.floor(rand() * 170);
    const use = tall ? (rand() < 0.7 ? "Office" : "Hotel") : USES[Math.floor(rand() * USES.length)];
    buildings.push({
      id: `dev-${id}`,
      name: tall ? `Tower ${String.fromCharCode(65 + (id % 26))}${Math.floor(id / 26)}` : "",
      address: `${100 + Math.floor((x0 + HALF) * 1.6)} ${STREETS[Math.floor(((z0 + HALF) / SIZE) * STREETS.length)]} St`,
      height_m: Math.round(h * 10) / 10,
      stories: Math.max(1, Math.round(h / 3.8)),
      year_built: rand() < 0.08 ? null : year,
      use: rand() < 0.05 ? null : use,
      source: "Stand-in (dev): lidar height from the voxels; name, address, year and use invented",
    });
  }
}

// ---- ground: the terrain with the aerial photo, on a slab ----------------------------------------
const STEP = 3;
const gm = new Mesh();
const sides = new Mesh();
const G = Math.ceil(N / STEP);
const gi = (c, r) => r * G + c;
for (let r = 0; r < G; r++)
  for (let c = 0; c < G; c++) {
    const cc = Math.min(N - 1, c * STEP), rr = Math.min(N - 1, r * STEP);
    gm.vert(X(cc), gnd[rr * N + cc], Z(rr), 0, 1, 0, 0, (cc + 0.5) / N, (rr + 0.5) / N);
  }
for (let r = 0; r < G - 1; r++)
  for (let c = 0; c < G - 1; c++) gm.i.push(gi(c, r), gi(c, r + 1), gi(c + 1, r), gi(c + 1, r), gi(c, r + 1), gi(c + 1, r + 1));
smoothNormals(gm);
const SLAB = -4;
for (let k = 0; k < G - 1; k++) {
  const e = (c, r) => [gm.p[gi(c, r) * 3], gm.p[gi(c, r) * 3 + 1], gm.p[gi(c, r) * 3 + 2]];
  const down = (q) => [q[0], SLAB, q[2]];
  let a = e(k, 0), b = e(k + 1, 0);
  sides.quad(down(b), down(a), a, b, 0); // north
  a = e(k, G - 1);
  b = e(k + 1, G - 1);
  sides.quad(down(a), down(b), b, a, 0); // south
  a = e(0, k);
  b = e(0, k + 1);
  sides.quad(down(a), down(b), b, a, 0); // west
  a = e(G - 1, k);
  b = e(G - 1, k + 1);
  sides.quad(down(b), down(a), a, b, 0); // east
}
function smoothNormals(m) {
  const n = new Float32Array(m.p.length);
  for (let t = 0; t < m.i.length; t += 3) {
    const [a, b, c] = [m.i[t], m.i[t + 1], m.i[t + 2]];
    const f = normal(m.p.slice(a * 3, a * 3 + 3), m.p.slice(b * 3, b * 3 + 3), m.p.slice(c * 3, c * 3 + 3));
    for (const v of [a, b, c]) for (let j = 0; j < 3; j++) n[v * 3 + j] += f[j];
  }
  for (let v = 0; v < m.count; v++) {
    const l = Math.hypot(n[v * 3], n[v * 3 + 1], n[v * 3 + 2]) || 1;
    for (let j = 0; j < 3; j++) m.n[v * 3 + j] = n[v * 3 + j] / l;
  }
}

// ---- land cover: the model's classes as a texture draped on the terrain ----------------------------
const lcm = new Mesh();
for (let v = 0; v < gm.count; v++) lcm.vert(gm.p[v * 3], gm.p[v * 3 + 1] + 0.2, gm.p[v * 3 + 2], 0, 1, 0, 0, gm.uv[v * 2], gm.uv[v * 2 + 1]);
lcm.i = gm.i.slice();
const lcPng = (() => {
  const model = field("cls_model", Uint8Array);
  const cell = field("cell", Uint16Array);
  const pal = meta.layers.map((l) => l.palette[2].match(/\w\w/g).map((h) => parseInt(h, 16)));
  const px = Buffer.alloc(N * (N * 3 + 1));
  for (let i = 0; i < meta.count; i++) {
    const c = cell[i * 2], r = cell[i * 2 + 1];
    const o = r * (N * 3 + 1) + 1 + c * 3;
    const rgb = pal[model[i]] ?? [200, 200, 200];
    px[o] = rgb[0];
    px[o + 1] = rgb[1];
    px[o + 2] = rgb[2];
  }
  return png(N, N, px);
})();
function png(w, h, raw) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

// ---- parcels: thin strips along each lot's edge ------------------------------------------------------
const pm = new Mesh();
let parcels = 0;
for (const [x0, z0, x1, z1] of lots) {
  if (x1 - x0 < 8 || z1 - z0 < 8) continue;
  parcels++;
  const w = 0.5, i = 1.2;
  const strip = (ax, az, bx, bz) => {
    const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
    const nx = (-dz / l) * w, nz = (dx / l) * w;
    const y = (x, z) => ground(x, z) + 0.45;
    pm.quad([ax - nx, y(ax, az), az - nz], [ax + nx, y(ax, az), az + nz], [bx + nx, y(bx, bz), bz + nz], [bx - nx, y(bx, bz), bz - nz], 0);
  };
  strip(x0 + i, z0 + i, x1 - i, z0 + i);
  strip(x1 - i, z0 + i, x1 - i, z1 - i);
  strip(x1 - i, z1 - i, x0 + i, z1 - i);
  strip(x0 + i, z1 - i, x0 + i, z0 + i);
}
for (let k = 1; k < pm.n.length; k += 3) {
  // strips lie flat: point every normal up whatever the winding
  pm.n[k - 1] = 0;
  pm.n[k] = 1;
  pm.n[k + 1] = 0;
}

// ---- trees: one instance per tree-covered 5 x 5 voxel cell -------------------------------------------
const tm = new Mesh(); // template: 10 m tall, base at the origin
{
  const ring = (y, r, n = 7) => Array.from({ length: n }, (_, k) => [Math.cos((k / n) * Math.PI * 2) * r, y, Math.sin((k / n) * Math.PI * 2) * r]);
  const trunk0 = ring(0, 0.35), trunk1 = ring(3.2, 0.3);
  for (let k = 0; k < 7; k++) tm.quad(trunk0[(k + 1) % 7], trunk0[k], trunk1[k], trunk1[(k + 1) % 7], 0);
  const rings = [ring(2.6, 0.6, 9), ring(4.2, 2.9, 9), ring(6.6, 3.3, 9), ring(8.6, 2.2, 9)];
  const apex = [0, 10, 0];
  for (let j = 0; j < rings.length - 1; j++)
    for (let k = 0; k < 9; k++) tm.quad(rings[j][(k + 1) % 9], rings[j][k], rings[j + 1][k], rings[j + 1][(k + 1) % 9], 0);
  for (let k = 0; k < 9; k++) tm.tri(rings[3][(k + 1) % 9], rings[3][k], apex, 0);
}
const trees = [];
for (let r = 2; r < N; r += 5)
  for (let c = 2; c < N; c += 5) {
    const k = r * N + c;
    if (cls[k] !== TREE || top[k] < 3) continue;
    const x = X(c) + (rand() - 0.5) * 4, z = Z(r) + (rand() - 0.5) * 4;
    const h = Math.min(28, top[k]);
    const s = 0.7 + rand() * 0.5;
    trees.push([x, ground(x, z), z, s * (0.6 + h / 25), h / 10, s * (0.6 + h / 25), rand() * Math.PI * 2]);
  }

// ---- transit: tubes under Market and Broad streets, with station boxes -------------------------------
const xm = new Mesh();
const cityHall = meta.landmarks["City Hall"]?.[0] ?? [830, 20, 402];
const broadX = cityHall[0] + 18 - HALF;
const marketZ = cityHall[2] - HALF;
const tube = (ax, az, bx, bz, y, r) => {
  const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
  const sx = -dz / l, sz = dx / l;
  const n = 12;
  const at = (x, z, t) => [x + sx * Math.cos(t) * r, y + Math.sin(t) * r, z + sz * Math.cos(t) * r];
  for (let k = 0; k < n; k++) {
    const t0 = (k / n) * Math.PI * 2, t1 = ((k + 1) / n) * Math.PI * 2;
    xm.quad(at(ax, az, t0), at(bx, bz, t0), at(bx, bz, t1), at(ax, az, t1), 0);
  }
};
tube(-HALF, marketZ, HALF, marketZ, ground(0, marketZ) - 14, 3.2); // Market-Frankford Line
tube(-HALF, marketZ + 9, broadX - 30, marketZ + 9, ground(0, marketZ) - 9, 2.6); // trolley tunnel
tube(broadX, -HALF, broadX, HALF, ground(broadX, 0) - 22, 3.2); // Broad Street Line
for (const [cx, cz, w, d, y] of [
  [broadX - 60, marketZ, 140, 16, ground(0, marketZ) - 14],
  [broadX - 300, marketZ, 120, 16, ground(0, marketZ) - 14],
  [broadX, marketZ + 200, 14, 130, ground(broadX, 0) - 22],
  [broadX, marketZ - 120, 14, 110, ground(broadX, 0) - 22],
])
  xm.box(cx - w / 2, cz - d / 2, cx + w / 2, cz + d / 2, y - 5, y + 5, 0);

// ---- write the glbs ----------------------------------------------------------------------------------
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.encoder": MeshoptEncoder });
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, "renders"), { recursive: true });

async function write(file, parts, opts = {}) {
  const doc = new Document().setLogger(new Logger(Logger.Verbosity.WARN));
  const buf = doc.createBuffer();
  const scene = doc.createScene();
  const root = doc.createNode(file.replace(".glb", ""));
  scene.addChild(root);
  for (const part of parts) {
    const { mesh: m, color, image, mime, rough = 0.9, ids = false, instances, name } = part;
    const acc = (type, arr) => doc.createAccessor().setType(type).setArray(arr).setBuffer(buf);
    const prim = doc
      .createPrimitive()
      .setAttribute("POSITION", acc("VEC3", new Float32Array(m.p)))
      .setAttribute("NORMAL", acc("VEC3", new Float32Array(m.n)))
      .setIndices(acc("SCALAR", m.count > 65535 ? new Uint32Array(m.i) : new Uint16Array(m.i)));
    if (image) prim.setAttribute("TEXCOORD_0", acc("VEC2", new Float32Array(m.uv)));
    if (ids) prim.setAttribute("_FEATURE_ID", acc("SCALAR", new Uint16Array(m.id)));
    const mat = doc.createMaterial(name ?? "clay").setRoughnessFactor(rough).setMetallicFactor(0);
    if (color) mat.setBaseColorFactor([...color.match(/\w\w/g).map((h) => (parseInt(h, 16) / 255) ** 2.2), 1]);
    if (image) mat.setBaseColorTexture(doc.createTexture(name).setImage(image).setMimeType(mime));
    prim.setMaterial(mat);
    const node = doc.createNode(name ?? "part").setMesh(doc.createMesh(name).addPrimitive(prim));
    if (instances) {
      const ext = doc.createExtension(EXTMeshGPUInstancing).setRequired(true);
      const t = new Float32Array(instances.length * 3), s = new Float32Array(instances.length * 3), q = new Float32Array(instances.length * 4);
      instances.forEach(([x, y, z, sx, sy, sz, rot], k) => {
        t.set([x, y, z], k * 3);
        s.set([sx, sy, sz], k * 3);
        q.set([0, Math.sin(rot / 2), 0, Math.cos(rot / 2)], k * 4);
      });
      node.setExtension("EXT_mesh_gpu_instancing", ext.createInstancedMesh().setAttribute("TRANSLATION", acc("VEC3", t)).setAttribute("SCALE", acc("VEC3", s)).setAttribute("ROTATION", acc("VEC4", q)));
    }
    root.addChild(node);
  }
  if (!opts.raw) await doc.transform(meshopt({ encoder: MeshoptEncoder, level: "medium" }));
  const bytes = await io.writeBinary(doc);
  fs.writeFileSync(path.join(out, file), bytes);
  return bytes.length;
}

const photo = fs.readFileSync(path.join(src, meta.photo.file));
const sizes = {
  transit: await write("transit.glb", [{ mesh: xm, color: "#8b5cf6", name: "transit" }]),
  ground: await write("ground.glb", [
    { mesh: gm, image: photo, mime: "image/jpeg", name: "terrain" },
    { mesh: sides, color: "#e7e2f3", name: "slab" },
  ]),
  landcover: await write("landcover.glb", [{ mesh: lcm, image: lcPng, mime: "image/png", name: "landcover" }]),
  parcels: await write("parcels.glb", [{ mesh: pm, color: "#a78bfa", name: "parcels" }]),
  trees: await write("trees.glb", [{ mesh: tm, color: "#9cc39a", name: "tree", instances: trees }]),
  buildings: await write("buildings.glb", [{ mesh: bm, color: "#f6f4fb", ids: true, name: "buildings" }]),
};
fs.writeFileSync(path.join(out, "buildings.json"), JSON.stringify(buildings));

let maxH = 0;
for (let v = 1; v < bm.p.length; v += 3) maxH = Math.max(maxH, bm.p[v]);
const [ox, oy] = meta.grid.origin_xy;
const model = {
  site,
  crs: meta.grid.crs,
  origin_xy: [ox + HALF, oy - HALF],
  ground_min_m: meta.ground_min_m,
  size_m: Math.round(SIZE),
  max_height_m: Math.round(maxH * 10) / 10,
  layers: [
    { id: "transit", label: "Underground transit", file: "transit.glb", color: "#8b5cf6", count: 3, source: "Stand-in: three tubes along Market and Broad" },
    { id: "ground", label: "Ground and photo", file: "ground.glb", color: "#b8ab8f", count: 1, source: "3DEP lidar terrain with NAIP 2022, from the voxels" },
    { id: "landcover", label: "Land cover (CNN)", file: "landcover.glb", color: "#4caf6e", count: 5, source: "The CNN 2022 classes from the voxels" },
    { id: "parcels", label: "Parcels", file: "parcels.glb", color: "#a78bfa", count: parcels, source: "Stand-in: a regular lot grid" },
    { id: "trees", label: "Trees", file: "trees.glb", color: "#7fb07c", count: trees.length, source: "Stand-in: one tree per tree-covered cell" },
    { id: "buildings", label: "Buildings", file: "buildings.glb", color: "#f6f4fb", count: buildings.length, source: "Stand-in: lots extruded to their lidar height" },
  ],
  renders: { assembled: "renders/assembled.jpg", exploded: "renders/exploded.jpg", section: "renders/section.jpg" },
  credits: [
    "Development stand-in, not real building data: masses from the Pixel Axon voxels (USGS 3DEP lidar, Philadelphia Land Cover 2018).",
    "Ground photo: NAIP 2022, USDA, public domain.",
    "Names, addresses, years and uses are invented for testing.",
  ],
};
fs.writeFileSync(path.join(out, "model.json"), JSON.stringify(model, null, 1));
console.log(`${buildings.length} buildings (${bm.count} vertices), ${trees.length} trees, ${parcels} parcels, max height ${model.max_height_m} m`);
for (const [k, v] of Object.entries(sizes)) console.log(`${k.padEnd(10)} ${(v / 1024).toFixed(0)} KB`);
console.log("->", out);
