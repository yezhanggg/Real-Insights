// Turning stored rows into Value records, and reading release files through a small cache.
import { field as fieldDef, sourceFor, sourceName } from './catalog.js';
import { display, moeDisplay } from './format.js';
import { LEVEL_LABEL, parse, REGIONS, stateName } from './tokens.js';
import type {
  AdjacencyShard,
  DataSource,
  FieldDef,
  Level,
  MissingReason,
  OwnersFile,
  PlaceRef,
  Release,
  Reliability,
  Row,
  ScreenIndex,
  SearchIndex,
  SeriesShard,
  Stored,
  TableShard,
  TilesIndex,
  WithinFile,
  Value,
} from './types.js';

export const Z90 = 1.645;

export function missingText(reason: MissingReason, level: Level): string {
  const what = LEVEL_LABEL[level].toLowerCase();
  switch (reason) {
    case 'not_published_at_level':
      return `The source doesn't publish this for a ${what}.`;
    case 'suppressed':
      return 'The source withheld this figure (too few people or homes to report).';
    case 'not_loaded':
      return 'Not in this data release yet.';
    case 'small_base':
      return 'Too few cases to compute a reliable share.';
    default:
      return 'The source has no figure for this place.';
  }
}

/** Coefficient of variation from a 90% margin of error, and the usual reading of it (under 15% fine, over 30% weak). */
export function reliabilityOf(est: number | null, moe: number | null | undefined): { cv?: number; reliability?: Reliability } {
  if (est == null || moe == null || !Number.isFinite(moe) || est === 0) return {};
  const cv = moe / Z90 / Math.abs(est);
  return { cv: Math.round(cv * 1000) / 1000, reliability: cv < 0.15 ? 'ok' : cv <= 0.3 ? 'caution' : 'low' };
}

const split = (s: Stored): [number | null, number | null] => (Array.isArray(s) ? [s[0], s[1] ?? null] : [s ?? null, null]);

/** One field of one row as a full Value record (or a missing one, with the reason). */
export function valueOf(f: FieldDef, row: Row | null, shard: TableShard | null, level: Level, names?: Map<string, string>): Value {
  const src = sourceFor(f, level);
  const prov = row?.s?.[f.id] ?? shard?.fields[f.id];
  const base: Value = {
    field: f.id,
    label: f.label,
    unit: f.unit,
    value: null,
    display: '—',
    source: prov?.source ?? src,
    sourceName: sourceName(prov?.source ?? src),
    vintage: prov?.vintage ?? '',
    status: 'missing',
  };
  if (f.method) base.method = f.method;
  let reason: MissingReason | null = null;
  if (!f.levels.includes(level)) reason = 'not_published_at_level';
  else if (!row || !prov) reason = 'not_loaded';
  else if (!(f.id in row.v)) reason = row.m?.[f.id] ?? 'not_loaded';
  if (reason) return { ...base, missing: reason, missingText: missingText(reason, level) };
  const [est, moe] = split(row!.v[f.id]);
  if (est == null) {
    const r = row!.m?.[f.id] ?? 'no_figure';
    // A per-value note says why more exactly than the reason does (e.g. "LODES has no file for Michigan").
    return { ...base, missing: r, missingText: row!.x?.[f.id] ?? missingText(r, level) };
  }
  const out: Value = { ...base, value: est, display: display(est, f.unit), status: 'ok' };
  if (moe != null) {
    out.moe = moe;
    out.moeDisplay = moeDisplay(moe, f.unit);
    Object.assign(out, reliabilityOf(est, moe));
  }
  if (row!.x?.[f.id]) out.note = row!.x[f.id];
  const basis = row!.b?.[f.id];
  if (basis) {
    const name = names?.get(basis.token);
    out.basis = { ...basis, name, note: basis.note ?? `${LEVEL_LABEL[basis.level]} figure${name ? ` (${name})` : ''}: the source doesn't publish this for a ${LEVEL_LABEL[level].toLowerCase()}.` };
  }
  if (f.base) {
    const [b] = split(row!.v[f.base.field] ?? null);
    if (b != null && b < f.base.min) {
      const bf = fieldDef(f.base.field);
      out.note = `Based on only ${display(b, 'count')} ${bf ? bf.label.toLowerCase() : 'cases'}; read with care.`;
      out.reliability = 'low';
    }
  }
  return out;
}

/** The estimate alone (for screens and arithmetic). */
export const num = (row: Row | undefined | null, id: string): number | null => (row ? split(row.v[id] ?? null)[0] : null);

// ------------------------------------------------------------------ release reader with a small cache
export class Data {
  private cache = new Map<string, Promise<unknown>>();
  private index = new Map<string, Map<string, Row>>();
  constructor(private ds: DataSource, private max = 300) {}

  private load<T>(key: string): Promise<T | null> {
    let p = this.cache.get(key) as Promise<T | null> | undefined;
    if (!p) {
      // A file that is missing stays missing (null is cached); a failed read (a network error, a 5xx from the host)
      // is not cached, so a warm server instance tries again on the next request instead of saying "no data" until
      // it is recycled.
      p = this.ds.get<T>(key).catch(() => {
        this.cache.delete(key);
        return null;
      });
      this.cache.set(key, p);
      if (this.cache.size > this.max) {
        const first = this.cache.keys().next().value as string;
        this.cache.delete(first);
        this.index.delete(first);
      }
    } else {
      // Keep recently used files at the end, so the oldest is dropped first.
      this.cache.delete(key);
      this.cache.set(key, p);
    }
    return p;
  }

  release = () => this.load<Release>('release');
  table = (key: string) => this.load<TableShard>(key);
  series = (key: string) => this.load<SeriesShard>(key.replace(/^table\//, 'series/'));
  adjacency = (county: string) => this.load<AdjacencyShard>(`adj/${county}`);
  search = () => this.load<SearchIndex>('search');
  screenIndex = (level: Level) => this.load<ScreenIndex>(`screen/${level}`);
  tilesIndex = () => this.load<TilesIndex>('tiles/index');
  /** A state's file by FIPS ("42"), or a metro's by its token ("metro/pittsburgh"). */
  within = (key: string) => this.load<WithinFile>(`within/${key}`);
  owners = (countyFips: string) => this.load<OwnersFile>(`owners/${countyFips}`);

  async row(token: string): Promise<{ row: Row; shard: TableShard } | null> {
    const p = parse(token);
    if (!p) return null;
    const shard = await this.table(p.shard);
    if (!shard) return null;
    let idx = this.index.get(p.shard);
    if (!idx) {
      idx = new Map(shard.rows.map((r) => [r.t, r]));
      this.index.set(p.shard, idx);
    }
    const row = idx.get(p.token);
    return row ? { row, shard } : null;
  }

  /** Name and level for a token, without needing its row when the name is fixed (states, regions, the U.S.). */
  async ref(token: string): Promise<PlaceRef | null> {
    const p = parse(token);
    if (!p) return null;
    if (p.level === 'us') return { token: 'us', name: 'United States', level: 'us' };
    if (p.level === 'region') return { token: p.token, name: `${REGIONS[p.token.split('/')[1]]} region`, level: 'region' };
    if (p.level === 'state') return { token: p.token, name: stateName(p.token)!, level: 'state' };
    const hit = await this.row(p.token);
    return hit ? refOf(hit.row, p.level) : null;
  }
}

export function refOf(row: Row, level: Level): PlaceRef {
  // A metro area may cross state lines; its name already ends with its states ("Philadelphia-Camden-Wilmington, PA-NJ-DE-MD").
  if (level === 'metro') return { token: row.t, name: row.n, level, qualifier: 'Metro area' };
  const st = row.p.find((x) => /^[a-z]{2}$/.test(x));
  const state = level === 'state' ? undefined : st ? stateName(st) : undefined;
  const qualifier = row.w && state ? `${row.w}, ${state}` : state;
  return { token: row.t, name: row.n, level, ...(qualifier ? { qualifier } : {}), ...(row.w ? { area: row.w } : {}) };
}
