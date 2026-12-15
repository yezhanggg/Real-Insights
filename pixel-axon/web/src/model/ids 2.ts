// The ID pass of a real-look render (blender/city_model.py --id-pass): which building is at each pixel, rendered
// from the same camera as the photo-real still at a lower resolution. Stored as a 12-byte header (b"PXID", then
// version, width, height, 0 as little-endian uint16s) and, row by row, (run length, id) uint16 pairs.
// id = building index in buildings.json + 1; 0 = no building (ground, trees, sky).

export type IdMap = {
  w: number;
  h: number;
  ids: Uint16Array; // w * h, rows top to bottom
  box: Map<number, [number, number, number, number]>; // id -> x0, y0, x1, y1 (inclusive): where to look when drawing it
};

export function decodeIds(buf: ArrayBuffer): IdMap {
  const head = new Uint8Array(buf, 0, 4);
  if (String.fromCharCode(...head) !== "PXID") throw new Error("not an ID pass");
  const dv = new DataView(buf);
  const version = dv.getUint16(4, true);
  if (version !== 1) throw new Error(`ID pass version ${version}`);
  const w = dv.getUint16(6, true);
  const h = dv.getUint16(8, true);
  const ids = new Uint16Array(w * h);
  const box = new Map<number, [number, number, number, number]>();
  let o = 12;
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      if (o + 4 > buf.byteLength) throw new Error("ID pass cut short");
      const n = dv.getUint16(o, true);
      const id = dv.getUint16(o + 2, true);
      o += 4;
      if (n === 0 || x + n > w) throw new Error("bad run in ID pass");
      if (id) {
        ids.fill(id, y * w + x, y * w + x + n);
        const b = box.get(id);
        if (b) {
          if (x < b[0]) b[0] = x;
          if (x + n - 1 > b[2]) b[2] = x + n - 1;
          b[3] = y;
        } else box.set(id, [x, y, x + n - 1, y]);
      }
      x += n;
    }
  }
  return { w, h, ids, box };
}

const cache = new Map<string, Promise<IdMap>>();

/** Fetched once per URL and kept. */
export function loadIds(url: string): Promise<IdMap> {
  let p = cache.get(url);
  if (!p) {
    p = fetch(url)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      })
      .then(decodeIds);
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

/** The building index (buildings.json) at a pixel of the ID pass, or null. */
export function idAt(m: IdMap, x: number, y: number): number | null {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  if (xi < 0 || yi < 0 || xi >= m.w || yi >= m.h) return null;
  const id = m.ids[yi * m.w + xi];
  return id ? id - 1 : null;
}

/** Paint one building onto an RGBA buffer the size of the ID pass: a tint inside and a solid outline. */
export function paintBuilding(m: IdMap, out: Uint8ClampedArray, index: number, rgb: [number, number, number], fill: number, line: number) {
  const id = index + 1;
  const b = m.box.get(id);
  if (!b) return;
  const { w, h, ids } = m;
  const fa = Math.round(fill * 255);
  const la = Math.round(line * 255);
  for (let y = b[1]; y <= b[3]; y++) {
    for (let x = b[0]; x <= b[2]; x++) {
      const k = y * w + x;
      if (ids[k] !== id) continue;
      const edge =
        x === 0 || y === 0 || x === w - 1 || y === h - 1 || ids[k - 1] !== id || ids[k + 1] !== id || ids[k - w] !== id || ids[k + w] !== id;
      const a = edge ? la : fa;
      const p = k * 4;
      if (a <= out[p + 3]) continue;
      out[p] = rgb[0];
      out[p + 1] = rgb[1];
      out[p + 2] = rgb[2];
      out[p + 3] = a;
    }
  }
}
