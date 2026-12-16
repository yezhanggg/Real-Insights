// Find a place by name: a city, a county, a ZIP or a state. Results link to the place's page.
// A combobox: type to search (the server forgives typos, short forms like "Mt." and a missing comma before the state),
// arrows and Enter to pick, Escape to close, "/" anywhere on the page to jump into the box. With the box empty, it
// offers the places you opened last (kept in this browser only).
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Building2, Clock, Flag, Globe2, Grid3x3, Hash, Landmark, Loader2, MapPin, Network, Search, X } from 'lucide-react';
import { api, isNoRelease } from '../../lib/api';
import { navigate, placeHref } from '../../lib/router';
import { LEVEL_LABEL } from '../../core/tokens';
import type { SearchHit } from '../../core/search';
import { cx } from '../../lib/format';

const LEVEL_ICON: Record<string, typeof MapPin> = { us: Globe2, region: Globe2, state: Flag, metro: Network, county: Landmark, town: Building2, zip: Hash, tract: Grid3x3 };
const RECENT_KEY = 'vr.recentPlaces';
const RECENT_MAX = 5;

function readRecent(): SearchHit[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(v) ? v.slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}
function remember(h: SearchHit) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([h, ...readRecent().filter((x) => x.token !== h.token)].slice(0, RECENT_MAX)));
  } catch {
    /* private mode: no history */
  }
}

/** "307,632" → "307K people"; small places keep their exact count. */
function people(n: number | null): string | null {
  if (n == null) return null;
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '')}M people`;
  if (n >= 1e4) return `${Math.round(n / 1e3)}K people`;
  return `${n.toLocaleString('en-US')} people`;
}

/** Bolds what was typed where it starts a word in the name ("burgh" in "Pittsburgh" stays plain: that match came from
 * typo forgiveness or the middle of a word, and bolding it would look like a mistake). */
function highlight(name: string, q: string): ReactNode {
  const typed = q.split(',')[0].trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!typed) return name;
  const m = new RegExp(`(^|[\\s(-])(${typed})`, 'i').exec(name);
  if (!m) return name;
  const at = m.index + m[1].length;
  return (
    <>
      {name.slice(0, at)}
      <mark className="bg-transparent font-semibold text-violet-700">{name.slice(at, at + m[2].length)}</mark>
      {name.slice(at + m[2].length)}
    </>
  );
}

export function PlaceSearch({ autoFocus, onPick, placeholder = 'Search a city, county, ZIP or state', className }: { autoFocus?: boolean; onPick?: (hit: SearchHit) => void; placeholder?: string; className?: string }) {
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [status, setStatus] = useState<'idle' | 'loading' | 'done' | 'error' | 'soon'>('idle');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [recent, setRecent] = useState<SearchHit[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const asked = useRef(0);
  const id = useId();
  const query = q.trim();

  useEffect(() => setRecent(readRecent()), []);

  useEffect(() => {
    clearTimeout(timer.current);
    if (query.length < 2) {
      setHits([]);
      setStatus('idle');
      setActive(0);
      return;
    }
    setStatus('loading');
    const n = ++asked.current;
    timer.current = setTimeout(() => {
      api
        .search(query)
        .then((r) => {
          if (n !== asked.current) return; // an older answer arriving late
          setHits(r);
          setActive(0);
          setStatus('done');
        })
        .catch((e) => {
          if (n !== asked.current) return;
          setHits([]);
          setStatus(isNoRelease(e) ? 'soon' : 'error');
        });
    }, 140);
  }, [query]);

  // "/" anywhere on the page jumps into the box, unless you are already typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const showingRecent = query.length < 2 && recent.length > 0;
  const options = showingRecent ? recent : hits;
  useEffect(() => {
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const pick = (h: SearchHit) => {
    remember(h);
    setRecent(readRecent());
    setOpen(false);
    setQ('');
    input.current?.blur();
    if (onPick) onPick(h);
    else navigate(placeHref(h.token));
  };

  const panel = open && (options.length > 0 || (query.length >= 2 && status !== 'loading'));
  return (
    <div className={cx('relative', className)}>
      <div
        className={cx(
          'flex items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-stone-200 transition focus-within:shadow-md focus-within:ring-2 focus-within:ring-violet-400',
          panel && 'rounded-b-none sm:rounded-2xl',
        )}
      >
        {status === 'loading' ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-violet-500" aria-hidden /> : <Search className="h-4 w-4 shrink-0 text-violet-500" aria-hidden />}
        <input
          ref={input}
          value={q}
          autoFocus={autoFocus}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(options.length - 1, a + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === 'Enter' && options[active]) {
              e.preventDefault();
              pick(options[active]);
            } else if (e.key === 'Escape') {
              if (open) setOpen(false);
              else setQ('');
            }
          }}
          placeholder={placeholder}
          className="w-full min-w-0 bg-transparent text-[16px] text-slate-900 placeholder:text-slate-400 sm:text-lead"
          // The whole box carries the focus ring (focus-within); the global :focus-visible outline would draw a second one.
          style={{ outline: 'none' }}
          aria-label="Search for a place"
          role="combobox"
          aria-autocomplete="list"
          aria-controls={`${id}-list`}
          aria-expanded={Boolean(panel)}
          aria-activedescendant={panel && options[active] ? `${id}-opt-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
        />
        {q ? (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setQ('');
              input.current?.focus();
            }}
            className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-stone-100 hover:text-slate-600"
            aria-label="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <kbd className="hidden shrink-0 rounded-md border border-stone-200 px-1.5 py-0.5 font-sans text-[11px] text-slate-400 sm:block" aria-hidden>
            /
          </kbd>
        )}
      </div>

      {panel && (
        <div className="absolute inset-x-0 top-full z-20 overflow-hidden rounded-b-2xl bg-white shadow-lg ring-1 ring-black/5 sm:mt-2 sm:rounded-2xl">
          {showingRecent && <p className="px-4 pb-1 pt-3 text-[11px] font-medium uppercase tracking-[0.18em] text-slate-400">Recent</p>}
          {options.length > 0 ? (
            <ul ref={list} id={`${id}-list`} role="listbox" aria-label={showingRecent ? 'Recent places' : 'Places'} className="max-h-[min(60vh,420px)] overflow-y-auto py-1">
              {options.map((h, i) => {
                const Icon = showingRecent ? Clock : (LEVEL_ICON[h.level] ?? MapPin);
                return (
                  <li key={h.token} id={`${id}-opt-${i}`} data-index={i} role="option" aria-selected={i === active}>
                    <button
                      type="button"
                      tabIndex={-1}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pick(h)}
                      onMouseMove={() => setActive(i)}
                      className={cx('flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors', i === active ? 'bg-violet-50' : 'hover:bg-stone-50')}
                    >
                      <span className={cx('grid h-8 w-8 shrink-0 place-items-center rounded-lg', i === active ? 'bg-white text-violet-600 ring-1 ring-violet-200' : 'bg-stone-100 text-slate-500')}>
                        <Icon className="h-4 w-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-slate-900">{showingRecent ? h.name : highlight(h.name, query)}</span>
                        {h.qualifier && <span className="block truncate text-caption text-slate-500">{h.qualifier}</span>}
                      </span>
                      <span className="hidden shrink-0 flex-col items-end sm:flex">
                        <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">{LEVEL_LABEL[h.level]}</span>
                        {people(h.population) && <span className="tnum mt-0.5 text-[11px] text-slate-400">{people(h.population)}</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : status === 'error' ? (
            <p className="px-4 py-4 text-small text-amber-800">Search isn’t answering right now. Try again in a moment.</p>
          ) : status === 'soon' ? (
            <p className="px-4 py-4 text-small text-slate-600">Place search opens as soon as the place data is live. It is on its way.</p>
          ) : (
            <div className="px-4 py-4 text-small text-slate-600">
              <p>
                No places match <span className="font-semibold text-slate-900">“{query}”</span>.
              </p>
              <p className="mt-1 text-slate-500">Try a city with its state (Pittsburgh, PA), a 5-digit ZIP code, or a county name.</p>
            </div>
          )}
          {!showingRecent && options.length > 0 && (
            <p className="hidden border-t border-stone-100 px-4 py-2 text-[11px] text-slate-400 sm:block">
              <kbd className="font-sans">↑</kbd> <kbd className="font-sans">↓</kbd> to move · <kbd className="font-sans">Enter</kbd> to open · <kbd className="font-sans">Esc</kbd> to close
            </p>
          )}
        </div>
      )}
    </div>
  );
}
