import { describe, expect, it } from 'vitest';
import { FIXTURE } from './__fixtures__/release.js';
import { comparePlaces } from './compare.js';
import { findEdges } from './edges.js';
import { untraced } from './numbers.js';
import { CoreError, getPlace } from './place.js';
import { screenPlaces } from './screen.js';
import { searchPlaces } from './search.js';
import { getSeries } from './series.js';
import { MemorySource } from './source-node.js';
import { buildStory, cardText } from './story.js';
import { parse } from './tokens.js';
import { Data } from './values.js';
import { catalog, fieldsAt, liveFields, methodApproved, screenable } from './catalog.js';
import { display } from './format.js';
import { rankWithin } from './within.js';

const data = () => new Data(new MemorySource(FIXTURE));
const valuesOf = (sheet: Awaited<ReturnType<typeof getPlace>>) => new Map(sheet.sections.flatMap((s) => s.values.map((v) => [v.field, v])));

describe('tokens', () => {
  it('reads every kind of place', () => {
    expect(parse('US')?.level).toBe('us');
    expect(parse('region/west')?.level).toBe('region');
    expect(parse('pa')).toMatchObject({ level: 'state', shard: 'table/state' });
    expect(parse('county/42101')).toMatchObject({ level: 'county', shard: 'table/county/42', state: 'pa' });
    expect(parse('pa/philadelphia')).toMatchObject({ level: 'town', shard: 'table/town/42' });
    expect(parse('zip/19104')).toMatchObject({ level: 'zip', shard: 'table/zip/191' });
    expect(parse('tract/42101000500')).toMatchObject({ level: 'tract', county: '42101', shard: 'table/tract/42101' });
    expect(parse('philadelphia')).toBeNull();
    expect(parse('xx/somewhere')).toBeNull();
  });
  it('reads metro areas, which have no state of their own', () => {
    expect(parse('metro/pittsburgh')).toEqual({ token: 'metro/pittsburgh', level: 'metro', shard: 'table/metro' });
    expect(parse(' /Metro/Philadelphia-Camden-Wilmington/ ')).toMatchObject({ token: 'metro/philadelphia-camden-wilmington', level: 'metro' });
    expect(parse('metro/springfield-il')?.state).toBeUndefined();
    expect(parse('metro/')).toBeNull();
    expect(parse('metro/-x')).toBeNull();
    expect(parse('metro/a b')).toBeNull();
  });
});

describe('metro areas', () => {
  const metro = 'metro/philadelphia-camden-wilmington';
  it('gives a metro datasheet its sources, its summed figures in words, and the nation as benchmark', async () => {
    const sheet = await getPlace(data(), metro);
    expect(sheet.place).toMatchObject({ token: metro, level: 'metro', name: 'Philadelphia-Camden-Wilmington, PA-NJ-DE-MD', qualifier: 'Metro area' });
    expect(sheet.location).toEqual({ lat: 39.895, lon: -75.312, areaSqmi: 4603.2 });
    const v = valuesOf(sheet);
    expect(v.get('median_gross_rent')).toMatchObject({ value: 1428, moeDisplay: '±$7', source: 'acs5', vintage: '2020-2024', status: 'ok' });
    expect(v.get('median_gross_rent')!.bench).toEqual([{ token: 'us', name: 'United States', value: 1487, display: '$1,487' }]);
    expect(v.get('population')).toMatchObject({ value: 6329118, source: 'pep', vintage: '2025' });
    // Jobs and GDP are sums of the metro's counties, and say so.
    expect(v.get('jobs')).toMatchObject({ value: 2901000, source: 'lodes', note: "Summed from the metro's 11 counties (LEHD LODES, jobs by workplace)." });
    expect(v.get('gdp')).toMatchObject({ source: 'bea', vintage: '2024', status: 'ok' });
    expect(v.get('gdp')!.note).toMatch(/Summed from the metro's 11 counties/);
    // Real GDP growth is not summed: missing, with the reason, never zero.
    expect(v.get('gdp_growth_yearly')).toMatchObject({ value: null, status: 'missing', missing: 'not_loaded' });
    expect(v.get('gdp_growth_yearly')!.missingText).toMatch(/chained dollars/);
    // Values no metro carries say so plainly.
    expect(v.get('poverty_rate')).toMatchObject({ status: 'missing', missing: 'not_loaded' });
    expect(sheet.notes.join(' ')).toMatch(/OMB delineated them in July 2023/);
    for (const s of sheet.sections) for (const x of s.values) if (x.status === 'missing') expect(x.missingText, x.field).toBeTruthy();
  });
  it("ranks a metro's counties, towns and tracts, and the nation's metros", async () => {
    const counties = await rankWithin(data(), metro);
    expect(counties).toMatchObject({ level: 'county', levels: ['county', 'town', 'zip', 'tract'] });
    expect(counties.basis).toMatch(/OMB lists in this metro area/);
    expect(counties.rows.map((r) => r.place.token)).toEqual(['county/42101']);
    const tracts = await rankWithin(data(), metro, { level: 'tract', field: 'median_gross_rent' });
    expect(tracts.rows.map((r) => r.place.token)).toEqual(['tract/42101000500', 'tract/42101000403', 'tract/42101000401']);
    expect(tracts.counts.leftOut).toBe(2);
    expect(tracts.parentValue).toMatchObject({ value: 1428 });
    const all = await rankWithin(data(), 'us', { level: 'metro', field: 'median_gross_rent' });
    expect(all.rows.map((r) => [r.place.token, r.place.qualifier, r.rank])).toEqual([
      [metro, 'Metro area', 1],
      ['metro/pittsburgh', 'Metro area', 2],
    ]);
  });
  it('finds a metro by name, and puts it first when asked for one', async () => {
    const d = data();
    expect((await searchPlaces(d, 'Pittsburgh'))[0].token).toBe('pa/pittsburgh');
    expect((await searchPlaces(d, 'Pittsburgh metro'))[0]).toMatchObject({ token: 'metro/pittsburgh', level: 'metro', qualifier: 'Metro area' });
    expect((await searchPlaces(d, 'philadelphia msa'))[0].token).toBe(metro);
    expect((await searchPlaces(d, 'Pittsburgh, PA metro'))[0].token).toBe('metro/pittsburgh');
    expect((await searchPlaces(d, 'Philadelphia NJ metro'))[0].token).toBe(metro);
    expect((await searchPlaces(d, 'metro/pittsburgh'))[0]).toMatchObject({ token: 'metro/pittsburgh', population: 2421992 });
    const { topPlaces } = await import('./search.js');
    expect((await topPlaces(d, undefined, 50, 'metro')).map((h) => h.token)).toEqual([metro, 'metro/pittsburgh']);
  });
  it('tells a metro in cards whose every number traces to a cited value', async () => {
    const s = await buildStory(data(), metro);
    expect(s.cards[0].id).toBe('cover');
    for (const c of s.cards) expect({ card: c.id, untraced: untraced(cardText(c), c.cites) }).toEqual({ card: c.id, untraced: [] });
    expect(s.title).toBe('Philadelphia-Camden-Wilmington, PA-NJ-DE-MD');
  });
  it('screens metros, "in a state" meaning any metro reaching into it', async () => {
    const r = await screenPlaces(data(), { level: 'metro', state: 'nj', filters: [{ field: 'median_gross_rent', min: 1000 }] });
    expect(r.results.map((x) => x.place.token)).toEqual([metro]);
    expect(r.results[0].place.qualifier).toBe('Metro area');
    expect(r.criteria.text).toMatch(/^Metro areas in New Jersey/);
    const pa = await screenPlaces(data(), { level: 'metro', state: 'pa', filters: [] });
    expect(pa.coverage.matched).toBe(2);
  });
});

describe('getPlace', () => {
  it('gives every value a source and a vintage, and the same value for county, state and nation', async () => {
    const sheet = await getPlace(data(), 'pa/philadelphia');
    const v = valuesOf(sheet);
    const rent = v.get('median_gross_rent')!;
    expect(rent).toMatchObject({ value: 1397, display: '$1,397', source: 'acs5', sourceName: 'Census ACS 5-year', vintage: '2020-2024', status: 'ok', moeDisplay: '±$9' });
    expect(rent.reliability).toBe('ok');
    expect(rent.bench?.map((b) => b.token)).toEqual(['county/42101', 'pa', 'us']);
    expect(v.get('population')).toMatchObject({ source: 'pep', vintage: '2025' });
    expect(sheet.parents.map((p) => p.token)).toEqual(['county/42101', 'pa', 'region/northeast', 'us']);
  });
  it('never leaves a missing value without its reason', async () => {
    const v = valuesOf(await getPlace(data(), 'pa/philadelphia'));
    expect(v.get('poverty_rate')).toMatchObject({ status: 'missing', value: null, missing: 'suppressed' });
    expect(v.get('median_year_built')).toMatchObject({ status: 'missing', missing: 'not_loaded' });
    for (const x of v.values()) if (x.status === 'missing') expect(x.missingText).toBeTruthy();
  });
  it('flags special land-use tracts and shows tract margins', async () => {
    const special = await getPlace(data(), 'tract/42101980100');
    expect(special.flags).toContain('special_use');
    expect(special.notes.join(' ')).toMatch(/special land-use/);
    const t5 = valuesOf(await getPlace(data(), 'tract/42101000500'));
    expect(t5.get('median_gross_rent')).toMatchObject({ display: '$1,884', moeDisplay: '±$145' });
    expect(t5.get('median_household_income')?.reliability).toBe('caution');
  });
  it('says what is wrong with a bad token', async () => {
    await expect(getPlace(data(), 'philly')).rejects.toBeInstanceOf(CoreError);
    await expect(getPlace(data(), 'pa/nowhere')).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('compare', () => {
  it('keeps provenance and compares rates in points, amounts in percent, and skips counts across levels', async () => {
    const c = await comparePlaces(data(), ['pa/philadelphia', 'pa/pittsburgh', 'pa'], ['median_gross_rent', 'pct_renter', 'population', 'not_a_field'], 'pa');
    const rent = c.rows.find((r) => r.field === 'median_gross_rent')!;
    expect(rent.cells['pa/philadelphia']).toMatchObject({ source: 'acs5', vintage: '2020-2024' });
    expect(rent.diff?.['pa/philadelphia']).toEqual({ value: 15.6, display: '+15.6%', unit: 'pct' });
    expect(rent.ranks).toEqual({ 'pa/philadelphia': 1, 'pa/pittsburgh': 2, pa: 3 });
    const renter = c.rows.find((r) => r.field === 'pct_renter')!;
    expect(renter.diff?.['pa/philadelphia']).toMatchObject({ value: 17.3, unit: 'pts', display: '+17.3 pts' });
    expect(c.rows.find((r) => r.field === 'population')!.diff).toBeUndefined();
    expect(c.unavailable).toEqual(['not_a_field']);
  });
});

describe('screen', () => {
  it('echoes the criteria in words and does not let a tiny base pass as 0%', async () => {
    const s = await screenPlaces(data(), {
      state: 'PA',
      filters: [
        { field: 'population', min: 20000, max: 100000 },
        { field: 'permits_pct_5plus_10yr', max: 20 },
      ],
      rank: { field: 'median_household_income' },
    });
    expect(s.results.map((r) => r.place.token)).toEqual(['pa/erie']);
    expect(s.coverage.excludedSmallBase).toEqual({ permits_pct_5plus_10yr: 1 });
    expect(s.coverage.excludedMissing).toEqual({ permits_pct_5plus_10yr: 1 });
    expect(s.criteria.text).toBe(
      'Cities and towns in Pennsylvania with population 20,000–100,000 and share of permitted homes in buildings of 5 or more at most 20.0%, ranked by median household income, highest first.',
    );
    // Each result shows the base its share stands on.
    expect(s.results[0].values.map((v) => v.field)).toEqual(['population', 'permits_pct_5plus_10yr', 'permits_units_10yr', 'median_household_income']);
    expect(s.results[0].values[1]).toMatchObject({ source: 'derived', vintage: '2016-2025' });
  });
  it('lists the valid fields when one is wrong', async () => {
    await expect(screenPlaces(data(), { filters: [{ field: 'wage_growth', min: 0 }] })).rejects.toMatchObject({ code: 'bad_input', hint: expect.stringContaining('median_gross_rent') });
  });
});

describe('series', () => {
  it('restates money after inflation and flags an unusual year without explaining it', async () => {
    const rent = await getSeries(data(), 'pa/philadelphia', 'median_gross_rent');
    expect(rent.points[0]).toMatchObject({ label: '2005-2009', value: 801, display: '$801', real: 1171 });
    expect(rent.realBase).toBe('2024');
    const permits = await getSeries(data(), 'pa/philadelphia', 'permits_units');
    const y2021 = permits.points.find((p) => p.label === '2021')!;
    expect(y2021.flag).toMatch(/^7\.\d× the median of the other years$/);
    expect(permits.points.filter((p) => p.flag)).toHaveLength(1);
  });
  it('names the fields that do have history', async () => {
    await expect(getSeries(data(), 'pa/philadelphia', 'median_age')).rejects.toMatchObject({ hint: expect.stringContaining('median_gross_rent') });
  });
});

describe('edges', () => {
  it('skips special-use and near-empty tracts and keeps only differences beyond the margins', async () => {
    const e = await findEdges(data(), 'pa/philadelphia', 'pct_renter');
    expect(e.scope).toMatchObject({ tracts: 5, used: 3, skipped: { special: 1, small: 1 } });
    const pairs = e.lenses[0].edges.map((x) => [x.a.place.token, x.b.place.token]);
    expect(pairs.flat()).not.toContain('tract/42101980100');
    expect(pairs.flat()).not.toContain('tract/42101000600');
    expect(e.lenses[0].edges[0]).toMatchObject({ gapDisplay: '59.6 pts', significant: true });
    // 1,350 ±400 vs 1,884 ±145 is not beyond the margins, so it is not an edge.
    const rent = await findEdges(data(), 'county/42101', 'median_gross_rent');
    expect(rent.lenses[0].edges.map((x) => x.b.place.token)).toEqual(['tract/42101000401']);
  });
});

describe('search', () => {
  it('finds a city with its state, a state by abbreviation, and a token directly', async () => {
    expect((await searchPlaces(data(), 'Philadelphia, PA'))[0].token).toBe('pa/philadelphia');
    expect((await searchPlaces(data(), 'philadelphia'))[0].token).toBe('pa/philadelphia');
    expect((await searchPlaces(data(), 'PA'))[0]).toMatchObject({ token: 'pa', level: 'state' });
    expect((await searchPlaces(data(), 'tract/42101000500'))[0]).toMatchObject({ name: 'Tract 5', level: 'tract' });
    expect(await searchPlaces(data(), 'Nowhere, PA')).toEqual([]);
  });
  it('forgives the ways people type: no comma, short forms, nicknames, typos', async () => {
    expect((await searchPlaces(data(), 'pittsburgh pa'))[0].token).toBe('pa/pittsburgh');
    expect((await searchPlaces(data(), 'Mt. Lebanon'))[0].token).toBe('pa/mt-lebanon');
    expect((await searchPlaces(data(), 'philly'))[0].token).toBe('pa/philadelphia');
    expect((await searchPlaces(data(), 'Pittsbrugh'))[0].token).toBe('pa/pittsburgh');
    expect((await searchPlaces(data(), 'scrantn, pa'))[0].token).toBe('pa/scranton');
  });
});

describe('story', () => {
  it('builds cards whose every number traces to a value the card cites', async () => {
    const s = await buildStory(data(), 'pa/philadelphia');
    expect(s.cards[0].id).toBe('cover');
    expect(s.cards[s.cards.length - 1].id).toBe('close');
    expect(s.cards.map((c) => c.id)).toEqual(expect.arrayContaining(['population', 'rent', 'burden', 'income', 'value', 'tenure', 'building', 'edge', 'age', 'households']));
    for (const c of s.cards) expect({ card: c.id, untraced: untraced(cardText(c), c.cites) }).toEqual({ card: c.id, untraced: [] });
    expect(s.cards.find((c) => c.id === 'jobs')?.headline).toBe('762,502 jobs are located here.');
    const rent = s.cards.find((c) => c.id === 'rent')!;
    expect(rent.headline).toBe('Median rent is up 74% since the 2005–2009 survey, before inflation.');
    expect(rent.context).toMatch(/^After inflation, up 19%\. Pennsylvania's median is \$1,209\.$/);
    const pop = s.cards.find((c) => c.id === 'population')!;
    expect(pop.headline).toBe('Down 1.7% since 2020.');
    for (const c of s.cards.filter((x) => x.id !== 'cover' && x.id !== 'close')) expect(c.sources).toMatch(/\d{4}/);
  });
  it('keeps a kind to its own cards', async () => {
    const s = await buildStory(data(), 'pa/philadelphia', 'people');
    expect(s.cards.map((c) => c.id)).toEqual(['cover', 'population', 'age', 'households', 'tenure', 'income', 'close']);
  });
  it('tells who shares a home, against the state, and skips the card without the figures', async () => {
    const s = await buildStory(data(), 'pa/philadelphia', 'people');
    const h = s.cards.find((c) => c.id === 'households')!;
    expect(h.headline).toBe('38.4% of households are one person living alone.');
    expect(h.context).toBe('Across Pennsylvania: 29.9%. 24.1% have children under 18. 28.3% are married couples.');
    expect(h.chart?.points.map((p) => [p.label, p.display, !!p.highlight])).toEqual([
      ['Living alone', '38.4%', true],
      ['Married couples', '28.3%', false],
      ['With children under 18', '24.1%', false],
      ['Single parents with children', '8.9%', false],
    ]);
    expect(untraced(cardText(h), h.cites)).toEqual([]);
    expect(h.sources).toBe('Census ACS 5-year, 2020-2024.');
    const pgh = await buildStory(data(), 'pa/pittsburgh', 'people');
    expect(pgh.cards.map((c) => c.id)).not.toContain('households');
  });
});

describe('mcp', async () => {
  const { handleRpc, TOOLS } = await import('./mcp.js');
  it('initializes with the asked protocol and lists read-only tools with schemas', async () => {
    const init = await handleRpc(data(), { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } });
    expect(init).toMatchObject({ id: 1, result: { protocolVersion: '2025-03-26', serverInfo: { name: 'vision-real' }, capabilities: { tools: {} } } });
    expect((init as { result: { instructions: string } }).result.instructions).toMatch(/source and vintage/);
    const list = (await handleRpc(data(), { jsonrpc: '2.0', id: 2, method: 'tools/list' })) as { result: { tools: { name: string; inputSchema: object; annotations?: object }[] } };
    expect(list.result.tools.map((t) => t.name)).toEqual(TOOLS.map((t) => t.name));
    for (const t of list.result.tools) expect(t.inputSchema).toMatchObject({ type: 'object' });
    expect(await handleRpc(data(), { jsonrpc: '2.0', method: 'notifications/initialized' })).toBeNull();
  });
  it('answers a tool call with text and structured content, and a bad token as a tool error', async () => {
    const r = (await handleRpc(data(), { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_place', arguments: { place: 'pa/philadelphia' } } })) as {
      result: { content: { text: string }[]; structuredContent: { place: { token: string } }; isError?: boolean };
    };
    expect(r.result.structuredContent.place.token).toBe('pa/philadelphia');
    expect(JSON.parse(r.result.content[0].text).release).toBe('fixture-2026-11-21');
    const bad = (await handleRpc(data(), { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'get_place', arguments: { place: 'philly' } } })) as { result: { isError: boolean; structuredContent: { error: string } } };
    expect(bad.result).toMatchObject({ isError: true, structuredContent: { error: 'not_a_token' } });
    expect(await handleRpc(data(), { jsonrpc: '2.0', id: 5, method: 'nope' })).toMatchObject({ error: { code: -32601 } });
  });
});

describe('within', () => {
  it("ranks a city's tracts, leaving out special areas and tiny tracts, with the city's own figure", async () => {
    const r = await rankWithin(data(), 'pa/philadelphia', { level: 'tract', field: 'median_gross_rent' });
    expect(r.rows.map((x) => [x.rank, x.place.token, x.display])).toEqual([
      [1, 'tract/42101000500', '$1,884'],
      [2, 'tract/42101000403', '$1,350'],
      [3, 'tract/42101000401', '$1,293'],
    ]);
    expect(r.rows[1].reliability).toBe('caution'); // ±$600 on $1,350
    expect(r.counts).toEqual({ places: 5, ranked: 3, missing: 0, leftOut: 2 });
    expect(r).toMatchObject({ sourceName: 'Census ACS 5-year', vintage: '2020-2024', parentValue: { display: '$1,397' } });
    expect(r.basis).toMatch(/center lies in this town/);
    expect(r.notes.join(' ')).toMatch(/2 tracts are left out/);
  });
  it('lists places with no figure last, never as zero, and ranks low to high on request', async () => {
    const r = await rankWithin(data(), 'county/42101', { level: 'tract', field: 'median_household_income', order: 'asc' });
    expect(r.rows.map((x) => x.rank)).toEqual([1, 2, null]);
    expect(r.rows[0].display).toBe('$52,000');
    expect(r.rows[2]).toMatchObject({ place: { token: 'tract/42101000403' }, display: '—' });
    expect(r.notes[0]).toMatch(/no figure from the source/);
  });
  it("ranks a state's cities by default population, and refuses what can't be ranked", async () => {
    const r = await rankWithin(data(), 'pa');
    expect(r.level).toBe('county');
    expect((await rankWithin(data(), 'pa', { level: 'town' })).rows[0].place.token).toBe('pa/philadelphia');
    await expect(rankWithin(data(), 'tract/42101000500')).rejects.toThrow(/no smaller places/);
    await expect(rankWithin(data(), 'pa/philadelphia', { level: 'county' })).rejects.toThrow(/can't be ranked/);
    await expect(rankWithin(data(), 'pa/philadelphia', { field: 'median_year_built' })).rejects.toThrow(/can't rank/);
  });
});

describe('new fields', () => {
  it('reads large dollar totals in billions and trillions', () => {
    expect(display(29298013000000, 'usd_big')).toBe('$29.30T');
    expect(display(134988949000, 'usd_big')).toBe('$135.0B');
    expect(display(812400000, 'usd_big')).toBe('$812.4M');
  });
  it('keeps a modelled field out of sight until its method is approved', () => {
    const score = catalog.fields.find((f) => f.id === 'growth_score');
    expect(score?.model).toBe('county-growth-score');
    expect(methodApproved('county-growth-score')).toBe(false);
    expect(fieldsAt('county').some((f) => f.id === 'growth_score')).toBe(false);
    expect(screenable('county').some((f) => f.id === 'growth_rank')).toBe(false);
    expect(liveFields().some((f) => f.model === 'county-growth-score')).toBe(false);
    // The plain ratios and growth rates are not modelled: they show.
    expect(screenable('county').map((f) => f.id)).toEqual(expect.arrayContaining(['rent_to_income', 'home_value_to_income', 'jobs_growth_yearly', 'gdp_growth_yearly']));
  });
});

describe('demographics', () => {
  // Race, national origin, familial status and disability are protected under the Fair Housing Act: shown on a
  // datasheet, never a filter or a ranking (screen_places, rank_within).
  const PROTECTED = ['pct_hispanic', 'pct_white_nh', 'pct_black_nh', 'pct_asian_nh', 'pct_other_race_nh', 'pct_foreign_born', 'pct_other_language', 'pct_limited_english_hh', 'pct_with_children', 'pct_single_parent', 'pct_married_couple', 'pct_family_households', 'pct_disability', 'pct_veterans'];
  it('loads every demographic at every level, with ACS provenance', () => {
    for (const id of [...PROTECTED, 'pct_under_5', 'pct_18_34', 'pct_35_64', 'pct_75_plus', 'pct_living_alone', 'pct_65_living_alone', 'pct_moved_past_year', 'pct_moved_from_other_state', 'pct_less_than_hs', 'pct_hs_only', 'pct_some_college', 'pct_bachelors_only', 'pct_graduate_degree', 'pct_uninsured', 'pct_broadband', 'pct_no_computer', 'median_earnings', 'median_renter_income', 'median_owner_income', 'pct_income_under_25k', 'pct_income_25_50k', 'pct_income_50_100k', 'pct_income_100_150k', 'pct_income_150k_plus', 'pct_0_1_bedroom', 'pct_2_bedroom', 'pct_3_bedroom', 'pct_4plus_bedroom', 'median_year_moved_in', 'median_year_moved_in_renter', 'pct_value_under_200k', 'pct_value_200_300k', 'pct_value_300_500k', 'pct_value_500k_1m', 'pct_value_1m_plus', 'pct_rent_under_1000', 'pct_rent_1000_1500', 'pct_rent_1500_2000', 'pct_rent_2000_plus']) {
      const f = catalog.fields.find((x) => x.id === id);
      expect(f, id).toBeDefined();
      expect(f!.source).toBe('acs5');
      expect(f!.levels).toEqual(['us', 'region', 'state', 'metro', 'county', 'town', 'zip', 'tract']);
    }
  });
  it('never screens or ranks by race, origin, family status or disability', async () => {
    for (const lv of ['town', 'county', 'zip', 'tract'] as const) expect(screenable(lv).map((f) => f.id).filter((id) => PROTECTED.includes(id))).toEqual([]);
    for (const f of catalog.fields.filter((x) => x.section === 'origin')) expect(f.screen, f.id).toBeFalsy();
    await expect(screenPlaces(data(), { filters: [{ field: 'pct_hispanic', min: 10 }] })).rejects.toMatchObject({ code: 'bad_input' });
    await expect(rankWithin(data(), 'pa/philadelphia', { level: 'tract', field: 'pct_black_nh' })).rejects.toThrow(/can't rank/);
    // The datasheet still shows them, with source and margin.
    const v = valuesOf(await getPlace(data(), 'pa/philadelphia'));
    expect(v.get('pct_hispanic')).toMatchObject({ display: '16.1%', moeDisplay: '±0.1 pts', source: 'acs5', vintage: '2020-2024' });
  });
  it('groups them in their own datasheet sections', async () => {
    const sheet = await getPlace(data(), 'pa/philadelphia');
    expect(sheet.sections.map((s) => s.id).slice(0, 5)).toEqual(['people', 'origin', 'households', 'education', 'health']);
    expect(sheet.sections.find((s) => s.id === 'households')!.values.map((x) => x.field)).toEqual(
      expect.arrayContaining(['pct_living_alone', 'pct_with_children', 'pct_moved_past_year', 'pct_moved_from_other_state']),
    );
    expect(sheet.sections.find((s) => s.id === 'education')!.values[0].field).toBe('pct_bachelors_plus');
  });
});

describe('ZIP and tract labels', () => {
  it('says which town a ZIP or tract is in', async () => {
    const { refOf } = await import('./values.js');
    const ref = refOf({ t: 'zip/15213', n: 'ZIP 15213', p: ['county/42003', 'pa', 'region/northeast', 'us'], w: 'Pittsburgh', v: {} }, 'zip');
    expect(ref.area).toBe('Pittsburgh');
    expect(ref.qualifier).toBe('Pittsburgh, Pennsylvania');
    const plain = refOf({ t: 'county/42003', n: 'Allegheny County', p: ['pa', 'us'], v: {} }, 'county');
    expect(plain.area).toBeUndefined();
    expect(plain.qualifier).toBe('Pennsylvania');
  });
});
