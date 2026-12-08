// Find a place by name: a city, a county, a ZIP or a state. Results link to the place's page.
import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../../lib/api';
import { navigate, placeHref } from '../../lib/router';
import { LEVEL_LABEL } from '../../core/tokens';
import type { SearchHit } from '../../core/search';
import { cx } from '../../lib/format';

export function PlaceSearch({ autoFocus, onPick, placeholder = 'A city, county, ZIP or state…', className }: { autoFocus?: boolean; onPick?: (hit: SearchHit) => void; placeholder?: string; className?: string }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    clearTimeout(timer.current);
    if (q.trim().length < 2) return setHits([]);
    timer.current = setTimeout(() => {
      api
        .search(q.trim())
        .then((r) => {
          setHits(r);
          setActive(0);
        })
        .catch(() => setHits([]));
    }, 160);
  }, [q]);
  const pick = (h: SearchHit) => {
    setOpen(false);
    setQ('');
    if (onPick) onPick(h);
    else navigate(placeHref(h.token));
  };
  return (
    <div className={cx('relative', className)}>
      <label className="flex items-center gap-2 rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-stone-200 focus-within:ring-violet-300">
        <Search className="h-4 w-4 shrink-0 text-violet-500" aria-hidden />
        <input
          value={q}
          autoFocus={autoFocus}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setActive((a) => Math.min(hits.length - 1, a + 1));
            else if (e.key === 'ArrowUp') setActive((a) => Math.max(0, a - 1));
            else if (e.key === 'Enter' && hits[active]) pick(hits[active]);
            else if (e.key === 'Escape') setOpen(false);
          }}
          placeholder={placeholder}
          className="w-full bg-transparent text-[16px] text-slate-900 outline-none placeholder:text-slate-400 sm:text-lead"
          aria-label="Search for a place"
          role="combobox"
          aria-expanded={open && hits.length > 0}
        />
      </label>
      {open && hits.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-2xl bg-white py-1 shadow-lg ring-1 ring-black/5" role="listbox">
          {hits.map((h, i) => (
            <li key={h.token} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(h)}
                onMouseEnter={() => setActive(i)}
                className={cx('flex w-full items-baseline justify-between gap-3 px-4 py-2.5 text-left', i === active && 'bg-violet-50')}
              >
                <span className="min-w-0">
                  <span className="font-semibold text-slate-900">{h.name}</span>
                  {h.qualifier && <span className="text-slate-500">, {h.qualifier}</span>}
                </span>
                <span className="shrink-0 text-caption text-slate-500">
                  {LEVEL_LABEL[h.level]}
                  {h.population != null && ` · ${h.population.toLocaleString('en-US')} people`}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
