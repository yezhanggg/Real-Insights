import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DealError, mortgageConstant, sketch } from './deal.js';
import { dealXlsx } from './model.js';

describe('deal sketch', () => {
  it('forward: rents → NOI → the loan the income supports, capped by loan-to-cost', () => {
    const d = sketch({ mode: 'forward', units: { value: 24, origin: 'yours' }, costPerUnit: { value: 250000, origin: 'yours' }, rent: { value: 1397, origin: 'sourced', source: 'Census ACS 5-year, 2020-2024' } });
    const L = Object.fromEntries(d.lines.map((l) => [l.key, l.value]));
    expect(L.gpr).toBe(24 * 1397 * 12);
    expect(L.noi).toBeCloseTo(24 * 1397 * 12 * 0.95 * 0.6, 6);
    expect(L.k).toBeCloseTo(mortgageConstant(0.065, 30), 10);
    expect(L.loan).toBeCloseTo(Math.min(L.noi / 1.25 / L.k, 0.65 * 6_000_000), 6);
    expect(L.equity).toBeCloseTo(6_000_000 - L.loan, 6);
    expect(d.inputs.find((i) => i.key === 'rent')).toMatchObject({ origin: 'sourced', display: '$1,397' });
    expect(d.inputs.find((i) => i.key === 'vacancy')).toMatchObject({ origin: 'starting', display: '5.0%' });
    expect(d.notes.join(' ')).toMatch(/starting value/);
  });
  it('reverse: needs your cap rate, and the value is NOI over it', () => {
    expect(() => sketch({ mode: 'reverse', rentRoll: [{ type: '1 bed', units: 10, rent: 1200 }] })).toThrow(DealError);
    const d = sketch({ mode: 'reverse', rentRoll: [{ type: '1 bed', units: 10, rent: 1200 }, { type: '2 bed', units: 6, rent: 1600 }], capRate: { value: 0.065, origin: 'yours' } });
    const L = Object.fromEntries(d.lines.map((l) => [l.key, l.value]));
    expect(L.value).toBeCloseTo(L.noi / 0.065, 6);
    expect(L.perUnit).toBeCloseTo(L.value / 16, 6);
  });
  it('writes an xlsx (a zip with a workbook that recalculates on open)', () => {
    const d = sketch({ mode: 'forward', units: { value: 24, origin: 'yours' }, costPerUnit: { value: 250000, origin: 'yours' }, rent: { value: 1397, origin: 'yours' }, capRate: { value: 0.06, origin: 'yours' } });
    const bytes = dealXlsx(d, '2026-11-21');
    expect([bytes[0], bytes[1]]).toEqual([0x50, 0x4b]);
    const text = new TextDecoder().decode(bytes);
    expect(text).toContain('fullCalcOnLoad="1"');
    expect(text).toContain('<f>MIN(B12,B14)</f>');
    if (process.env.WRITE_XLSX) writeFileSync(process.env.WRITE_XLSX, bytes);
  });
});

describe('deal sketch without a cost', () => {
  it('shows what the rents support and asks for the cost', () => {
    const d = sketch({ mode: 'forward', units: { value: 24, origin: 'yours' }, rent: { value: 1397, origin: 'yours' } });
    expect(d.lines.map((l) => l.key)).toEqual(['gpr', 'vacancy', 'egi', 'opex', 'noi', 'k', 'byDscr']);
    expect(d.notes.join(' ')).toMatch(/Add your all-in cost/);
    expect(dealXlsx(d).length).toBeGreaterThan(1000);
  });
});
