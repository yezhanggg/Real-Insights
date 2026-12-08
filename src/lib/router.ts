// A small router: the History API and one hook. Paths: /  /updates  /map  /map/:layer  /subscribe (opens the pop-up)
import { useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
window.addEventListener('popstate', notify);

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  if (to === location.pathname + location.search) return;
  if (opts.replace) history.replaceState(null, '', to);
  else history.pushState(null, '', to);
  notify();
}

const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));
export const usePath = () => useSyncExternalStore(subscribe, () => location.pathname + location.search);

export type PlaceView = 'sheet' | 'story' | 'print';
export type Route =
  | { name: 'landing' }
  | { name: 'updates' }
  | { name: 'map'; layer?: string }
  | { name: 'subscribe'; next: string | null }
  | { name: 'places' }
  | { name: 'place'; token: string; view: PlaceView; kind?: string }
  | { name: 'screen' }
  | { name: 'compare'; places: string[]; base: string | null }
  | { name: 'deal' }
  | { name: 'parcel'; address: string }
  | { name: 'me' }
  | { name: 'consent' }
  | { name: 'missing' };

/** The page of a place: /p/pa/philadelphia, /p/zip/19104/story, /p/tract/42101000500/print */
export const placeHref = (token: string, view: PlaceView = 'sheet', kind?: string) =>
  `/p/${token}${view === 'sheet' ? '' : `/${view}`}${kind && kind !== 'full' ? `?kind=${kind}` : ''}`;

export function parse(path: string): Route {
  const p = path.split('?')[0].replace(/\/+$/, '') || '/';
  if (p === '/') return { name: 'landing' };
  if (p === '/updates') return { name: 'updates' };
  if (p === '/subscribe') {
    const next = new URLSearchParams(location.search).get('next');
    // Only paths on this site, never another address.
    return { name: 'subscribe', next: next && /^\/[a-z0-9/-]*$/.test(next) ? next : null };
  }
  if (p === '/p' || p === '/places') return { name: 'places' };
  const pm = p.match(/^\/p\/([a-z0-9/-]+?)(?:\/(story|print))?$/);
  if (pm) return { name: 'place', token: pm[1], view: (pm[2] as PlaceView) ?? 'sheet', kind: new URLSearchParams(location.search).get('kind') ?? undefined };
  if (p === '/screen' || p === '/find') return { name: 'screen' };
  if (p === '/compare') {
    const q = new URLSearchParams(location.search);
    return { name: 'compare', places: (q.get('p') ?? '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 6), base: q.get('base') };
  }
  if (p === '/deal') return { name: 'deal' };
  if (p === '/address') return { name: 'parcel', address: new URLSearchParams(location.search).get('a') ?? '' };
  if (p === '/me') return { name: 'me' };
  if (p === '/oauth/consent') return { name: 'consent' };
  // /atlas was the map's old address.
  const m = p.match(/^\/(?:map|atlas)(?:\/([a-z0-9-]+))?$/);
  if (m) return { name: 'map', layer: m[1] };
  return { name: 'missing' };
}

/** onClick for <a href>: plain left-clicks route in-app; modified clicks open a tab as usual. */
export function linkClick(e: React.MouseEvent<HTMLAnchorElement>) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const href = e.currentTarget.getAttribute('href');
  if (!href || !href.startsWith('/')) return;
  e.preventDefault();
  navigate(href);
  window.scrollTo({ top: 0 });
}

