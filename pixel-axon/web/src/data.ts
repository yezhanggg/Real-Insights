// Loads meta.json, voxels.bin and terrain.bin (written by prep/07_bake.py) and packs the
// per-voxel fields into a few vec4 attributes, so the shader stays well under WebGL's
// 16 vertex attributes.

export type Field = { name: string; type: string; components: number; offset: number; bytes: number };
export type Layer = { index: number; key: string; label: string; layer: number; start: number; count: number; palette: string[] };
export type Source = { kind: string; label: string; date: string; what: string; credit?: string; gap_share?: number };

export type Meta = {
  count: number;
  grid: { cols: number; rows: number; voxel_m: number; pixel_m: number; block: number; bbox_lonlat: number[]; crs: string };
  ground_min_m: number;
  fields: Field[];
  layers: Layer[];
  classes: string[];
  disagree: { core: string; edge: string; ground: string };
  explode: { gap_m: number; terrain_exploded: number; flat_height_m: number };
  jitter: { height_m: number; brightness: number };
  terrain: { file: string; cols: number; rows: number; cell_m: number };
  voxels_file?: string; // voxels.bin, or voxels.b64.txt where the host serves no binary files
  photo: { file: string; px: number; pixel_m: number };
  landmarks: Record<string, [number, number, number][]>;
  sources: {
    naip?: { dates: string[]; items: string[] };
    lidar?: { project: string; year: number; points_per_m2?: number; source: string };
    model?: Source;
    city?: Source;
  };
  stats: {
    class_share_model: Record<string, number>;
    class_share_city: Record<string, number>;
    disagreement: { all: number; core: number; edge: number; edge_band_px_share: number };
    top_confusions: { city: string; model: string; px: number }[];
    sanity: Record<string, number>;
    dates: { naip: string; lidar: number; model: string; city: string };
  };
};

export type Voxels = {
  n: number;
  cell: Uint16Array; // col, row
  gh: Uint16Array; // ground cm, height cm, hag cm, 0
  klass: Uint8Array; // cls_model, cls_city, shade, flags
  color: Uint8Array; // r, g, b, nir
  misc: Uint8Array; // seed, jit + 128, prob, 0
};

/** One place in data/sites.json; its files sit in data/<id>/. id "" is the old single-site layout (data/meta.json).
 *  hidden: kept off the place switch and never the default, but still opened by a link (?site=<id>). */
export type Site = { id: string; name: string; city: string; hidden?: boolean };

export type Data = {
  site: Site;
  meta: Meta;
  all: Voxels;
  ghost: Voxels;
  ghostIndex: Map<number, number>;
  terrain: Float32Array;
  photoUrl: string;
  /** Height squash for the exploded stack, in m (0 = none): see squashFor. */
  squash: number;
  /** A shell: meta.json only, no voxels yet (a place opened straight in its 3D model). */
  shell?: boolean;
};

/**
 * Exploded, each class layer gets gap_m of room, but a city's towers can be far taller (Center City: 298 m
 * against a 45 m gap). As the stack opens, heights ease to s * ln(1 + h / s): the same at the ground (slope 1),
 * in the same order, and the tallest column ends at 90% of the gap. s is solved for each site; a site that already
 * fits (Mount Washington, 40 m) gets 0, no squash.
 */
export function squashFor(maxHeight: number, gap: number): number {
  const cap = 0.9 * gap;
  if (maxHeight <= cap) return 0;
  const f = (s: number) => s * Math.log1p(maxHeight / s); // rises with s, towards maxHeight
  let lo = 1e-3;
  let hi = 1e7;
  for (let i = 0; i < 80; i++) {
    const mid = Math.sqrt(lo * hi);
    if (f(mid) < cap) lo = mid;
    else hi = mid;
  }
  return lo;
}

// BASE_URL is "./" by default, or "/pixel-axon/" when built for the Vision REAL site (npm run pixel-axon).
const ROOT = `${import.meta.env.BASE_URL}data/`;

// Before sites.json existed the viewer showed this one place from data/ itself.
const FALLBACK: Site[] = [{ id: "", name: "Mount Washington", city: "Pittsburgh" }];

/** Every place, hidden ones included (the first one not hidden is the default). Falls back to the single flat site
 *  when sites.json is missing. */
export async function loadSites(): Promise<Site[]> {
  try {
    const res = await fetch(ROOT + "sites.json");
    if (!res.ok) return FALLBACK;
    const list: unknown = await res.json(); // a dev server answers a missing file with index.html: that throws here
    const ok = Array.isArray(list) ? list.filter((s): s is Site => !!s && typeof s.id === "string" && typeof s.name === "string") : [];
    return ok.length ? ok.map((s) => ({ id: s.id, name: s.name, city: s.city ?? "", hidden: s.hidden === true })) : FALLBACK;
  } catch {
    return FALLBACK;
  }
}

/** The place a link asks for (?site=, hidden ones too), else the first one not hidden. */
export function pickSite(sites: Site[], want: string | null): Site {
  return sites.find((s) => s.id === want) ?? sites.find((s) => !s.hidden) ?? sites[0];
}

/** The places the switch offers: the visible ones, and the one on screen if a link opened a hidden one. */
export function shownSites(sites: Site[], current: string | undefined): Site[] {
  return sites.filter((s) => !s.hidden || s.id === current);
}

async function fetchBytes(url: string, onBytes: (n: number) => void): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`${url}: ${res.status}`);
  const reader = res.body.getReader();
  const parts: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    onBytes(value.length);
  }
  const out = new Uint8Array(got);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  if (!url.endsWith(".b64.txt")) return out.buffer;
  // a host that serves no binary files gets the same bytes as base64 text (tools/pack-artifact.mjs)
  const bin = atob(new TextDecoder().decode(out));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

function view(buf: ArrayBuffer, f: Field) {
  const n = f.bytes;
  switch (f.type) {
    case "uint16":
      return new Uint16Array(buf, f.offset, n / 2);
    case "int8":
      return new Int8Array(buf, f.offset, n);
    default:
      return new Uint8Array(buf, f.offset, n);
  }
}

function pack(buf: ArrayBuffer, meta: Meta, keep?: (i: number, flags: number) => boolean): Voxels {
  const F = Object.fromEntries(meta.fields.map((f) => [f.name, view(buf, f)])) as Record<string, ArrayLike<number>>;
  const N = meta.count;
  const flags = F.flags;
  const idx: number[] = [];
  for (let i = 0; i < N; i++) if (!keep || keep(i, flags[i])) idx.push(i);
  const n = idx.length;
  const v: Voxels = {
    n,
    cell: new Uint16Array(n * 2),
    gh: new Uint16Array(n * 4),
    klass: new Uint8Array(n * 4),
    color: new Uint8Array(n * 4),
    misc: new Uint8Array(n * 4),
  };
  const { cell, ground, height, hag, cls_model, cls_city, shade, rgb, nir, seed, jit, prob } = F;
  for (let k = 0; k < n; k++) {
    const i = idx[k];
    v.cell[k * 2] = cell[i * 2];
    v.cell[k * 2 + 1] = cell[i * 2 + 1];
    v.gh[k * 4] = ground[i];
    v.gh[k * 4 + 1] = height[i];
    v.gh[k * 4 + 2] = hag[i];
    v.klass[k * 4] = cls_model[i];
    v.klass[k * 4 + 1] = cls_city[i];
    v.klass[k * 4 + 2] = shade[i];
    v.klass[k * 4 + 3] = flags[i];
    v.color[k * 4] = rgb[i * 3];
    v.color[k * 4 + 1] = rgb[i * 3 + 1];
    v.color[k * 4 + 2] = rgb[i * 3 + 2];
    v.color[k * 4 + 3] = nir[i];
    v.misc[k * 4] = seed[i];
    v.misc[k * 4 + 1] = jit[i] + 128;
    v.misc[k * 4 + 2] = prob[i];
  }
  return v;
}

async function fetchPhoto(url: string): Promise<string> {
  // fetched with the voxels, so the photo is ready when the site dissolves in (no blank base plate)
  try {
    const res = await fetch(url);
    if (!res.ok) return url;
    return URL.createObjectURL(await res.blob());
  } catch {
    return url;
  }
}

type Progress = (got: number, total: number) => void;
const cache = new Map<string, Promise<Data>>();
const watchers = new Map<string, Set<Progress>>();
const metas = new Map<string, Promise<Meta>>();
const siteBase = (site: Site) => (site.id ? `${ROOT}${site.id}/` : ROOT);

/** A site's meta.json (15-25 kB), once: the title block, the About sheet and the voxels all start from it. */
export function loadMeta(site: Site): Promise<Meta> {
  let p = metas.get(site.id);
  if (!p) {
    p = fetch(siteBase(site) + "meta.json").then((res) => {
      if (!res.ok) throw new Error(`${site.name}: meta.json ${res.status}`);
      return res.json() as Promise<Meta>;
    });
    p.catch(() => metas.delete(site.id));
    metas.set(site.id, p);
  }
  return p;
}

// a 1 x 1 white pixel: the shell's base plate photo (the plate is never drawn while the voxels are away)
const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==";
const none = (): Voxels => ({ n: 0, cell: new Uint16Array(0), gh: new Uint16Array(0), klass: new Uint8Array(0), color: new Uint8Array(0), misc: new Uint8Array(0) });

/** A place with its meta.json and no voxels: enough for the title block, the About sheet and the camera, so a place
 *  can open straight in its 3D model while the 8 MB of voxels wait until they are asked for (loadData). */
export function shellData(site: Site, meta: Meta): Data {
  return {
    site,
    meta,
    all: none(),
    ghost: none(),
    ghostIndex: new Map(),
    terrain: new Float32Array(meta.terrain.cols * meta.terrain.rows),
    photoUrl: BLANK,
    squash: 0,
    shell: true,
  };
}


/** Load one site, once: a prefetch on hover and the switch itself share the download, and switching back is instant.
 *  onProgress sees the bytes of the voxels and terrain. */
export function loadData(site: Site, onProgress?: Progress): Promise<Data> {
  const set = watchers.get(site.id) ?? new Set<Progress>();
  watchers.set(site.id, set);
  if (onProgress) set.add(onProgress);
  let p = cache.get(site.id);
  if (!p) {
    p = fetchSite(site, (g, t) => set.forEach((f) => f(g, t)));
    p.catch(() => cache.delete(site.id)); // a failed load can be tried again
    cache.set(site.id, p);
  }
  if (onProgress) p.then(() => set.delete(onProgress), () => set.delete(onProgress));
  return p;
}

async function fetchSite(site: Site, onProgress: (got: number, total: number) => void): Promise<Data> {
  const BASE = siteBase(site);
  const meta = await loadMeta(site);
  const voxBytes = meta.fields.reduce((s, f) => s + f.bytes + ((4 - (f.bytes % 4)) % 4), 0);
  const terBytes = meta.terrain.cols * meta.terrain.rows * 2;
  const total = voxBytes + terBytes;
  let got = 0;
  const scale = meta.voxels_file?.endsWith(".b64.txt") ? 0.75 : 1; // base64 text is 4/3 the bytes
  const tick = (n: number) => onProgress(Math.min((got += n * scale), total), total);
  const [vb, tb, photoUrl] = await Promise.all([
    fetchBytes(BASE + (meta.voxels_file ?? "voxels.bin"), tick),
    fetchBytes(BASE + meta.terrain.file, tick),
    fetchPhoto(BASE + meta.photo.file),
  ]);
  const all = pack(vb, meta);
  const ghost = pack(vb, meta, (_i, f) => (f & 3) !== 0);
  const ghostIndex = new Map<number, number>();
  for (let k = 0; k < ghost.n; k++) ghostIndex.set(ghost.cell[k * 2 + 1] * meta.grid.cols + ghost.cell[k * 2], k);
  const t16 = new Uint16Array(tb);
  const terrain = new Float32Array(t16.length);
  for (let i = 0; i < t16.length; i++) terrain[i] = t16[i] / 100;
  // the tallest column either class map can draw (height for the model, hag for the city map)
  let maxCm = 0;
  for (let k = 0; k < all.n; k++) maxCm = Math.max(maxCm, all.gh[k * 4 + 1], all.gh[k * 4 + 2]);
  const squash = squashFor(maxCm / 100, meta.explode.gap_m);
  return { site, meta, all, ghost, ghostIndex, terrain, photoUrl, squash };
}
