// Finding places by name: "Philadelphia, PA", "19104", "Montgomery County", a tract GEOID.
import { parse, stateAbbrs, stateName } from './tokens.js';
import type { PlaceRef, SearchRow } from './types.js';
import { Data } from './values.js';

const norm = (s: string) =>
  s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const STATE_WORDS = new Map<string, string>([
  ...stateAbbrs.map((a) => [a, a] as [string, string]),
  ...stateAbbrs.map((a) => [norm(stateName(a)!), a] as [string, string]),
]);

export interface SearchHit extends PlaceRef {
  population: number | null;
}

/** Splits "Fort Dodge, Iowa" into a name and a state; plain "Iowa" is a state. */
function splitState(q: string): { name: string; state: string | null } {
  const parts = q.split(',').map((p) => norm(p));
  if (parts.length > 1 && STATE_WORDS.has(parts[parts.length - 1])) return { name: parts.slice(0, -1).join(' '), state: STATE_WORDS.get(parts[parts.length - 1])! };
  const words = norm(q).split(' ');
  for (const n of [2, 1]) {
    if (words.length > n) {
      const tail = words.slice(-n).join(' ');
      if (STATE_WORDS.has(tail) && tail.length > 2) return { name: words.slice(0, -n).join(' '), state: STATE_WORDS.get(tail)! };
    }
  }
  return { name: norm(q), state: null };
}

export async function searchPlaces(data: Data, query: string, limit = 10): Promise<SearchHit[]> {
  const q = String(query ?? '').trim();
  if (!q) return [];
  limit = Math.max(1, Math.min(25, Math.round(limit) || 10));
  // A token or a code is answered directly.
  const direct = parse(q) ?? (/^\d{5}$/.test(q) ? parse(`zip/${q}`) : /^\d{11}$/.test(q) ? parse(`tract/${q}`) : null);
  const idx = await data.search();
  if (direct && direct.level !== 'town') {
    const ref = await data.ref(direct.token);
    if (ref) return [{ ...ref, population: idx?.rows.find((r) => r[0] === ref.token)?.[4] ?? null }];
  }
  if (direct && direct.level === 'town') {
    const ref = await data.ref(direct.token);
    if (ref) {
      const pop = idx?.rows.find((r) => r[0] === ref.token)?.[4] ?? null;
      return [{ ...ref, population: pop }];
    }
  }
  if (!idx) return [];
  const { name, state } = splitState(q);
  if (!name && state) return [{ token: state, name: stateName(state)!, level: 'state', population: idx.rows.find((r) => r[0] === state)?.[4] ?? null }];
  const scored: [number, SearchRow][] = [];
  for (const r of idx.rows) {
    const [token, n, level, qual] = r;
    if (state && !(token === state || token.startsWith(`${state}/`) || norm(qual).includes(norm(stateName(state)!)))) continue;
    const nn = norm(n);
    let s = 0;
    if (nn === name) s = 100;
    else if (nn.startsWith(name)) s = 80;
    else if (nn.split(' ').some((w) => w.startsWith(name))) s = 60;
    else if (name.length >= 3 && nn.includes(name)) s = 40;
    if (!s) continue;
    if (level === 'state') s += 6;
    else if (level === 'county') s += 3;
    else if (level === 'town') s += 4;
    scored.push([s + Math.log10(1 + (r[4] ?? 0)), r]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  return scored.slice(0, limit).map(([, r]) => ({ token: r[0], name: r[1], level: r[2], ...(r[3] ? { qualifier: r[3] } : {}), population: r[4] }));
}

/** The largest towns, nationally or in one state. */
export async function topPlaces(data: Data, state?: string, limit = 25): Promise<SearchHit[]> {
  const idx = await data.search();
  if (!idx) return [];
  const st = state ? state.toLowerCase() : null;
  return idx.rows
    .filter((r) => r[2] === 'town' && (!st || r[0].startsWith(`${st}/`)))
    .sort((a, b) => (b[4] ?? 0) - (a[4] ?? 0))
    .slice(0, Math.max(1, Math.min(100, limit)))
    .map((r) => ({ token: r[0], name: r[1], level: r[2], ...(r[3] ? { qualifier: r[3] } : {}), population: r[4] }));
}
