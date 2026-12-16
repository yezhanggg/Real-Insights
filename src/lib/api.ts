// The one way the website reads place data: /api/data (api/data.ts), which calls src/core/ on the server.
import { useCallback, useEffect, useState } from 'react';
import type { CompareResult, Datasheet, EdgesResult, ScreenCriteria, ScreenResult, SeriesResult } from '../core/types';
import type { StoryKind, StorySpec } from '../core/story';
import type { SearchHit } from '../core/search';
import type { ParcelResult } from '../core/parcel';
import type { WithinResult } from '../core/within';
import type { TopOwnersResult } from '../core/owners';

export class ApiError extends Error {
  constructor(public code: string, message: string, public hint?: string, public status = 0) {
    super(message);
  }
}

const cache = new Map<string, Promise<unknown>>();

export function getData<T>(name: string, params: Record<string, string | number | undefined> = {}): Promise<T> {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v));
  const url = `/api/data/${name}${q.size ? `?${q}` : ''}`;
  let p = cache.get(url) as Promise<T> | undefined;
  if (!p) {
    p = fetch(url).then(
      async (r) => {
        const body = await r.json().catch(() => ({ ok: false, code: 'bad_reply', message: 'The data service didn’t answer. Try again in a moment.' }));
        if (!body.ok) throw new ApiError(body.code ?? 'error', body.message ?? 'Something went wrong.', body.hint, r.status);
        return body as T;
      },
      () => {
        throw new ApiError('offline', 'The data service didn’t answer. Check the connection and try again.');
      },
    );
    p.catch(() => cache.delete(url));
    cache.set(url, p);
  }
  return p;
}

/** The place data isn't published yet (api/data.ts answers 503 "no_release"). Pages show "on its way", not an error. */
export const isNoRelease = (e: unknown) => e instanceof ApiError && (e.code === 'no_release' || (e.code === 'no_data' && /no data release/i.test(e.message)));

export interface DataStatus {
  release: { id: string; built: string | null } | null;
  tiles: boolean;
}

export const api = {
  status: () => getData<DataStatus>('status'),
  place: (t: string) => getData<Datasheet>('place', { t }),
  story: (t: string, kind: StoryKind = 'full') => getData<StorySpec>('story', { t, kind }),
  series: (t: string, field: string) => getData<SeriesResult>('series', { t, field }),
  edges: (t: string, lens?: string) => getData<EdgesResult>('edges', { t, lens }),
  search: (q: string, limit = 8) => getData<{ results: SearchHit[] }>('search', { q, limit }).then((r) => r.results),
  top: (state?: string, limit = 12, level?: 'town' | 'metro') => getData<{ results: SearchHit[] }>('top', { state, limit, level }).then((r) => r.results),
  compare: (p: string[], base?: string | null, fields?: string[]) => getData<CompareResult>('compare', { p: p.join(','), base: base ?? undefined, fields: fields?.join(',') }),
  screen: (c: ScreenCriteria) => getData<ScreenResult>('screen', { c: JSON.stringify(c) }),
  parcel: (address: string) => getData<ParcelResult>('parcel', { address }),
  within: (t: string, level?: string, field?: string, order?: 'asc' | 'desc') => getData<WithinResult>('within', { t, level, field, order }),
  owners: (t: string, limit = 10) => getData<TopOwnersResult>('owners', { t, limit }),
};

export interface Loaded<T> {
  data: T | null;
  error: ApiError | null;
  loading: boolean;
  /** Load again (after an error; failed reads are not cached). */
  retry: () => void;
}
/** Loads once per key; a new key starts over. */
export function useData<T>(key: string | null, load: () => Promise<T>): Loaded<T> {
  const [state, setState] = useState<Omit<Loaded<T>, 'retry'>>({ data: null, error: null, loading: !!key });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!key) return setState({ data: null, error: null, loading: false });
    let live = true;
    setState((s) => ({ data: s.data, error: null, loading: true }));
    load()
      .then((data) => live && setState({ data, error: null, loading: false }))
      .catch((e) => live && setState({ data: null, error: e instanceof ApiError ? e : new ApiError('error', 'Something went wrong reading the data.'), loading: false }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { ...state, retry };
}
