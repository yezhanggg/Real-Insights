// Market briefs: a research document on one place, built in three steps.
//   1. buildBrief — the skeleton: section 1 filled from the datasheet (server lines, every number sourced), sections
//      2–6 as research slots with instructions, and a ticket.
//   2. The researcher (a person, or their AI model over MCP) fills the slots, recording findings with a label:
//      CONFIRMED (an official or primary source), DOCUMENTED (a reputable secondary source), INFERENCE (reasoned from
//      findings; say from which), OPEN (looked for and not found; say where). Every label but OPEN needs a source link.
//   3. checkBrief — the finished document is accepted only if its title names the place and every server line is
//      still there, word for word and number for number.
// The recipe below is a DRAFT for the author to edit (sections, slots, checklist rows).
import { getPlace } from './place.js';
import type { Datasheet } from './types.js';
import { Data } from './values.js';

export const RECIPE_VERSION = 'draft-1';
export type Label = 'CONFIRMED' | 'DOCUMENTED' | 'INFERENCE' | 'OPEN';
export interface Finding {
  slot: string;
  row: string;
  fact: string;
  label: Label;
  source_url?: string | null;
  source_date?: string | null;
  checked_on: string;
}
export interface Profile {
  development_type?: 'market_rate' | 'affordable' | 'senior' | 'mixed_use' | 'unsure';
  deal_stage?: 'scouting' | 'underwriting';
}
export interface Slot {
  id: string;
  title: string;
  instructions: string;
  rows: string[];
}

export const SLOTS: Slot[] = [
  {
    id: 'incentives',
    title: '2. Incentives and programs',
    instructions:
      'Find which incentive programs reach this place, each from its administering agency: Low-Income Housing Tax Credit geography (HUD Qualified Census Tracts and Difficult Development Areas), Opportunity Zones, state housing finance agency programs, local tax abatements or exemptions, tax increment financing, and land bank or public land offers. Give the program, what it does here, and the official page.',
    rows: ['tax credit geography', 'opportunity zone', 'state housing finance programs', 'local abatement or exemption', 'tax increment financing', 'public land'],
  },
  {
    id: 'planning',
    title: '3. Market and planning',
    instructions:
      'From the city or county: the zoning code and map, the comprehensive or neighborhood plan, recent rezonings or overlays, inclusionary rules, parking rules, and the permit and approval path. Link the documents themselves and note their adoption dates.',
    rows: ['zoning code and map', 'comprehensive plan', 'recent rezonings or overlays', 'inclusionary rules', 'parking rules', 'approval path'],
  },
  {
    id: 'comps',
    title: '4. Comparable rents and sales',
    instructions:
      'Recent rents and sales of comparable buildings, each with its address or listing, the date, and where it came from. Use the person\'s own comps first; never present an estimate as a comp.',
    rows: ['rent comps', 'sale comps'],
  },
  {
    id: 'pipeline',
    title: '5. Current developments',
    instructions: 'Projects under construction, approved or proposed nearby, from planning commission or zoning board agendas, permit records and local news, each with its status and date.',
    rows: ['under construction', 'approved', 'proposed'],
  },
  {
    id: 'takeaways',
    title: '6. Key takeaways',
    instructions:
      'Three to five takeaways drawn only from sections 1–5. Label each INFERENCE and say which findings it rests on. No investment advice.',
    rows: ['takeaways'],
  },
];

const KEY_FIELDS = [
  'population',
  'population_growth_5yr',
  'households',
  'median_household_income',
  'poverty_rate',
  'pct_renter',
  'median_gross_rent',
  'pct_rent_burden_30',
  'median_home_value',
  'vacancy_rate',
  'housing_units',
  'pct_built_2000_later',
  'permits_units_10yr',
  'permits_pct_5plus_10yr',
];
const vintage = (v: string) => v.replace(/^(\d{4})-(\d{4})$/, '$1–$2');

/** Section 1, line by line. These are the server lines checkBrief() requires, unchanged. */
export function federalLines(sheet: Datasheet): string[] {
  const all = new Map(sheet.sections.flatMap((s) => s.values.map((v) => [v.field, v])));
  const out: string[] = [];
  for (const id of KEY_FIELDS) {
    const v = all.get(id);
    if (!v) continue;
    if (v.status !== 'ok') {
      out.push(`- ${v.label}: not available. ${v.missingText}`);
      continue;
    }
    const st = v.bench?.find((b) => /^[a-z]{2}$/.test(b.token));
    out.push(`- ${v.label}: ${v.display}${v.unit === 'usd_month' ? ' a month' : ''}${v.moeDisplay ? ` (${v.moeDisplay})` : ''}. ${v.sourceName}, ${vintage(v.vintage)}.${st ? ` ${st.name}: ${st.display}.` : ''}${v.note ? ` ${v.note}` : ''}`);
  }
  return out;
}

const b64 = (s: string) => (typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(s))) : Buffer.from(s, 'utf8').toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = (s: string) => {
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  return typeof atob === 'function' ? decodeURIComponent(escape(atob(t))) : Buffer.from(t, 'base64').toString('utf8');
};

export interface Ticket {
  place: string;
  release: string;
  recipe: string;
  issued: string;
  profile: Profile;
}
export const encodeTicket = (t: Ticket) => `brf_${b64(JSON.stringify(t))}`;
export function decodeTicket(s: string): Ticket | null {
  try {
    if (!s.startsWith('brf_')) return null;
    return JSON.parse(unb64(s.slice(4))) as Ticket;
  } catch {
    return null;
  }
}

export async function buildBrief(data: Data, token: string, profile: Profile = {}) {
  const sheet = await getPlace(data, token);
  const name = `${sheet.place.name}${sheet.place.qualifier ? `, ${sheet.place.qualifier}` : ''}`;
  const lines = federalLines(sheet);
  const ticket = encodeTicket({ place: sheet.place.token, release: sheet.release, recipe: RECIPE_VERSION, issued: new Date().toISOString().slice(0, 10), profile });
  const doc = [
    `# Market brief: ${name}`,
    '',
    `Prepared ${new Date().toISOString().slice(0, 10)}. Data release ${sheet.release}. Decision support, not investment advice.`,
    '',
    '## 1. Federal data',
    '',
    ...lines,
    '',
    ...SLOTS.flatMap((s) => [`## ${s.title}`, '', `[RESEARCH SLOT ${s.id}: ${s.instructions}]`, '']),
    '## Sources',
    '',
    '[List every source cited above: title, link, date read.]',
  ].join('\n');
  return {
    ticket,
    place: sheet.place,
    profile,
    document: doc,
    server_lines: lines.length,
    slots: SLOTS,
    rules: [
      'Keep every line of section 1 exactly as written; finish_brief rejects a document that changes them.',
      'Fill each RESEARCH SLOT from sources you read; replace the bracketed instruction with your findings.',
      'Label every finding CONFIRMED, DOCUMENTED, INFERENCE or OPEN. All but OPEN need a source link and date; OPEN says where you looked.',
      'Write facts in plain language a reader outside the project understands.',
      'Show the finished document to the person, then call finish_brief with the ticket and the document.',
    ],
  };
}

const norm = (s: string) => s.replace(/[*_`>#]/g, '').replace(/^\s*[-•]\s*/, '').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase();

export async function checkBrief(data: Data, ticket: string, document: string, findings: Finding[] = []) {
  const t = decodeTicket(ticket);
  const errors: string[] = [];
  if (!t) return { ok: false, errors: ['That is not a brief ticket (it starts with brf_). Start with build_brief.'] };
  const sheet = await getPlace(data, t.place);
  const release = await data.release();
  if (release && release.id !== t.release) errors.push(`The data release changed since this brief was started (${t.release} → ${release.id}); call build_brief again for current section 1 lines.`);
  const title = document.split('\n').find((l) => l.startsWith('# ')) ?? '';
  if (!norm(title).includes(norm(sheet.place.name))) errors.push(`The title must name the place ("${sheet.place.name}").`);
  const body = new Set(document.split('\n').map(norm));
  const missing = federalLines(sheet).filter((l) => !body.has(norm(l)));
  for (const l of missing) errors.push(`Section 1 line changed or missing: "${l.replace(/^- /, '')}"`);
  const open = [...document.matchAll(/\[RESEARCH SLOT ([a-z]+):/g)].map((m) => m[1]);
  if (open.length) errors.push(`Research slots still unfilled: ${open.join(', ')}. Fill them, or record OPEN findings that say where you looked.`);
  findings.forEach((f, i) => {
    if (!['CONFIRMED', 'DOCUMENTED', 'INFERENCE', 'OPEN'].includes(f.label)) errors.push(`Finding ${i + 1}: label must be CONFIRMED, DOCUMENTED, INFERENCE or OPEN.`);
    if (f.label !== 'OPEN' && !f.source_url) errors.push(`Finding ${i + 1} (${f.label}): needs a source link.`);
    if (!f.fact?.trim()) errors.push(`Finding ${i + 1}: the fact is empty.`);
  });
  const coverage = SLOTS.map((s) => ({ slot: s.id, findings: findings.filter((f) => f.slot === s.id).length }));
  return { ok: errors.length === 0, errors, place: sheet.place, coverage, checked: { server_lines: federalLines(sheet).length, findings: findings.length } };
}
