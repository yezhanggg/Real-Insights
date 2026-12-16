// A place's datasheet: every value with its source, vintage, margin, basis, and the same value for its parents.
import { catalog, fieldsAt } from './catalog.js';
import { benchmarkTokens, LEVEL_LABEL, parse } from './tokens.js';
import type { Benchmarked, Datasheet, PlaceRef, Row, TableShard } from './types.js';
import { Data, refOf, valueOf } from './values.js';

export class CoreError extends Error {
  constructor(public code: 'not_a_token' | 'not_found' | 'bad_input' | 'no_data', message: string, public hint?: string) {
    super(message);
  }
}

export async function rowOrThrow(data: Data, token: string): Promise<{ row: Row; shard: TableShard; level: PlaceRef['level'] }> {
  const p = parse(token);
  if (!p) throw new CoreError('not_a_token', `"${token}" isn't a place token.`, 'Find the token with search_places (e.g. "pa/philadelphia", "zip/19104", "tract/42101000500").');
  const hit = await data.row(p.token);
  if (!hit) {
    const rel = await data.release();
    if (!rel) throw new CoreError('no_data', 'No data release is loaded.', 'Run the pipeline (pipeline/build_release.py) or set DATA_BASE_URL.');
    throw new CoreError('not_found', `No place "${p.token}" in this release.`, 'Search by name with search_places.');
  }
  return { ...hit, level: p.level };
}

export async function getPlace(data: Data, token: string): Promise<Datasheet> {
  const { row, shard, level } = await rowOrThrow(data, token);
  const parents = (await Promise.all(row.p.map((t) => data.ref(t)))).filter((x): x is PlaceRef => !!x);
  const benchTokens = benchmarkTokens(level, row.p);
  const bench = (await Promise.all(benchTokens.map((t) => data.row(t)))).map((h, i) => ({ token: benchTokens[i], hit: h }));
  const names = new Map(parents.map((p) => [p.token, p.name]));
  const seriesShard = await data.series(parse(row.t)!.shard);
  const seriesRow = seriesShard?.rows[row.t] ?? {};
  const withHistory = new Set(Object.entries(seriesRow).filter(([, pts]) => pts.filter((x) => x != null).length >= 2).map(([f]) => f));

  const partial = new Set(catalog.sections.filter((s) => s.partial).map((s) => s.id));
  const sections = catalog.sections
    .map((s) => ({
      id: s.id,
      title: s.title,
      values: fieldsAt(level)
        .filter((f) => f.section === s.id)
        .map((f): Benchmarked => {
          const v: Benchmarked = valueOf(f, row, shard, level, names);
          const b = bench
            .filter((x) => x.hit && x.hit.row.t !== row.t)
            .map((x) => {
              const bv = valueOf(f, x.hit!.row, x.hit!.shard, parse(x.token)!.level);
              return { token: x.token, name: names.get(x.token) ?? x.hit!.row.n, value: bv.value, display: bv.display };
            })
            .filter((x) => x.value != null);
          if (b.length) v.bench = b;
          if (withHistory.has(f.id)) v.hasSeries = true;
          return v;
        }),
    }))
    // A partial section (ownership: county records, so far two counties) is left out where the release holds none of
    // it, rather than shown as a column of "not loaded".
    .filter((s) => s.values.length && !(partial.has(s.id) && s.values.every((v) => v.missing === 'not_loaded')));

  const notes: string[] = [];
  const flags = row.f ?? [];
  if (level === 'tract') notes.push('Tract figures are survey estimates with wide margins of error (± shown, 90% level). Treat small differences between tracts as noise.');
  if (level === 'zip') notes.push('ZIP figures are for the Census ZIP Code Tabulation Area, which approximates the postal ZIP code.');
  if (level === 'metro')
    notes.push("A metro area here is a metropolitan statistical area as OMB delineated them in July 2023 (its counties are listed under Within). Survey figures, population estimates and building permits are the Census's own for the metro; jobs, GDP and personal income are summed from its counties, and each of those says so.");
  if (flags.includes('special_use')) notes.push('This is a special land-use tract (a park, airport, campus or institution) with few or no households; its figures are not comparable with neighborhoods.');
  if (flags.includes('small_population')) notes.push(`Few residents live in this ${LEVEL_LABEL[level].toLowerCase()}, so its survey figures are especially uncertain.`);
  if (sections.some((s) => s.values.some((v) => v.basis))) notes.push('Some figures come from a larger place because the source does not publish them here; each one says so.');

  return {
    place: { ...refOf(row, level), ...(row.k ? { kind: row.k } : {}) },
    parents,
    ...(row.lat != null && row.lon != null ? { location: { lat: row.lat, lon: row.lon, ...(row.a != null ? { areaSqmi: row.a } : {}) } } : {}),
    release: shard.release,
    flags,
    sections,
    notes,
  };
}
