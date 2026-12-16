// Place tokens: the one address every tool uses.
//   us · region/northeast · pa · metro/pittsburgh · county/42101 · pa/philadelphia (a town) · zip/19104 · tract/42101000500
import type { Level } from './types.js';

/** [abbreviation, FIPS, name, region] */
const STATES: [string, string, string, string | null][] = [
  ['al', '01', 'Alabama', 'south'], ['ak', '02', 'Alaska', 'west'], ['az', '04', 'Arizona', 'west'], ['ar', '05', 'Arkansas', 'south'],
  ['ca', '06', 'California', 'west'], ['co', '08', 'Colorado', 'west'], ['ct', '09', 'Connecticut', 'northeast'], ['de', '10', 'Delaware', 'south'],
  ['dc', '11', 'District of Columbia', 'south'], ['fl', '12', 'Florida', 'south'], ['ga', '13', 'Georgia', 'south'], ['hi', '15', 'Hawaii', 'west'],
  ['id', '16', 'Idaho', 'west'], ['il', '17', 'Illinois', 'midwest'], ['in', '18', 'Indiana', 'midwest'], ['ia', '19', 'Iowa', 'midwest'],
  ['ks', '20', 'Kansas', 'midwest'], ['ky', '21', 'Kentucky', 'south'], ['la', '22', 'Louisiana', 'south'], ['me', '23', 'Maine', 'northeast'],
  ['md', '24', 'Maryland', 'south'], ['ma', '25', 'Massachusetts', 'northeast'], ['mi', '26', 'Michigan', 'midwest'], ['mn', '27', 'Minnesota', 'midwest'],
  ['ms', '28', 'Mississippi', 'south'], ['mo', '29', 'Missouri', 'midwest'], ['mt', '30', 'Montana', 'west'], ['ne', '31', 'Nebraska', 'midwest'],
  ['nv', '32', 'Nevada', 'west'], ['nh', '33', 'New Hampshire', 'northeast'], ['nj', '34', 'New Jersey', 'northeast'], ['nm', '35', 'New Mexico', 'west'],
  ['ny', '36', 'New York', 'northeast'], ['nc', '37', 'North Carolina', 'south'], ['nd', '38', 'North Dakota', 'midwest'], ['oh', '39', 'Ohio', 'midwest'],
  ['ok', '40', 'Oklahoma', 'south'], ['or', '41', 'Oregon', 'west'], ['pa', '42', 'Pennsylvania', 'northeast'], ['ri', '44', 'Rhode Island', 'northeast'],
  ['sc', '45', 'South Carolina', 'south'], ['sd', '46', 'South Dakota', 'midwest'], ['tn', '47', 'Tennessee', 'south'], ['tx', '48', 'Texas', 'south'],
  ['ut', '49', 'Utah', 'west'], ['vt', '50', 'Vermont', 'northeast'], ['va', '51', 'Virginia', 'south'], ['wa', '53', 'Washington', 'west'],
  ['wv', '54', 'West Virginia', 'south'], ['wi', '55', 'Wisconsin', 'midwest'], ['wy', '56', 'Wyoming', 'west'], ['pr', '72', 'Puerto Rico', null],
];
export const REGIONS: Record<string, string> = { northeast: 'Northeast', midwest: 'Midwest', south: 'South', west: 'West' };

const byAbbr = new Map(STATES.map((s) => [s[0], s]));
const byFips = new Map(STATES.map((s) => [s[1], s]));
export const stateAbbrs = STATES.map((s) => s[0]);
export const stateName = (abbr: string) => byAbbr.get(abbr.toLowerCase())?.[2];
export const stateFips = (abbr: string) => byAbbr.get(abbr.toLowerCase())?.[1];
export const stateFromFips = (fips: string) => byFips.get(fips)?.[0];
export const regionOf = (abbr: string) => byAbbr.get(abbr.toLowerCase())?.[3] ?? null;

export interface Parsed {
  token: string;
  level: Level;
  /** State abbreviation when the place is inside one state. */
  state?: string;
  /** The release file that holds this place's row. */
  shard: string;
  /** County GEOID, for tracts and counties. */
  county?: string;
}

/** Reads a token (forgiving about case and slashes); null when it isn't one. */
export function parse(raw: string): Parsed | null {
  const t = String(raw ?? '').trim().toLowerCase().replace(/^\/+|\/+$/g, '');
  if (t === 'us' || t === 'usa' || t === 'united-states') return { token: 'us', level: 'us', shard: 'table/us' };
  let m = t.match(/^region\/(northeast|midwest|south|west)$/);
  if (m) return { token: t, level: 'region', shard: 'table/us' };
  if (/^[a-z]{2}$/.test(t) && byAbbr.has(t)) return { token: t, level: 'state', state: t, shard: 'table/state' };
  // A metro area (OMB July 2023): the slug of its CBSA title; it may cross state lines, so it has no state.
  if (/^metro\/[a-z0-9][a-z0-9-]*$/.test(t)) return { token: t, level: 'metro', shard: 'table/metro' };
  m = t.match(/^county\/(\d{5})$/);
  if (m) {
    const st = stateFromFips(m[1].slice(0, 2));
    return st ? { token: t, level: 'county', state: st, county: m[1], shard: `table/county/${m[1].slice(0, 2)}` } : null;
  }
  m = t.match(/^zip\/(\d{5})$/);
  if (m) return { token: t, level: 'zip', shard: `table/zip/${m[1].slice(0, 3)}` };
  m = t.match(/^tract\/(\d{11})$/);
  if (m) {
    const st = stateFromFips(m[1].slice(0, 2));
    return st ? { token: t, level: 'tract', state: st, county: m[1].slice(0, 5), shard: `table/tract/${m[1].slice(0, 5)}` } : null;
  }
  m = t.match(/^([a-z]{2})\/([a-z0-9][a-z0-9-]*)$/);
  if (m && byAbbr.has(m[1])) return { token: t, level: 'town', state: m[1], shard: `table/town/${stateFips(m[1])}` };
  return null;
}

/** "pa/philadelphia" from "Philadelphia city" (the pipeline applies the same rule, plus suffixes on collisions). */
export function slug(name: string): string {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['’.]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export const LEVEL_LABEL: Record<Level, string> = {
  us: 'Nation',
  region: 'Region',
  state: 'State',
  metro: 'Metro area',
  county: 'County',
  town: 'City or town',
  zip: 'ZIP code',
  tract: 'Census tract',
};

/** Where a tract's or a county's figures are benchmarked: the nearest county, the state, the nation. */
export function benchmarkTokens(level: Level, parents: string[]): string[] {
  if (level === 'us') return [];
  const county = parents.find((p) => p.startsWith('county/'));
  const state = parents.find((p) => /^[a-z]{2}$/.test(p) && p !== 'us');
  const out: string[] = [];
  if ((level === 'tract' || level === 'town' || level === 'zip') && county) out.push(county);
  if (level !== 'state' && level !== 'region' && state) out.push(state);
  out.push('us');
  return out;
}
