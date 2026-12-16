// /p/<token> — one place's datasheet. Every value shows its source and year, its margin of error, how reliable it is,
// and the same value for the county, state and nation. Missing values say why. /p/<token>/print is the same sheet
// laid out for paper ("Save as PDF").
import { useEffect, useState } from 'react';
import { BookOpen, GitCompare, Info, MapPinned, Printer } from 'lucide-react';
import { api, ApiError, isNoRelease, useData } from '../../lib/api';
import { linkClick, navigate, placeHref } from '../../lib/router';
import { LEVEL_LABEL, parse } from '../../core/tokens';
import type { Benchmarked, Datasheet } from '../../core/types';
import { cx } from '../../lib/format';
import { site } from '../../lib/content';
import { LineChart } from './charts';
import SaveButton from '../account/SaveButton';
import { DataProblem, tokenName } from './DataSoon';
import { PlaceSearch } from './PlaceSearch';
import { Within } from './PlacePanel';
import { OwnershipExtras } from './Ownership';

const KEY = ['population', 'median_household_income', 'median_gross_rent', 'median_home_value'];
const vintageText = (v: string) => v.replace(/^(\d{4})-(\d{4})$/, '$1–$2');

export function SourceChip({ v }: { v: Pick<Benchmarked, 'sourceName' | 'vintage'> }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1 rounded-[10px] bg-stone-100 px-2 py-0.5 text-caption text-slate-600">
      {v.sourceName.replace('Census ', '')}
      {v.vintage && <span className="whitespace-nowrap">· {vintageText(v.vintage)}</span>}
    </span>
  );
}

function Reliability({ v }: { v: Benchmarked }) {
  if (!v.reliability || v.reliability === 'ok') return null;
  return (
    <span
      className={cx('ml-1.5 inline-flex items-center rounded-full px-1.5 py-0.5 text-[11px] font-semibold', v.reliability === 'low' ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200' : 'bg-amber-50 text-amber-800 ring-1 ring-amber-200')}
      title={v.cv != null ? `Coefficient of variation ${(v.cv * 100).toFixed(0)}%` : undefined}
    >
      {v.reliability === 'low' ? 'Low reliability' : 'Use with care'}
    </span>
  );
}

function History({ token, v }: { token: string; v: Benchmarked }) {
  const s = useData(`${token}|${v.field}`, () => api.series(token, v.field));
  if (s.loading) return <p className="text-caption text-slate-500">Loading the history…</p>;
  if (!s.data) return <p className="text-caption text-rose-700">{s.error?.message}</p>;
  const pts = s.data.points;
  return (
    <div className="mt-2 rounded-xl bg-stone-50 p-3">
      <LineChart points={pts} alt={s.data.realBase ? pts.map((p) => p.real ?? null) : undefined} />
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-slate-600">
        {pts.map((p) => (
          <span key={p.label} className="tnum">
            {p.label.replace(/^(\d{4})-(\d{4})$/, '$1–$2')}: <b className="text-slate-800">{p.display}</b>
            {p.realDisplay && p.realDisplay !== p.display && <span className="text-slate-500"> ({p.realDisplay} today)</span>}
            {p.flag && <span className="text-amber-700"> · {p.flag}</span>}
          </span>
        ))}
      </div>
      {s.data.notes.map((n) => (
        <p key={n} className="mt-1.5 text-caption text-slate-500">
          {n}
        </p>
      ))}
    </div>
  );
}

function ValueRow({ v, token, print }: { v: Benchmarked; token: string; print?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="min-w-0 flex-1">
          <span className="text-body text-slate-700" title={v.method ?? undefined}>
            {v.label}
          </span>
        </div>
        <div className="text-right">
          {v.status === 'ok' ? (
            <span className="tnum text-lead font-semibold text-slate-900">
              {v.display}
              {v.unit === 'usd_month' && <span className="text-small font-normal text-slate-500"> /mo</span>}
              {v.moeDisplay && <span className="ml-1.5 text-caption font-normal text-slate-500">{v.moeDisplay}</span>}
              <Reliability v={v} />
            </span>
          ) : (
            <span className="text-small italic text-slate-400">{v.missingText}</span>
          )}
        </div>
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-caption text-slate-500">
        <SourceChip v={v} />
        {v.bench?.map((b) => (
          <span key={b.token} className="tnum">
            {b.name}: <b className="font-semibold text-slate-700">{b.display}</b>
          </span>
        ))}
        {v.hasSeries && !print && (
          <button type="button" onClick={() => setOpen(!open)} className="font-semibold text-violet-700 hover:underline" aria-expanded={open}>
            {open ? 'Hide history' : 'History'}
          </button>
        )}
      </div>
      {v.basis && <p className="mt-1 text-caption text-amber-800">{v.basis.note}</p>}
      {v.note && <p className="mt-1 text-caption text-amber-800">{v.note}</p>}
      {open && <History token={token} v={v} />}
    </li>
  );
}

function Sheet({ sheet, print }: { sheet: Datasheet; print?: boolean }) {
  const all = new Map(sheet.sections.flatMap((s) => s.values.map((v) => [v.field, v])));
  const key = KEY.map((k) => all.get(k)).filter((v): v is Benchmarked => !!v && v.status === 'ok');
  const t = sheet.place.token;
  return (
    <>
      <header>
        <p className="text-xs font-medium uppercase tracking-[0.3em] text-violet-500">
          {LEVEL_LABEL[sheet.place.level]}
          {sheet.place.kind && !['city', 'county', 'state', 'metro', 'tract', 'zcta', 'nation', 'region'].includes(sheet.place.kind) && ` · ${sheet.place.kind}`}
        </p>
        <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-slate-950 md:text-5xl">{sheet.place.name}</h1>
        {sheet.parents.length > 0 && (
          <nav className="mt-3 flex flex-wrap gap-1.5 text-small" aria-label="Larger places">
            {sheet.parents.map((p) => (
              <a key={p.token} href={placeHref(p.token)} onClick={linkClick} className="rounded-full bg-white px-2.5 py-1 text-slate-600 ring-1 ring-stone-200 hover:text-violet-700 hover:ring-violet-200">
                {p.name}
              </a>
            ))}
          </nav>
        )}
        {!print && (
          <div className="mt-6 flex flex-wrap gap-2">
            <a href={placeHref(t, 'story')} onClick={linkClick} className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 font-semibold text-white shadow-sm hover:bg-violet-700">
              <BookOpen className="h-4 w-4" /> Play the Visions
            </a>
            <a
              href={`/compare?p=${[t, ...sheet.parents.filter((p) => p.level === 'state' || p.level === 'county' || (sheet.place.level === 'metro' && p.level === 'us')).map((p) => p.token)].slice(0, 3).join(',')}`}
              onClick={linkClick}
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 font-semibold text-slate-800 ring-1 ring-stone-200 hover:ring-violet-200"
            >
              <GitCompare className="h-4 w-4 text-violet-600" /> Compare
            </a>
            {sheet.place.level !== 'us' && sheet.place.level !== 'region' && (
              <a href={`/map?place=${t}`} onClick={linkClick} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 font-semibold text-slate-800 ring-1 ring-stone-200 hover:ring-violet-200">
                <MapPinned className="h-4 w-4 text-violet-600" /> On the map
              </a>
            )}
            <a href={placeHref(t, 'print')} onClick={linkClick} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 font-semibold text-slate-800 ring-1 ring-stone-200 hover:ring-violet-200">
              <Printer className="h-4 w-4 text-violet-600" /> Print or PDF
            </a>
            <SaveButton kind="place" title={sheet.place.name + (sheet.place.qualifier ? `, ${sheet.place.qualifier}` : '')} place={t} doc={() => ({ release: sheet.release })} />
          </div>
        )}
      </header>

      {key.length > 0 && (
        <section className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Key figures">
          {key.map((v) => (
            <div key={v.field} className="rounded-2xl bg-white p-4 ring-1 ring-stone-200">
              <p className="text-caption text-slate-500">{v.label}</p>
              <p className="mt-1 font-display text-2xl font-bold text-slate-950 tnum">{v.display}</p>
              <p className="mt-1 text-caption text-slate-500">
                {v.sourceName.replace('Census ', '')}, {vintageText(v.vintage)}
              </p>
            </div>
          ))}
        </section>
      )}

      {!print && (
        <div className="mt-6">
          <Within key={t} sheet={sheet} onPick={(token) => (navigate(placeHref(token)), window.scrollTo({ top: 0 }))} />
        </div>
      )}

      {sheet.notes.length > 0 && (
        <aside className="mt-6 space-y-1.5 rounded-2xl bg-violet-50/70 p-4 text-small text-violet-950 ring-1 ring-violet-100">
          {sheet.notes.map((n) => (
            <p key={n} className="flex gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-violet-500" aria-hidden />
              {n}
            </p>
          ))}
        </aside>
      )}

      {sheet.sections.map((s) => (
        <section key={s.id} className={cx('mt-6 rounded-2xl bg-white px-5 py-2 ring-1 ring-stone-200', print && 'break-inside-avoid')}>
          <h2 className="pt-3 font-display text-title font-bold text-slate-900">{s.title}</h2>
          {s.id === 'ownership' && <OwnershipExtras sheet={sheet} values={s.values} limit={10} />}
          <ul className="divide-y divide-stone-100">
            {s.values.map((v) => (
              <ValueRow key={v.field} v={v} token={t} print={print} />
            ))}
          </ul>
        </section>
      ))}
      <p className="mt-6 text-caption text-slate-500">
        Data release {sheet.release}. Every value comes from its public source, named beside it, at the vintage shown. Margins of error (±) are at the 90% level.
      </p>
    </>
  );
}

/** The datasheet can't be shown: no such place, the data isn't published yet, or the read failed. */
function Unavailable({ token, error, retry }: { token: string; error: ApiError; retry: () => void }) {
  const p = parse(token);
  if (error.code === 'not_found' || error.code === 'not_a_token')
    return (
      <div className="rounded-2xl bg-white p-6 ring-1 ring-stone-200 sm:p-8">
        <p className="text-xs font-medium uppercase tracking-[0.3em] text-violet-500">Places</p>
        <h1 className="mt-3 font-display text-[26px] font-bold leading-tight tracking-tight text-slate-950">No place at this address.</h1>
        <p className="mt-1.5 text-slate-600">{error.code === 'not_a_token' ? `“${token}” isn’t a place we know.` : error.message} Search by name instead.</p>
        <PlaceSearch className="mt-5" />
      </div>
    );
  return (
    <>
      {p && isNoRelease(error) && (
        <header className="mb-6">
          <p className="text-xs font-medium uppercase tracking-[0.3em] text-violet-500">{LEVEL_LABEL[p.level]}</p>
          <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-slate-950 md:text-5xl">{tokenName(token)}</h1>
        </header>
      )}
      <DataProblem error={error} retry={retry} lead={p && isNoRelease(error) ? 'Its datasheet opens here as soon as the data is live.' : undefined} />
    </>
  );
}

export default function PlacePage({ token, print }: { token: string; print?: boolean }) {
  const s = useData(token, () => api.place(token));
  useEffect(() => {
    if (s.data) document.title = `${s.data.place.name}${s.data.place.qualifier ? `, ${s.data.place.qualifier}` : ''} · ${site.title}`;
  }, [s.data]);
  return (
    <div className={cx('min-h-full', print ? 'bg-white' : 'bg-[radial-gradient(ellipse_at_6%_0%,#fffdfb_0%,#fcfbff_40%,#f6f2ff_100%)]')}>
      <main className={cx('mx-auto max-w-3xl px-6 pb-20', print ? 'pt-10' : 'pt-[calc(var(--header-h)+2rem)]')}>
        {print && (
          <div className="mb-6 flex items-center justify-between print:hidden">
            <a href={placeHref(token)} onClick={linkClick} className="text-small font-semibold text-violet-700 hover:underline">
              ← Back to the page
            </a>
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 font-semibold text-white">
              <Printer className="h-4 w-4" /> Print or save as PDF
            </button>
          </div>
        )}
        {s.loading && !s.data && <p className="text-slate-500">Loading the datasheet…</p>}
        {s.error && <Unavailable token={token} error={s.error} retry={s.retry} />}
        {s.data && <Sheet sheet={s.data} print={print} />}
      </main>
    </div>
  );
}
