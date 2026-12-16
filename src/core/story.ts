// Story: a place as a short run of cards (tap through them like a phone story), built only from its datasheet.
// Every sentence is a template filled with values the card cites; story.test.ts runs the number check on each card.
import { source as sourceDef } from './catalog.js';
import { per, roundForText } from './format.js';
import { findEdges } from './edges.js';
import { getPlace } from './place.js';
import { getSeries } from './series.js';
import type { Benchmarked, PlaceRef, SeriesResult } from './types.js';
import { Data } from './values.js';

export type StoryKind = 'full' | 'economy' | 'housing' | 'people';
export interface StoryPoint {
  label: string;
  value: number | null;
  display: string;
  highlight?: boolean;
}
export interface StoryCard {
  id: string;
  theme: 'violet' | 'ink' | 'paper' | 'lilac' | 'mint';
  kicker: string;
  headline: string;
  big?: { display: string; label: string };
  chart?: { type: 'line' | 'columns' | 'bars' | 'pair' | 'split'; points: StoryPoint[] };
  context?: string;
  /** Where the numbers come from, in words: "Census ACS 5-year, 2020-2024." */
  sources: string;
  sourceIds: string[];
  /** Every figure the card's text is allowed to use (values and the arithmetic on them). */
  cites: string[];
}
export interface StorySpec {
  place: PlaceRef;
  kind: StoryKind;
  release: string;
  title: string;
  cards: StoryCard[];
}

const KINDS: Record<StoryKind, string[]> = {
  full: ['population', 'rent', 'burden', 'income', 'jobs', 'growth', 'value', 'tenure', 'building', 'edge', 'age', 'households'],
  economy: ['income', 'jobs', 'growth', 'rent', 'burden', 'building', 'value'],
  housing: ['rent', 'burden', 'value', 'tenure', 'building', 'edge'],
  people: ['population', 'age', 'households', 'tenure', 'income'],
};

const pctChange = (a: number, b: number) => (a ? ((b - a) / a) * 100 : 0);
const signed = (v: number, up: string, down: string) => (v >= 0 ? up : down);

export async function buildStory(data: Data, token: string, kind: StoryKind = 'full'): Promise<StorySpec> {
  const sheet = await getPlace(data, token);
  const all = new Map<string, Benchmarked>(sheet.sections.flatMap((s) => s.values.map((v) => [v.field, v] as [string, Benchmarked])));
  const ok = (id: string) => {
    const v = all.get(id);
    return v && v.status === 'ok' && v.value != null ? v : null;
  };
  const series = async (id: string): Promise<SeriesResult | null> => (all.get(id)?.hasSeries ? getSeries(data, sheet.place.token, id).catch(() => null) : null);
  const st = sheet.parents.find((p) => p.level === 'state');
  const stName = st?.name ?? (sheet.place.level === 'state' ? sheet.place.name : 'the U.S.');
  const benchOf = (v: Benchmarked, token?: string) => (token ? v.bench?.find((b) => b.token === token) : undefined);
  const srcLine = (vals: Benchmarked[], extra = '') => {
    const parts = [...new Map(vals.map((v) => [`${v.sourceName}|${v.vintage}`, `${v.sourceName}, ${v.vintage}`])).values()];
    return `${parts.join('; ')}.${extra ? ` ${extra}` : ''}`;
  };
  const cards: StoryCard[] = [];
  const add = (c: StoryCard | null) => c && cards.push(c);
  const name = sheet.place.name;

  for (const id of KINDS[kind]) {
    if (id === 'population') {
      const v = ok('population');
      if (!v) continue;
      const s = await series('population');
      const pts = s?.points.filter((p) => p.value != null) ?? [];
      let headline = `${v.display} people live here.`;
      const cites = [v.display, v.vintage];
      if (pts.length >= 2) {
        const ch = roundForText(pctChange(pts[0].value!, pts[pts.length - 1].value!));
        cites.push(String(Math.abs(ch)), pts[0].label);
        headline = Math.abs(ch) < 0.5 ? `About the same as in ${pts[0].label}.` : `${signed(ch, 'Up', 'Down')} ${Math.abs(ch)}% since ${pts[0].label}.`;
      }
      add({
        id,
        theme: 'violet',
        kicker: 'Population',
        headline,
        big: { display: v.display, label: 'people' },
        ...(pts.length >= 2 ? { chart: { type: 'line' as const, points: pts.map((p) => ({ label: p.label, value: p.value, display: p.display })) } } : {}),
        context: `Estimated population, ${v.vintage}.`,
        sources: srcLine([v]),
        sourceIds: [v.source],
        cites: [...cites, ...pts.map((p) => p.display), ...pts.map((p) => p.label)],
      });
    }
    if (id === 'rent') {
      const v = ok('median_gross_rent');
      if (!v) continue;
      const s = await series('median_gross_rent');
      const pts = s?.points.filter((p) => p.value != null) ?? [];
      const sb = benchOf(v, st?.token);
      const cites = [v.display, v.vintage];
      let headline = `Median rent is ${v.display}${per(v.unit)}.`;
      let context = sb ? `${stName}'s median is ${sb.display}.` : '';
      if (sb) cites.push(sb.display);
      if (pts.length >= 2) {
        const first = pts[0];
        const ch = roundForText(pctChange(first.value!, pts[pts.length - 1].value!));
        cites.push(String(Math.abs(ch)), first.label);
        headline = `Median rent is ${signed(ch, 'up', 'down')} ${Math.abs(ch)}% since the ${first.label.replace('-', '–')} survey, before inflation.`;
        if (first.real != null && pts[pts.length - 1].real != null) {
          const rch = roundForText(pctChange(first.real, pts[pts.length - 1].real!));
          cites.push(String(Math.abs(rch)));
          context = `${Math.abs(rch) < 0.5 ? 'After inflation, about the same.' : `After inflation, ${signed(rch, 'up', 'down')} ${Math.abs(rch)}%.`}${context ? ` ${context}` : ''}`;
        }
      }
      add({
        id,
        theme: 'ink',
        kicker: 'Rent',
        headline,
        big: { display: v.display, label: 'median rent a month' },
        ...(pts.length >= 2 ? { chart: { type: 'columns' as const, points: pts.map((p, i) => ({ label: p.label, value: p.value, display: p.display, highlight: i === pts.length - 1 })) } } : {}),
        context,
        sources: srcLine([v], pts.length >= 2 ? 'Earlier 5-year windows from the same survey; inflation by CPI-U.' : ''),
        sourceIds: [v.source, ...(pts.length >= 2 ? ['cpi'] : [])],
        cites: [...cites, ...pts.map((p) => p.display), ...pts.map((p) => p.label)],
      });
    }
    if (id === 'burden') {
      const v = ok('pct_rent_burden_30');
      if (!v || v.note) continue;
      const v50 = ok('pct_rent_burden_50');
      const sb = benchOf(v, st?.token);
      add({
        id,
        theme: 'paper',
        kicker: 'Rent burden',
        headline: `${v.display} of renters pay 30% or more of their income for rent and utilities.`,
        big: { display: v.display, label: 'of renter households' },
        context: [v50 ? `${v50.display} pay half or more.` : '', sb ? `Across ${stName}: ${sb.display}.` : ''].filter(Boolean).join(' '),
        sources: srcLine([v]),
        sourceIds: [v.source],
        cites: [v.display, '30%', v50?.display ?? '', sb?.display ?? '', v.vintage],
      });
    }
    if (id === 'income') {
      const v = ok('median_household_income');
      if (!v) continue;
      const bars = [{ label: name, value: v.value, display: v.display, highlight: true }, ...(v.bench ?? []).map((b) => ({ label: b.name, value: b.value, display: b.display }))];
      const sb = benchOf(v, st?.token);
      const cites = [v.display, v.vintage, ...bars.map((b) => b.display)];
      let headline = `Half of households earn more than ${v.display} a year, half less.`;
      if (sb && sb.value && sheet.place.level !== 'state') {
        const d = roundForText(pctChange(sb.value, v.value!));
        cites.push(String(Math.abs(d)));
        headline = Math.abs(d) < 1 ? `Households here earn about what they do across ${stName}.` : `The typical household here earns ${Math.abs(d)}% ${signed(d, 'more', 'less')} than across ${stName}.`;
      }
      add({
        id,
        theme: 'lilac',
        kicker: 'Income',
        headline,
        big: { display: v.display, label: 'median household income' },
        chart: { type: 'bars', points: bars },
        context: `Median household income, ${v.vintage}, in dollars of the survey's last year.`,
        sources: srcLine([v]),
        sourceIds: [v.source],
        cites,
      });
    }
    if (id === 'value') {
      const v = ok('median_home_value');
      if (!v) continue;
      const bars = [{ label: name, value: v.value, display: v.display, highlight: true }, ...(v.bench ?? []).map((b) => ({ label: b.name, value: b.value, display: b.display }))];
      const sb = benchOf(v, st?.token);
      const cites = [v.display, ...bars.map((b) => b.display), v.vintage];
      let headline = `A typical home here is worth ${v.display}.`;
      if (sb && sb.value && sheet.place.level !== 'state') {
        const d = roundForText(pctChange(sb.value, v.value!));
        cites.push(String(Math.abs(d)));
        headline = Math.abs(d) < 1 ? `A typical home is worth about what it is across ${stName}.` : `A typical home is worth ${Math.abs(d)}% ${signed(d, 'more', 'less')} than across ${stName}.`;
      }
      add({
        id,
        theme: 'paper',
        kicker: 'Home value',
        headline,
        big: { display: v.display, label: 'median home value' },
        chart: { type: 'bars', points: bars },
        context: "Owners' own estimate of what their home would sell for.",
        sources: srcLine([v]),
        sourceIds: [v.source],
        cites,
      });
    }
    if (id === 'growth') {
      // Yearly growth rates, side by side; the headline sets rents against incomes when both are known.
      const parts = (
        [
          ['income_growth_yearly', 'Income'],
          ['rent_growth_yearly', 'Rent'],
          ['home_value_growth_yearly', 'Home value'],
          ['jobs_growth_yearly', 'Jobs here'],
          ['gdp_growth_yearly', 'Real GDP'],
        ] as const
      )
        .map(([f, label]) => [ok(f), label] as const)
        .filter((x): x is readonly [Benchmarked, typeof x[1]] => !!x[0] && !x[0].note);
      if (parts.length < 2) continue;
      const plus = (v: Benchmarked) => (v.value! > 0 ? `+${v.display}` : v.display);
      const inc = ok('income_growth_yearly');
      const rent = ok('rent_growth_yearly');
      let headline = 'Growing, a year at a time.';
      const cites = parts.flatMap(([v]) => [v.display, v.vintage]);
      if (inc && rent) {
        const gap = rent.value! - inc.value!;
        headline =
          Math.abs(gap) < 0.3
            ? 'Rents and incomes rose at about the same pace.'
            : gap > 0
              ? `Rents rose faster than incomes: ${rent.display} a year against ${inc.display}.`
              : `Incomes outpaced rents: ${inc.display} a year against ${rent.display}.`;
      }
      add({
        id,
        theme: 'violet',
        kicker: 'Growth',
        headline,
        chart: { type: 'bars', points: parts.map(([v, label]) => ({ label, value: v.value, display: plus(v), highlight: v.field === 'rent_growth_yearly' || v.field === 'income_growth_yearly' })) },
        context: 'Yearly rates. Incomes, rents and home values compare the two latest Census 5-year surveys, five years apart, before inflation; jobs and real GDP cover five years.',
        sources: srcLine(parts.map(([v]) => v)),
        sourceIds: [...new Set(parts.map(([v]) => v.source))],
        cites,
      });
    }
    if (id === 'tenure') {
      const r = ok('pct_renter');
      const o = ok('pct_owner');
      if (!r || !o) continue;
      const headline = r.value! >= 60 ? 'Most households here rent.' : r.value! >= 40 ? 'Renters and owners are close to even.' : 'Most households here own their home.';
      add({
        id,
        theme: 'mint',
        kicker: 'Own or rent',
        headline,
        big: { display: r.display, label: 'of households rent' },
        chart: { type: 'split', points: [{ label: 'Rent', value: r.value, display: r.display, highlight: true }, { label: 'Own', value: o.value, display: o.display }] },
        context: `${o.display} own the home they live in.`,
        sources: srcLine([r]),
        sourceIds: [r.source],
        cites: [r.display, o.display, r.vintage],
      });
    }
    if (id === 'building') {
      const p10 = ok('permits_units_10yr');
      const old = ok('pct_built_2000_later');
      if (!p10 && !old) continue;
      const mf = ok('permits_pct_5plus_10yr');
      const s = p10 ? await series('permits_units') : null;
      const pts = s?.points.filter((p) => p.value != null) ?? [];
      const flagged = pts.find((p) => p.flag);
      const cites: string[] = [];
      const lines: string[] = [];
      if (p10) {
        const range = pts.length ? `${pts[Math.max(0, pts.length - 10)].label}–${pts[pts.length - 1].label}` : p10.vintage;
        cites.push(p10.display, range, p10.vintage);
        lines.push(`${p10.display} homes permitted, ${range}.`);
      }
      if (mf && !mf.note) {
        cites.push(mf.display);
        lines.push(`${mf.display} of them in buildings of 5 or more.`);
      }
      if (flagged) {
        cites.push(flagged.label, flagged.flag!.split('×')[0]);
        lines.push(`One year, ${flagged.label}, was ${flagged.flag}.`);
      }
      const headline = old ? (old.value! < 50 ? 'Most of the homes here were built before 2000.' : 'Most of the homes here were built in 2000 or later.') : 'Building, in permits.';
      if (old) cites.push(old.display, '2000');
      add({
        id,
        theme: 'ink',
        kicker: 'Building',
        headline,
        big: p10 ? { display: p10.display, label: 'homes permitted in ten years' } : { display: old!.display, label: 'of homes built in 2000 or later' },
        ...(pts.length >= 3 ? { chart: { type: 'columns' as const, points: pts.slice(-10).map((p) => ({ label: p.label, value: p.value, display: p.display, highlight: !!p.flag })) } } : {}),
        context: [...lines, old && p10 ? `${old.display} of all homes were built in 2000 or later.` : ''].filter(Boolean).join(' '),
        sources: srcLine([...(p10 ? [p10] : []), ...(old ? [old] : [])]),
        sourceIds: [...(p10 ? ['bps'] : []), ...(old ? ['acs5'] : [])],
        cites: [...cites, ...pts.map((p) => p.display), ...pts.map((p) => p.label)],
      });
    }
    if (id === 'edge' && (sheet.place.level === 'county' || sheet.place.level === 'town')) {
      const e = await findEdges(data, sheet.place.token, 'median_gross_rent', 1).catch(() => null);
      const top = e?.lenses[0]?.edges[0];
      if (!e || !top) continue;
      add({
        id,
        theme: 'violet',
        kicker: 'The line',
        headline: `Cross one tract line and median rent changes by ${top.gapDisplay}.`,
        chart: { type: 'pair', points: [{ label: top.a.place.name, value: top.a.value, display: top.a.display, highlight: true }, { label: top.b.place.name, value: top.b.value, display: top.b.display }] },
        context: `The sharpest rent difference between neighboring tracts in ${e.county.name}, larger than both margins of error.`,
        sources: `Census ACS 5-year, ${e.vintage}; neighboring tracts compared by Vision REAL.`,
        sourceIds: ['acs5', 'derived'],
        cites: [top.gapDisplay, top.a.display, top.b.display, top.a.place.name, top.b.place.name, e.vintage],
      });
    }
    if (id === 'jobs') {
      const v = ok('jobs');
      if (!v || !v.value) continue;
      const high = ok('pct_jobs_high_wage');
      const sb = high ? benchOf(high, st?.token) : undefined;
      const jpr = ok('jobs_per_resident');
      const lines = [
        high ? `${high.display} of them pay more than $3,333 a month${sb && sheet.place.level !== 'state' ? `; across ${stName}, ${sb.display}` : ''}.` : '',
        jpr ? (jpr.value! >= 1 ? `That is ${jpr.display} jobs for each resident: more people come here to work than live here.` : `That is ${jpr.display} jobs for each resident.`) : '',
      ];
      add({
        id,
        theme: 'paper',
        kicker: 'Jobs',
        headline: `${v.display} jobs are located here.`,
        big: { display: v.display, label: 'jobs located here' },
        context: lines.filter(Boolean).join(' '),
        sources: srcLine([v], 'Jobs counted where people work, not where they live.'),
        sourceIds: ['lodes'],
        cites: [v.display, v.vintage, high?.display ?? '', sb?.display ?? '', '3,333', jpr?.display ?? ''],
      });
    }
    if (id === 'age') {
      const v = ok('pct_65_plus');
      if (!v) continue;
      const sb = benchOf(v, st?.token);
      add({
        id,
        theme: 'lilac',
        kicker: 'Age',
        headline: `${v.display} of residents are 65 or older${sb && sheet.place.level !== 'state' ? `; across ${stName}, ${sb.display}` : ''}.`,
        big: { display: v.display, label: 'of residents 65 or older' },
        context: ok('median_age') ? `Median age: ${ok('median_age')!.display}.` : '',
        sources: srcLine([v]),
        sourceIds: [v.source],
        cites: [v.display, '65', sb?.display ?? '', ok('median_age')?.display ?? '', v.vintage],
      });
    }
    if (id === 'households') {
      // Who shares a home here: the household types side by side; the headline leads with the larger of people
      // living alone and households with children, against the state.
      const alone = ok('pct_living_alone');
      const kids = ok('pct_with_children');
      if (!alone || !kids) continue;
      const married = ok('pct_married_couple');
      const single = ok('pct_single_parent');
      const lead = alone.value! >= kids.value! ? alone : kids;
      const sb = sheet.place.level !== 'state' ? benchOf(lead, st?.token) : undefined;
      const headline = lead === alone ? `${alone.display} of households are one person living alone.` : `${kids.display} of households have children under 18.`;
      const other = lead === alone ? `${kids.display} have children under 18.` : `${alone.display} are one person living alone.`;
      const types: [Benchmarked | null, string][] = [
        [alone, 'Living alone'],
        [married, 'Married couples'],
        [kids, 'With children under 18'],
        [single, 'Single parents with children'],
      ];
      const parts = types.filter((x): x is [Benchmarked, string] => !!x[0]);
      add({
        id,
        theme: 'paper',
        kicker: 'Households',
        headline,
        big: { display: lead.display, label: lead === alone ? 'of households are people living alone' : 'of households have children under 18' },
        chart: { type: 'bars', points: parts.map(([v, label]) => ({ label, value: v.value, display: v.display, highlight: v === lead })) },
        context: [sb ? `Across ${stName}: ${sb.display}.` : '', other, married ? `${married.display} are married couples.` : ''].filter(Boolean).join(' '),
        sources: srcLine(parts.map(([v]) => v)),
        sourceIds: [alone.source],
        cites: [...parts.map(([v]) => v.display), sb?.display ?? '', '18', alone.vintage],
      });
    }
  }

  const ids = [...new Set(cards.flatMap((c) => c.sourceIds))].filter((s) => s !== 'derived' && s !== 'cpi');
  const next = ids.map((s) => sourceDef(s)).filter(Boolean).map((s) => `${s!.name}: ${s!.next}`);
  const year = sheet.release.slice(0, 4);
  const total = cards.length + 2;
  const title = `${name}${sheet.place.qualifier && sheet.place.level !== 'state' && sheet.place.level !== 'metro' ? `, ${sheet.place.qualifier}` : ''}`;
  const cover: StoryCard = {
    id: 'cover',
    theme: 'violet',
    kicker: `Vision REAL · ${/^\d{4}$/.test(year) ? `${year} ` : ''}Visions`,
    headline: `${title}.`,
    context: `${total} cards. Every number has a source and a date. Tap to go faster.`,
    sources: '',
    sourceIds: [],
    cites: [String(total), year],
  };
  const close: StoryCard = {
    id: 'close',
    theme: 'ink',
    kicker: 'End of the Visions',
    headline: `Every number came from a public source, with its date.`,
    context: next.length ? `Coming next: ${next.join(' ')}` : '',
    sources: '',
    sourceIds: [],
    cites: next,
  };
  return { place: sheet.place, kind, release: sheet.release, title, cards: [cover, ...cards, close] };
}

/** All the text on a card, for the number check. */
export const cardText = (c: StoryCard) => [c.kicker, c.headline, c.big?.display ?? '', c.context ?? ''].join(' ');
