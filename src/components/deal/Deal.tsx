// /deal — Deal sketch: does a building pencil? New construction (rents → loan → gap) or an acquisition (rent roll →
// value at your cap rate → loan). Pick a place and its median rent comes in, sourced. Every input says whether it is
// yours, sourced or a starting value; every line shows its formula. Download the live Excel model, or open it in the
// spreadsheet editor (GridCraft) right here.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Plus, Table2, Trash2, X } from 'lucide-react';
import { api, ApiError, isNoRelease, useData } from '../../lib/api';
import { connectEditor, download, editorUrl, XLSX_TYPE } from '../../lib/craft';
import { DealError, sketch, STARTING, type DealInput, type DealInputs, type RentRow } from '../../core/deal';
import { dealXlsx } from '../../core/model';
import type { Datasheet } from '../../core/types';
import { site } from '../../lib/content';
import { cx } from '../../lib/format';
import { PlaceSearch } from '../place/PlaceSearch';
import SaveButton from '../account/SaveButton';
import { supabase } from '../../lib/auth';

type Key = 'units' | 'costPerUnit' | 'rent' | 'capRate' | 'vacancy' | 'otherIncomeMonthly' | 'expenseRatio' | 'rate' | 'amortYears' | 'dscr' | 'leverage';
const FIELDS: { key: Key; label: string; kind: 'int' | 'usd' | 'pct' | 'x'; modes: ('forward' | 'reverse')[] }[] = [
  { key: 'units', label: 'Homes', kind: 'int', modes: ['forward'] },
  { key: 'costPerUnit', label: 'All-in cost a home', kind: 'usd', modes: ['forward'] },
  { key: 'rent', label: 'Monthly rent a home', kind: 'usd', modes: ['forward'] },
  { key: 'capRate', label: 'Cap rate', kind: 'pct', modes: ['forward', 'reverse'] },
  { key: 'vacancy', label: 'Vacancy and credit loss', kind: 'pct', modes: ['forward', 'reverse'] },
  { key: 'otherIncomeMonthly', label: 'Other income a month', kind: 'usd', modes: ['forward', 'reverse'] },
  { key: 'expenseRatio', label: 'Operating cost, share of income', kind: 'pct', modes: ['forward', 'reverse'] },
  { key: 'rate', label: 'Interest rate', kind: 'pct', modes: ['forward', 'reverse'] },
  { key: 'amortYears', label: 'Amortization, years', kind: 'int', modes: ['forward', 'reverse'] },
  { key: 'dscr', label: 'Debt coverage required', kind: 'x', modes: ['forward', 'reverse'] },
  { key: 'leverage', label: 'Most the loan can be', kind: 'pct', modes: ['forward', 'reverse'] },
];
const ORIGIN_STYLE = { yours: 'bg-violet-50 text-violet-800 ring-violet-200', sourced: 'bg-emerald-50 text-emerald-800 ring-emerald-200', starting: 'bg-amber-50 text-amber-800 ring-amber-200' };
const ORIGIN_TEXT = { yours: 'yours', sourced: 'sourced', starting: 'starting value' };
const toShown = (k: Key, v: number) => (FIELDS.find((f) => f.key === k)!.kind === 'pct' ? +(v * 100).toFixed(3) : v);
const fromShown = (k: Key, s: string) => {
  const n = Number(s.replace(/[$,%\s×]/g, ''));
  return FIELDS.find((f) => f.key === k)!.kind === 'pct' ? n / 100 : n;
};

export default function Deal() {
  const [mode, setMode] = useState<'forward' | 'reverse'>('forward');
  const [place, setPlace] = useState<Datasheet | null>(null);
  const [placeErr, setPlaceErr] = useState<ApiError | null>(null);
  const status = useData('status', api.status);
  const soon = !!status.data && !status.data.release;
  const [vals, setVals] = useState<Partial<Record<Key, DealInput>>>({ units: { value: 24, origin: 'yours' } });
  const [text, setText] = useState<Partial<Record<Key, string>>>({});
  const [roll, setRoll] = useState<RentRow[]>([
    { type: '1 bedroom', units: 10, rent: 1200 },
    { type: '2 bedroom', units: 6, rent: 1550 },
  ]);
  const [editor, setEditor] = useState(false);
  useEffect(() => {
    document.title = `Deal sketch · ${site.title}`;
    const q = new URLSearchParams(location.search);
    const t = q.get('place');
    const file = q.get('file');
    if (file)
      // A saved sketch (from /me): restore its inputs, then its place.
      supabase()
        .then((sb) => sb.from('files').select('doc').eq('id', file).single())
        .then(({ data }) => {
          const d = data?.doc as { mode?: 'forward' | 'reverse'; vals?: Partial<Record<Key, DealInput>>; roll?: RentRow[]; place?: string } | undefined;
          if (!d) return;
          if (d.mode) setMode(d.mode);
          if (d.vals) setVals(d.vals);
          if (d.roll) setRoll(d.roll);
          if (d.place) api.place(d.place).then((p) => setPlace(p)).catch(() => {});
        })
        .catch(() => {});
    else if (t) api.place(t).then(takePlace, (e) => setPlaceErr(e instanceof ApiError ? e : null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function takePlace(d: Datasheet) {
    setPlace(d);
    setPlaceErr(null);
    const rent = d.sections.flatMap((s) => s.values).find((v) => v.field === 'median_gross_rent');
    if (rent?.value != null)
      setVals((v) => ({ ...v, rent: { value: rent.value!, origin: 'sourced', source: `${rent.sourceName}, ${rent.vintage}: median rent in ${d.place.name}` } }));
    setText((t) => ({ ...t, rent: undefined }));
  }
  const permitCost = place?.sections.flatMap((s) => s.values).find((v) => v.field === 'permits_value_per_unit_10yr');

  const inputs: DealInputs = useMemo(() => {
    const out: DealInputs = { mode, place: place?.place.token, title: place ? `${mode === 'forward' ? 'New homes' : 'Acquisition'} in ${place.place.name}` : undefined };
    for (const f of FIELDS) if (f.modes.includes(mode) && vals[f.key]) (out as unknown as Record<string, DealInput>)[f.key] = vals[f.key]!;
    if (mode === 'reverse') out.rentRoll = roll;
    return out;
  }, [mode, vals, roll, place]);
  const result = useMemo(() => {
    try {
      return { ok: sketch(inputs) } as const;
    } catch (e) {
      return { err: e instanceof DealError ? e.message : String(e) } as const;
    }
  }, [inputs]);
  const xlsx = () => (result.ok ? dealXlsx(result.ok) : null);
  const fileName = `${(result.ok?.title ?? 'deal-sketch').replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.xlsx`;

  const input = 'w-full rounded-lg bg-white px-2.5 py-2 text-body tnum ring-1 ring-stone-200 focus:outline-none focus:ring-violet-300';
  return (
    <div className="min-h-full bg-[radial-gradient(ellipse_at_6%_0%,#fffdfb_0%,#fcfbff_40%,#f6f2ff_100%)]">
      <main className="mx-auto max-w-5xl px-6 pb-20 pt-[calc(var(--header-h)+2rem)]">
        <p className="text-xs font-medium uppercase tracking-[0.36em] text-violet-500">Deal sketch</p>
        <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-slate-950">Does it pencil?</h1>
        <p className="mt-3 max-w-2xl text-slate-600">A first pass, not an underwriting. Inputs are labeled yours, sourced, or a starting value to replace.</p>
        <div className="mt-6 inline-flex rounded-xl bg-white p-1 ring-1 ring-stone-200">
          {(
            [
              ['forward', 'New construction'],
              ['reverse', 'Acquisition'],
            ] as const
          ).map(([m, l]) => (
            <button key={m} type="button" onClick={() => setMode(m)} className={cx('rounded-lg px-4 py-2 text-small font-semibold', mode === m ? 'bg-violet-600 text-white' : 'text-slate-700 hover:bg-stone-50')}>
              {l}
            </button>
          ))}
        </div>
        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <section className="space-y-4">
            <div className="rounded-2xl bg-white p-4 ring-1 ring-stone-200">
              <p className="text-small font-semibold text-slate-900">Place {place && <span className="font-normal text-slate-500">· {place.place.name}, {place.place.qualifier}</span>}</p>
              <PlaceSearch className="mt-2" placeholder="Pick a city, ZIP or tract for its rents…" onPick={(h) => api.place(h.token).then(takePlace, (e) => setPlaceErr(e instanceof ApiError ? e : null))} />
              {(soon || isNoRelease(placeErr)) && <p className="mt-2 rounded-lg bg-violet-50/70 px-2.5 py-2 text-caption text-violet-950 ring-1 ring-violet-100">Local rents load here once the place data is live; it is on its way. Type your own rent below for now: the sketch works the same.</p>}
              {placeErr && !isNoRelease(placeErr) && <p className="mt-2 text-caption text-slate-500">That place’s rents didn’t load. Pick it again, or type your own rent below.</p>}
              {permitCost?.value != null && mode === 'forward' && (
                <p className="mt-2 text-caption text-slate-500">
                  Declared construction value on permits here: <b>{permitCost.display}</b> a home ({permitCost.sourceName}, {permitCost.vintage}). A floor, not an all-in cost.
                </p>
              )}
            </div>
            <div className="rounded-2xl bg-white p-4 ring-1 ring-stone-200">
              {FIELDS.filter((f) => f.modes.includes(mode)).map((f) => {
                const cur = vals[f.key] ?? (f.key in STARTING ? { value: STARTING[f.key], origin: 'starting' as const } : null);
                return (
                  <label key={f.key} className="grid grid-cols-[1fr_120px] items-center gap-3 py-1.5">
                    <span className="text-small text-slate-700">
                      {f.label}
                      {cur && <span className={cx('ml-2 inline-block whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11px] leading-none ring-1', ORIGIN_STYLE[cur.origin])}>{ORIGIN_TEXT[cur.origin]}</span>}
                      {cur?.source && <span className="block text-[11px] text-slate-500">{cur.source}</span>}
                    </span>
                    <input
                      className={input}
                      inputMode="decimal"
                      value={text[f.key] ?? (cur ? String(toShown(f.key, cur.value)) : '')}
                      placeholder={f.key === 'capRate' ? (mode === 'reverse' ? 'needed, e.g. 6.5' : 'optional') : f.kind === 'pct' ? '%' : ''}
                      onChange={(e) => {
                        const s = e.target.value;
                        setText((t) => ({ ...t, [f.key]: s }));
                        const n = fromShown(f.key, s);
                        setVals((v) => {
                          const next = { ...v };
                          if (s.trim() === '' || !Number.isFinite(n)) delete next[f.key];
                          else next[f.key] = { value: n, origin: 'yours' };
                          return next;
                        });
                      }}
                    />
                  </label>
                );
              })}
              <p className="mt-2 text-caption text-slate-500">Shares and rates in percent (6.5 = 6.5%).</p>
            </div>
            {mode === 'reverse' && (
              <div className="rounded-2xl bg-white p-4 ring-1 ring-stone-200">
                <p className="text-small font-semibold text-slate-900">Rent roll</p>
                {roll.map((r, i) => (
                  <div key={i} className="mt-2 grid grid-cols-[1fr_70px_100px_32px] gap-2">
                    <input className={input} value={r.type} onChange={(e) => setRoll(roll.map((x, j) => (j === i ? { ...x, type: e.target.value } : x)))} aria-label="Type" />
                    <input className={input} value={r.units} inputMode="numeric" onChange={(e) => setRoll(roll.map((x, j) => (j === i ? { ...x, units: Number(e.target.value) || 0 } : x)))} aria-label="Homes" />
                    <input className={input} value={r.rent} inputMode="decimal" onChange={(e) => setRoll(roll.map((x, j) => (j === i ? { ...x, rent: Number(e.target.value.replace(/[$,]/g, '')) || 0 } : x)))} aria-label="Monthly rent" />
                    <button type="button" onClick={() => setRoll(roll.filter((_, j) => j !== i))} className="grid place-items-center rounded-lg text-slate-400 hover:text-rose-600" aria-label="Remove row">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
                <button type="button" onClick={() => setRoll([...roll, { type: 'Unit type', units: 1, rent: 1000 }])} className="mt-2 inline-flex items-center gap-1 text-small font-semibold text-violet-700">
                  <Plus className="h-4 w-4" /> Add a row
                </button>
              </div>
            )}
          </section>
          <section>
            {'err' in result ? (
              <p className="rounded-2xl bg-amber-50 p-4 text-small text-amber-900 ring-1 ring-amber-200">{result.err}</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {result.ok.headline.map((l) => (
                    <div key={l.key} className="rounded-2xl bg-white p-4 ring-1 ring-stone-200">
                      <p className="text-caption text-slate-500">{l.label}</p>
                      <p className={cx('mt-1 whitespace-nowrap font-display font-bold tnum', l.display.length > 10 ? 'text-xl' : 'text-2xl', l.value < 0 ? 'text-rose-700' : 'text-slate-950')}>{l.display}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" onClick={() => xlsx() && download(fileName, xlsx()!, XLSX_TYPE)} className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 font-semibold text-white hover:bg-violet-700">
                    <Download className="h-4 w-4" /> Excel model
                  </button>
                  <button type="button" onClick={() => setEditor(true)} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 font-semibold text-slate-800 ring-1 ring-stone-200 hover:ring-violet-200">
                    <Table2 className="h-4 w-4 text-violet-600" /> Open in the spreadsheet editor
                  </button>
                  <SaveButton kind="sketch" title={result.ok.title ?? 'Deal sketch'} place={place?.place.token} doc={() => ({ href: '/deal', mode, vals, roll: mode === 'reverse' ? roll : undefined, place: place?.place.token })} />
                </div>
                <table className="mt-4 w-full rounded-2xl bg-white text-left ring-1 ring-stone-200">
                  <tbody className="divide-y divide-stone-100">
                    {result.ok.lines.map((l) => (
                      <tr key={l.key} className="align-top">
                        <td className="px-4 py-2.5">
                          <div className={cx('text-small', ['noi', 'loan'].includes(l.key) ? 'font-semibold text-slate-900' : 'text-slate-700')}>{l.label}</div>
                          <div className="text-caption text-slate-500">{l.formula}</div>
                        </td>
                        <td className={cx('px-4 py-2.5 text-right tnum font-semibold', l.value < 0 ? 'text-rose-700' : 'text-slate-900')}>{l.display}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-3 space-y-1 text-caption text-slate-500">
                  {result.ok.notes.map((n) => (
                    <p key={n}>{n}</p>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>
      </main>
      {editor && result.ok && <Editor name={fileName} bytes={xlsx()!} onClose={() => setEditor(false)} />}
    </div>
  );
}

/** GridCraft in a frame, opened on the model; Save in the editor downloads the edited workbook. */
function Editor({ name, bytes, onClose }: { name: string; bytes: Uint8Array; onClose: () => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!frame.current) return;
    return connectEditor(frame.current, 'gridcraft', { name, bytes }, {
      ready: () => setState('ready'),
      failed: (e) => (setState('failed'), setMsg(e)),
      save: (n, b) => {
        download(n.endsWith('.xlsx') ? n : name, b, XLSX_TYPE);
        setMsg('Saved: the edited workbook was downloaded.');
      },
    });
  }, [name, bytes]);
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white">
      <div className="flex items-center justify-between border-b border-stone-200 px-4 py-2">
        <span className="text-small font-semibold text-slate-800">
          {name} <span className="font-normal text-slate-500">· spreadsheet editor (GridCraft){state === 'loading' && ' · loading…'}</span>
        </span>
        <span className="flex items-center gap-3">
          {msg && <span className="text-caption text-slate-600">{msg}</span>}
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-stone-100" aria-label="Close the editor">
            <X className="h-5 w-5" />
          </button>
        </span>
      </div>
      <iframe ref={frame} src={editorUrl('gridcraft')} title="Spreadsheet editor" className="w-full flex-1 border-0" />
    </div>
  );
}
