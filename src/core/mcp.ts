// The MCP server's tools and rules, independent of HTTP (api/mcp.ts carries them over Streamable HTTP).
// Each tool calls the same core function the website uses, so a model gets exactly what a reader sees.
import { catalog, liveFields } from './catalog.js';
import { comparePlaces } from './compare.js';
import { findEdges, LENSES } from './edges.js';
import { CoreError, getPlace } from './place.js';
import { screenPlaces } from './screen.js';
import { searchPlaces, topPlaces } from './search.js';
import { getSeries } from './series.js';
import { buildStory, type StoryKind } from './story.js';
import { DealError, sketch, type DealInput, type DealInputs } from './deal.js';
import { buildBrief, checkBrief, type Finding } from './brief.js';
import { lookupAddress } from './parcel.js';
import { rankWithin } from './within.js';
import { topOwners } from './owners.js';

/** What a tool may know about its caller: who they are, and how to save a file for them (when accounts exist). */
export interface ToolContext {
  userId?: string;
  saveFile?: (file: { kind: string; title: string; place?: string; doc: unknown }) => Promise<{ id: string } | null>;
}
import type { Datasheet, ScreenCriteria } from './types.js';
import { Data } from './values.js';

export const SERVER = { name: 'vision-real', title: 'Vision REAL', version: '0.2.0' };
export const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];

export const INSTRUCTIONS = `Vision REAL holds public data for every U.S. state, metro area, county, city or town, ZIP code and census tract: population, income, housing, rent, affordability, building permits, jobs, GDP and yearly growth, from federal sources (Census ACS 5-year, Population Estimates, Building Permits Survey, LEHD LODES; BEA regional accounts). Call get_playbook once at the start. Places are addressed by token: 'us', 'region/northeast', 'pa' (a state), 'metro/philadelphia-camden-wilmington' (a metro area), 'county/42101', 'pa/philadelphia' (a city or town), 'zip/19104', 'tract/42101000500'; find tokens with search_places. Every value carries its source and vintage: cite them next to the number. Missing values come with a reason: say it, and never treat missing as zero. Numbers the server computes (shares, differences, after-inflation dollars, edges) are final: report them as returned, never recompute or extrapolate. When the user describes markets by criteria instead of by name, use screen_places and quote its criteria sentence and coverage.`;

const PLAYBOOK = {
  version: '1.0',
  rules: [
    'Use these tools for facts about places. If no tool answers, say so; never fill the gap from memory or invent a figure in Vision REAL\'s name.',
    'Cite every number with its source and vintage, as returned (e.g. "$1,397 a month, Census ACS 5-year 2020–2024").',
    'A missing value carries its reason (not published at this level, suppressed, no figure, not loaded). Say the reason; never present it as zero.',
    'Server-computed numbers are final: shares, differences from a baseline, after-inflation dollars, flags on unusual years, and edges. Do not recompute, round differently or extrapolate them.',
    'Differences in shares and rates are percentage points ("pts"); differences in amounts are percent. Keep the unit as returned.',
    'Mention reliability when a value says "caution" or "low", and margins of error for tracts: small differences between tracts are noise.',
    'For screens, quote the criteria sentence and the coverage (how many matched, how many were left out and why).',
    'Areas, never people: do not look up or name individual property owners or residents.',
    'This is decision support, not investment, legal, zoning or appraisal advice.',
  ],
  sequence: [
    '1. get_playbook (this call).',
    '2. search_places to turn a name into a token, or screen_places when the user gives criteria instead of names.',
    '3. get_place for the full datasheet; compare_places for 2–6 places side by side; rank_within for the places inside one (a city\'s ZIP codes, a county\'s tracts); get_series for one field\'s history; find_edges for the sharpest boundaries between neighboring tracts in a county.',
    '4. get_story for a short, shareable run of sourced cards about one place (the same cards as the website\'s Visions).',
    '5. build_brief then finish_brief for a market brief, due diligence or market research document: never hand-write a substitute.',
    '6. deal_sketch for a first pass at whether a building pencils; ask the user for cost, cap rate and terms.',
    '7. about_the_data whenever the user asks where a number comes from.',
  ],
  privacy: 'No conversation content is stored. Usage counts tool calls and place tokens only.',
};

type Schema = Record<string, unknown>;
interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: Schema;
  annotations?: Record<string, boolean | string>;
  run: (data: Data, args: Record<string, unknown>, ctx: ToolContext) => Promise<unknown>;
}

const str = (description: string, extra: Schema = {}) => ({ type: 'string', description, ...extra });
const token = str("A place token: 'us', 'region/west', 'pa', 'metro/pittsburgh', 'county/42101', 'pa/philadelphia', 'zip/19104' or 'tract/42101000500'. Find it with search_places.");
const RO = { readOnlyHint: true, openWorldHint: false, idempotentHint: true, destructiveHint: false };

/** A datasheet trimmed for a model: drops empty benchmark arrays but keeps every value's provenance. */
const lean = (d: Datasheet) => ({ ...d, sections: d.sections.map((s) => ({ ...s, values: s.values.map(({ bench, ...v }) => (bench?.length ? { ...v, bench } : v)) })) });

export const TOOLS: Tool[] = [
  {
    name: 'get_playbook',
    title: 'How Vision REAL works',
    description: 'The operating rules for connected models, the order the tools are meant to be used in, and the tool list. Call it once, first.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: RO,
    run: async () => ({ ...PLAYBOOK, tools: TOOLS.map((t) => ({ name: t.name, purpose: t.description.split('. ')[0] + '.' })) }),
  },
  {
    name: 'about_the_data',
    title: 'Where the numbers come from',
    description: 'Sources (publisher, link, cadence, when the next release is due), the loaded release and its vintages, the place levels, and the full field catalog: each field with its definition, unit, levels, whether it can be screened, and its method if derived.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: RO,
    run: async (data) => ({
      release: await data.release(),
      levels: { us: 'the nation', region: 'Census regions', state: 'states, DC, Puerto Rico', metro: 'metropolitan statistical areas (OMB, July 2023); ACS, population estimates and permits as published for the metro, jobs, GDP and personal income summed from its counties', county: 'counties', town: 'cities, towns, boroughs, townships and CDPs', zip: 'ZIP Code Tabulation Areas', tract: 'census tracts' },
      honesty: ['Missing values carry a reason, never a zero.', 'Every value names its source and vintage; sources lag differently.', 'ACS values carry 90% margins of error and a reliability reading.'],
      sources: catalog.sources,
      fields: liveFields(),
      methods: catalog.methods.filter((m) => m.approved),
    }),
  },
  {
    name: 'search_places',
    title: 'Find places by name',
    description: 'Find states, metro areas, counties, cities and towns, ZIP codes or tracts by name ("Philadelphia, PA", "Pittsburgh metro", "Montgomery County", "19104", a tract GEOID). Returns tokens for the other tools, with the population.',
    inputSchema: { type: 'object', properties: { query: str('What to look for.'), limit: { type: 'number', description: 'At most this many (1–25, default 10).' } }, required: ['query'], additionalProperties: false },
    annotations: RO,
    run: async (data, a) => ({ results: await searchPlaces(data, String(a.query ?? ''), Number(a.limit ?? 10)) }),
  },
  {
    name: 'get_place',
    title: 'A place\'s datasheet',
    description: 'Every value for one place, grouped in sections (people and ages, race and origin, households and moves, education, health and internet, income and work, jobs, housing, renting, building, growth, and for Philadelphia and Allegheny County places ownership and buyers: home sales, the shares bought by companies, institutional owners and private buyers, institutional and absentee ownership, from county parcel and deed records). Each value has its number and formatted text, source, vintage, margin of error and reliability, a basis note when it comes from a larger place, the same value for the county, state and nation, and a reason when missing.',
    inputSchema: { type: 'object', properties: { place: token }, required: ['place'], additionalProperties: false },
    annotations: RO,
    run: async (data, a) => lean(await getPlace(data, String(a.place ?? ''))),
  },
  {
    name: 'compare_places',
    title: 'Compare places',
    description: 'Two to six places side by side, at any mix of levels. Every cell keeps its source and vintage. With a baseline, each row gets the difference from it: percentage points for rates and shares, percent for amounts (counts are not compared as percents across levels).',
    inputSchema: {
      type: 'object',
      properties: {
        places: { type: 'array', items: { type: 'string' }, minItems: 2, maxItems: 6, description: '2–6 place tokens.' },
        fields: { type: 'array', items: { type: 'string' }, description: 'Optional field ids (see about_the_data), in order. Omit for every field the places share.' },
        baseline: str('Optional: one of the places to compare the others against.'),
      },
      required: ['places'],
      additionalProperties: false,
    },
    annotations: RO,
    run: async (data, a) => comparePlaces(data, (a.places as string[]) ?? [], a.fields as string[] | undefined, a.baseline as string | undefined),
  },
  {
    name: 'screen_places',
    title: 'Find markets by criteria',
    description: 'Criteria in, ranked places out: filter metro areas, cities and towns, counties or ZIP codes on numeric ranges, optionally in one state (for metro areas: those reaching into it), ranked by any screenable field. The answer restates the criteria in a sentence, counts the places left out for a missing figure or a share resting on too few cases, and gives each result\'s values with provenance. An invalid field returns the valid list.',
    inputSchema: {
      type: 'object',
      properties: {
        level: { type: 'string', enum: ['metro', 'town', 'county', 'zip'], description: 'What to screen (default town).' },
        state: str('Optional two-letter state, e.g. "PA".'),
        filters: {
          type: 'array',
          description: 'Ranges, all required to match. Shares are percents (20 = 20%).',
          items: { type: 'object', properties: { field: { type: 'string' }, min: { type: 'number' }, max: { type: 'number' } }, required: ['field'], additionalProperties: false },
        },
        rank_by: str('Field to rank by (default population).'),
        order: { type: 'string', enum: ['desc', 'asc'], description: 'desc = largest first (default).' },
        limit: { type: 'number', description: '1–100 (default 25).' },
      },
      additionalProperties: false,
    },
    annotations: RO,
    run: async (data, a) => {
      const c: ScreenCriteria = {
        level: (a.level as ScreenCriteria['level']) ?? 'town',
        state: a.state as string | undefined,
        filters: Array.isArray(a.filters) ? (a.filters as ScreenCriteria['filters']) : [],
        rank: { field: String(a.rank_by ?? 'population'), order: a.order === 'asc' ? 'asc' : 'desc' },
        limit: Number(a.limit ?? 25),
      };
      return screenPlaces(data, c);
    },
  },
  {
    name: 'top_places',
    title: 'Largest cities and towns, or metro areas',
    description: 'The most populous cities and towns, nationally or in one state; or, with level "metro", the most populous metro areas.',
    inputSchema: {
      type: 'object',
      properties: { state: str('Optional two-letter state (cities and towns only).'), level: str('town (default) or metro.', { enum: ['town', 'metro'] }), limit: { type: 'number', description: '1–100 (default 25).' } },
      additionalProperties: false,
    },
    annotations: RO,
    run: async (data, a) => ({ results: await topPlaces(data, a.state as string | undefined, Number(a.limit ?? 25), a.level === 'metro' ? 'metro' : 'town') }),
  },
  {
    name: 'rank_within',
    title: 'Places inside a place, ranked',
    description: 'Rank the places inside one place by a value: the nation\'s states or metro areas, a metro area\'s counties, cities and towns, ZIP codes or tracts, a state\'s counties or cities and towns, a county\'s cities, ZIP codes or tracts, a city\'s ZIP codes or tracts, a ZIP code\'s tracts. Every row keeps its margin and reliability; places with no figure are listed last with the count, and parks, airports, water and tracts under 500 people are left out of tract rankings. The answer says how membership was decided (e.g. ZIP codes with at least half their land in the city) and gives the parent\'s own figure for comparison. Quote that basis and the source and year.',
    inputSchema: {
      type: 'object',
      properties: {
        place: token,
        level: str('What to rank inside it: state, metro, county, town, zip or tract (default: the first that applies).', { enum: ['state', 'metro', 'county', 'town', 'zip', 'tract'] }),
        field: str('Field id to rank by (default population), e.g. "median_gross_rent", "median_household_income", "pct_renter".'),
        order: str('desc (default, highest first) or asc.', { enum: ['desc', 'asc'] }),
        limit: { type: 'number', description: 'Rows to return, 1–200 (default 25); counts cover all of them.' },
      },
      required: ['place'],
      additionalProperties: false,
    },
    annotations: RO,
    run: async (data, a) => {
      const r = await rankWithin(data, String(a.place ?? ''), { level: a.level as string | undefined, field: a.field as string | undefined, order: a.order === 'asc' ? 'asc' : 'desc' });
      const n = Math.max(1, Math.min(200, Number(a.limit ?? 25) || 25));
      return { ...r, rows: r.rows.slice(0, n), fields: undefined };
    },
  },
  {
    name: 'top_owners',
    title: 'Largest institutional owners',
    description: 'The companies holding the most residential parcels in a county or town that has county parcel records (Philadelphia, Allegheny County): each with its parcels, 1–4 unit homes and their share of the place\'s homes, how many name variants were taken together, and its purchases over the past 12 months and since 2021. Company names as on the public roll; people are never named. Allegheny County publishes no owner names, so there the answer has no list, only counts, and says why. Quote the source and roll date.',
    inputSchema: { type: 'object', properties: { place: token, limit: { type: 'number', description: 'Owners to return, 1–100 (default 25).' } }, required: ['place'], additionalProperties: false },
    annotations: RO,
    run: async (data, a) => topOwners(data, String(a.place ?? ''), { limit: a.limit != null ? Number(a.limit) : undefined }),
  },
  {
    name: 'get_series',
    title: 'A field\'s history',
    description: 'The history of one field for one place: yearly population estimates, yearly permitted homes, or non-overlapping ACS 5-year windows for rent, income, home value, homes and tenure. Money comes as reported and after inflation (CPI-U, latest year\'s dollars). Unusually large years are flagged with how far above the others they are. get_place marks the fields that have history (hasSeries).',
    inputSchema: { type: 'object', properties: { place: token, field: str('Field id, e.g. "median_gross_rent", "population", "permits_units".') }, required: ['place', 'field'], additionalProperties: false },
    annotations: RO,
    run: async (data, a) => getSeries(data, String(a.place ?? ''), String(a.field ?? '')),
  },
  {
    name: 'find_edges',
    title: 'Where the market changes block to block',
    description: `The sharpest differences between neighboring census tracts in a county (a county, a town in it, or a tract in it): rent, income, renter share, home value, poverty or age changing across one boundary. Only differences larger than both tracts' margins of error are listed; parks, airports, institutions and tracts under 500 people are left out. Default: the top 5 for each of ${LENSES.join(', ')}; pass lens for the top 15 of one.`,
    inputSchema: { type: 'object', properties: { place: token, lens: str('Optional: one field to rank by.', { enum: LENSES }), limit: { type: 'number', description: '1–25.' } }, required: ['place'], additionalProperties: false },
    annotations: RO,
    run: async (data, a) => findEdges(data, String(a.place ?? ''), a.lens as string | undefined, a.limit != null ? Number(a.limit) : undefined),
  },
  {
    name: 'deal_sketch',
    title: 'Does a building pencil?',
    description:
      'A first-pass deal sketch, computed on the server with every line\'s formula in words. forward (new construction): homes × monthly rent → NOI → the loan the income supports (capped by loan-to-cost) → equity or gap; pass place to use its median rent, sourced. reverse (an acquisition): a rent roll and the user\'s cap rate → NOI → value → loan (capped by loan-to-value). Inputs not given use labeled starting values; say so. Ask the user for cost, cap rate and their own terms; never invent them. Saves nothing. The website\'s /deal page builds the same sketch as a live Excel model.',
    inputSchema: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['forward', 'reverse'] },
        place: str('Optional place token; forward uses its median rent unless rent is given.'),
        units: { type: 'number', description: 'Forward: homes to build.' },
        cost_per_unit: { type: 'number', description: 'Forward: the user\'s all-in cost a home, in dollars.' },
        rent: { type: 'number', description: 'Forward: monthly rent a home (overrides the place\'s median).' },
        rent_roll: { type: 'array', description: 'Reverse: rows of { type, units, rent (monthly) }.', items: { type: 'object', properties: { type: { type: 'string' }, units: { type: 'number' }, rent: { type: 'number' } }, required: ['units', 'rent'] } },
        cap_rate: { type: 'number', description: 'The user\'s cap rate, a decimal (0.065). Required for reverse.' },
        vacancy: { type: 'number', description: 'Decimal.' },
        expense_ratio: { type: 'number', description: 'Operating cost as a share of effective income, decimal.' },
        rate: { type: 'number', description: 'Loan rate, decimal.' },
        amort_years: { type: 'number' },
        dscr: { type: 'number' },
        leverage: { type: 'number', description: 'Most the loan can be: loan-to-cost (forward) or loan-to-value (reverse), decimal.' },
      },
      required: ['mode'],
      additionalProperties: false,
    },
    annotations: { ...RO, idempotentHint: true },
    run: async (data, a) => {
      const yours = (v: unknown): DealInput | undefined => (typeof v === 'number' && Number.isFinite(v) ? { value: v, origin: 'yours' } : undefined);
      const i: DealInputs = {
        mode: a.mode === 'reverse' ? 'reverse' : 'forward',
        place: a.place as string | undefined,
        units: yours(a.units),
        costPerUnit: yours(a.cost_per_unit),
        rent: yours(a.rent),
        capRate: yours(a.cap_rate),
        vacancy: yours(a.vacancy),
        expenseRatio: yours(a.expense_ratio),
        rate: yours(a.rate),
        amortYears: yours(a.amort_years),
        dscr: yours(a.dscr),
        leverage: yours(a.leverage),
        rentRoll: Array.isArray(a.rent_roll) ? (a.rent_roll as { type?: string; units: number; rent: number }[]).map((r) => ({ type: r.type ?? 'Homes', units: r.units, rent: r.rent })) : undefined,
      };
      if (i.mode === 'forward' && !i.rent && i.place) {
        const sheet = await getPlace(data, i.place);
        const rent = sheet.sections.flatMap((s) => s.values).find((v) => v.field === 'median_gross_rent');
        if (rent?.value != null) i.rent = { value: rent.value, origin: 'sourced', source: `${rent.sourceName}, ${rent.vintage}: median rent in ${sheet.place.name}` };
      }
      try {
        return sketch(i);
      } catch (e) {
        if (e instanceof DealError) throw new CoreError('bad_input', e.message);
        throw e;
      }
    },
  },
  {
    name: 'build_brief',
    title: 'Start a market brief',
    description:
      'Starts a market brief (market research, due diligence) on one place. Returns the document skeleton: section 1 filled from the datasheet with every number sourced, sections 2–6 as RESEARCH SLOTS with instructions (incentives, planning and zoning, comps, current developments, takeaways), the rules for findings, and a ticket. Fill the slots from sources you read, show the document to the user, then call finish_brief. Use this instead of writing a brief from scratch.',
    inputSchema: {
      type: 'object',
      properties: {
        place: token,
        development_type: { type: 'string', enum: ['market_rate', 'affordable', 'senior', 'mixed_use', 'unsure'] },
        deal_stage: { type: 'string', enum: ['scouting', 'underwriting'] },
      },
      required: ['place'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false, idempotentHint: false, destructiveHint: false },
    run: async (data, a) => buildBrief(data, String(a.place ?? ''), { development_type: a.development_type as never, deal_stage: a.deal_stage as never }),
  },
  {
    name: 'finish_brief',
    title: 'Check and save a market brief',
    description:
      'Checks a finished brief against its ticket: the title must name the place, every section 1 line must be unchanged, no research slot may be left unfilled, and each finding needs a label (CONFIRMED, DOCUMENTED, INFERENCE, OPEN) and, except OPEN, a source link. When it passes and the user is signed in, the brief is saved to their files. Returns the errors to fix otherwise; fix exactly those and call again.',
    inputSchema: {
      type: 'object',
      properties: {
        ticket: str('From build_brief.'),
        document: str('The complete brief in Markdown, as shown to the user.'),
        findings: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              slot: { type: 'string' },
              row: { type: 'string' },
              fact: { type: 'string', description: 'Plain language, as a reader outside the project would understand it.' },
              label: { type: 'string', enum: ['CONFIRMED', 'DOCUMENTED', 'INFERENCE', 'OPEN'] },
              source_url: { type: ['string', 'null'] },
              source_date: { type: ['string', 'null'] },
              checked_on: { type: 'string', description: 'YYYY-MM-DD' },
            },
            required: ['slot', 'row', 'fact', 'label', 'checked_on'],
          },
        },
      },
      required: ['ticket', 'document'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, openWorldHint: false, idempotentHint: false, destructiveHint: false },
    run: async (data, a, ctx) => {
      const findings = (a.findings as Finding[]) ?? [];
      const r = await checkBrief(data, String(a.ticket ?? ''), String(a.document ?? ''), findings);
      if (!r.ok || !('place' in r) || !r.place) return r;
      const saved = ctx.saveFile ? await ctx.saveFile({ kind: 'brief', title: `Market brief: ${r.place.name}`, place: r.place.token, doc: { markdown: a.document, findings, ticket: a.ticket } }).catch(() => null) : null;
      return { ...r, saved: saved ? { id: saved.id } : null, note: saved ? 'Saved to the user\'s files.' : 'Checked. Not saved: the user is not signed in to an account that can store files.' };
    },
  },
  {
    name: 'lookup_address',
    title: 'One street address',
    description:
      'Resolves a U.S. street address with the Census Geocoder (matched address, point) and returns the places it sits in as tokens (tract, ZIP, town, county, state) for get_place, its FEMA flood zone at that point, and, in Philadelphia and Allegheny County, the parcel\'s public assessment record (use, building, zoning, areas, year built, assessed value, last sale), each fact with its source link. Owner names are never returned. If the address does not match, ask the user to check it; never research a near match.',
    inputSchema: { type: 'object', properties: { address: str('Street address with city and state, e.g. "1234 Market St, Philadelphia, PA 19107".') }, required: ['address'], additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: true, idempotentHint: true, destructiveHint: false },
    run: async (data, a) => lookupAddress(data, String(a.address ?? '')),
  },
  {
    name: 'get_story',
    title: 'A place\'s Visions cards',
    description: 'A short run of cards about one place (the website\'s Visions): each card has a kicker, a one-line headline, a big number, a small chart\'s points, a context line and its sources in words. Every number on a card comes from the datasheet. Share the page at /p/<token>/story.',
    inputSchema: { type: 'object', properties: { place: token, kind: { type: 'string', enum: ['full', 'economy', 'housing', 'people'], description: 'Which cards (default full).' } }, required: ['place'], additionalProperties: false },
    annotations: RO,
    run: async (data, a) => buildStory(data, String(a.place ?? ''), (a.kind as StoryKind) ?? 'full'),
  },
];

export const toolList = () => TOOLS.map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema, annotations: t.annotations }));

/** Runs one tool; errors a model can act on come back as a tool result with isError, not a protocol error. */
export async function callTool(data: Data, name: string, args: Record<string, unknown> = {}, ctx: ToolContext = {}): Promise<{ content: { type: 'text'; text: string }[]; structuredContent?: unknown; isError?: boolean }> {
  const t = TOOLS.find((x) => x.name === name);
  if (!t) return { content: [{ type: 'text', text: `No tool named "${name}". Tools: ${TOOLS.map((x) => x.name).join(', ')}.` }], isError: true };
  try {
    const out = await t.run(data, args ?? {}, ctx);
    return { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out };
  } catch (e) {
    if (e instanceof CoreError) {
      const body = { error: e.code, message: e.message, ...(e.hint ? { hint: e.hint } : {}) };
      return { content: [{ type: 'text', text: JSON.stringify(body) }], structuredContent: body, isError: true };
    }
    throw e;
  }
}

/** One JSON-RPC message in, one response out (null for notifications). */
export async function handleRpc(data: Data, msg: { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> }, onCall?: (name: string, args: Record<string, unknown>) => void, ctx: ToolContext = {}) {
  const id = msg.id ?? null;
  const ok = (result: unknown) => ({ jsonrpc: '2.0', id, result });
  const err = (code: number, message: string) => ({ jsonrpc: '2.0', id, error: { code, message } });
  if (msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return err(-32600, 'Invalid request');
  const notification = msg.id === undefined;
  switch (msg.method) {
    case 'initialize': {
      const asked = String(msg.params?.protocolVersion ?? '');
      return ok({
        protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER,
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return ok({});
    case 'tools/list':
      return ok({ tools: toolList() });
    case 'tools/call': {
      const name = String(msg.params?.name ?? '');
      const args = (msg.params?.arguments as Record<string, unknown>) ?? {};
      onCall?.(name, args);
      return ok(await callTool(data, name, args, ctx));
    }
    case 'resources/list':
      return ok({ resources: [] });
    case 'prompts/list':
      return ok({ prompts: [] });
    default:
      if (notification || msg.method.startsWith('notifications/')) return null;
      return err(-32601, `Method not found: ${msg.method}`);
  }
}
