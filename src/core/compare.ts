// Side by side: 2–6 places at any mix of levels. Every cell keeps its source, vintage, margin and basis.
import { field as fieldDef, liveFields } from './catalog.js';
import { diffDisplay } from './format.js';
import { CoreError, rowOrThrow } from './place.js';
import type { CompareResult, CompareRow, PlaceRef, Value } from './types.js';
import { Data, refOf, valueOf } from './values.js';

export async function comparePlaces(data: Data, tokens: string[], fields?: string[], baseline?: string): Promise<CompareResult> {
  const uniq = [...new Set((tokens ?? []).map((t) => String(t).trim().toLowerCase()).filter(Boolean))];
  if (uniq.length < 2 || uniq.length > 6) throw new CoreError('bad_input', 'Compare takes 2 to 6 places.');
  const hits = await Promise.all(uniq.map((t) => rowOrThrow(data, t)));
  const places: PlaceRef[] = hits.map((h) => refOf(h.row, h.level));
  const names = new Map(places.map((p) => [p.token, p.name]));
  const base = baseline ? baseline.toLowerCase() : null;
  if (base && !uniq.includes(base)) throw new CoreError('bad_input', `The baseline "${baseline}" must be one of the compared places.`);

  const unavailable: string[] = [];
  let defs = liveFields();
  if (fields?.length) {
    defs = [];
    for (const id of fields) {
      const f = fieldDef(id);
      if (f && liveFields().includes(f)) defs.push(f);
      else unavailable.push(id);
    }
  }
  const rows: CompareRow[] = [];
  for (const f of defs) {
    const cells: Record<string, Value> = {};
    hits.forEach((h, i) => (cells[places[i].token] = valueOf(f, h.row, h.shard, h.level, names)));
    const known = Object.entries(cells).filter(([, v]) => v.value != null);
    if (known.length < (fields?.length ? 1 : 2)) {
      if (fields?.length) unavailable.push(f.id);
      continue;
    }
    // Ranks: largest first, ties share a rank, missing values get none.
    const sorted = [...known].sort((a, b) => b[1].value! - a[1].value!);
    const ranks: Record<string, number> = {};
    sorted.forEach(([t, v], i) => (ranks[t] = i > 0 && v.value === sorted[i - 1][1].value ? ranks[sorted[i - 1][0]] : i + 1));
    const row: CompareRow = { field: f.id, label: f.label, unit: f.unit, kind: f.kind, cells, ranks };
    const bv = base ? cells[base]?.value : null;
    if (base && bv != null) {
      const levels = new Set(hits.map((h) => h.level));
      // A percent difference of a count between a city and its state says nothing; skip it when levels differ.
      const skip = f.unit === 'count' && levels.size > 1;
      if (!skip) {
        const diff: CompareRow['diff'] = {};
        for (const [t, v] of known) {
          if (t === base) continue;
          if (f.kind === 'rate') diff[t] = { value: Math.round((v.value! - bv) * 10) / 10, display: diffDisplay(v.value! - bv, 'pts'), unit: 'pts' };
          else if (bv !== 0) diff[t] = { value: Math.round((v.value! / bv - 1) * 1000) / 10, display: diffDisplay((v.value! / bv - 1) * 100, 'pct'), unit: 'pct' };
        }
        row.diff = diff;
      }
    }
    rows.push(row);
  }
  const notes = [
    'Ranks compare size, not judgment: a lower number can be the better outcome.',
    'Differences from the baseline are percentage points for rates and shares, and percent for amounts. Counts are not compared as percents across different kinds of places.',
  ];
  if (rows.some((r) => Object.values(r.cells).some((c) => c.basis))) notes.push('Cells with a basis note use a larger place\'s figure (for example a county figure on a city); compare them with care.');
  const vintages = new Set(rows.flatMap((r) => Object.values(r.cells).map((c) => c.vintage).filter(Boolean)));
  if (vintages.size > 1) notes.push('Rows come from different sources with different vintages; each cell names its own.');
  return { places, baseline: base, rows, unavailable, notes };
}
