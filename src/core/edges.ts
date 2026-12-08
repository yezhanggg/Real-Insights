// Where a market changes block to block: neighboring census tracts whose values differ the most, kept only when the
// difference is larger than both margins of error allow. Parks, airports, institutions and near-empty tracts are left out.
import { field as fieldDef } from './catalog.js';
import { display, gapDisplay } from './format.js';
import { CoreError, rowOrThrow } from './place.js';
import type { Edge, EdgesResult, Row } from './types.js';
import { Data, num, refOf, valueOf, Z90 } from './values.js';

export const LENSES = ['median_gross_rent', 'median_household_income', 'pct_renter', 'median_home_value', 'poverty_rate', 'pct_65_plus'];
export const MIN_POP = 500;

const moeOf = (r: Row, id: string) => (Array.isArray(r.v[id]) ? (r.v[id] as [number, number | null])[1] : null);

export async function findEdges(data: Data, token: string, lens?: string, limit?: number): Promise<EdgesResult> {
  const { row, level } = await rowOrThrow(data, token);
  const county = level === 'county' ? row.t : level === 'tract' ? row.p.find((p) => p.startsWith('county/')) : row.p.find((p) => p.startsWith('county/'));
  if (!county) throw new CoreError('bad_input', 'Edges are found within a county; this place has none.', 'Pass a county, a city or town, or a tract.');
  const cHit = await rowOrThrow(data, county);
  const geoid = county.split('/')[1];
  const tracts = await data.table(`table/tract/${geoid}`);
  const adj = await data.adjacency(geoid);
  if (!tracts || !adj) throw new CoreError('no_data', `No tract data for ${cHit.row.n} in this release.`);
  const lenses = lens ? [lens] : LENSES;
  for (const l of lenses) {
    const f = fieldDef(l);
    if (!f || !f.levels.includes('tract')) throw new CoreError('bad_input', `"${l}" isn't a tract lens.`, `Lenses: ${LENSES.join(', ')}.`);
  }
  const n = Math.max(1, Math.min(25, limit ?? (lens ? 15 : 5)));
  const byToken = new Map(tracts.rows.map((r) => [r.t, r]));
  let special = 0;
  let small = 0;
  const usable = new Set<string>();
  for (const r of tracts.rows) {
    if (r.f?.includes('special_use')) special++;
    else if ((num(r, 'population') ?? 0) < MIN_POP) small++;
    else usable.add(r.t);
  }
  const out: EdgesResult['lenses'] = [];
  for (const l of lenses) {
    const f = fieldDef(l)!;
    const edges: Edge[] = [];
    for (const [ta, tb] of adj.pairs) {
      if (!usable.has(ta) || !usable.has(tb)) continue;
      const a = byToken.get(ta)!;
      const b = byToken.get(tb)!;
      const va = num(a, l);
      const vb = num(b, l);
      if (va == null || vb == null) continue;
      const ma = moeOf(a, l);
      const mb = moeOf(b, l);
      const gap = Math.abs(va - vb);
      // Two ACS estimates differ at the 90% level when the gap exceeds the root-sum-square of their margins.
      const significant = ma != null && mb != null ? gap / Math.sqrt(ma * ma + mb * mb) > 1 : false;
      if (!significant) continue;
      const [hi, lo] = va >= vb ? [a, b] : [b, a];
      const side = (r: Row) => ({
        place: refOf(r, 'tract'),
        value: num(r, l)!,
        display: display(num(r, l), f.unit),
        ...(moeOf(r, l) != null ? { moe: moeOf(r, l)! } : {}),
        ...(num(r, 'population') != null ? { population: num(r, 'population')! } : {}),
      });
      edges.push({ a: side(hi), b: side(lo), gap, gapDisplay: gapDisplay(gap, f.unit), significant });
    }
    edges.sort((x, y) => y.gap - x.gap);
    const bench = valueOf(f, cHit.row, cHit.shard, 'county');
    out.push({ lens: l, label: f.label, unit: f.unit, benchmark: bench.value != null ? bench : null, edges: edges.slice(0, n) });
  }
  const vintage = tracts.fields[lenses[0]]?.vintage ?? '';
  return {
    county: refOf(cHit.row, 'county'),
    vintage,
    scope: { tracts: tracts.rows.length, used: usable.size, skipped: { special, small }, pairs: adj.pairs.length },
    lenses: out,
    notes: [
      'Neighbors share a boundary, not just a corner (Census cartographic tract shapes).',
      `Only differences larger than both tracts' margins of error allow (90% level, z > ${Z90}) are listed.`,
      `Special land-use tracts (parks, airports, campuses, institutions) and tracts under ${MIN_POP.toLocaleString('en-US')} people are left out.`,
      'Gaps in shares are percentage points.',
    ],
  };
}
