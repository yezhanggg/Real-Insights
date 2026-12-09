// The ownership section's extras on a datasheet (Philadelphia and Allegheny County places): four headline shares, and
// for a county or town the largest institutional owners. Companies only, as named on the public roll; Allegheny County
// publishes no owner names, so there the list says so. Every figure comes from the API with its source and roll date.
import { Building2 } from 'lucide-react';
import { api, useData } from '../../lib/api';
import { cx } from '../../lib/format';
import type { Benchmarked, Datasheet } from '../../core/types';

const HEADLINE: [string, string][] = [
  ['own_entity_buyer_share_12m', 'Bought by companies'],
  ['own_inst_buyer_share_12m', 'Bought by institutions'],
  ['own_inst_share_stock', 'Homes owned by institutions'],
  ['own_absentee_share', 'Owners outside the county'],
];
const KEEP = /^(LLC|LP|LLP|REIT|SFR|II|III|IV|VI|VII|VIII|IX|XI|USA|PA)$/;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2025-07 to 2026-06" -> "Jul 2025 – Jun 2026". */
const months = (v: string) => v.replace(/(\d{4})-(\d{2})/g, (_, y, m) => `${MONTHS[Number(m) - 1]} ${y}`).replace(' to ', ' – ');

/** "PHILADELPHIA LOTUS 04A LLC" -> "Philadelphia Lotus 04A LLC": easier to read, legal forms and codes kept. */
export function ownerName(n: string): string {
  return n
    .split(' ')
    .map((w) => (KEEP.test(w) || /\d/.test(w) || w.length <= 1 ? w : w[0] + w.slice(1).toLowerCase()))
    .join(' ');
}

export function OwnershipGlance({ values }: { values: Benchmarked[] }) {
  const by = new Map(values.map((v) => [v.field, v]));
  const tiles = HEADLINE.map(([f, label]) => [by.get(f), label] as const).filter(([v]) => v && v.status === 'ok');
  if (!tiles.length) return null;
  const span = by.get('own_inst_buyer_share_12m')?.vintage;
  return (
    <div className="mt-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tiles.map(([v, label]) => (
          <div key={v!.field} className="rounded-xl bg-violet-50/70 px-3 py-2.5 ring-1 ring-violet-100">
            <p className="tnum font-display text-[22px] font-bold leading-none text-slate-950">{v!.display}</p>
            <p className="mt-1.5 text-caption leading-snug text-slate-600">{label}</p>
          </div>
        ))}
      </div>
      {span && <p className="mt-1.5 text-caption text-slate-500">Market sales of 1–4 unit homes, {months(span)}; ownership on the current county roll.</p>}
    </div>
  );
}

export function TopOwners({ sheet, limit = 8 }: { sheet: Datasheet; limit?: number }) {
  const level = sheet.place.level;
  const on = level === 'county' || level === 'town';
  const t = sheet.place.token;
  const r = useData(on ? `owners|${t}|${limit}` : null, () => api.owners(t, limit));
  if (!on || r.loading || !r.data) return null;
  const d = r.data;
  const top = Math.max(1, ...(d.owners ?? []).map((o) => o.shareOfHomes ?? 0));
  return (
    <div className="mt-4 rounded-xl bg-stone-50 p-3.5 ring-1 ring-stone-200/70">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="flex items-center gap-2 text-small font-semibold text-slate-900">
          <Building2 className="h-4 w-4 text-violet-600" aria-hidden /> Largest institutional owners
        </h3>
        <span className="tnum text-caption text-slate-500">
          Countywide: {d.summary.groups.toLocaleString('en-US')} owners with {d.tiers[0]}+ homes · {d.summary.groups100} with {d.tiers[1]}+
        </span>
      </div>
      {d.owners && d.owners.length > 0 ? (
        <ol className="mt-2.5 space-y-2">
          {d.owners.map((o) => (
            <li key={o.rank} className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-x-2">
              <span className="tnum text-caption text-slate-400">{o.rank}</span>
              <div className="min-w-0">
                <p className="truncate text-small text-slate-800" title={`${o.name}${o.names > 1 ? ` and ${o.names - 1} more name${o.names > 2 ? 's' : ''}` : ''}`}>
                  {ownerName(o.name)}
                  {o.names > 1 && <span className="text-caption text-slate-400"> +{o.names - 1}</span>}
                </p>
                <div className="mt-1 h-1.5 rounded-full bg-stone-200/70">
                  <div className={cx('h-1.5 rounded-full', o.large ? 'bg-violet-600' : 'bg-violet-400')} style={{ width: `${Math.max(2, ((o.shareOfHomes ?? 0) / top) * 100)}%` }} />
                </div>
              </div>
              <span className="tnum text-right text-caption text-slate-600">
                <b className="font-semibold text-slate-900">{o.homes1to4.toLocaleString('en-US')}</b> homes
                {o.shareOfHomes != null && <span className="block text-slate-400">{o.shareOfHomes < 0.01 ? '<0.01' : o.shareOfHomes.toFixed(o.shareOfHomes < 1 ? 2 : 1)}% of all homes</span>}
              </span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="mt-2 text-caption text-slate-600">{d.notes[0]}</p>
      )}
      <p className="mt-3 text-caption text-slate-500">
        {d.sourceName}, roll of {months(d.vintage)}. {d.owners ? 'Companies only, as named on the public roll, with their name variants and companies sharing their mailing address taken together; people are never named.' : ''}
      </p>
    </div>
  );
}

/** Both, for the ownership section of a datasheet. */
export function OwnershipExtras({ sheet, values, limit }: { sheet: Datasheet; values: Benchmarked[]; limit?: number }) {
  return (
    <>
      <OwnershipGlance values={values} />
      <TopOwners sheet={sheet} limit={limit} />
    </>
  );
}
