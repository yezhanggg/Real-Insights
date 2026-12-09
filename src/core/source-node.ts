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

// A file that isn't there: 404 from most hosts, 400 from Supabase Storage, 403 from S3-style buckets that don't list.
const absent = (status: number) => status === 404 || status === 400 || status === 403;

export class HttpSource implements DataSource {
  constructor(private base: string) {}
  async get<T>(key: string): Promise<T | null> {
    let r = await fetch(`${this.base.replace(/\/$/, '')}/${key}.json.gz`);
    // A few small files (tiles/index) are plain JSON.
    if (absent(r.status)) r = await fetch(`${this.base.replace(/\/$/, '')}/${key}.json`);
    if (absent(r.status)) return null;
    if (!r.ok) throw new Error(`data ${key}: HTTP ${r.status}`);
    // decode() sniffs gzip, so a host that sends Content-Encoding: gzip (fetch unzips it) works too.
    return decode(new Uint8Array(await r.arrayBuffer())) as T;
  }
}

export class MemorySource implements DataSource {
  constructor(private files: Record<string, unknown>) {}
  async get<T>(key: string): Promise<T | null> {
    return (this.files[key] as T) ?? null;
  }
}

/** The newest release folder under data/out (dev), or the one named by DATA_RELEASE or content/data-release.yaml. */
export function localReleaseDir(root = process.cwd()): string | null {
  const out = resolve(root, process.env.DATA_DIR ?? 'data/out');
  if (!existsSync(out)) return null;
  const named = process.env.DATA_RELEASE || catalog.release?.id;
  if (named && existsSync(join(out, named))) return join(out, named);
  const all = readdirSync(out, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(out, d.name, 'release.json.gz')))
    .map((d) => d.name)
    .sort();
  return all.length ? join(out, all[all.length - 1]) : null;
}

/**
 * The hosted release folder (production), from the environment or content/data-release.yaml:
 *   DATA_BASE_URL  where releases live, e.g. https://<project>.supabase.co/storage/v1/object/public/data
 *   DATA_RELEASE   which one, e.g. 2026-11-21 (else the id in content/data-release.yaml)
 * With no release id at all, DATA_BASE_URL is taken to be the release folder itself.
 */
export function remoteRelease(): string | null {
  const base = (process.env.DATA_BASE_URL || catalog.release?.base || '').trim().replace(/\/+$/, '');
  if (!base) return null;
  const id = (process.env.DATA_RELEASE || catalog.release?.id || '').trim();
  return id ? `${base}/${id}` : base;
}

/**
 * Where the browser loads map tiles (pipeline/build_tiles.py): the dev server in development, the release's tiles/
 * folder in production, or TILES_BASE_URL when the tiles are hosted somewhere else. The host must answer Range
 * requests (206) and send Access-Control-Allow-Origin, since the browser reads the .pmtiles files directly.
 */
export function tilesBase(): string | null {
  if (localReleaseDir()) return '/data-tiles';
  // TILES_BASE_URL, else `tiles:` in content/data-release.yaml (a release reusing an earlier release's tiles).
  // The yaml's tiles belong to the yaml's release: ignore them when the environment picks another release.
  const fromYaml = process.env.DATA_BASE_URL || process.env.DATA_RELEASE ? '' : catalog.release?.tiles?.trim();
  const own = process.env.TILES_BASE_URL?.trim() || fromYaml;
  if (own) return own.replace(/\/+$/, '');
  const remote = remoteRelease();
  return remote ? `${remote}/tiles` : null;
}

let shared: Data | null = null;
/** One reader per server instance, so warm functions keep their cache. */
export function serverData(): Data {
  if (shared) return shared;
  const local = localReleaseDir();
  const remote = remoteRelease();
  const ds: DataSource = local ? new LocalSource(local) : remote ? new HttpSource(remote) : new MemorySource({});
  shared = new Data(ds);
  return shared;
}
