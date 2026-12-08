// Deal sketch: the first pass at whether a building pencils, with every line's formula in words.
//   forward  — new construction: what local rents carry, the loan they support, and the equity or gap left.
//   reverse  — an acquisition: what a rent roll supports, its value at your cap rate, the loan, the most to pay.
// Every input is labeled: yours (typed in), sourced (a published value, with its source and year), or a starting value
// (a placeholder to replace). Nothing here is advice; a sketch is a conversation starter, not an underwriting.

export type Origin = 'yours' | 'sourced' | 'starting';
export interface DealInput<T = number> {
  value: T;
  origin: Origin;
  /** For sourced inputs: "Census ACS 5-year, 2020-2024, Philadelphia". */
  source?: string;
}
export interface RentRow {
  type: string;
  units: number;
  rent: number;
  source?: string;
}
export interface DealInputs {
  mode: 'forward' | 'reverse';
  title?: string;
  place?: string;
  /** Forward: homes to build, all-in cost a home, monthly rent a home. */
  units?: DealInput;
  costPerUnit?: DealInput;
  rent?: DealInput;
  /** Reverse: the rent roll, and your cap rate (decimal). */
  rentRoll?: RentRow[];
  capRate?: DealInput;
  vacancy?: DealInput;
  otherIncomeMonthly?: DealInput;
  /** Operating cost as a share of effective gross income. */
  expenseRatio?: DealInput;
  rate?: DealInput;
  amortYears?: DealInput;
  dscr?: DealInput;
  /** Forward: loan-to-cost cap. Reverse: loan-to-value cap. */
  leverage?: DealInput;
}

/** Placeholders a person should replace with their own; each is labeled "starting value" wherever it shows. */
export const STARTING: Record<string, number> = { vacancy: 0.05, otherIncomeMonthly: 0, expenseRatio: 0.4, rate: 0.065, amortYears: 30, dscr: 1.25, leverage: 0.65 };

export interface Line {
  key: string;
  label: string;
  value: number;
  display: string;
  formula: string;
}
export interface DealResult {
  mode: 'forward' | 'reverse';
  title: string;
  place?: string;
  inputs: { key: string; label: string; value: number; display: string; origin: Origin; source?: string }[];
  rentRoll: RentRow[];
  lines: Line[];
  /** The handful of numbers a reader looks at first. */
  headline: Line[];
  notes: string[];
}

export const usd = (v: number) => `${v < 0 ? '−' : ''}$${Math.round(Math.abs(v)).toLocaleString('en-US')}`;
export const pct = (v: number, d = 1) => `${(v * 100).toFixed(d)}%`;
const x2 = (v: number) => `${v.toFixed(2)}×`;

/** Debt service a year on $1 of loan: 12 × the monthly payment of a fully amortizing loan. */
export function mortgageConstant(rate: number, years: number): number {
  const r = rate / 12;
  const n = years * 12;
  return r === 0 ? 12 / n : (12 * r) / (1 - (1 + r) ** -n);
}

const LABELS: Record<string, string> = {
  units: 'Homes',
  costPerUnit: 'All-in cost a home',
  rent: 'Monthly rent a home',
  capRate: 'Cap rate',
  vacancy: 'Vacancy and credit loss',
  otherIncomeMonthly: 'Other income a month (parking, laundry…)',
  expenseRatio: 'Operating cost, share of income',
  rate: 'Loan interest rate',
  amortYears: 'Amortization (years)',
  dscr: 'Debt service coverage required',
  leverage: 'Most the loan can be (share)',
};
const SHOW: Record<string, (v: number) => string> = {
  units: (v) => v.toLocaleString('en-US'),
  costPerUnit: usd,
  rent: usd,
  capRate: (v) => pct(v, 2),
  vacancy: (v) => pct(v),
  otherIncomeMonthly: usd,
  expenseRatio: (v) => pct(v),
  rate: (v) => pct(v, 2),
  amortYears: (v) => String(v),
  dscr: x2,
  leverage: (v) => pct(v),
};

export class DealError extends Error {}

export function sketch(i: DealInputs): DealResult {
  const get = (k: keyof DealInputs, required = false): DealInput => {
    const v = i[k] as DealInput | undefined;
    if (v && Number.isFinite(v.value)) return v;
    if (k in STARTING) return { value: STARTING[k], origin: 'starting' };
    if (required) throw new DealError(`${LABELS[k] ?? k} is needed.`);
    return { value: 0, origin: 'starting' };
  };
  const forward = i.mode === 'forward';
  const inputKeys = forward
    ? (['units', 'costPerUnit', 'rent', 'vacancy', 'otherIncomeMonthly', 'expenseRatio', 'rate', 'amortYears', 'dscr', 'leverage', ...(i.capRate ? ['capRate'] : [])] as const)
    : (['capRate', 'vacancy', 'otherIncomeMonthly', 'expenseRatio', 'rate', 'amortYears', 'dscr', 'leverage'] as const);
  const vals: Record<string, DealInput> = {};
  for (const k of inputKeys) {
    // Without a cost, a forward sketch still shows what the rents support; the cost-dependent lines wait for it.
    if (k === 'costPerUnit' && !(i.costPerUnit && Number.isFinite(i.costPerUnit.value))) continue;
    vals[k] = get(k as keyof DealInputs, ['units', 'rent', 'capRate'].includes(k) && (forward ? k !== 'capRate' : k === 'capRate'));
  }
  const v = (k: string) => vals[k].value;
  if (v('amortYears') < 1 || v('amortYears') > 40) throw new DealError('Amortization must be 1–40 years.');
  if (v('dscr') < 1 || v('dscr') > 3) throw new DealError('Debt service coverage must be 1.00–3.00.');
  for (const k of ['vacancy', 'expenseRatio', 'leverage']) if (v(k) < 0 || v(k) >= 1) throw new DealError(`${LABELS[k]} must be a share between 0 and 1.`);

  const roll: RentRow[] = forward ? [{ type: 'All homes', units: v('units'), rent: v('rent') }] : (i.rentRoll ?? []).filter((r) => r.units > 0 && r.rent > 0);
  if (!roll.length) throw new DealError('The rent roll is empty.');
  if (!forward && v('capRate') <= 0) throw new DealError('A cap rate is needed (yours: the sketch does not set one).');

  const homes = roll.reduce((s, r) => s + r.units, 0);
  const gpr = roll.reduce((s, r) => s + r.units * r.rent * 12, 0);
  const loss = gpr * v('vacancy');
  const other = v('otherIncomeMonthly') * 12;
  const egi = gpr - loss + other;
  const opex = egi * v('expenseRatio');
  const noi = egi - opex;
  const k = mortgageConstant(v('rate'), v('amortYears'));
  const byDscr = noi / v('dscr') / k;
  const L = (key: string, label: string, value: number, display: string, formula: string): Line => ({ key, label, value, display, formula });
  const lines: Line[] = [
    L('gpr', 'Gross potential rent, a year', gpr, usd(gpr), forward ? `${homes.toLocaleString('en-US')} homes × ${usd(v('rent'))} × 12` : `rent roll: ${roll.map((r) => `${r.units} × ${usd(r.rent)}`).join(' + ')}, × 12`),
    L('vacancy', 'Vacancy and credit loss', -loss, usd(-loss), `${pct(v('vacancy'))} of gross potential rent`),
    ...(other ? [L('other', 'Other income', other, usd(other), `${usd(v('otherIncomeMonthly'))} a month × 12`)] : []),
    L('egi', 'Effective gross income', egi, usd(egi), 'gross potential rent − vacancy + other income'),
    L('opex', 'Operating cost', -opex, usd(-opex), `${pct(v('expenseRatio'))} of effective gross income`),
    L('noi', 'Net operating income (NOI)', noi, usd(noi), 'effective gross income − operating cost'),
    L('k', 'Debt service on $1 of loan, a year', k, k.toFixed(4), `${pct(v('rate'), 2)} interest, ${v('amortYears')}-year amortization, monthly payments`),
    L('byDscr', 'Loan the income supports', byDscr, usd(byDscr), `NOI ÷ ${x2(v('dscr'))} coverage ÷ ${k.toFixed(4)}`),
  ];
  const headline: Line[] = [];
  const notes = ['A first pass with simple assumptions; it leaves out taxes on sale, reserves schedules, lease-up, and financing fees.'];
  if (forward && !vals.costPerUnit) {
    headline.push(...lines.filter((l) => ['gpr', 'noi', 'byDscr'].includes(l.key)));
    notes.push('Add your all-in cost a home to see the loan, the equity needed and the yield on cost.');
  } else if (forward) {
    const cost = homes * v('costPerUnit');
    const byLtc = cost * v('leverage');
    const loan = Math.min(byDscr, byLtc);
    const equity = cost - loan;
    const yoc = noi / cost;
    lines.push(
      L('cost', 'Total cost', cost, usd(cost), `${homes.toLocaleString('en-US')} homes × ${usd(v('costPerUnit'))}`),
      L('byLeverage', 'Loan at the loan-to-cost cap', byLtc, usd(byLtc), `${pct(v('leverage'))} × total cost`),
      L('loan', 'Loan', loan, usd(loan), `the smaller of the two: ${byDscr <= byLtc ? 'the income sets it' : 'the loan-to-cost cap sets it'}`),
      L('equity', 'Equity and other money needed', equity, usd(equity), 'total cost − loan'),
      L('equityShare', 'Equity share of cost', equity / cost, pct(equity / cost), 'equity ÷ total cost'),
      L('yoc', 'Yield on cost', yoc, pct(yoc, 2), 'NOI ÷ total cost'),
    );
    if (vals.capRate) {
      const value = noi / v('capRate');
      lines.push(L('value', 'Value when finished, at your cap rate', value, usd(value), `NOI ÷ ${pct(v('capRate'), 2)}`), L('margin', 'Value minus cost', value - cost, usd(value - cost), 'value − total cost'));
    }
    headline.push(...lines.filter((l) => ['noi', 'loan', 'equity', 'yoc', 'margin'].includes(l.key)));
    if (equity / cost > 0.5) notes.push('The income supports less than half the cost: the rest would have to come from equity, subsidy or a lower cost.');
  } else {
    const value = noi / v('capRate');
    const byLtv = value * v('leverage');
    const loan = Math.min(byDscr, byLtv);
    lines.push(
      L('value', 'Value at your cap rate', value, usd(value), `NOI ÷ ${pct(v('capRate'), 2)}`),
      L('perUnit', 'Value a home', value / homes, usd(value / homes), `value ÷ ${homes.toLocaleString('en-US')} homes`),
      L('byLeverage', 'Loan at the loan-to-value cap', byLtv, usd(byLtv), `${pct(v('leverage'))} × value`),
      L('loan', 'Loan', loan, usd(loan), `the smaller of the two: ${byDscr <= byLtv ? 'the income sets it' : 'the loan-to-value cap sets it'}`),
      L('equity', 'Equity needed at that price', value - loan, usd(value - loan), 'value − loan'),
    );
    headline.push(...lines.filter((l) => ['noi', 'value', 'perUnit', 'loan', 'equity'].includes(l.key)));
    notes.push('The most to pay here is the value at your cap rate; any price above it lowers your return below that rate.');
  }
  if (Object.values(vals).some((x) => x.origin === 'starting')) notes.push('Inputs marked "starting value" are placeholders: replace them with your own before relying on the result.');
  return {
    mode: i.mode,
    title: i.title || (forward ? `${homes} new homes` : `Acquisition of ${homes} homes`),
    place: i.place,
    inputs: Object.entries(vals).map(([key, x]) => ({ key, label: LABELS[key], value: x.value, display: SHOW[key](x.value), origin: x.origin, ...(x.source ? { source: x.source } : {}) })),
    rentRoll: roll,
    lines,
    headline,
    notes,
  };
}
