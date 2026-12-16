// The place panel on the map: whatever was clicked (a state, metro area, county, city, ZIP or tract), at a glance.
//   Datasheet  the big numbers, the places inside it ranked by one value, then every value by topic
//   Visions    the place as a few quick cards you tap through, like a phone story (the full-screen player is
//              /p/<token>/story)
// Every number names its source and year; missing values say why; nothing here is computed in the browser.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, Check, ExternalLink, Link2, Maximize2, Pause, Play, RotateCcw, X } from 'lucide-react';
import { api, isNoRelease, useData } from '../../lib/api';
import { loadTiles, selectPlace } from '../../lib/boundaries';
import { cx, longDate } from '../../lib/format';
import { placeHref } from '../../lib/router';
import { useApp } from '../../lib/store';
import { LEVEL_LABEL, parse, stateName } from '../../core/tokens';
import type { Benchmarked, Datasheet, Level } from '../../core/types';
import type { WithinResult, WithinRow } from '../../core/within';
import SaveButton from '../account/SaveButton';
import { Card } from './StoryPlayer';
import { DataProblem, tokenName } from './DataSoon';
import { OwnershipExtras } from './Ownership';

const vintageText = (v: string) => v.replace(/^(\d{4})-(\d{4})$/, '$1–$2');
const HEAD = ['population', 'population_growth_5yr', 'median_household_income', 'median_gross_rent', 'median_home_value', 'jobs'];
const SPARE = ['pct_renter', 'poverty_rate', 'median_age', 'housing_units', 'density'];
const SHORT: Record<string, string> = {
  population: 'Population',
  population_growth_5yr: 'Growth since 2020',
  median_household_income: 'Median household income',
  median_gross_rent: 'Median rent',
  median_home_value: 'Median home value',
  jobs: 'Jobs located here',
  pct_renter: 'Renter households',
  poverty_rate: 'Poverty rate',
  median_age: 'Median age',
  housing_units: 'Homes',
  density: 'People per sq. mile',
};
// Short tab labels for the datasheet sections (content/data/fields.yaml); an unknown section shows its full title.
const TAB: Record<string, string> = {
  people: 'People',
  origin: 'Origin',
  households: 'Households',
  education: 'Education',
  health: 'Health',
  income: 'Income',
  jobs: 'Economy',
  housing: 'Housing',
  rent: 'Rent',
  building: 'Building',
  growth: 'Growth',
  ownership: 'Ownership',
};
const LEVEL_TAB: Partial<Record<Level, string>> = { state: 'States', metro: 'Metros', county: 'Counties', town: 'Cities', zip: 'ZIP codes', tract: 'Tracts' };

function srcShort(v: Pick<Benchmarked, 'source' | 'sourceName' | 'vintage'>): string {
  const name =
    v.source === 'derived'
      ? 'Computed'
      : v.sourceName
          .replace(/^Census /, '')
          .replace(' 5-year', '')
          .replace('Population Estimates', 'Pop. estimates')
          .replace('Building Permits Survey', 'Permits survey')
          .replace('LEHD ', '');
  return `${name} ${vintageText(v.vintage)}`.trim();
}
/** Changes read with their sign: "+1.9%". */
const isChange = (id: string) => id === 'population_growth_5yr' || id === 'population_growth_1yr' || id.endsWith('_growth_yearly');
const signed = (v: Benchmarked) => (isChange(v.field) && v.value != null && v.value > 0 ? `+${v.display}` : v.display);

// The County Screen's two quick reads, for any place: is it affordable, and is it growing?
const GLANCE: { title: string; items: [string, string][] }[] = [
  {
    title: 'Affordability',
    items: [
      ['rent_to_income', 'Rent, of income'],
      ['home_value_to_income', 'Home, × income'],
      ['property_tax_rate', 'Property tax'],
    ],
  },
  {
    title: 'Yearly growth',
    items: [
      ['income_growth_yearly', 'Income'],
      ['rent_growth_yearly', 'Rent'],
      ['home_value_growth_yearly', 'Home value'],
      ['jobs_growth_yearly', 'Jobs'],
      ['gdp_growth_yearly', 'Real GDP'],
    ],
  },
];

function Glance({ sheet }: { sheet: Datasheet }) {
  const all = new Map(sheet.sections.flatMap((s) => s.values.map((v) => [v.field, v])));
  const groups = GLANCE.map((g) => ({ ...g, items: g.items.map(([id, label]) => [all.get(id), label] as const).filter(([v]) => v && v.status === 'ok') as [Benchmarked, string][] })).filter((g) => g.items.length);
  if (!groups.length) return null;
  return (
    <section aria-label="At a glance" className="space-y-3">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">{g.title}</p>
          <div className="mt-1.5 grid grid-cols-3 gap-1.5">
            {g.items.map(([v, label]) => (
              <div key={v.field} className="rounded-xl bg-white px-2.5 py-2 ring-1 ring-stone-200" title={`${v.label}. ${srcShort(v)}.${v.bench?.length ? ` ${v.bench.map((b) => `${b.name} ${b.display}`).join(' · ')}` : ''}`}>
                <p className={cx('tnum font-display text-[17px] font-bold leading-tight', isChange(v.field) && v.value! < 0 ? 'text-rose-700' : 'text-slate-950')}>
                  {signed(v)}
                  <Reliability r={v.reliability} />
                </p>
                <p className="mt-0.5 truncate text-[11px] text-slate-500">{label}</p>
              </div>
            ))}
          </div>
        </div>
      ))}
      <p className="text-[11px] leading-snug text-slate-400">Hover a number for its source and years. Growth is a yearly rate: incomes, rents and home values between the two latest ACS 5-year estimates, before inflation; jobs and GDP over five years.</p>
    </section>
  );
}

function Reliability({ r }: { r?: string }) {
  if (!r || r === 'ok') return null;
  return <span className={cx('ml-1 inline-block h-1.5 w-1.5 rounded-full align-middle', r === 'low' ? 'bg-rose-500' : 'bg-amber-400')} title={r === 'low' ? 'Low reliability: a small sample' : 'Use with care: a wide margin'} aria-label={r === 'low' ? 'low reliability' : 'use with care'} />;
}

// ------------------------------------------------------------------ where to point the camera
async function viewOf(sheet: Datasheet) {
  const level = sheet.place.level;
  if (level === 'us') return { lng: -98.6, lat: 39.5, zoom: 3.3, pitch: 0, bearing: 0 };
  let lng: number, lat: number, span: number;
  if (sheet.location) {
    ({ lon: lng, lat } = sheet.location);
    const side = Math.sqrt(sheet.location.areaSqmi ?? 1);
    span = side / (69 * Math.cos((lat * Math.PI) / 180));
  } else if (level === 'state') {
    const box = (await loadTiles().catch(() => null))?.states[sheet.place.token]?.bbox;
    if (!box) return null;
    const [w, s, e, n] = box[2] - box[0] > 180 ? [-180, box[1], -129.9, box[3]] : box;
    lng = (w + e) / 2;
    lat = (s + n) / 2;
    span = Math.max(e - w, (n - s) * 1.4);
  } else return null;
  // A little room around the place, so its outline shows whole between the panels.
  const zoom = Math.max(2.8, Math.min(14.5, Math.log2(360 / Math.max(span, 0.002)) - 0.9));
  return { lng, lat, zoom, pitch: zoom < 9 ? 0 : 30, bearing: 0, name: sheet.place.name, fit: sheet.place.token };
}

/** Where a city or state is, by name (Photon, OpenStreetMap), for when its datasheet can't say. */
async function roughView(token: string, signal: AbortSignal) {
  const p = parse(token);
  if (!p?.state || (p.level !== 'town' && p.level !== 'state')) return null;
  const st = stateName(p.state);
  const q = p.level === 'state' ? st : `${tokenName(token).replace(/, [A-Z]{2}$/, '')}, ${st}`;
  try {
    const r = await fetch(`https://photon.komoot.io/api/?limit=1&lang=en&osm_tag=place&bbox=-180,15,-60,72&q=${encodeURIComponent(q ?? '')}`, { signal });
    const f = r.ok ? ((await r.json()) as { features?: { geometry: { coordinates: [number, number] }; properties: { extent?: [number, number, number, number] } }[] }).features?.[0] : null;
    if (!f) return null;
    const [w, n, e, so] = f.properties.extent ?? [0, 0, 0, 0];
    const span = Math.max(Math.abs(e - w), Math.abs(n - so) * 1.4) || (p.level === 'state' ? 6 : 0.2);
    const zoom = Math.max(4, Math.min(13, Math.log2(360 / span) - 0.45));
    return { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], zoom, pitch: zoom < 9 ? 0 : 30, bearing: 0 };
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ the big numbers
function KeyNumbers({ sheet }: { sheet: Datasheet }) {
  const all = new Map(sheet.sections.flatMap((s) => s.values.map((v) => [v.field, v])));
  const ok = (id: string) => {
    const v = all.get(id);
    return v && v.status === 'ok' ? v : null;
  };
  const pick = [...HEAD, ...SPARE].map(ok).filter((v): v is Benchmarked => !!v).slice(0, 6);
  if (!pick.length) return null;
  return (
    <section aria-label="Key figures" className="grid grid-cols-2 gap-x-5 gap-y-5 border-t-[3px] border-slate-900 pt-5">
      {pick.map((v) => (
        <div key={v.field} className="min-w-0">
          <p className="tnum font-display text-[27px] font-bold leading-none tracking-tight text-slate-950">
            {signed(v)}
            <Reliability r={v.reliability} />
          </p>
          <p className="mt-2 text-[11px] font-semibold uppercase leading-tight tracking-[0.14em] text-slate-600">{SHORT[v.field] ?? v.label}</p>
          <p className="mt-0.5 text-[11px] uppercase tracking-[0.1em] text-slate-400">{srcShort(v)}</p>
        </div>
      ))}
    </section>
  );
}

// ------------------------------------------------------------------ the places inside, ranked
function RankRow({ r, lo, hi, mark, me, unitMonth, within, onPick }: { r: WithinRow; lo: number; hi: number; mark: number | null; me: boolean; unitMonth: boolean; within?: string; onPick: (token: string) => void }) {
  // a ZIP or tract says which town it is in, unless the list is already inside that town
  const area = r.place.area && r.place.area !== within ? r.place.area : undefined;
  const pos = (v: number) => `${Math.max(0, Math.min(100, ((v - lo) / (hi - lo || 1)) * 100))}%`;
  return (
    <li>
      <button
        type="button"
        onClick={() => onPick(r.place.token)}
        title={[r.moeDisplay && `${r.display} ${r.moeDisplay}`, r.source && `${r.source}, ${vintageText(r.vintage ?? '')}`, r.note].filter(Boolean).join(' · ') || undefined}
        className={cx('group grid w-full grid-cols-[1.6rem_minmax(0,1fr)_auto] items-center gap-2 rounded-lg px-1.5 py-1.5 text-left transition', me ? 'bg-violet-50 ring-1 ring-violet-200' : 'hover:bg-stone-50')}
      >
        <span className="tnum text-right text-caption text-slate-400">{r.rank ?? '–'}</span>
        <span className="min-w-0">
          <span className={cx('block truncate text-small', me ? 'font-semibold text-violet-900' : 'font-medium text-slate-800 group-hover:text-violet-800')}>
            {r.place.name}
            {area && <span className="font-normal text-slate-400"> · {area}</span>}
          </span>
          {r.value != null && (
            <span className="relative mt-1 block h-1.5 rounded-full bg-stone-100">
              <span className={cx('absolute inset-y-0 left-0 rounded-full', me ? 'bg-violet-600' : 'bg-violet-400/80 group-hover:bg-violet-500')} style={{ width: pos(r.value) }} />
              {mark != null && <span className="absolute -inset-y-0.5 w-px bg-slate-900/60" style={{ left: pos(mark) }} aria-hidden />}
            </span>
          )}
        </span>
        <span className={cx('tnum text-right text-small font-semibold', r.value == null ? 'font-normal text-slate-400' : 'text-slate-900')}>
          {r.display}
          {unitMonth && r.value != null && <span className="text-[11px] font-normal text-slate-400">/mo</span>}
          <Reliability r={r.reliability} />
        </span>
      </button>
    </li>
  );
}

/** The places inside a place, ranked by one value. On the map a row selects that place; on a page it opens its datasheet. */
export function Within({ sheet, onPick = (t) => selectPlace(t) }: { sheet: Datasheet; onPick?: (token: string) => void }) {
  const isTract = sheet.place.level === 'tract';
  const county = sheet.parents.find((p) => p.level === 'county');
  const parent = isTract ? county?.token : sheet.place.token;
  const [level, setLevel] = useState<Level | undefined>(isTract ? 'tract' : undefined);
  const [field, setField] = useState<string | undefined>();
  const [order, setOrder] = useState<'desc' | 'asc'>('desc');
  const [all, setAll] = useState(false);
  const can = parent && (isTract || ['us', 'region', 'state', 'metro', 'county', 'town', 'zip'].includes(sheet.place.level));
  const r = useData<WithinResult>(can ? `${parent}|${level ?? ''}|${field ?? ''}|${order}` : null, () => api.within(parent!, level, field, order));
  const d = r.data;
  if (!can) return null;

  const ranked = d?.rows.filter((x) => x.rank != null) ?? [];
  const vals = ranked.map((x) => x.value!);
  const lo = Math.min(0, ...vals);
  const hi = Math.max(...vals, d?.parentValue?.value ?? -Infinity);
  const mark = d?.parentValue?.value ?? null;
  const meAt = isTract ? d?.rows.findIndex((x) => x.place.token === sheet.place.token) ?? -1 : -1;
  const shown = all ? d?.rows ?? [] : ranked.slice(0, 10);
  const tail = !all && meAt >= 10 ? d!.rows[meAt] : null;
  const month = d?.field.unit === 'usd_month';
  const title = isTract ? `Among tracts in ${county?.name ?? 'the county'}` : `Within ${sheet.place.name}`;

  return (
    <section aria-label={title} className="rounded-2xl bg-white px-3.5 pb-3 pt-3.5 ring-1 ring-stone-200">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-display text-[17px] font-bold text-slate-950">{title}</h3>
        {d && (
          <span className="tnum shrink-0 text-caption text-slate-500">
            {isTract && meAt >= 0 && d.rows[meAt].rank ? `#${d.rows[meAt].rank} of ${d.counts.ranked}` : `${d.counts.places.toLocaleString()} ${(LEVEL_TAB[d.level] ?? d.levelLabel).toLowerCase().replace('zip', 'ZIP')}`}
          </span>
        )}
      </div>
      {d && d.levels.length > 1 && !isTract && (
        <div className="mt-2.5 flex flex-wrap gap-1.5" role="tablist" aria-label="Kind of place">
          {d.levels.map((lv) => (
            <button
              key={lv}
              type="button"
              role="tab"
              aria-selected={d.level === lv}
              onClick={() => (setLevel(lv), setAll(false))}
              className={cx('rounded-full px-3 py-1 text-caption font-semibold transition', d.level === lv ? 'bg-slate-900 text-white' : 'bg-stone-100 text-slate-600 hover:bg-stone-200 hover:text-slate-900')}
            >
              {LEVEL_TAB[lv] ?? lv}
            </button>
          ))}
        </div>
      )}
      {d && (
        <div className="mt-2.5 flex items-center gap-1.5">
          <select
            value={d.field.id}
            onChange={(e) => (setField(e.target.value), setAll(false))}
            aria-label="Rank by"
            className="min-w-0 flex-1 rounded-lg bg-stone-50 px-2 py-1.5 text-small font-medium text-slate-800 ring-1 ring-stone-200 focus:outline-none focus:ring-violet-300"
          >
            {d.fields.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setOrder(order === 'desc' ? 'asc' : 'desc')}
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-stone-50 text-slate-600 ring-1 ring-stone-200 hover:text-slate-900"
            aria-label={order === 'desc' ? 'Highest first; switch to lowest first' : 'Lowest first; switch to highest first'}
            title={order === 'desc' ? 'Highest first' : 'Lowest first'}
          >
            {order === 'desc' ? <ArrowDownWideNarrow className="h-4 w-4" /> : <ArrowUpNarrowWide className="h-4 w-4" />}
          </button>
        </div>
      )}
      {r.loading && !d && <p className="mt-3 text-caption text-slate-500">Ranking…</p>}
      {r.error && (
        <p className="mt-3 text-caption text-slate-500">
          {isNoRelease(r.error) ? 'The ranking opens when the place data is live.' : 'The ranking didn’t load.'}{' '}
          {!isNoRelease(r.error) && (
            <button type="button" onClick={r.retry} className="font-semibold text-violet-700 hover:underline">
              Try again
            </button>
          )}
        </p>
      )}
      {d && (
        <>
          {d.parentValue && (
            <p className="mt-2.5 flex items-center gap-1.5 text-caption text-slate-600">
              <span className="h-3 w-px bg-slate-900/60" aria-hidden />
              {d.parent.name}: <b className="tnum font-semibold text-slate-900">{d.parentValue.display}</b>
            </p>
          )}
          {ranked.length === 0 ? (
            <p className="mt-3 text-small text-slate-500">No {d.levelLabel.toLowerCase()} here have a figure for this value.</p>
          ) : (
            <ol className={cx('mt-1.5 space-y-0.5', r.loading && 'opacity-60')}>
              {shown.map((x) => (
                <RankRow key={x.place.token} r={x} lo={lo} hi={hi} mark={mark} me={x.place.token === sheet.place.token} unitMonth={month} within={d.parent.name} onPick={onPick} />
              ))}
              {tail && (
                <>
                  <li className="px-2 text-caption text-slate-300" aria-hidden>
                    ⋯
                  </li>
                  <RankRow r={tail} lo={lo} hi={hi} mark={mark} me unitMonth={month} within={d.parent.name} onPick={onPick} />
                </>
              )}
            </ol>
          )}
          {d.rows.length > 10 && (
            <button type="button" onClick={() => setAll(!all)} className="mt-1.5 px-1.5 text-caption font-semibold text-violet-700 hover:underline">
              {all ? 'Show the top 10' : `Show all ${d.rows.length.toLocaleString()}`}
            </button>
          )}
          <p className="mt-2.5 border-t border-stone-100 pt-2 text-[11px] leading-snug text-slate-500">
            {d.sourceName}, {vintageText(d.vintage)}. {d.basis}
          </p>
          {d.notes.map((n) => (
            <p key={n} className="mt-1 text-[11px] leading-snug text-slate-400">
              {n}
            </p>
          ))}
        </>
      )}
    </section>
  );
}

// ------------------------------------------------------------------ every value, by topic
function Topics({ sheet }: { sheet: Datasheet }) {
  const [sec, setSec] = useState(sheet.sections[0]?.id);
  const row = useRef<HTMLDivElement>(null);
  // The tab row scrolls sideways when the topics don't fit (eleven or more on a phone); a soft fade on either edge
  // says there are more, and the picked tab is brought into view.
  const [edges, setEdges] = useState({ left: false, right: false });
  const measure = () => {
    const el = row.current;
    if (el) setEdges({ left: el.scrollLeft > 4, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 4 });
  };
  useEffect(() => {
    measure();
    const el = row.current;
    if (!el) return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sheet.sections.length]);
  const s = sheet.sections.find((x) => x.id === sec) ?? sheet.sections[0];
  if (!s) return null;
  return (
    <section aria-label="Every value">
      <div className="relative">
        <div ref={row} onScroll={measure} className="scroll-quiet -mx-1 flex gap-4 overflow-x-auto border-b border-stone-200 px-1" role="tablist">
          {sheet.sections.map((x) => (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={x.id === s.id}
              title={x.title}
              onClick={(e) => {
                setSec(x.id);
                e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
              }}
              className={cx('-mb-px shrink-0 whitespace-nowrap border-b-2 pb-2 pt-1 text-[12px] font-semibold uppercase tracking-[0.12em] transition', x.id === s.id ? 'border-slate-900 text-slate-950' : 'border-transparent text-slate-400 hover:text-slate-700')}
            >
              {TAB[x.id] ?? x.title}
            </button>
          ))}
        </div>
        <span aria-hidden className={cx('pointer-events-none absolute inset-y-0 -left-1 w-8 bg-gradient-to-r from-[#fcfbfa] to-transparent transition-opacity', edges.left ? 'opacity-100' : 'opacity-0')} />
        <span aria-hidden className={cx('pointer-events-none absolute inset-y-0 -right-1 w-10 bg-gradient-to-l from-[#fcfbfa] to-transparent transition-opacity', edges.right ? 'opacity-100' : 'opacity-0')} />
      </div>
      {s.id === 'ownership' && <OwnershipExtras sheet={sheet} values={s.values} limit={6} />}
      <ul className="divide-y divide-stone-100">
        {s.values.map((v) => (
          <li key={v.field} className="grid grid-cols-[6.75rem_minmax(0,1fr)] gap-3 py-3">
            <div className="min-w-0">
              <p className={cx('tnum font-display text-[19px] font-bold leading-tight', v.status === 'ok' ? 'text-slate-950' : 'text-slate-300')}>
                {v.status === 'ok' ? signed(v) : '—'}
                <Reliability r={v.reliability} />
              </p>
              {v.moeDisplay && <p className="tnum text-[11px] text-slate-400">{v.moeDisplay}</p>}
            </div>
            <div className="min-w-0">
              <p className="text-small leading-snug text-slate-800" title={v.method}>
                {v.label}
              </p>
              <p className="mt-0.5 text-[11px] uppercase tracking-[0.1em] text-slate-400">{srcShort(v)}</p>
              {v.status !== 'ok' && v.missingText && <p className="mt-1 text-caption text-slate-500">{v.missingText}</p>}
              {v.status === 'ok' && v.bench && v.bench.length > 0 && (
                <p className="tnum mt-1 text-caption text-slate-500">
                  {v.bench.map((b, i) => (
                    <span key={b.token}>
                      {i > 0 && ' · '}
                      {b.token === 'us' ? 'U.S.' : /^[a-z]{2}$/.test(b.token) ? b.token.toUpperCase() : b.name.replace(/ County$/, ' Co.')} <b className="font-semibold text-slate-700">{b.display}</b>
                    </span>
                  ))}
                </p>
              )}
              {v.basis && <p className="mt-1 text-caption text-amber-800">{v.basis.note}</p>}
              {v.note && <p className="mt-1 text-caption text-amber-800">{v.note}</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ------------------------------------------------------------------ Visions: the quick cards
const SECONDS = 7;
function Visions({ token }: { token: string }) {
  const s = useData(`${token}|full`, () => api.story(token, 'full'));
  const reduce = useReducedMotion();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(!!reduce);
  const [progress, setProgress] = useState(0);
  const held = useRef(false);
  const cards = s.data?.cards ?? [];
  const n = cards.length;
  const go = (d: number) => {
    setProgress(0);
    setI((x) => Math.max(0, Math.min(n - 1, x + d)));
  };
  useEffect(() => {
    if (paused || !n) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      if (!held.current && document.visibilityState === 'visible')
        setProgress((p) => {
          const np = p + dt / SECONDS;
          if (np < 1) return np;
          if (i < n - 1) {
            setI(i + 1);
            return 0;
          }
          setPaused(true);
          return 1;
        });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [paused, n, i]);

  if (s.error) return <DataProblem variant="panel" error={s.error} retry={s.retry} title={isNoRelease(s.error) ? 'Visions are on their way' : 'The Visions didn’t load'} />;
  if (!s.data) return <p className="px-5 py-8 text-small text-slate-500">Loading the Visions…</p>;
  const btn = 'grid h-7 w-7 place-items-center rounded-full bg-black/25 text-white backdrop-blur hover:bg-black/40';
  return (
    <div className="px-5 pb-5 pt-4">
      {/* A phone-shaped card, as tall as the panel allows so the whole card shows. */}
      <div className="relative mx-auto max-w-full overflow-hidden rounded-2xl shadow-[0_18px_40px_-18px_rgba(15,23,42,0.45)] ring-1 ring-black/5" style={{ height: 'clamp(420px, calc(100vh - 410px), 711px)', aspectRatio: '9 / 16' }}>
        <div className="absolute inset-x-3 top-3 z-20 flex gap-1" aria-hidden>
          {cards.map((_, k) => (
            <div key={k} className="h-[3px] flex-1 overflow-hidden rounded-full bg-white/35">
              <div className="h-full rounded-full bg-white" style={{ width: `${k < i ? 100 : k === i ? progress * 100 : 0}%` }} />
            </div>
          ))}
        </div>
        <div className="absolute inset-x-3 top-6 z-20 flex items-center justify-between">
          <span className="rounded-full bg-black/25 px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-white backdrop-blur">Visions</span>
          <span className="flex gap-1">
            <button type="button" onClick={() => setPaused(!paused)} className={btn} aria-label={paused ? 'Play' : 'Pause'}>
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
            <button type="button" onClick={() => (setI(0), setProgress(0), setPaused(!!reduce))} className={btn} aria-label="Start over">
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <a href={placeHref(token, 'story')} target="_blank" rel="noreferrer" className={btn} aria-label="Open full screen in a new tab">
              <Maximize2 className="h-3.5 w-3.5" />
            </a>
          </span>
        </div>
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div key={i} className="absolute inset-0" initial={reduce ? false : { opacity: 0, scale: 0.985 }} animate={{ opacity: 1, scale: 1 }} exit={reduce ? undefined : { opacity: 0 }} transition={{ duration: 0.22 }}>
            <Card c={cards[i]} index={i} total={n} />
          </motion.div>
        </AnimatePresence>
        <div className="absolute inset-x-0 bottom-0 top-16 z-10 flex">
          {[-1, 1].map((d) => (
            <button
              key={d}
              type="button"
              aria-label={d < 0 ? 'Previous card' : 'Next card'}
              className={cx('h-full outline-none', d < 0 ? 'w-1/3' : 'w-2/3')}
              onPointerDown={() => (held.current = true)}
              onPointerUp={() => (held.current = false)}
              onPointerLeave={() => (held.current = false)}
              onClick={() => go(d)}
            />
          ))}
        </div>
      </div>
      <p className="mt-3 text-center text-caption text-slate-500">
        {s.data.release.slice(0, 4)} Visions · {n} cards · data as of {longDate(s.data.release.slice(0, 10))}
      </p>
    </div>
  );
}

// ------------------------------------------------------------------ the panel
export default function PlacePanel({ token }: { token: string }) {
  const s = useData(token, () => api.place(token));
  const tab = useApp((st) => st.placeTab);
  const set = useApp((st) => st.set);
  const flyTo = useApp((st) => st.flyTo);
  const [copied, setCopied] = useState(false);
  const sheet = s.data;

  // Picked from a list or a search: go there once we know where it is.
  useEffect(() => {
    if (!sheet || sheet.place.token !== token || !useApp.getState().placeFly) return;
    useApp.setState({ placeFly: false });
    viewOf(sheet).then((v) => v && flyTo(v));
  }, [sheet, token, flyTo]);
  // Before the place data is published there is no datasheet to say where a place is (a shared /map?place= link):
  // find a city or a state by name on OpenStreetMap instead, so the map still goes there.
  const noRelease = isNoRelease(s.error);
  useEffect(() => {
    if (!noRelease || !useApp.getState().placeFly) return;
    useApp.setState({ placeFly: false });
    const ctl = new AbortController();
    roughView(token, ctl.signal).then((v) => v && flyTo(v));
    return () => ctl.abort();
  }, [noRelease, token, flyTo]);

  const metro = sheet?.place.level === 'metro' ? (sheet.place.name.split(/,\s*(?=[A-Z]{2}(?:-[A-Z]{2})*$)/) as [string, string?]) : null;
  const kind = useMemo(() => {
    const k = sheet?.place.kind;
    return k && !['city', 'county', 'state', 'metro', 'tract', 'zcta', 'nation', 'region'].includes(k) ? k : null;
  }, [sheet]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}/map?place=${encodeURIComponent(token)}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* no clipboard */
    }
  };
  const icon = 'grid h-8 w-8 place-items-center rounded-lg text-slate-500 transition hover:bg-stone-100 hover:text-slate-900';

  return (
    <div className="min-h-full bg-[#fcfbfa]">
      <div className="sticky top-0 z-10 bg-[#fcfbfa]/95 px-5 pt-4 backdrop-blur">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 pt-1">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-violet-600">
              {sheet ? LEVEL_LABEL[sheet.place.level] : (parse(token) && LEVEL_LABEL[parse(token)!.level]) || 'Place'}
              {kind && <span className="font-semibold text-slate-400"> · {kind}</span>}
            </p>
            <h2 className="mt-1 font-display text-[28px] font-bold leading-[1.05] tracking-tight text-slate-950">{metro ? metro[0] : (sheet?.place.name ?? tokenName(token))}</h2>
            {/* A metro's title ends with its states ("…, PA-NJ-DE-MD"): they read better on their own line. */}
            {metro?.[1] && <p className="mt-1 text-small text-slate-500">{metro[1].split('-').map((a) => stateName(a.toLowerCase()) ?? a).join(' · ')}</p>}
            {sheet && sheet.parents.filter((p) => p.level !== 'us' && p.level !== 'region').length > 0 && (
              <p className="mt-1 flex flex-wrap gap-x-1 text-small text-slate-500">
                {sheet.place.area && !sheet.parents.some((p) => p.name === sheet.place.area) && <span>{sheet.place.area} ·</span>}
                {sheet.parents
                  .filter((p) => p.level !== 'us' && p.level !== 'region')
                  .map((p, i) => (
                    <span key={p.token}>
                      {i > 0 && '· '}
                      <button type="button" onClick={() => selectPlace(p.token)} className="hover:text-violet-700 hover:underline">
                        {p.name}
                      </button>
                    </span>
                  ))}
              </p>
            )}
          </div>
          <div className="-mr-2 flex shrink-0 items-center">
            {sheet && <SaveButton kind="place" className="!px-2" title={sheet.place.name + (sheet.place.qualifier ? `, ${sheet.place.qualifier}` : '')} place={token} doc={() => ({ release: sheet.release })} />}
            <a href={placeHref(token)} target="_blank" rel="noreferrer" className={icon} aria-label="Open the full datasheet in a new tab" title="Full datasheet">
              <ExternalLink className="h-4 w-4" />
            </a>
            <button type="button" onClick={copy} className={icon} aria-label="Copy a link to this place on the map" title={copied ? 'Copied' : 'Copy link'}>
              {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Link2 className="h-4 w-4" />}
            </button>
            <button type="button" onClick={() => set({ place: null })} className={icon} aria-label="Close this place" title="Close">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
        <div className="mt-3 flex gap-6 border-b border-stone-200" role="tablist">
          {(
            [
              ['sheet', 'Datasheet'],
              ['visions', 'Visions'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => set({ placeTab: id })}
              className={cx('-mb-px border-b-2 pb-2.5 font-display text-body font-bold transition', tab === id ? 'border-slate-900 text-slate-950' : 'border-transparent text-slate-400 hover:text-slate-700')}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {s.error &&
        (s.error.code === 'not_found' || s.error.code === 'not_a_token' ? (
          <div className="px-5 py-6">
            <p className="font-display text-lead font-bold text-slate-950">No datasheet for this shape</p>
            <p className="mt-1.5 text-small text-slate-600">This release has no figures for it. Water, parks and a few special areas are drawn but not tabulated. Try the place around it.</p>
          </div>
        ) : (
          <DataProblem variant="panel" error={s.error} retry={s.retry} lead={isNoRelease(s.error) ? `${tokenName(token)} opens here as soon as it is live: big numbers, the places inside it ranked, and its Visions.` : undefined} />
        ))}
      {!sheet && s.loading && <p className="px-5 py-8 text-small text-slate-500">Loading the datasheet…</p>}
      {sheet && sheet.place.token === token && (
        <AnimatePresence mode="wait" initial={false}>
          {tab === 'sheet' ? (
            <motion.div key="sheet" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} className="space-y-6 px-5 pb-6 pt-5">
              <KeyNumbers sheet={sheet} />
              <Glance sheet={sheet} />
              <Within key={token} sheet={sheet} />
              <Topics key={`t-${token}`} sheet={sheet} />
              {sheet.notes.length > 0 && (
                <div className="space-y-1 text-[11px] leading-snug text-slate-500">
                  {sheet.notes.map((n) => (
                    <p key={n}>{n}</p>
                  ))}
                </div>
              )}
              <p className="text-[11px] leading-snug text-slate-400">Data release {sheet.release}. Margins of error (±) are at the 90% level. A dot marks a figure to use with care (amber) or of low reliability (red).</p>
            </motion.div>
          ) : (
            <motion.div key="visions" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
              <Visions key={token} token={token} />
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}
