// The deal sketch as a live spreadsheet: inputs in blue, every other number a formula, so the person can change an
// assumption and watch the deal move. The formulas mirror sketch() in deal.ts line for line (model.test checks the
// two agree after LibreOffice recalculates). Opens in Excel, LibreOffice, Google Sheets and GridCraft.
import type { DealInputs, DealResult } from './deal.js';
import { ref, type Cell, type SheetSpec, toXlsx } from './xlsx.js';

const t = (v: string, s: Cell['s'] = 'text'): Cell => ({ v, s });
const n = (v: number, s: Cell['s']): Cell => ({ v, s });
const f = (formula: string, s: Cell['s']): Cell => ({ f: formula, s });

const INPUT_STYLE: Record<string, Cell['s']> = {
  units: 'input',
  costPerUnit: 'inputMoney',
  rent: 'inputMoney',
  capRate: 'inputPct2',
  vacancy: 'inputPct',
  otherIncomeMonthly: 'inputMoney',
  expenseRatio: 'inputPct',
  rate: 'inputPct2',
  amortYears: 'input',
  dscr: 'input',
  leverage: 'inputPct',
};
const ORIGIN = { yours: 'Yours', sourced: 'Sourced', starting: 'Starting value: replace it' };

export function dealSheets(d: DealResult, built = new Date().toISOString().slice(0, 10)): SheetSpec[] {
  const forward = d.mode === 'forward';
  // ---------------- Inputs
  const inputs: SheetSpec = { name: 'Inputs', cols: [42, 16, 26, 60], rows: [[t(d.title, 'title')], [t('Blue cells are inputs: change them and every other sheet recalculates.', 'note')], [], [t('Input', 'bold'), t('Value', 'bold'), t('Origin', 'bold'), t('Source', 'bold')]] };
  const at: Record<string, string> = {};
  for (const i of d.inputs) {
    const r = inputs.rows.length;
    inputs.rows.push([t(i.label), n(i.value, INPUT_STYLE[i.key] ?? 'input'), t(ORIGIN[i.origin]), t(i.source ?? '')]);
    at[i.key] = `Inputs!$B$${r + 1}`;
  }
  // ---------------- Rent roll
  const roll: SheetSpec = { name: 'Rent roll', cols: [26, 10, 16, 18, 50], rows: [[t('Rent roll', 'title')], [], [t('Type', 'bold'), t('Homes', 'bold'), t('Monthly rent', 'bold'), t('Annual rent', 'bold'), t('Source', 'bold')]] };
  const first = roll.rows.length;
  d.rentRoll.forEach((r, i) => {
    const row = first + i;
    roll.rows.push([
      t(r.type),
      forward ? f(at.units, 'int') : n(r.units, 'input'),
      forward ? f(at.rent, 'money') : n(r.rent, 'inputMoney'),
      f(`${ref(row, 1)}*${ref(row, 2)}*12`, 'money'),
      t(r.source ?? ''),
    ]);
  });
  const last = roll.rows.length - 1;
  const total = roll.rows.length;
  roll.rows.push([t('Total', 'bold'), f(`SUM(B${first + 1}:B${last + 1})`, 'int'), null, f(`SUM(D${first + 1}:D${last + 1})`, 'moneyBold')]);
  const RR = `'Rent roll'`;

  // ---------------- Pro forma
  const pf: SheetSpec = { name: 'Pro forma', cols: [44, 18, 64], rows: [[t('Pro forma', 'title')], [t('Every figure below is a formula on the Inputs and Rent roll sheets.', 'note')], [], [t('Line', 'bold'), t('Amount', 'bold'), t('How', 'bold')]] };
  const L: Record<string, string> = {};
  const line = (key: string, label: string, formula: string, how: string, s: Cell['s'] = 'money') => {
    const r = pf.rows.length;
    pf.rows.push([t(label, key === 'noi' || key === 'loan' ? 'bold' : 'text'), f(formula, key === 'noi' || key === 'loan' ? 'moneyBold' : s), t(how, 'note')]);
    L[key] = `B${r + 1}`;
  };
  line('gpr', 'Gross potential rent, a year', `${RR}!D${total + 1}`, 'Rent roll total');
  line('vacancy', 'Vacancy and credit loss', `-${L.gpr}*${at.vacancy}`, 'vacancy × gross potential rent');
  line('other', 'Other income', `${at.otherIncomeMonthly}*12`, 'other income a month × 12');
  line('egi', 'Effective gross income', `${L.gpr}+${L.vacancy}+${L.other}`, 'gross potential rent − vacancy + other income');
  line('opex', 'Operating cost', `-${L.egi}*${at.expenseRatio}`, 'operating cost share × effective gross income');
  line('noi', 'Net operating income (NOI)', `${L.egi}+${L.opex}`, 'effective gross income − operating cost');
  line('k', 'Debt service on $1 of loan, a year', `12*PMT(${at.rate}/12,${at.amortYears}*12,-1)`, 'monthly payment × 12', 'ratio');
  line('byDscr', 'Loan the income supports', `${L.noi}/${at.dscr}/${L.k}`, 'NOI ÷ coverage ÷ debt service on $1');
  if (forward && !at.costPerUnit) {
    // No cost yet: the model stops at the loan the income supports.
  } else if (forward) {
    line('cost', 'Total cost', `${at.units}*${at.costPerUnit}`, 'homes × all-in cost a home');
    line('byLeverage', 'Loan at the loan-to-cost cap', `${L.cost}*${at.leverage}`, 'loan-to-cost × total cost');
    line('loan', 'Loan', `MIN(${L.byDscr},${L.byLeverage})`, 'the smaller of the two');
    line('equity', 'Equity and other money needed', `${L.cost}-${L.loan}`, 'total cost − loan');
    line('equityShare', 'Equity share of cost', `${L.equity}/${L.cost}`, 'equity ÷ total cost', 'pct');
    line('yoc', 'Yield on cost', `${L.noi}/${L.cost}`, 'NOI ÷ total cost', 'pct2');
    if (at.capRate) {
      line('value', 'Value when finished, at your cap rate', `${L.noi}/${at.capRate}`, 'NOI ÷ cap rate');
      line('margin', 'Value minus cost', `${L.value}-${L.cost}`, 'value − total cost');
    }
  } else {
    line('value', 'Value at your cap rate', `${L.noi}/${at.capRate}`, 'NOI ÷ cap rate');
    line('perUnit', 'Value a home', `${L.value}/${RR}!B${total + 1}`, 'value ÷ homes');
    line('byLeverage', 'Loan at the loan-to-value cap', `${L.value}*${at.leverage}`, 'loan-to-value × value');
    line('loan', 'Loan', `MIN(${L.byDscr},${L.byLeverage})`, 'the smaller of the two');
    line('equity', 'Equity needed at that price', `${L.value}-${L.loan}`, 'value − loan');
  }
  if (L.loan) line('dscrAt', 'Debt service coverage at that loan', `${L.noi}/(${L.loan}*${L.k})`, 'NOI ÷ (loan × debt service on $1)', 'ratio');
  const PF = `'Pro forma'`;

  // ---------------- Sensitivity: explicit formulas (not a Data Table), so every cell recalculates anywhere.
  const steps = [-0.1, -0.05, 0, 0.05, 0.1];
  const sens: SheetSpec = { name: 'Sensitivity', cols: [30, 14, 14, 14, 14, 14], rows: [] };
  const noiAt = (rentCell: string) => `((${PF}!${L.gpr}*(1+${rentCell}))*(1-${at.vacancy})+${PF}!${L.other})*(1-${at.expenseRatio})`;
  if (forward && !L.cost) {
    sens.rows.push([t('Add a cost a home on the Inputs sheet of a new sketch to see yield-on-cost sensitivity.', 'note')]);
  } else if (forward) {
    sens.rows.push([t('Yield on cost, as rent and cost change', 'title')], [t('Rows: rent change. Columns: cost change. The center is the pro forma.', 'note')], []);
    sens.rows.push([t('Rent change ↓ / cost change →', 'bold'), ...steps.map((s) => n(s, 'pct'))]);
    steps.forEach((s) => {
      const r = sens.rows.length;
      sens.rows.push([n(s, 'pct'), ...steps.map((_, ci) => f(`${noiAt(`$A${r + 1}`)}/(${PF}!${L.cost}*(1+${col1(ci)}$4))`, 'pct2'))]);
    });
  } else {
    const caps = [-0.005, -0.0025, 0, 0.0025, 0.005];
    sens.rows.push([t('Value, as rent and cap rate change', 'title')], [t('Rows: cap rate. Columns: rent change. The center is the pro forma.', 'note')], []);
    sens.rows.push([t('Cap rate ↓ / rent change →', 'bold'), ...steps.map((s) => n(s, 'pct'))]);
    caps.forEach((c) => {
      const r = sens.rows.length;
      sens.rows.push([f(`${at.capRate}+${c}`, 'pct2'), ...steps.map((_, ci) => f(`${noiAt(`${col1(ci)}$4`)}/$A${r + 1}`, 'money'))]);
    });
  }

  // ---------------- Sources and notes
  const src: SheetSpec = {
    name: 'Sources',
    cols: [110],
    rows: [
      [t('Sources and notes', 'title')],
      [t(`Built by Vision REAL on ${built}${d.place ? ` for ${d.place}` : ''}. Decision support, not investment advice.`)],
      [],
      ...d.inputs.filter((i) => i.origin === 'sourced').map((i) => [t(`${i.label}: ${i.display}, from ${i.source}`)]),
      ...d.rentRoll.filter((r) => r.source).map((r) => [t(`Rent roll, ${r.type}: ${r.source}`)]),
      [],
      ...d.notes.map((x) => [t(x, 'note')]),
    ],
  };
  return [inputs, roll, pf, sens, src];
}

/** The column letter of the sensitivity grid's ci-th value column (B…F). */
const col1 = (ci: number) => String.fromCharCode(66 + ci);

export function dealXlsx(d: DealResult, built?: string): Uint8Array {
  return toXlsx(dealSheets(d, built), d.title);
}
export type { DealInputs };
