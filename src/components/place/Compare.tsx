// /compare?p=a,b,c&base=x — two to six places side by side. Every cell keeps its source and year; differences from
// the baseline are percentage points for shares and percent for amounts.
import { useEffect } from 'react';
import { X } from 'lucide-react';
import { api, isNoRelease, useData } from '../../lib/api';
import { DataProblem, tokenName } from './DataSoon';
import { linkClick, navigate, placeHref } from '../../lib/router';
import { catalog } from '../../core/catalog';
import { site } from '../../lib/content';
import { cx } from '../../lib/format';
import { PlaceSearch } from './PlaceSearch';
import { SourceChip } from './PlacePage';
import SaveButton from '../account/SaveButton';

const href = (places: string[], base: string | null) => `/compare?p=${places.join(',')}${base && places.includes(base) ? `&base=${base}` : ''}`;

export default function Compare({ places, base }: { places: string[]; base: string | null }) {
  const ok = places.length >= 2;
  const c = useData(ok ? `${places.join(',')}|${base}` : null, () => api.compare(places, base));
  useEffect(() => {
    document.title = `Compare · ${site.title}`;
  }, []);
  const sections = catalog.sections;
  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_6%_0%,#fffdfb_0%,#fcfbff_40%,#f6f2ff_100%)]">
      <main className="mx-auto max-w-5xl px-6 pb-20 pt-[calc(var(--header-h)+2rem)]">
        <p className="text-xs font-medium uppercase tracking-[0.36em] text-violet-500">Compare</p>
        <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-slate-950">Side by side.</h1>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {(c.data?.places ?? places.map((t) => ({ token: t, name: tokenName(t) }))).map((p) => (
            <span key={p.token} className={cx('inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-small ring-1', p.token === base ? 'bg-violet-600 text-white ring-violet-600' : 'bg-white text-slate-800 ring-stone-200')}>
              <a href={placeHref(p.token)} onClick={linkClick} className="font-semibold hover:underline">
                {p.name}
              </a>
              <button type="button" onClick={() => navigate(href(places, p.token === base ? null : p.token))} className={cx('text-caption', p.token === base ? 'text-violet-100' : 'text-violet-700')} title="Use as the baseline">
                {p.token === base ? 'baseline' : 'set baseline'}
              </button>
              <button type="button" onClick={() => navigate(href(places.filter((x) => x !== p.token), base === p.token ? null : base))} aria-label={`Remove ${p.name}`}>
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
          {places.length < 6 && (
            <PlaceSearch className="min-w-[260px] flex-1" placeholder="Add a place…" onPick={(h) => navigate(href([...new Set([...places, h.token])], base))} />
          )}
        </div>
        {c.data && (
          <div className="mt-4">
            <SaveButton kind="compare" title={c.data.places.map((p) => p.name).join(' vs ')} doc={() => ({ places, base })} />
          </div>
        )}
        {!ok && <p className="mt-8 text-slate-600">Add at least two places to compare them.</p>}
        {c.error && (
          <div className="mt-8">
            <DataProblem variant="inline" error={c.error} retry={c.retry} title={isNoRelease(c.error) ? undefined : 'The comparison didn’t load'} lead={isNoRelease(c.error) ? 'Comparisons open as soon as it is live.' : undefined} />
          </div>
        )}
        {c.data && (
          <>
            {sections.map((s) => {
              const rows = c.data!.rows.filter((r) => catalog.fields.find((f) => f.id === r.field)?.section === s.id);
              if (!rows.length) return null;
              return (
                <section key={s.id} className="mt-8 overflow-x-auto rounded-2xl bg-white ring-1 ring-stone-200">
                  <table className="w-full min-w-[640px] text-left">
                    <thead>
                      <tr className="border-b border-stone-100">
                        <th className="px-4 py-3 font-display text-title font-bold text-slate-900">{s.title}</th>
                        {c.data!.places.map((p) => (
                          <th key={p.token} className="px-4 py-3 text-small font-semibold text-slate-600">
                            {p.name}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-100">
                      {rows.map((r) => (
                        <tr key={r.field} className="align-top">
                          <td className="px-4 py-3 text-body text-slate-700">{r.label}</td>
                          {c.data!.places.map((p) => {
                            const v = r.cells[p.token];
                            const d = r.diff?.[p.token];
                            return (
                              <td key={p.token} className="px-4 py-3">
                                {v.status === 'ok' ? (
                                  <>
                                    <div className="tnum font-semibold text-slate-900">
                                      {v.display}
                                      {r.ranks[p.token] === 1 && Object.keys(r.ranks).length > 1 && <span className="ml-1 text-caption font-normal text-violet-600">highest</span>}
                                    </div>
                                    {d && <div className={cx('tnum text-caption', d.value > 0 ? 'text-violet-700' : 'text-slate-500')}>{d.display} vs baseline</div>}
                                    <div className="mt-1">
                                      <SourceChip v={v} />
                                    </div>
                                    {v.basis && <div className="mt-1 text-caption text-amber-800">{v.basis.note}</div>}
                                  </>
                                ) : (
                                  <span className="text-caption italic text-slate-400">{v.missingText}</span>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              );
            })}
            <div className="mt-6 space-y-1 text-caption text-slate-500">
              {c.data.notes.map((n) => (
                <p key={n}>{n}</p>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
