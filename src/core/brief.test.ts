import { describe, expect, it } from 'vitest';
import { FIXTURE } from './__fixtures__/release.js';
import { buildBrief, checkBrief, decodeTicket, SLOTS } from './brief.js';
import { MemorySource } from './source-node.js';
import { Data } from './values.js';

const data = () => new Data(new MemorySource(FIXTURE));
const fill = (doc: string) => doc.replace(/\[RESEARCH SLOT ([a-z]+):[^\]]*\]/g, (_, id) => `Findings for ${id}: see the list (OPEN where nothing was found).`);

describe('market brief', () => {
  it('pre-fills section 1 with sourced lines and returns a ticket', async () => {
    const b = await buildBrief(data(), 'pa/philadelphia', { deal_stage: 'scouting' });
    expect(b.document).toMatch(/^# Market brief: Philadelphia, Pennsylvania/);
    expect(b.document).toContain('- Median rent: $1,397 a month (±$9). Census ACS 5-year, 2020–2024. Pennsylvania: $1,209.');
    expect(b.document).toContain('- Poverty rate: not available.');
    expect(decodeTicket(b.ticket)).toMatchObject({ place: 'pa/philadelphia', release: 'fixture-2026-11-21' });
    expect(b.slots.map((s) => s.id)).toEqual(SLOTS.map((s) => s.id));
  });
  it('accepts a finished brief and rejects one whose server numbers were changed', async () => {
    const b = await buildBrief(data(), 'pa/philadelphia');
    const good = await checkBrief(data(), b.ticket, fill(b.document), [{ slot: 'incentives', row: 'opportunity zone', fact: 'Part of the city is in an Opportunity Zone.', label: 'CONFIRMED', source_url: 'https://example.gov/oz', checked_on: '2026-11-21' }]);
    expect(good).toMatchObject({ ok: true, errors: [] });
    const edited = fill(b.document).replace('$1,397 a month', '$1,450 a month');
    const bad = await checkBrief(data(), b.ticket, edited, [{ slot: 'comps', row: 'rent comps', fact: 'A comp', label: 'DOCUMENTED', checked_on: '2026-11-21' }]);
    expect(bad.ok).toBe(false);
    expect(bad.errors.join(' ')).toMatch(/Section 1 line changed or missing: "Median rent/);
    expect(bad.errors.join(' ')).toMatch(/Finding 1 \(DOCUMENTED\): needs a source link/);
    const unfilled = await checkBrief(data(), b.ticket, b.document);
    expect(unfilled.errors.join(' ')).toMatch(/Research slots still unfilled: incentives, planning, comps, pipeline, takeaways/);
  });
});
