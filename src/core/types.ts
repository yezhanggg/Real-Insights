// The shapes every part of Vision REAL agrees on: the website, "Ask the map" (api/agent.ts) and the MCP server
// (api/mcp.ts) all call the functions in src/core/ and get these back. Nothing here imports node or the browser.

export type Level = 'us' | 'region' | 'state' | 'metro' | 'county' | 'town' | 'zip' | 'tract';
export type Unit = 'count' | 'usd' | 'usd_big' | 'usd_month' | 'pct' | 'years' | 'year' | 'per_sqmi' | 'ratio';
export type MissingReason = 'not_published_at_level' | 'no_figure' | 'suppressed' | 'not_loaded' | 'small_base';
export type Reliability = 'ok' | 'caution' | 'low';

// ------------------------------------------------------------------ catalog (src/generated/catalog.json)
export interface SourceDef {
  id: string;
  name: string;
  publisher: string;
  url: string;
  license?: string;
  cadence: string;
  next?: string;
  note?: string;
}
export interface FieldDef {
  id: string;
  label: string;
  section: string;
  unit: Unit;
  kind: 'level' | 'rate';
  source: string | Record<string, string>;
  levels: Level[];
  series?: 'acs_windows' | 'pep' | 'bps' | 'sales_years';
  screen?: boolean;
  money?: boolean;
  base?: { field: string; min: number };
  definition: string;
  method?: string;
  /** A modelled value: it exists only while this method (content/methods/<id>.md) is approved. */
  model?: string;
}
export interface Catalog {
  sources: SourceDef[];
  /** partial: only some places have the section's values (county records); left out where none is loaded. */
  sections: { id: string; title: string; partial?: boolean }[];
  fields: FieldDef[];
  methods: { id: string; title: string; approved: boolean; summary: string }[];
  release: { id: string; base?: string; tiles?: string } | null;
}

// ------------------------------------------------------------------ data release files (written by pipeline/)
/** A value as stored: the estimate, or [estimate, margin of error]; null when the source has no figure. */
export type Stored = number | [number, number | null] | null;
export interface Row {
  /** Place token, e.g. "pa/philadelphia". */
  t: string;
  /** Display name, e.g. "Philadelphia". */
  n: string;
  /** What kind of place: city, borough, township, cdp, county, state, tract, zcta… */
  k?: string;
  /** Parent tokens, nearest first (county, state, region, us). */
  p: string[];
  /** Where: for ZIPs and tracts, the town (or county) they are in, e.g. "Pittsburgh". */
  w?: string;
  lat?: number;
  lon?: number;
  /** Land area in square miles. */
  a?: number;
  v: Record<string, Stored>;
  /** Why a value is missing, when the source explains it. */
  m?: Record<string, MissingReason>;
  /** Per-row provenance where it differs from the shard's (a CDP's population from the ACS, not the estimates). */
  s?: Record<string, { source: string; vintage: string }>;
  /** A caution for one value, in words (a permit office that did not report every month). */
  x?: Record<string, string>;
  /** When a figure comes from another place (a county figure on a town's page). */
  b?: Record<string, { level: Level; token: string; note?: string }>;
  /** special_use (parks, airports, institutions), water, small_population. */
  f?: string[];
}
export interface TableShard {
  level: Level;
  shard: string;
  release: string;
  /** Provenance for every field in this shard: the source and the vintage that was loaded. */
  fields: Record<string, { source: string; vintage: string }>;
  rows: Row[];
}
export interface SeriesShard {
  level: Level;
  shard: string;
  release: string;
  fields: Record<string, { source: string; labels: string[] }>;
  rows: Record<string, Record<string, (number | null)[]>>;
}
export interface AdjacencyShard {
  county: string;
  release: string;
  /** Tract tokens that share a boundary (not just a corner). */
  pairs: [string, string][];
}
/** [token, name, level, qualifier, population] */
export type SearchRow = [string, string, Level, string, number | null];
export interface SearchIndex {
  release: string;
  rows: SearchRow[];
}
export interface ScreenIndex {
  level: Level;
  release: string;
  fields: string[];
  prov: Record<string, { source: string; vintage: string }>;
  /** [token, name, state abbreviation, ...values in `fields` order] */
  rows: (string | number | null)[][];
}
/** within/<state FIPS>.json: which towns, ZIPs and tracts lie inside a county, town or ZIP of the state.
 * within/metro/<slug>.json: a metro area's counties, towns, ZIPs and tracts (through its member counties). */
export interface WithinFile {
  state?: string;
  metro?: string;
  release: string;
  within: Record<string, Partial<Record<Level, string[]>>>;
}
/** owners/<county FIPS>: a county's largest institutional owners (pipeline/realinsights/release/owners.py). Company
 * names from the public assessment roll; people are never listed. Lists are keyed by the county's or a town's token. */
export interface OwnersFile {
  release: string;
  county: string;
  source: string;
  /** The assessment roll's month. */
  vintage: string;
  /** Residential parcels held countywide: institutional, large institutional. */
  tiers: number[];
  /** The past 12 months and the since-2021 span, for the purchase counts. */
  window?: string;
  since?: string;
  /** kind is always 'company': topOwners() drops anything else, so a person is never named. */
  lists: Record<string, { name: string; kind: string; parcels: number; homes_1to4: number; names: number; bought_12m: number; bought_since2021: number; tier: number }[]>;
  summary: { groups: number; groups_100: number; parcels: number };
  notes: string[];
}
/** tiles/index.json, written by pipeline/build_tiles.py: which shape files exist, and each state's bounding box. */
export interface TilesIndex {
  states: Record<string, { bbox?: [number, number, number, number]; town?: boolean; zip?: boolean; tract?: boolean }>;
  /** National files: state.pmtiles, metro.pmtiles, county.pmtiles. */
  levels?: { state?: boolean; metro?: boolean; county?: boolean };
}
export interface Release {
  id: string;
  built: string;
  vintages: Record<string, string>;
  counts: Partial<Record<Level, number>>;
  /** CPI-U yearly averages, for "after inflation". */
  cpi?: Record<string, number>;
}

/** Where release files come from: local files in development and tests, Supabase Storage in production. */
export interface DataSource {
  /** Reads one release file by key (e.g. "table/tract/42101"); null when it doesn't exist. */
  get<T>(key: string): Promise<T | null>;
}

// ------------------------------------------------------------------ answers
export interface PlaceRef {
  token: string;
  name: string;
  level: Level;
  /** "Pennsylvania", "Philadelphia County, Pennsylvania"… */
  qualifier?: string;
  /** ZIPs and tracts: the town (or county) they are in, e.g. "Pittsburgh". */
  area?: string;
}

/** One value, always with where it came from. Numbers are numbers; `display` is the formatted text. */
export interface Value {
  field: string;
  label: string;
  unit: Unit;
  value: number | null;
  display: string;
  source: string;
  sourceName: string;
  vintage: string;
  moe?: number;
  /** Margin shown the same way as the value ("±$145"). */
  moeDisplay?: string;
  cv?: number;
  reliability?: Reliability;
  basis?: { level: Level; token: string; name?: string; note: string };
  status: 'ok' | 'missing';
  missing?: MissingReason;
  missingText?: string;
  method?: string;
  /** A caution in words, e.g. "Based on 31 renter households." */
  note?: string;
}
export interface Benchmarked extends Value {
  /** The same field for the parents (county, state, U.S.), for comparison. */
  bench?: { token: string; name: string; value: number | null; display: string }[];
  hasSeries?: boolean;
}

export interface Datasheet {
  place: PlaceRef & { kind?: string };
  parents: PlaceRef[];
  location?: { lat: number; lon: number; areaSqmi?: number };
  release: string;
  flags: string[];
  sections: { id: string; title: string; values: Benchmarked[] }[];
  notes: string[];
}

export interface ScreenCriteria {
  level?: 'metro' | 'town' | 'county' | 'zip';
  state?: string;
  filters: { field: string; min?: number; max?: number }[];
  rank?: { field: string; order?: 'desc' | 'asc' };
  limit?: number;
}
export interface ScreenResult {
  criteria: {
    level: Level;
    state: string | null;
    filters: { field: string; label: string; min: number | null; max: number | null; unit: Unit; text: string }[];
    rank: { field: string; label: string; order: 'desc' | 'asc' };
    limit: number;
    /** The whole screen in one sentence. */
    text: string;
  };
  coverage: {
    screened: number;
    matched: number;
    returned: number;
    excludedMissing: Record<string, number>;
    excludedSmallBase: Record<string, number>;
  };
  results: { rank: number; place: PlaceRef; values: Value[] }[];
  notes: string[];
}

export interface CompareRow {
  field: string;
  label: string;
  unit: Unit;
  kind: 'level' | 'rate';
  cells: Record<string, Value>;
  ranks: Record<string, number>;
  /** Against the baseline: percent for levels, percentage points for rates. */
  diff?: Record<string, { value: number; display: string; unit: 'pct' | 'pts' }>;
}
export interface CompareResult {
  places: PlaceRef[];
  baseline: string | null;
  rows: CompareRow[];
  unavailable: string[];
  notes: string[];
}

export interface SeriesPoint {
  label: string;
  value: number | null;
  display: string;
  /** In dollars of the latest year, when the field is money. */
  real?: number | null;
  realDisplay?: string;
  /** A factual note on an unusual point ("3.2× the median of the other years"). */
  flag?: string;
}
export interface SeriesResult {
  place: PlaceRef;
  field: string;
  label: string;
  unit: Unit;
  source: string;
  sourceName: string;
  points: SeriesPoint[];
  realBase?: string;
  notes: string[];
}

export interface EdgeSide {
  place: PlaceRef;
  value: number;
  display: string;
  moe?: number;
  population?: number;
}
export interface Edge {
  a: EdgeSide;
  b: EdgeSide;
  gap: number;
  gapDisplay: string;
  /** True when the difference is larger than the two margins of error combined allow (90% level). */
  significant: boolean;
}
export interface EdgesResult {
  county: PlaceRef;
  vintage: string;
  scope: { tracts: number; used: number; skipped: { special: number; small: number }; pairs: number };
  lenses: { lens: string; label: string; unit: Unit; benchmark: Value | null; edges: Edge[] }[];
  notes: string[];
}
