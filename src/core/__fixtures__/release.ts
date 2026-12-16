// A tiny data release for tests: Pennsylvania, two metro areas, two counties, three towns, five tracts. The figures
// are shaped like the real ones but are FIXTURES for tests, not published data.
import type { AdjacencyShard, Release, ScreenIndex, SearchIndex, SeriesShard, TableShard } from '../types.js';

const R = 'fixture-2026-11-21';
const acs = { source: 'acs5', vintage: '2020-2024' };
const pep = { source: 'pep', vintage: '2025' };
const bps = { source: 'bps', vintage: '2016-2025' };
const der = { source: 'derived', vintage: '2016-2025' };
const ACS_FIELDS = ['median_gross_rent', 'median_household_income', 'median_home_value', 'pct_renter', 'pct_owner', 'pct_65_plus', 'median_age', 'poverty_rate', 'pct_rent_burden_30', 'pct_rent_burden_50', 'renter_households', 'pct_built_2000_later', 'housing_units', 'households', 'pct_living_alone', 'pct_with_children', 'pct_married_couple', 'pct_single_parent', 'pct_hispanic', 'pct_moved_past_year'];
const fieldsAcs = Object.fromEntries(ACS_FIELDS.map((f) => [f, acs]));
const lodes = { source: 'lodes', vintage: '2024' };
const placeFields = { ...fieldsAcs, population: pep, permits_units_10yr: bps, permits_units_5plus_10yr: bps, permits_pct_5plus_10yr: der, jobs: lodes, pct_jobs_high_wage: lodes, jobs_per_resident: { source: 'derived', vintage: '2024' } };
const tractFields = { ...fieldsAcs, population: acs };
const metroFields = { ...placeFields, gdp: { source: 'bea', vintage: '2024' }, gdp_growth_yearly: { source: 'derived', vintage: '2019-2024' } };
const SUMMED = (n: number, src: string) => `Summed from the metro's ${n} counties (${src}).`;

const us: TableShard = {
  level: 'us',
  shard: 'us',
  release: R,
  fields: placeFields,
  rows: [
    { t: 'us', n: 'United States', k: 'nation', p: [], v: { population: 340110988, median_gross_rent: 1487, median_household_income: 80734, median_home_value: 332700, pct_renter: 34.8, pct_owner: 65.2, pct_65_plus: 17.7 } },
    { t: 'region/northeast', n: 'Northeast region', k: 'region', p: ['us'], v: { population: 57832935, median_gross_rent: 1520 } },
  ],
};
const states: TableShard = {
  level: 'state',
  shard: 'state',
  release: R,
  fields: placeFields,
  rows: [
    {
      t: 'pa',
      n: 'Pennsylvania',
      k: 'state',
      p: ['region/northeast', 'us'],
      v: { population: 13059432, median_gross_rent: 1209, median_household_income: 77971, median_home_value: 254500, pct_renter: 30.9, pct_owner: 69.1, pct_65_plus: 19.9, pct_rent_burden_30: 47.6, jobs: 5957234, pct_jobs_high_wage: 59.9, pct_living_alone: [29.9, 0.2], pct_with_children: [26.4, 0.2] },
    },
  ],
};
const counties: TableShard = {
  level: 'county',
  shard: '42',
  release: R,
  fields: placeFields,
  rows: [
    { t: 'county/42101', n: 'Philadelphia County', k: 'county', p: ['pa', 'region/northeast', 'us'], v: { population: 1574281, median_gross_rent: [1397, 9], median_household_income: [61953, 512], pct_renter: [48.2, 0.4] } },
    { t: 'county/42003', n: 'Allegheny County', k: 'county', p: ['pa', 'region/northeast', 'us'], v: { population: 1224825, median_gross_rent: [1150, 10] } },
  ],
};
const metros: TableShard = {
  level: 'metro',
  shard: 'metro',
  release: R,
  fields: metroFields,
  rows: [
    {
      t: 'metro/philadelphia-camden-wilmington',
      n: 'Philadelphia-Camden-Wilmington, PA-NJ-DE-MD',
      k: 'metro',
      p: ['us'],
      lat: 39.895,
      lon: -75.312,
      a: 4603.2,
      v: { population: 6329118, median_gross_rent: [1428, 7], median_household_income: [90420, 380], pct_renter: [31.7, 0.2], jobs: 2901000, pct_jobs_high_wage: 63.1, jobs_per_resident: 0.46, gdp: 582085786000, gdp_growth_yearly: null },
      m: { gdp_growth_yearly: 'not_loaded' },
      x: {
        jobs: SUMMED(11, 'LEHD LODES, jobs by workplace'),
        gdp: SUMMED(11, 'BEA county accounts'),
        gdp_growth_yearly: 'BEA publishes real GDP for metro areas only through its API; chained dollars do not add up across counties, so this release does not sum them.',
      },
    },
    { t: 'metro/pittsburgh', n: 'Pittsburgh, PA', k: 'metro', p: ['us'], lat: 40.434, lon: -79.831, a: 5282.6, v: { population: 2421992, median_gross_rent: [1032, 8], median_household_income: [74270, 520], pct_renter: [30.2, 0.3] } },
  ],
};
const towns: TableShard = {
  level: 'town',
  shard: '42',
  release: R,
  fields: placeFields,
  rows: [
    {
      t: 'pa/philadelphia',
      n: 'Philadelphia',
      k: 'city',
      p: ['county/42101', 'pa', 'region/northeast', 'us'],
      lat: 40.0094,
      lon: -75.1333,
      a: 134.4,
      v: {
        population: 1574281,
        jobs: 762502,
        pct_jobs_high_wage: 64.5,
        jobs_per_resident: 0.48,
        median_gross_rent: [1397, 9],
        median_household_income: [61953, 512],
        median_home_value: [243100, 1300],
        pct_renter: [48.2, 0.4],
        pct_owner: [51.8, 0.4],
        pct_65_plus: [14.7, 0.1],
        median_age: [35.3, 0.1],
        pct_rent_burden_30: [48.7, 0.6],
        pct_rent_burden_50: [27.5, 0.5],
        renter_households: [327500, 2500],
        pct_built_2000_later: [9.7, 0.2],
        permits_units_10yr: 59564,
        permits_units_5plus_10yr: 51686,
        permits_pct_5plus_10yr: 86.8,
        poverty_rate: null,
        pct_living_alone: [38.4, 0.5],
        pct_with_children: [24.1, 0.4],
        pct_married_couple: [28.3, 0.5],
        pct_single_parent: [8.9, 0.3],
        pct_hispanic: [16.1, 0.1],
        pct_moved_past_year: [13.2, 0.4],
      },
      m: { poverty_rate: 'suppressed' },
    },
    { t: 'pa/pittsburgh', n: 'Pittsburgh', k: 'city', p: ['county/42003', 'pa', 'region/northeast', 'us'], v: { population: 307632, median_gross_rent: [1261, 18], pct_renter: [52.1, 1.1], median_household_income: [65742, 1200] } },
    { t: 'pa/scranton', n: 'Scranton', k: 'city', p: ['county/42069', 'pa', 'region/northeast', 'us'], v: { population: 75514, permits_units_10yr: 9, permits_units_5plus_10yr: 0, permits_pct_5plus_10yr: 0, median_gross_rent: [905, 25] } },
  ],
};
const tracts: TableShard = {
  level: 'tract',
  shard: '42101',
  release: R,
  fields: tractFields,
  rows: [
    { t: 'tract/42101000500', n: 'Tract 5', k: 'tract', p: ['pa/philadelphia', 'county/42101', 'pa', 'region/northeast', 'us'], lat: 39.952, lon: -75.158, a: 0.166, v: { population: [3395, 410], median_gross_rent: [1884, 145], pct_renter: [95.5, 3.1], median_household_income: [69677, 19000] } },
    { t: 'tract/42101000401', n: 'Tract 4.01', k: 'tract', p: ['pa/philadelphia', 'county/42101', 'pa', 'region/northeast', 'us'], v: { population: [2510, 300], median_gross_rent: [1293, 120], pct_renter: [60.0, 5.0], median_household_income: [52000, 9000] } },
    { t: 'tract/42101000403', n: 'Tract 4.03', k: 'tract', p: ['pa/philadelphia', 'county/42101', 'pa', 'region/northeast', 'us'], v: { population: [2100, 280], median_gross_rent: [1350, 600], pct_renter: [35.9, 6.0] } },
    { t: 'tract/42101980100', n: 'Tract 9801', k: 'tract', f: ['special_use'], p: ['pa/philadelphia', 'county/42101', 'pa', 'region/northeast', 'us'], v: { population: [40, 30], pct_renter: [6.2, 9.0], median_gross_rent: null } },
    { t: 'tract/42101000600', n: 'Tract 6', k: 'tract', p: ['pa/philadelphia', 'county/42101', 'pa', 'region/northeast', 'us'], v: { population: [310, 90], pct_renter: [99.1, 1.0], median_gross_rent: [2900, 600] } },
  ],
};
const adj: AdjacencyShard = {
  county: '42101',
  release: R,
  pairs: [
    ['tract/42101000500', 'tract/42101000401'],
    ['tract/42101000500', 'tract/42101000403'],
    ['tract/42101000500', 'tract/42101980100'],
    ['tract/42101000401', 'tract/42101000600'],
  ],
};
const ACS_W = ['2005-2009', '2010-2014', '2015-2019', '2020-2024'];
const PERMIT_YEARS = ['2016', '2017', '2018', '2019', '2020', '2021', '2022', '2023', '2024', '2025'];
const townSeries: SeriesShard = {
  level: 'town',
  shard: '42',
  release: R,
  fields: { median_gross_rent: { source: 'acs5', labels: ACS_W }, population: { source: 'pep', labels: ['2020', '2021', '2022', '2023', '2024', '2025'] }, permits_units: { source: 'bps', labels: PERMIT_YEARS } },
  rows: {
    'pa/philadelphia': {
      median_gross_rent: [801, 934, 1062, 1397],
      population: [1600737, 1589623, 1572392, 1566883, 1569700, 1574281],
      permits_units: [3175, 3389, 3239, 4566, 5665, 26116, 3223, 3863, 2962, 3366],
    },
  },
};
const release: Release = {
  id: R,
  built: '2026-11-21T00:00:00Z',
  vintages: { acs5: '2020-2024', pep: '2025', bps: '2025' },
  counts: { state: 1, metro: 2, county: 2, town: 3, tract: 5 },
  cpi: { '2009': 214.537, '2014': 236.736, '2019': 255.657, '2024': 313.689 },
};
const search: SearchIndex = {
  release: R,
  rows: [
    ['pa', 'Pennsylvania', 'state', '', 13059432],
    ['county/42101', 'Philadelphia County', 'county', 'Pennsylvania', 1574281],
    ['county/42003', 'Allegheny County', 'county', 'Pennsylvania', 1224825],
    ['pa/philadelphia', 'Philadelphia', 'town', 'Pennsylvania', 1574281],
    ['pa/pittsburgh', 'Pittsburgh', 'town', 'Pennsylvania', 307632],
    ['pa/scranton', 'Scranton', 'town', 'Pennsylvania', 75514],
    ['pa/new-philadelphia', 'New Philadelphia', 'town', 'Pennsylvania', 1062],
    ['pa/mt-lebanon', 'Mount Lebanon Township', 'town', 'Pennsylvania', 33370],
    ['metro/philadelphia-camden-wilmington', 'Philadelphia-Camden-Wilmington, PA-NJ-DE-MD', 'metro', 'Metro area', 6329118],
    ['metro/pittsburgh', 'Pittsburgh, PA', 'metro', 'Metro area', 2421992],
  ],
};
const screenMetro: ScreenIndex = {
  level: 'metro',
  release: R,
  fields: ['population', 'median_gross_rent'],
  prov: { population: pep, median_gross_rent: acs },
  rows: [
    ['metro/philadelphia-camden-wilmington', 'Philadelphia-Camden-Wilmington, PA-NJ-DE-MD', 'pa-nj-de-md', 6329118, 1428],
    ['metro/pittsburgh', 'Pittsburgh, PA', 'pa', 2421992, 1032],
  ],
};
const screenTown: ScreenIndex = {
  level: 'town',
  release: R,
  fields: ['population', 'median_gross_rent', 'median_household_income', 'permits_units_10yr', 'permits_pct_5plus_10yr'],
  prov: { population: pep, median_gross_rent: acs, median_household_income: acs, permits_units_10yr: bps, permits_pct_5plus_10yr: der },
  rows: [
    ['pa/philadelphia', 'Philadelphia', 'pa', 1574281, 1397, 61953, 59564, 86.8],
    ['pa/pittsburgh', 'Pittsburgh', 'pa', 307632, 1261, 65742, 5200, 61.0],
    ['pa/scranton', 'Scranton', 'pa', 75514, 905, 47000, 9, 0],
    ['pa/erie', 'Erie', 'pa', 91838, 850, 45000, 92, 12.0],
    ['pa/state-college', 'State College', 'pa', 40000, 1300, 30000, null, null],
  ],
};

export const FIXTURE: Record<string, unknown> = {
  release,
  search,
  'screen/town': screenTown,
  'screen/metro': screenMetro,
  'table/us': us,
  'table/state': states,
  'table/metro': metros,
  'table/county/42': counties,
  'table/town/42': towns,
  'table/tract/42101': tracts,
  'adj/42101': adj,
  'within/42': { state: 'pa', release: R, within: { 'pa/philadelphia': { tract: tracts.rows.map((r) => r.t) }, 'county/42101': { town: ['pa/philadelphia'] } } },
  'series/town/42': townSeries,
  'within/metro/philadelphia-camden-wilmington': {
    metro: 'metro/philadelphia-camden-wilmington',
    release: R,
    within: { 'metro/philadelphia-camden-wilmington': { county: ['county/42101'], town: ['pa/philadelphia'], tract: tracts.rows.map((r) => r.t) } },
  },
  'within/metro/pittsburgh': { metro: 'metro/pittsburgh', release: R, within: { 'metro/pittsburgh': { county: ['county/42003'], town: ['pa/pittsburgh'] } } },
};
