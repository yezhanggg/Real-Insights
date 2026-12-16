// "Within": the places inside a place, ranked by one value: a state's counties or cities, a county's cities, ZIPs or
// tracts, a city's ZIPs or tracts, a ZIP's tracts. Every row keeps its value's margin and reliability, and any row
// whose figure comes from another source or year than the rest says so. Places with no figure are listed apart, with
// the count; parks, airports, water and tracts under 500 people are left out of tract rankings, and counted.
import { field as fieldDef, screenable, sourceName } from './catalog.js';
import { MIN_POP } from './edges.js';
import { CoreError, rowOrThrow } from './place.js';
import { LEVEL_LABEL, parse, stateFips } from './tokens.js';
import type { FieldDef, Level, PlaceRef, Reliability, Row, TableShard, Value } from './types.js';
import { Data, num, refOf, valueOf } from './values.js';

/** Which kinds of place can be ranked inside each kind of place, most useful first. */
export const CHILD_LEVELS: Partial<Record<Level, Level[]>> = {
  us: ['state', 'metro'],
  region: ['state'],
  state: ['county', 'town'],
  metro: ['county', 'town', 'zip', 'tract'],
  county: ['town', 'zip', 'tract'],
  town: ['zip', 'tract'],
  zip: ['tract'],
};

export const PLURAL: Record<Level, string> = {
  us: 'nations',
  region: 'regions',
  state: 'states',
  metro: 'metro areas',
  county: 'counties',
  town: 'cities and towns',
  zip: 'ZIP codes',
  tract: 'census tracts',
};

export interface WithinRow {
  rank: number | null;
  place: PlaceRef;
  value: number | null;
  display: string;
  moeDisplay?: string;
  reliability?: Reliability;
  /** Set when this row's figure has another source or year than the ranking's (a CDP's population from the ACS). */
  source?: string;
  vintage?: string;
  note?: string;
}

export interface WithinResult {
  parent: PlaceRef;
  level: Level;
  /** "ZIP codes", "cities and towns"… */
  levelLabel: string;
  /** How membership was decided, in words. */
  basis: string;
  field: { id: string; label: string; unit: FieldDef['unit']; kind: FieldDef['kind']; definition: string };
  order: 'desc' | 'asc';
  source: string;
  sourceName: string;
  vintage: string;
  release: string;
  /** The parent's own figure, for comparison (medians, rates and shares only; null for counts). */
  parentValue: Value | null;
  /** Ranked rows, then the rows with no figure (rank null). */
  rows: WithinRow[];
  counts: { places: number; ranked: number; missing: number; leftOut: number };
  /** The other kinds of place that can be ranked here, and how many there are (when known without loading them). */
  levels: Level[];
  /** Fields that can rank this kind of place. */
  fields: { id: string; label: string }[];
  notes: string[];
}

const BASIS: Partial<Record<`${Level}>${Level}`, string>> = {
  'us>state': 'The 50 states, D.C. and Puerto Rico.',
  'us>metro': 'Every metropolitan statistical area, as OMB delineated them in July 2023.',
  'metro>county': 'The counties OMB lists in this metro area (July 2023 delineation).',
  'metro>town': "Cities and towns whose center lies in one of the metro area's counties.",
  'metro>zip': "ZIP codes with most of their land in one of the metro area's counties.",
  'metro>tract': "Every census tract in the metro area's counties.",
  'region>state': 'The states of the region.',
  'state>county': 'Every county (or county equivalent) in the state.',
  'state>town': 'Every incorporated place, township and census-designated place in the state.',
  'county>town': 'Cities and towns whose center lies in the county.',
  'county>zip': 'ZIP codes with most of their land in the county.',
  'county>tract': 'Every census tract in the county.',
  'town>zip': 'ZIP codes with at least half their land in this town (2020 Census relationship files).',
  'town>tract': 'Census tracts whose center lies in this town.',
  'zip>tract': 'Census tracts with more of their land in this ZIP code than in any other (2020 Census relationship file).',
};

const stateOf = (token: string, row: Row): string | undefined => parse(token)?.state ?? row.p.find((x) => /^[a-z]{2}$/.test(x));

async function children(data: Data, token: string, level: Level, row: Row, child: Level): Promise<{ row: Row; shard: TableShard }[]> {
  const whole = async (key: string, keep?: (r: Row) => boolean) => {
    const s = await data.table(key);
    return s ? s.rows.filter((r) => !keep || keep(r)).map((r) => ({ row: r, shard: s })) : [];
  };
  if (child === 'state') return whole('table/state', (r) => level === 'us' || r.p.includes(token));
  if (child === 'metro') return whole('table/metro');
  if (level === 'metro') {
    // within/metro/<slug>: the metro's counties, towns, ZIPs and tracts, through its member counties.
    const file = await data.within(token);
    if (!file) throw new CoreError('no_data', 'This data release has no "within" file for this metro area.', 'Rebuild the release with pipeline/build_release.py.');
    const hits = await Promise.all((file.within[token]?.[child] ?? []).map((t) => data.row(t)));
    return hits.filter((h): h is { row: Row; shard: TableShard } => !!h);
  }
  const st = stateOf(token, row);
  const fips = st ? stateFips(st) : undefined;
  if (!fips) return [];
  if (level === 'state' && child === 'county') return whole(`table/county/${fips}`);
  if (level === 'state' && child === 'town') return whole(`table/town/${fips}`);
  if (level === 'county' && child === 'tract') return whole(`table/tract/${token.split('/')[1]}`);
  const file = await data.within(fips);
  if (!file) throw new CoreError('no_data', `This data release has no "within" file for ${st?.toUpperCase()}.`, 'Rebuild the release with pipeline/build_release.py.');
  const tokens = file.within[token]?.[child] ?? [];
  const hits = await Promise.all(tokens.map((t) => data.row(t)));
  return hits.filter((h): h is { row: Row; shard: TableShard } => !!h);
}

export interface WithinOptions {
  level?: string;
  field?: string;
  order?: 'desc' | 'asc';
}

export async function rankWithin(data: Data, token: string, opts: WithinOptions = {}): Promise<WithinResult> {
  const { row: prow, shard: pshard, level: plevel } = await rowOrThrow(data, token);
  let options = CHILD_LEVELS[plevel] ?? [];
  // A release built before the metro level has no metro table: don't offer an empty ranking.
  if (options.includes('metro') && !(await data.table('table/metro'))) options = options.filter((l) => l !== 'metro');
  if (!options.length) throw new CoreError('bad_input', `A ${LEVEL_LABEL[plevel].toLowerCase()} has no smaller places in this data.`, 'Rank the tracts of its county instead.');
  const level = (opts.level && options.includes(opts.level as Level) ? opts.level : options[0]) as Level;
  if (opts.level && opts.level !== level) throw new CoreError('bad_input', `"${opts.level}" can't be ranked inside a ${LEVEL_LABEL[plevel].toLowerCase()}.`, `Use one of: ${options.join(', ')}.`);
  const rankable = screenable(level);
  const f = (opts.field && rankable.find((x) => x.id === opts.field)) || rankable.find((x) => x.id === 'population') || rankable[0];
  if (opts.field && f.id !== opts.field) {
    const known = fieldDef(opts.field);
    throw new CoreError('bad_input', known ? `${known.label} can't rank ${PLURAL[level]}.` : `No field "${opts.field}".`, `Use one of: ${rankable.map((x) => x.id).join(', ')}.`);
  }
  const order = opts.order === 'asc' ? 'asc' : 'desc';
  const kids = await children(data, prow.t, plevel, prow, level);

  const main = kids.find((k) => k.shard.fields[f.id])?.shard.fields[f.id];
  const ranked: WithinRow[] = [];
  const missing: WithinRow[] = [];
  let leftOut = 0;
  for (const { row, shard } of kids) {
    if (level === 'tract') {
      const pop = num(row, 'population');
      if (row.f?.includes('special_use') || row.f?.includes('water') || (pop != null && pop < MIN_POP)) {
        leftOut++;
        continue;
      }
    }
    const v = valueOf(f, row, shard, level);
    const r: WithinRow = { rank: null, place: refOf(row, level), value: v.value, display: v.status === 'ok' ? v.display : '—' };
    if (v.moeDisplay) r.moeDisplay = v.moeDisplay;
    if (v.reliability) r.reliability = v.reliability;
    if (v.note) r.note = v.note;
    if (main && (v.source !== main.source || v.vintage !== main.vintage) && v.status === 'ok') Object.assign(r, { source: v.sourceName, vintage: v.vintage });
    if (v.status === 'ok' && v.value != null) ranked.push(r);
    else {
      if (v.missingText) r.note = v.missingText;
      missing.push(r);
    }
  }
  ranked.sort((a, b) => (order === 'desc' ? b.value! - a.value! : a.value! - b.value!) || a.place.name.localeCompare(b.place.name));
  ranked.forEach((r, i) => (r.rank = i + 1));
  missing.sort((a, b) => a.place.name.localeCompare(b.place.name));

  const notes: string[] = [];
  if (missing.length) notes.push(`${missing.length} of the ${PLURAL[level]} have no figure from the source; they are listed last, not counted as zero.`);
  if (leftOut) notes.push(`${leftOut} tract${leftOut === 1 ? ' is' : 's are'} left out: parks, airports, campuses, water, or fewer than ${MIN_POP} residents.`);
  if (ranked.some((r) => r.source)) notes.push('A few figures come from another source or year than the rest; those rows say so.');
  if (ranked.some((r) => r.reliability === 'low')) notes.push('Figures marked low reliability rest on small survey samples: their rank could easily be a few places off.');
  if (level === 'tract' || level === 'zip') notes.push('Survey estimates with margins of error: neighbors a few ranks apart may not really differ.');
  // The parent's own figure is a benchmark only for medians, rates and shares: a city's population is not comparable
  // with its ZIP codes'.
  const parentValue = f.levels.includes(plevel) && f.unit !== 'count' ? valueOf(f, prow, pshard, plevel) : null;

  return {
    parent: refOf(prow, plevel),
    level,
    levelLabel: PLURAL[level].charAt(0).toUpperCase() + PLURAL[level].slice(1),
    basis: BASIS[`${plevel}>${level}`] ?? '',
    field: { id: f.id, label: f.label, unit: f.unit, kind: f.kind, definition: f.definition },
    order,
    source: main?.source ?? '',
    sourceName: sourceName(main?.source ?? ''),
    vintage: main?.vintage ?? '',
    release: pshard.release,
    parentValue: parentValue && parentValue.status === 'ok' ? parentValue : null,
    rows: [...ranked, ...missing],
    counts: { places: kids.length, ranked: ranked.length, missing: missing.length, leftOut },
    levels: options,
    fields: rankable.map((x) => ({ id: x.id, label: x.label })),
    notes,
  };
}
