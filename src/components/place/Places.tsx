// /p — find any place: a search box, the largest cities, and the three ways in (datasheet, compare, find markets).
import { useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import { api, isNoRelease, useData } from '../../lib/api';
import { DataSoon } from './DataSoon';
import { linkClick, placeHref } from '../../lib/router';
import { site } from '../../lib/content';
import { PlaceSearch } from './PlaceSearch';

/** A city, a ZIP, a county and a state: one of each kind the search takes. */
const EXAMPLES: [string, string][] = [
  ['Pittsburgh, PA', 'pa/pittsburgh'],
  ['ZIP 15213', 'zip/15213'],
  ['Allegheny County', 'county/42003'],
  ['Philadelphia, PA', 'pa/philadelphia'],
  ['Texas', 'tx'],
];

export default function Places() {
  const top = useData('top', () => api.top(undefined, 12));
  const soon = isNoRelease(top.error);
  useEffect(() => {
    document.title = `Places · ${site.title}`;
  }, []);
  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_6%_0%,#fffdfb_0%,#fcfbff_40%,#f6f2ff_100%)]">
      <main className="mx-auto max-w-3xl px-6 pb-20 pt-[calc(var(--header-h)+2.5rem)]">
        <p className="text-xs font-medium uppercase tracking-[0.36em] text-violet-500">Places</p>
        <h1 className="mt-4 font-display text-4xl font-bold tracking-tight text-slate-950 md:text-5xl">Every place, every number sourced.</h1>
        <p className="mt-4 text-lg text-[#7f7699]">The nation, every state, county, city and town, ZIP code and census tract, from federal sources at their published vintage.</p>
        <PlaceSearch autoFocus className="mt-8" />
        <div className="mt-3 flex flex-wrap items-center gap-2 text-small">
          <span className="text-slate-500">Try</span>
          {EXAMPLES.map(([label, token]) => (
            <a key={token} href={placeHref(token)} onClick={linkClick} className="rounded-full bg-white px-3 py-1 text-slate-700 ring-1 ring-stone-200 transition hover:text-violet-700 hover:ring-violet-300">
              {label}
            </a>
          ))}
        </div>
        <p className="mt-3 text-small text-slate-500">
          Or{' '}
          <a href="/address" onClick={linkClick} className="font-semibold text-violet-700 hover:underline">
            look up one street address
          </a>{' '}
          for its tract, flood zone and parcel record.
        </p>
        {soon && <DataSoon variant="inline" className="mt-6" lead="Search, the datasheets, Find markets and Compare open as soon as it is live." />}
        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          <a href="/screen" onClick={linkClick} className="group rounded-2xl bg-white p-5 ring-1 ring-stone-200 hover:ring-violet-300">
            <p className="font-display text-title font-bold text-slate-900">Find markets</p>
            <p className="mt-1 text-small text-slate-600">Criteria in, ranked places out, with what was left out and why.</p>
            <ArrowRight className="mt-3 h-4 w-4 text-violet-600 transition group-hover:translate-x-1" />
          </a>
          <a href="/compare?p=pa/philadelphia,pa/pittsburgh,pa&base=pa" onClick={linkClick} className="group rounded-2xl bg-white p-5 ring-1 ring-stone-200 hover:ring-violet-300">
            <p className="font-display text-title font-bold text-slate-900">Compare places</p>
            <p className="mt-1 text-small text-slate-600">Two to six places side by side, at any level, against a baseline.</p>
            <ArrowRight className="mt-3 h-4 w-4 text-violet-600 transition group-hover:translate-x-1" />
          </a>
          <a href="/deal" onClick={linkClick} className="group rounded-2xl bg-white p-5 ring-1 ring-stone-200 hover:ring-violet-300">
            <p className="font-display text-title font-bold text-slate-900">Deal sketch</p>
            <p className="mt-1 text-small text-slate-600">Does it pencil? Local rents in, loan and gap out, as a live Excel model.</p>
            <ArrowRight className="mt-3 h-4 w-4 text-violet-600 transition group-hover:translate-x-1" />
          </a>
        </div>
        {top.data && top.data.length > 0 && (
          <section className="mt-10">
            <h2 className="font-display text-title font-bold text-slate-900">Largest cities</h2>
            <ul className="mt-3 grid gap-2 sm:grid-cols-2">
              {top.data.map((h) => (
                <li key={h.token}>
                  <a href={placeHref(h.token)} onClick={linkClick} className="flex items-baseline justify-between rounded-xl bg-white px-4 py-3 ring-1 ring-stone-200 hover:ring-violet-200">
                    <span>
                      <span className="font-semibold text-slate-900">{h.name}</span>
                      {h.qualifier && <span className="text-slate-500">, {h.qualifier}</span>}
                    </span>
                    <span className="tnum text-caption text-slate-500">{h.population?.toLocaleString('en-US')}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

      </main>
    </div>
  );
}
