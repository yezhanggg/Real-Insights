// /address?a=… — one street address: the places it sits in, its flood zone, and the parcel's public record
// (Philadelphia and Allegheny County so far). Every fact links to its source. No owner names.
import { useEffect, useState } from 'react';
import { ExternalLink, MapPin } from 'lucide-react';
import { api, useData } from '../../lib/api';
import { linkClick, navigate, placeHref } from '../../lib/router';
import { LEVEL_LABEL } from '../../core/tokens';
import { site } from '../../lib/content';

export default function Address({ address }: { address: string }) {
  const [q, setQ] = useState(address);
  const r = useData(address ? `addr|${address}` : null, () => api.parcel(address));
  useEffect(() => {
    document.title = `${address || 'Look up an address'} · ${site.title}`;
  }, [address]);
  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_6%_0%,#fffdfb_0%,#fcfbff_40%,#f6f2ff_100%)]">
      <main className="mx-auto max-w-3xl px-6 pb-20 pt-[calc(var(--header-h)+2rem)]">
        <p className="text-xs font-medium uppercase tracking-[0.36em] text-violet-500">Address</p>
        <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-slate-950">One address, sourced.</h1>
        <form
          className="mt-6 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) navigate(`/address?a=${encodeURIComponent(q.trim())}`);
          }}
        >
          <label className="flex flex-1 items-center gap-2 rounded-2xl bg-white px-4 py-3 ring-1 ring-stone-200 focus-within:ring-violet-300">
            <MapPin className="h-4 w-4 text-violet-500" aria-hidden />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="1234 Market St, Philadelphia, PA 19107" className="w-full bg-transparent text-[16px] outline-none sm:text-lead" aria-label="Street address" />
          </label>
          <button type="submit" className="rounded-2xl bg-violet-600 px-5 font-semibold text-white hover:bg-violet-700">
            Look up
          </button>
        </form>
        {r.loading && <p className="mt-6 text-slate-500">Asking the Census Geocoder, FEMA and the county…</p>}
        {r.error && <p className="mt-6 rounded-2xl bg-amber-50 p-4 text-small text-amber-900 ring-1 ring-amber-200">{r.error.message}</p>}
        {r.data && (
          <div className="mt-6 space-y-4">
            {r.data.matchedAddress && (
              <section className="rounded-2xl bg-white p-5 ring-1 ring-stone-200">
                <p className="text-caption text-slate-500">Matched by the Census Geocoder, checked {r.data.checkedOn}</p>
                <p className="mt-1 font-display text-title font-bold text-slate-900">{r.data.matchedAddress}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {r.data.places.map((p) => (
                    <a key={p.token} href={placeHref(p.token)} onClick={linkClick} className="rounded-full bg-violet-50 px-2.5 py-1 text-small text-violet-800 ring-1 ring-violet-200 hover:bg-violet-100">
                      {LEVEL_LABEL[p.level]}: {p.name}
                    </a>
                  ))}
                </div>
              </section>
            )}
            {r.data.flood && (
              <section className="rounded-2xl bg-white p-5 ring-1 ring-stone-200">
                <h2 className="font-display text-title font-bold text-slate-900">Flood zone</h2>
                <p className="mt-1 text-slate-700">{r.data.flood.text}</p>
                <p className="mt-1 text-caption text-slate-500">FEMA National Flood Hazard Layer{r.data.flood.panel ? `, study ${r.data.flood.panel}` : ''}.</p>
              </section>
            )}
            {r.data.parcel && (
              <section className="rounded-2xl bg-white p-5 ring-1 ring-stone-200">
                <h2 className="font-display text-title font-bold text-slate-900">Parcel {r.data.parcel.id}</h2>
                <dl className="mt-2 divide-y divide-stone-100">
                  {r.data.parcel.facts.map((f) => (
                    <div key={f.label} className="flex justify-between gap-4 py-2">
                      <dt className="text-small text-slate-600">{f.label}</dt>
                      <dd className="text-right font-semibold text-slate-900 tnum">{f.value}</dd>
                    </div>
                  ))}
                </dl>
                <a href={r.data.parcel.url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-caption font-semibold text-violet-700 hover:underline">
                  {r.data.parcel.source} <ExternalLink className="h-3 w-3" />
                </a>
              </section>
            )}
            {r.data.notes.length > 0 && (
              <div className="space-y-1 text-caption text-slate-500">
                {r.data.notes.map((n) => (
                  <p key={n}>{n}</p>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
