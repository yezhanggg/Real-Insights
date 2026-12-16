// Find markets: criteria in, ranked places out. The criteria come back in words, with what was left out and why.
import { field as fieldDef, screenable, sourceName } from './catalog.js';
import { display } from './format.js';
import { LEVEL_LABEL, stateName } from './tokens.js';
import type { FieldDef, Level, ScreenCriteria, ScreenResult, Value } from './types.js';
import { CoreError } from './place.js';
import { Data, reliabilityOf } from './values.js';

const PLURAL: Record<string, string> = { metro: 'Metro areas', town: 'Cities and towns', county: 'Counties', zip: 'ZIP codes' };

function rangeText(f: FieldDef, min?: number | null, max?: number | null): string {
  const d = (v: number) => display(v, f.unit);
  if (min != null && max != null) return `${f.label.toLowerCase()} ${d(min)}–${d(max)}`;
  if (min != null) return `${f.label.toLowerCase()} at least ${d(min)}`;
  if (max != null) return `${f.label.toLowerCase()} at most ${d(max)}`;
  return `${f.label.toLowerCase()} known`;
}

export async function screenPlaces(data: Data, c: ScreenCriteria): Promise<ScreenResult> {
  const level: Level = c.level ?? 'town';
  if (!['metro', 'town', 'county', 'zip'].includes(level)) throw new CoreError('bad_input', `Screens cover metro areas, towns, counties and ZIPs, not "${level}".`);
  const valid = screenable(level);
  const validIds = new Set(valid.map((f) => f.id));
  const filters = c.filters ?? [];
  const rankId = c.rank?.field ?? 'population';
  const bad = [...filters.map((f) => f.field), rankId].filter((id) => !validIds.has(id));
  if (bad.length) throw new CoreError('bad_input', `Unknown screen field${bad.length > 1 ? 's' : ''}: ${bad.join(', ')}.`, `Screenable fields for ${LEVEL_LABEL[level].toLowerCase()}s: ${[...validIds].join(', ')}.`);
  for (const f of filters)
    if (f.min != null && f.max != null && f.min > f.max) throw new CoreError('bad_input', `For ${f.field}, min is larger than max.`);
  const state = c.state ? c.state.toLowerCase() : null;
  if (state && !stateName(state)) throw new CoreError('bad_input', `"${c.state}" isn't a state abbreviation.`);
  const order = c.rank?.order === 'asc' ? 'asc' : 'desc';
  const limit = Math.max(1, Math.min(100, Math.round(c.limit ?? 25)));

  const idx = await data.screenIndex(level);
  if (!idx) throw new CoreError('no_data', 'No screen index in this data release.');
  const col = new Map(idx.fields.map((f, i) => [f, i + 3]));
  const val = (row: (string | number | null)[], id: string) => {
    const i = col.get(id);
    const v = i == null ? null : row[i];
    return typeof v === 'number' ? v : null;
  };

  const excludedMissing: Record<string, number> = {};
  const excludedSmallBase: Record<string, number> = {};
  const bump = (o: Record<string, number>, k: string) => (o[k] = (o[k] ?? 0) + 1);
  const checked = [...filters.map((f) => f.field), ...(filters.some((f) => f.field === rankId) ? [] : [rankId])];
  let screened = 0;
  const matched: (string | number | null)[][] = [];
  // A metro's row carries its states ("pa-nj-de-md"): "in Pennsylvania" means any metro that reaches into it.
  const inState = (r: (string | number | null)[]) => (level === 'metro' ? String(r[2]).split('-').includes(state!) : r[2] === state);
  for (const r of idx.rows) {
    if (state && !inState(r)) continue;
    screened++;
    let ok = true;
    for (const id of checked) {
      const v = val(r, id);
      if (v == null) {
        bump(excludedMissing, id);
        ok = false;
        break;
      }
      const f = fieldDef(id)!;
      if (f.base) {
        const b = val(r, f.base.field);
        if (b == null || b < f.base.min) {
          bump(excludedSmallBase, id);
          ok = false;
          break;
        }
      }
      const flt = filters.find((x) => x.field === id);
      if (flt && ((flt.min != null && v < flt.min) || (flt.max != null && v > flt.max))) {
        ok = false;
        break;
      }
    }
    if (ok) matched.push(r);
  }
  matched.sort((a, b) => (order === 'desc' ? val(b, rankId)! - val(a, rankId)! : val(a, rankId)! - val(b, rankId)!));

  // What to show for each result: the filtered and ranked fields, plus the base each share stands on.
  const shown = [...new Set([...filters.map((f) => f.field), rankId].flatMap((id) => [id, ...(fieldDef(id)?.base ? [fieldDef(id)!.base!.field] : [])]))];
  const results = matched.slice(0, limit).map((r, i) => ({
    rank: i + 1,
    place: { token: String(r[0]), name: String(r[1]), level, qualifier: level === 'metro' ? 'Metro area' : stateName(String(r[2])) },
    values: shown.map((id): Value => {
      const f = fieldDef(id)!;
      const v = val(r, id);
      const prov = idx.prov[id];
      const mi = col.get(`${id}__moe`);
      const moe = mi != null && typeof r[mi] === 'number' ? (r[mi] as number) : undefined;
      return {
        field: id,
        label: f.label,
        unit: f.unit,
        value: v,
        display: display(v, f.unit),
        source: prov?.source ?? '',
        sourceName: sourceName(prov?.source ?? ''),
        vintage: prov?.vintage ?? '',
        status: v == null ? 'missing' : 'ok',
        ...(moe != null ? { moe, ...reliabilityOf(v, moe) } : {}),
      };
    }),
  }));

  const rankDef = fieldDef(rankId)!;
  const fl = filters.map((f) => {
    const d = fieldDef(f.field)!;
    return { field: f.field, label: d.label, min: f.min ?? null, max: f.max ?? null, unit: d.unit, text: rangeText(d, f.min, f.max) };
  });
  const where = state ? ` in ${stateName(state)}` : ' in the U.S.';
  const text = `${PLURAL[level]}${where}${fl.length ? ` with ${fl.map((f) => f.text).join(' and ')}` : ''}, ranked by ${rankDef.label.toLowerCase()}, ${order === 'desc' ? 'highest' : 'lowest'} first.`;
  const notes = [
    'The criteria above restate exactly what was filtered and how results were ranked; quote them with the results.',
    'Places without a figure for a filtered field are left out and counted under "excluded for missing data", never treated as zero.',
  ];
  if (Object.keys(excludedSmallBase).length)
    notes.push('Shares resting on too few cases (for example fewer than 50 permitted homes) are left out and counted under "excluded for a small base", so a place that built almost nothing does not pass as "0%".');
  return {
    criteria: { level, state, filters: fl, rank: { field: rankId, label: rankDef.label, order }, limit, text },
    coverage: { screened, matched: matched.length, returned: results.length, excludedMissing, excludedSmallBase },
    results,
    notes,
  };
}
