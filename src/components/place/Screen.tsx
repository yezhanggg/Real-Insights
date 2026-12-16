// /screen — Find markets: pick the criteria, get ranked places. The screen restates itself in words and counts what
// it left out (no figure, or a share resting on too few cases), so nothing is silently dropped or read as zero.
import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api, ApiError, isNoRelease, useData } from '../../lib/api';
import { DataProblem, DataSoon } from './DataSoon';
import { linkClick, navigate, placeHref } from '../../lib/router';
import { screenable } from '../../core/catalog';
import { stateAbbrs, stateName } from '../../core/tokens';
import type { ScreenCriteria, ScreenResult } from '../../core/types';
import { site } from '../../lib/content';
import { SourceChip } from './PlacePage';
import SaveButton from '../account/SaveButton';

type Lvl = 'metro' | 'town' | 'county' | 'zip';
const LEVELS: [Lvl, string][] = [
  ['town', 'Cities and towns'],
  ['metro', 'Metro areas'],
  ['county', 'Counties'],
  ['zip', 'ZIP codes'],
];
const num = (s: string) => (s.trim() === '' ? undefined : Number(s.replace(/[$,%\s]/g, '')));

type Row = { field: string; min: string; max: string };
/** Starting points: each fills the form and runs it. */
const PRESETS: { label: string; about: string; level: Lvl; state: string; filters: Row[]; rank: string; order: 'desc' | 'asc' }[] = [
  {
    label: 'Affordable, growing counties',
    about: '100,000 to 1 million people, rent at or under 25% of income, homes at or under 4.5 times income; fastest job growth first.',
    level: 'county',
    state: '',
    filters: [
      { field: 'population', min: '100000', max: '1000000' },
      { field: 'rent_to_income', min: '', max: '25' },
      { field: 'home_value_to_income', min: '', max: '4.5' },
    ],
    rank: 'jobs_growth_yearly',
    order: 'desc',
  },
  {
    label: 'Small cities, few apartment permits',
    about: 'Cities and towns of 20,000 to 100,000 in Pennsylvania where under a fifth of the homes permitted in ten years were in buildings of five or more.',
    level: 'town',
    state: 'pa',
    filters: [
      { field: 'population', min: '20000', max: '100000' },
      { field: 'permits_pct_5plus_10yr', min: '', max: '20' },
    ],
    rank: 'median_household_income',
    order: 'desc',
  },
];

export default function Screen() {
  const [level, setLevel] = useState<Lvl>('town');
  const [state, setState] = useState('pa');
  const [filters, setFilters] = useState<Row[]>([
    { field: 'population', min: '20000', max: '100000' },
    { field: 'permits_pct_5plus_10yr', min: '', max: '20' },
  ]);
  const [rank, setRank] = useState('median_household_income');
  const [order, setOrder] = useState<'desc' | 'asc'>('desc');
  const [res, setRes] = useState<ScreenResult | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const status = useData('status', api.status);
  const soon = !!status.data && !status.data.release;
  const [busy, setBusy] = useState(false);
  const fields = screenable(level);
  useEffect(() => {
    document.title = `Find markets · ${site.title}`;
  }, []);

  const run = async (p?: (typeof PRESETS)[number]) => {
    setBusy(true);
    setErr(null);
    const q = p ?? { level, state, filters, rank, order };
    const c: ScreenCriteria = {
      level: q.level,
      state: q.state || undefined,
      filters: q.filters.filter((f) => f.field).map((f) => ({ field: f.field, min: num(f.min), max: num(f.max) })),
      rank: { field: q.rank, order: q.order },
      limit: 50,
    };
    try {
      setRes(await api.screen(c));
    } catch (e) {
      setRes(null);
      setErr(e instanceof ApiError ? e : new ApiError('error', 'The screen didn’t run. Try again in a moment.'));
    } finally {
      setBusy(false);
    }
  };
  const input = 'rounded-lg bg-white px-2.5 py-2 text-body ring-1 ring-stone-200 focus:outline-none focus:ring-violet-300';

  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_6%_0%,#fffdfb_0%,#fcfbff_40%,#f6f2ff_100%)]">
      <main className="mx-auto max-w-5xl px-6 pb-20 pt-[calc(var(--header-h)+2rem)]">
        <p className="text-xs font-medium uppercase tracking-[0.36em] text-violet-500">Find markets</p>
        <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-slate-950">Criteria in, places out.</h1>
        <div className="mt-5 flex flex-wrap gap-2" aria-label="Start from">
          {PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              title={p.about}
              onClick={() => {
                setLevel(p.level);
                setState(p.state);
                setFilters(p.filters);
                setRank(p.rank);
                setOrder(p.order);
                run(p);
              }}
              className="rounded-full bg-white px-3.5 py-1.5 text-small font-semibold text-slate-700 ring-1 ring-stone-200 transition hover:text-violet-700 hover:ring-violet-300"
            >
              {p.label}
            </button>
          ))}
        </div>
        {soon && <DataSoon variant="inline" className="mt-6" lead="Find markets ranks every county, city and ZIP code against your criteria. It runs as soon as the data is live; set up a screen below in the meantime." />}
        <form
          className="mt-6 space-y-3 rounded-2xl bg-white p-5 ring-1 ring-stone-200"
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
        >
          <div className="flex flex-wrap gap-3">
            <select value={level} onChange={(e) => setLevel(e.target.value as Lvl)} className={input} aria-label="Kind of place">
              {LEVELS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <select value={state} onChange={(e) => setState(e.target.value)} className={input} aria-label="State">
              <option value="">Whole country</option>
              {stateAbbrs.map((a) => (
                <option key={a} value={a}>
                  {stateName(a)}
                </option>
              ))}
            </select>
          </div>
          {filters.map((f, k) => (
            <div key={k} className="flex flex-wrap items-center gap-2">
              <select value={f.field} onChange={(e) => setFilters(filters.map((x, j) => (j === k ? { ...x, field: e.target.value } : x)))} className={`${input} min-w-[240px] flex-1`} aria-label="Field">
                {fields.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
              <input value={f.min} onChange={(e) => setFilters(filters.map((x, j) => (j === k ? { ...x, min: e.target.value } : x)))} placeholder="min" className={`${input} w-28`} inputMode="decimal" aria-label="Minimum" />
              <input value={f.max} onChange={(e) => setFilters(filters.map((x, j) => (j === k ? { ...x, max: e.target.value } : x)))} placeholder="max" className={`${input} w-28`} inputMode="decimal" aria-label="Maximum" />
              <button type="button" onClick={() => setFilters(filters.filter((_, j) => j !== k))} className="rounded-lg p-2 text-slate-400 hover:bg-stone-100 hover:text-rose-600" aria-label="Remove this filter">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setFilters([...filters, { field: fields[0]?.id ?? 'population', min: '', max: '' }])} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-small font-semibold text-violet-700 hover:bg-violet-50">
              <Plus className="h-4 w-4" /> Add a filter
            </button>
            <span className="ml-auto text-small text-slate-500">Rank by</span>
            <select value={rank} onChange={(e) => setRank(e.target.value)} className={input} aria-label="Rank by">
              {fields.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
            <select value={order} onChange={(e) => setOrder(e.target.value as 'asc' | 'desc')} className={input} aria-label="Order">
              <option value="desc">highest first</option>
              <option value="asc">lowest first</option>
            </select>
            <button type="submit" disabled={busy} className="rounded-xl bg-violet-600 px-5 py-2.5 font-semibold text-white hover:bg-violet-700 disabled:opacity-60">
              {busy ? 'Screening…' : 'Find'}
            </button>
          </div>
          <p className="text-caption text-slate-500">Shares are in percent (type 20 for 20%); dollars without the sign.</p>
        </form>
        {err && !(soon && isNoRelease(err)) && (
          <div className="mt-6">
            <DataProblem variant="inline" error={err} retry={() => run()} title={isNoRelease(err) ? undefined : 'The screen didn’t run'} />
          </div>
        )}
        {res && (
          <section className="mt-6">
            <p className="rounded-2xl bg-violet-50/70 p-4 text-body text-violet-950 ring-1 ring-violet-100">{res.criteria.text}</p>
            <p className="mt-3 text-small text-slate-600">
              {res.coverage.matched.toLocaleString('en-US')} of {res.coverage.screened.toLocaleString('en-US')} places match
              {Object.entries(res.coverage.excludedMissing).map(([f, n]) => ` · ${n.toLocaleString('en-US')} left out with no figure for ${fields.find((d) => d.id === f)?.label.toLowerCase() ?? f}`)}
              {Object.entries(res.coverage.excludedSmallBase).map(([f, n]) => ` · ${n.toLocaleString('en-US')} left out because ${fields.find((d) => d.id === f)?.label.toLowerCase() ?? f} rests on too few cases`)}
            </p>
            <div className="mt-3">
              <SaveButton kind="screen" title={`Screen: ${res.criteria.text.slice(0, 80)}`} doc={() => ({ criteria: res.criteria, top: res.results.slice(0, 10).map((r) => r.place.token) })} />
            </div>
            {res.results.length > 1 && (
              <button type="button" onClick={() => navigate(`/compare?p=${res.results.slice(0, 4).map((r) => r.place.token).join(',')}`)} className="mt-3 text-small font-semibold text-violet-700 hover:underline">
                Compare the top {Math.min(4, res.results.length)}
              </button>
            )}
            <ol className="mt-3 space-y-2">
              {res.results.map((r) => (
                <li key={r.place.token} className="rounded-2xl bg-white p-4 ring-1 ring-stone-200">
                  <div className="flex items-baseline gap-3">
                    <span className="tnum text-caption font-semibold text-violet-600">{r.rank}</span>
                    <a href={placeHref(r.place.token)} onClick={linkClick} className="font-display text-lead font-bold text-slate-900 hover:text-violet-700">
                      {r.place.name}
                    </a>
                    <span className="text-small text-slate-500">{r.place.qualifier}</span>
                  </div>
                  <dl className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
                    {r.values.map((v) => (
                      <div key={v.field} className="flex flex-wrap items-baseline justify-between gap-2">
                        <dt className="text-small text-slate-600">{v.label}</dt>
                        <dd className="flex items-center gap-2">
                          <span className="tnum font-semibold text-slate-900">{v.display}</span>
                          <SourceChip v={v} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                </li>
              ))}
            </ol>
            <div className="mt-4 space-y-1 text-caption text-slate-500">
              {res.notes.map((n) => (
                <p key={n}>{n}</p>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
