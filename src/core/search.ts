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

/** Spelling variants that mean the same word in a place name: "Saint Louis" = "St. Louis", "Mount" = "Mt", "Fort" = "Ft". */
const WORD_FORMS: Record<string, string> = { saint: 'st', sainte: 'ste', mount: 'mt', fort: 'ft', port: 'pt', point: 'pt' };
/** Words that ask for a metro area: "Pittsburgh metro", "Denver MSA", "Atlanta metropolitan area". */
const METRO_WORDS = /\s+(metro(politan)?( statistical)?( area)?|msa)$/;
/** Words that only say what kind of place it is; "Mt. Lebanon" should match "Mount Lebanon Township" exactly. */
const KIND_WORDS = new Set(['city', 'town', 'township', 'borough', 'village', 'cdp', 'charter', 'municipality', 'plantation', 'county', 'parish']);
/** Names people type for a few big places. Each maps to the words the index uses. */
const NICKNAMES: Record<string, string> = {
  nyc: 'new york, ny',
  'new york city': 'new york, ny',
  philly: 'philadelphia, pa',
  sf: 'san francisco, ca',
  nola: 'new orleans, la',
  vegas: 'las vegas, nv',
  'the burgh': 'pittsburgh, pa',
  chi: 'chicago, il',
  atl: 'atlanta, ga',
};
/** Comparable form: lower case, no accents or punctuation, one spelling per word. */
const key = (s: string) =>
  norm(s)
    .split(' ')
    .map((w) => WORD_FORMS[w] ?? w)
    .join(' ');
/** The same without the trailing kind words ("township", "borough"…). */
const bare = (k: string) => {
  const w = k.split(' ');
  while (w.length > 1 && KIND_WORDS.has(w[w.length - 1])) w.pop();
  return w.join(' ');
};
/** Edit distance with an early stop: more than `max` edits returns max + 1. Swapped neighbours count as one edit. */
function within(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2: number[] = [];
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur.push(v);
      best = Math.min(best, v);
    }
    if (best > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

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
      if (STATE_WORDS.has(tail)) return { name: words.slice(0, -n).join(' '), state: STATE_WORDS.get(tail)! };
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
  // "Pittsburgh metro": search for Pittsburgh, metro areas first.
  const metro = METRO_WORDS.test(norm(q));
  const plain = metro ? norm(q).replace(METRO_WORDS, '') : q;
  const nick = NICKNAMES[norm(plain)];
  const asked = metro ? norm(plain) : nick ?? q;
  let hits = rank(idx.rows, splitState(asked), false);
  // A nickname names a city: put the city first.
  if (nick && !metro) hits = hits.map(([s, r]) => [s + (r[2] === 'town' ? 50 : 0), r] as [number, SearchRow]).sort((a, b) => b[0] - a[0]);
  if (metro) hits = hits.map(([s, r]) => [s + (r[2] === 'metro' ? 50 : 0), r] as [number, SearchRow]).sort((a, b) => b[0] - a[0]);
  // "Washington PA" with no match as a state pair: try the words as one name ("Lake Ozark MO" vs "Moab").
  if (!hits.length && splitState(asked).state) hits = rank(idx.rows, { name: norm(asked), state: null }, false);
  // Nothing at all: forgive a typo or two ("Pittsbrugh").
  if (!hits.length) hits = rank(idx.rows, splitState(asked), true);
  return hits.slice(0, limit).map(([, r]) => ({ token: r[0], name: r[1], level: r[2], ...(r[3] ? { qualifier: r[3] } : {}), population: r[4] }));
}

function rank(rows: SearchRow[], { name, state }: { name: string; state: string | null }, fuzzy: boolean): [number, SearchRow][] {
  if (!name && state) {
    const row = rows.find((r) => r[0] === state);
    return [[100, row ?? [state, stateName(state)!, 'state', '', null]]] as [number, SearchRow][];
  }
  const want = key(name);
  const wantBare = bare(want);
  const typos = wantBare.length >= 8 ? 2 : wantBare.length >= 4 ? 1 : 0;
  if (fuzzy && !typos) return [];
  const scored: [number, SearchRow][] = [];
  for (const r of rows) {
    const [token, n, level, qual] = r;
    // A metro's states end its name: "Philadelphia-Camden-Wilmington, PA-NJ-DE-MD".
    const metroIn = level === 'metro' && !!state && (n.split(',').pop() ?? '').trim().toLowerCase().split('-').includes(state);
    if (state && !(token === state || token.startsWith(`${state}/`) || norm(qual).includes(norm(stateName(state)!)) || metroIn)) continue;
    const nn = key(n);
    const nb = bare(nn);
    let s = 0;
    if (fuzzy) {
      // Compare with the start of the name, as long as what was typed.
      const d = within(wantBare, nb.slice(0, wantBare.length + 1), typos);
      const d2 = within(wantBare, nb, typos);
      const best = Math.min(d, d2);
      if (best <= typos) s = 30 - best * 8;
    } else if (nn === want) s = 100;
    else if (nb === wantBare) s = 97;
    else if (nn.startsWith(want)) s = 80;
    else if (nn.split(' ').some((w) => w.startsWith(want))) s = 60;
    else if (want.length >= 3 && nn.includes(want)) s = 40;
    if (!s) continue;
    if (level === 'state') s += 6;
    else if (level === 'metro') s += 2;
    else if (level === 'county') s += 3;
    else if (level === 'town') s += 4;
    scored.push([s + 1.5 * Math.log10(1 + (r[4] ?? 0)), r]);
  }
  scored.sort((a, b) => b[0] - a[0]);
  return scored;
}

/** The largest towns, nationally or in one state; or, with level 'metro', the largest metro areas. */
export async function topPlaces(data: Data, state?: string, limit = 25, level: 'town' | 'metro' = 'town'): Promise<SearchHit[]> {
  const idx = await data.search();
  if (!idx) return [];
  const st = state ? state.toLowerCase() : null;
  return idx.rows
    .filter((r) => (level === 'metro' ? r[2] === 'metro' : r[2] === 'town' && (!st || r[0].startsWith(`${st}/`))))
    .sort((a, b) => (b[4] ?? 0) - (a[4] ?? 0))
    .slice(0, Math.max(1, Math.min(100, limit)))
    .map((r) => ({ token: r[0], name: r[1], level: r[2], ...(r[3] ? { qualifier: r[3] } : {}), population: r[4] }));
}
