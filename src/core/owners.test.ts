import { describe, expect, it } from 'vitest';
import { FIXTURE } from './__fixtures__/release.js';
import { catalog, fieldsAt, liveFields, methodApproved, screenable } from './catalog.js';
import { OWNERS_METHOD, topOwners } from './owners.js';
import { getPlace } from './place.js';
import { MemorySource } from './source-node.js';
import type { OwnersFile } from './types.js';
import { Data } from './values.js';

// A made-up owners file, shaped like pipeline/realinsights/release/owners.py writes it. FIXTURES, not published data.
const PHL: OwnersFile = {
  release: 'fixture-2026-11-21',
  county: 'county/42101',
  source: 'phl_parcels',
  vintage: '2026-12',
  tiers: [10, 100],
  window: '2025-07 to 2026-06',
  since: '2021-01 to 2026-06',
  lists: {
    'county/42101': [
      { name: 'EXAMPLE HOMES LLC', kind: 'company', parcels: 420, homes_1to4: 410, names: 6, bought_12m: 12, bought_since2021: 150, tier: 2 },
      { name: 'SAMPLE RENTALS LP', kind: 'company', parcels: 35, homes_1to4: 35, names: 1, bought_12m: 0, bought_since2021: 4, tier: 1 },
      // A person who slipped into a file must never be named.
      { name: 'DOE JANE', kind: 'person', parcels: 30, homes_1to4: 30, names: 1, bought_12m: 0, bought_since2021: 0, tier: 1 },
    ],
    'pa/philadelphia': [{ name: 'EXAMPLE HOMES LLC', kind: 'company', parcels: 420, homes_1to4: 410, names: 6, bought_12m: 12, bought_since2021: 150, tier: 2 }],
  },
  summary: { groups: 2, groups_100: 1, parcels: 455 },
  notes: ['Owners are grouped when their names match apart from legal form.'],
};
const ALLEGHENY: OwnersFile = { ...PHL, county: 'county/42003', source: 'allegheny_parcels', lists: {}, notes: ['Allegheny County leaves owner names out of its open data.'] };
const data = () => new Data(new MemorySource({ ...FIXTURE, 'owners/42101': PHL, 'owners/42003': ALLEGHENY }));
const ownership = catalog.fields.filter((f) => f.section === 'ownership');

describe('ownership and buyers', () => {
  it('is in the catalog, every field tied to the method', () => {
    expect(ownership.length).toBeGreaterThan(10);
    for (const f of ownership) {
      expect(f.model, f.id).toBe(OWNERS_METHOD);
      expect(f.levels, f.id).toEqual(['county', 'town', 'zip', 'tract']);
      if (f.unit === 'pct') expect(f.base, `${f.id} needs a base for thin data`).toBeTruthy();
    }
    expect(catalog.methods.find((m) => m.id === OWNERS_METHOD)).toBeTruthy();
  });

  it('is live now that the author approved the method', async () => {
    expect(methodApproved(OWNERS_METHOD)).toBe(true);
    for (const lv of ['county', 'town', 'zip', 'tract'] as const) expect(fieldsAt(lv).some((f) => f.section === 'ownership')).toBe(true);
    expect(screenable('zip').map((f) => f.id)).toContain('own_inst_buyer_share_12m');
    expect(liveFields().some((f) => f.model === OWNERS_METHOD)).toBe(true);
    // Places the release has no parcel records for leave the whole section out.
    const sheet = await getPlace(data(), 'county/42101');
    expect(sheet.sections.some((s) => s.id === 'ownership')).toBe(false);
    expect((await topOwners(data(), 'county/42101')).owners?.length).toBe(2);
  });

  it('never names a person', async () => {
    const r = await topOwners(data(), 'county/42101', { limit: 100 });
    expect(r.owners?.map((o) => o.name)).not.toContain('DOE JANE');
    expect(r.owners?.every((o) => o.name !== 'DOE JANE')).toBe(true);
  });

  it('lists the largest institutional owners with their source, once approved', async () => {
    const r = await topOwners(data(), 'county/42101', { approved: true });
    expect(r).toMatchObject({ county: 'county/42101', source: 'phl_parcels', vintage: '2026-12', tiers: [10, 100] });
    expect(r.owners?.map((o) => [o.rank, o.name, o.parcels, o.large])).toEqual([
      [1, 'EXAMPLE HOMES LLC', 420, true],
      [2, 'SAMPLE RENTALS LP', 35, false],
    ]);
    expect((await topOwners(data(), 'county/42101', { approved: true, limit: 1 })).owners).toHaveLength(1);
  });

  it('says when a county publishes no owner names, and lists only for counties and towns', async () => {
    const r = await topOwners(data(), 'county/42003', { approved: true });
    expect(r.owners).toBeNull();
    expect(r.notes.join(' ')).toMatch(/owner names/);
    await expect(topOwners(data(), 'tract/42101000500', { approved: true })).rejects.toMatchObject({ code: 'bad_input' });
  });
});
