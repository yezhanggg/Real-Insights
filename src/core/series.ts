// One field's history for one place, in the dollars of the day and, for money, after inflation.
import { field as fieldDef, sourceName } from './catalog.js';
import { display } from './format.js';
import { CoreError, rowOrThrow } from './place.js';
import { parse } from './tokens.js';
import type { SeriesPoint, SeriesResult } from './types.js';
import { Data, refOf } from './values.js';

/** The year a label stands for: "2020-2024" → 2024 (ACS windows are in their last year's dollars), "2025" → 2025. */
const yearOf = (label: string) => Number(label.match(/(\d{4})(?!.*\d{4})/)?.[1]);

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export async function getSeries(data: Data, token: string, fieldId: string): Promise<SeriesResult> {
  const f = fieldDef(fieldId);
  if (!f) throw new CoreError('bad_input', `Unknown field "${fieldId}".`);
  const { row, level } = await rowOrThrow(data, token);
  const shard = await data.series(parse(row.t)!.shard);
  const meta = shard?.fields[fieldId];
  const raw = shard?.rows[row.t]?.[fieldId];
  if (!meta || !raw) {
    const has = Object.keys(shard?.rows[row.t] ?? {});
    throw new CoreError('bad_input', `No history for "${fieldId}" here.`, has.length ? `Fields with history here: ${has.join(', ')}.` : 'This place has no history in this release.');
  }
  const rel = await data.release();
  const cpi = rel?.cpi ?? {};
  const labels = meta.labels;
  const lastYear = yearOf(labels[labels.length - 1]);
  const baseCpi = cpi[String(lastYear)];
  const canReal = !!f.money && baseCpi != null;
  const points: SeriesPoint[] = labels.map((label, i) => {
    const v = raw[i] ?? null;
    const p: SeriesPoint = { label, value: v, display: display(v, f.unit) };
    if (canReal) {
      const c = cpi[String(yearOf(label))];
      p.real = v != null && c ? Math.round((v * baseCpi) / c) : null;
      p.realDisplay = display(p.real, f.unit);
    }
    return p;
  });
  // Unusual years in counts (a rush of permits): stated as a fact, never explained.
  if (f.unit === 'count' && f.series === 'bps') {
    points.forEach((p, i) => {
      const others = points.filter((_, j) => j !== i && points[j].value != null).map((x) => x.value!);
      if (p.value == null || others.length < 4) return;
      const m = median(others);
      if (m > 0 && p.value >= 3 * m) p.flag = `${(p.value / m).toFixed(1)}× the median of the other years`;
    });
  }
  const notes: string[] = [];
  if (f.series === 'acs_windows') notes.push('ACS points are 5-year survey windows, labeled by their years; they do not overlap.');
  if (f.series === 'sales_years') notes.push('Calendar years by sale date, then the latest 12 months; a year with too few sales whose buyer is known has no share.');
  if (canReal) notes.push(`Dollars as reported, and "after inflation" in ${lastYear} dollars using the CPI-U yearly average.`);
  else if (f.money) notes.push('Dollars as reported, before inflation.');
  if (points.some((p) => p.flag)) notes.push('A flagged year is far above the others; totals that include it are pulled up by it.');
  return {
    place: refOf(row, level),
    field: f.id,
    label: f.label,
    unit: f.unit,
    source: meta.source,
    sourceName: sourceName(meta.source),
    points,
    ...(canReal ? { realBase: String(lastYear) } : {}),
    notes,
  };
}
