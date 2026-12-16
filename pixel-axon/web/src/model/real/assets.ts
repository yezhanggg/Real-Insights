// The real look's images beyond the photo overview (model3d/real_assets.py makes them): the close-up textures (CC0),
// the photo's shadow-lift mask, and the full-resolution photo tiles, streamed in for the part of the box in view when
// the camera is close. (The sky is made in the browser: sky.ts.)
import * as THREE from "three";
import { wake } from "../../scene/frameloop";

/** Run when the page is idle (requestIdleCallback where there is one), at the latest after `ms`. */
const idle = (fn: () => void, ms = 400) =>
  typeof requestIdleCallback === "function" ? requestIdleCallback(fn, { timeout: ms }) : setTimeout(fn, 16);

export type TexInfo = { file: string; size_m: number; source?: string; licence?: string };
export type TilesInfo = { dir: string; grid: number; px: number; pattern: string };

/** A texture from an image, decoded off the main thread, not premultiplied, flipped so v runs up (as TextureLoader). */
export async function loadBitmapTexture(url: string, srgb: boolean): Promise<THREE.Texture> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const blob = await res.blob();
  const bmp = await createImageBitmap(blob, { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" });
  const tex = new THREE.Texture(bmp as unknown as HTMLImageElement);
  tex.flipY = false; // the bitmap is already flipped
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** A close-up texture: R = albedo detail (0.5 = mean), G, B = the normal's x, y. Linear data, repeating. */
export async function loadDetail(url: string, aniso: number): Promise<THREE.Texture> {
  const tex = await loadBitmapTexture(url, false);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = aniso;
  return tex;
}

/** A 1 x 1 stand-in, so every sampler always has something bound. */
export function blankTexture(rgba: [number, number, number, number] = [128, 128, 128, 255]): THREE.DataTexture {
  const t = new THREE.DataTexture(new Uint8Array(rgba), 1, 1, THREE.RGBAFormat);
  t.needsUpdate = true;
  return t;
}

const SLOTS = 4;
const FADE_S = 0.35;
const KEEP = 8; // decoded tiles kept on the GPU (about 21 MB each with mipmaps)

type Tile = { key: string; col: number; row: number; tex: THREE.Texture | null; loading: boolean; used: number; failed?: boolean };

/**
 * The photo's full-resolution tiles (a grid x grid of tile px, col from the west, row from the north), four at a time
 * in four sampler slots. Each frame: when a screen pixel covers less than about two photo texels of the overview,
 * the tiles under the view are fetched (nearest the centre first) and faded into the slots; tiles that are not
 * needed fade out, and the least recently used are dropped past KEEP.
 */
export class PhotoTiles {
  readonly slots: { tex: { value: THREE.Texture }; slot: THREE.Vector4; key: string | null; target: number }[] = [];
  private tiles = new Map<string, Tile>();
  private frame = 0;
  private readonly grid: number;
  constructor(
    private readonly base: string,
    private readonly info: TilesInfo,
    private readonly bounds: [number, number, number, number],
    private readonly overviewPx: number,
    blank: THREE.Texture,
    private readonly aniso: number,
    /** when given, a decoded tile is uploaded (with its mipmaps) at idle time, before any frame samples it: a 4096 px
     *  upload takes 30-50 ms, which would otherwise land inside the frame that first draws the tile */
    private readonly gl: THREE.WebGLRenderer | null = null,
  ) {
    this.grid = info.grid;
    for (let i = 0; i < SLOTS; i++) this.slots.push({ tex: { value: blank }, slot: new THREE.Vector4(-1, -1, 0, 0), key: null, target: 0 });
  }

  private url(col: number, row: number) {
    return `${this.base}${this.info.dir}/${this.info.pattern.replace("{col}", String(col)).replace("{row}", String(row))}`;
  }

  /** wanted: [col, row] tiles, most wanted first (at most SLOTS used). dt: seconds since the last frame. */
  update(wanted: [number, number][], dt: number) {
    this.frame++;
    const want = wanted.slice(0, SLOTS).map(([c, r]) => `${c},${r}`);
    for (const [c, r] of wanted.slice(0, SLOTS)) {
      const key = `${c},${r}`;
      let t = this.tiles.get(key);
      if (!t) {
        t = { key, col: c, row: r, tex: null, loading: false, used: this.frame };
        this.tiles.set(key, t);
      }
      t.used = this.frame;
      if (!t.tex && !t.loading && !t.failed) {
        t.loading = true;
        const tile = t;
        loadBitmapTexture(this.url(c, r), true)
          .then(
            (tex) =>
              new Promise<void>((done) => {
                tex.anisotropy = this.aniso;
                tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
                const ready = () => {
                  tile.tex = tex;
                  wake(2); // the next frame fades it in
                  done();
                };
                if (!this.gl) return ready();
                idle(() => {
                  try {
                    this.gl!.initTexture(tex);
                  } catch {
                    /* uploaded on first use instead */
                  }
                  ready();
                });
              }),
          )
          .catch((err) => {
            console.warn("photo tile:", err);
            tile.failed = true;
          })
          .finally(() => (tile.loading = false));
      }
    }
    // slots: keep a slot's tile while wanted; give free slots to wanted, loaded tiles
    for (const s of this.slots) s.target = s.key && want.includes(s.key) ? 1 : 0;
    for (const key of want) {
      const t = this.tiles.get(key);
      if (!t?.tex || this.slots.some((s) => s.key === key)) continue;
      const free = this.slots.find((s) => !s.key || (s.target === 0 && s.slot.z <= 0.001));
      if (!free) continue;
      free.key = key;
      free.tex.value = t.tex;
      free.slot.set(t.col, t.row, 0, 0);
      free.target = 1;
    }
    const k = Math.min(1, dt / FADE_S);
    for (const s of this.slots) {
      s.slot.z += Math.sign(s.target - s.slot.z) * Math.min(Math.abs(s.target - s.slot.z), k);
      if (s.target === 0 && s.slot.z <= 0.001 && s.key) {
        s.key = null;
        s.slot.set(-1, -1, 0, 0);
      }
    }
    // drop the least recently used beyond KEEP (never one in a slot)
    if (this.tiles.size > KEEP) {
      const old = [...this.tiles.values()].filter((t) => t.tex && !this.slots.some((s) => s.key === t.key)).sort((a, b) => a.used - b.used);
      for (const t of old.slice(0, this.tiles.size - KEEP)) {
        t.tex?.dispose();
        (t.tex?.image as ImageBitmap | undefined)?.close?.();
        this.tiles.delete(t.key);
      }
    }
  }

  /** The tiles under the view, nearest its centre first; none when the overview is sharp enough. corners: the view's
   *  footprint in model space (x, z), centre: the view centre (x, z). pxPerM: device pixels per metre. */
  wanted(corners: THREE.Vector2[], centre: THREE.Vector2, pxPerM: number): [number, number][] {
    const [w, s, e, n] = this.bounds;
    const texelM = (e - w) / this.overviewPx;
    if (pxPerM * texelM < 1.6) return []; // the overview has a texel for every device pixel or two
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const c of corners) {
      x0 = Math.min(x0, c.x);
      x1 = Math.max(x1, c.x);
      z0 = Math.min(z0, c.y);
      z1 = Math.max(z1, c.y);
    }
    const g = this.grid;
    const tw = (e - w) / g;
    const th = (n - s) / g;
    const col = (x: number) => Math.floor((x - w) / tw);
    const row = (z: number) => Math.floor((n + z) / th); // z = -north; rows run from the north
    const out: { c: number; r: number; d: number }[] = [];
    for (let c = Math.max(0, col(x0)); c <= Math.min(g - 1, col(x1)); c++)
      for (let r = Math.max(0, row(z0)); r <= Math.min(g - 1, row(z1)); r++) {
        const cx = w + (c + 0.5) * tw;
        const cz = -(n - (r + 0.5) * th);
        out.push({ c, r, d: Math.hypot(cx - centre.x, cz - centre.y) });
      }
    return out.sort((a, b) => a.d - b.d).map((o) => [o.c, o.r]);
  }

  dispose() {
    for (const t of this.tiles.values()) t.tex?.dispose();
    this.tiles.clear();
  }
}
