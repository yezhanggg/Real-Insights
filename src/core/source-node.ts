// Reading a data release on the server (Node only: never import this from browser code).
//   LocalSource   data/out/<release>/…json.gz, written by pipeline/build_release.py (development, tests)
//   HttpSource    DATA_BASE_URL/<release>/…json.gz, the same files in Supabase Storage (production)
//   MemorySource  an object of files (tests)
import { existsSync, readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { catalog } from './catalog.js';
import type { DataSource } from './types.js';
import { Data } from './values.js';

const isGzip = (b: Uint8Array) => b.length > 2 && b[0] === 0x1f && b[1] === 0x8b;
const decode = (b: Uint8Array) => JSON.parse((isGzip(b) ? gunzipSync(b) : Buffer.from(b)).toString('utf8'));

export class LocalSource implements DataSource {
  constructor(private dir: string) {}
  async get<T>(key: string): Promise<T | null> {
    for (const ext of ['.json.gz', '.json']) {
      try {
        return decode(await readFile(join(this.dir, key + ext))) as T;
      } catch {
        /* try the next form */
      }
    }
    return null;
  }
}

export class HttpSource implements DataSource {
  constructor(private base: string) {}
  async get<T>(key: string): Promise<T | null> {
    let r = await fetch(`${this.base.replace(/\/$/, '')}/${key}.json.gz`);
    // A few small files (tiles/index) are plain JSON.
    if (r.status === 404 || r.status === 400) r = await fetch(`${this.base.replace(/\/$/, '')}/${key}.json`);
    if (r.status === 404 || r.status === 400) return null;
    if (!r.ok) throw new Error(`data ${key}: HTTP ${r.status}`);
    return decode(new Uint8Array(await r.arrayBuffer())) as T;
  }
}

export class MemorySource implements DataSource {
  constructor(private files: Record<string, unknown>) {}
  async get<T>(key: string): Promise<T | null> {
    return (this.files[key] as T) ?? null;
  }
}

/** The newest release folder under data/out (dev), or the release named in content/data-release.yaml. */
export function localReleaseDir(root = process.cwd()): string | null {
  const out = resolve(root, process.env.DATA_DIR ?? 'data/out');
  if (!existsSync(out)) return null;
  const named = catalog.release?.id;
  if (named && existsSync(join(out, named))) return join(out, named);
  const all = readdirSync(out, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(out, d.name, 'release.json.gz')))
    .map((d) => d.name)
    .sort();
  return all.length ? join(out, all[all.length - 1]) : null;
}

/** Where the browser loads map tiles (pipeline/build_tiles.py): the dev server in development, Storage in production. */
export function tilesBase(): string | null {
  if (localReleaseDir()) return '/data-tiles';
  const base = process.env.DATA_BASE_URL ?? catalog.release?.base;
  const id = catalog.release?.id;
  return base && id ? `${base.replace(/\/$/, '')}/${id}/tiles` : null;
}

let shared: Data | null = null;
/** One reader per server instance, so warm functions keep their cache. */
export function serverData(): Data {
  if (shared) return shared;
  const base = process.env.DATA_BASE_URL ?? catalog.release?.base;
  const id = catalog.release?.id;
  const local = localReleaseDir();
  const ds: DataSource = local ? new LocalSource(local) : base && id ? new HttpSource(`${base.replace(/\/$/, '')}/${id}`) : new MemorySource({});
  shared = new Data(ds);
  return shared;
}
