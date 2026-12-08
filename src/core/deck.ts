// A Story as slides: one slide per card, the card's chart as a native (editable) PowerPoint chart, and its sources in
// the speaker notes and on the slide. The output is a list of DeckCraft commands (storytold/deckcraft), replayed in the
// embedded editor; from there the person edits and saves a .pptx.
import type { StoryCard, StorySpec } from './story.js';

export interface DeckCommand {
  command: string;
  params: Record<string, unknown>;
}

const CHART: Record<string, string> = { line: 'line', columns: 'column', bars: 'bar' };
const plain = (s: string) => s.replace(/\s+/g, ' ').trim();

function body(c: StoryCard): string {
  const lines: string[] = [];
  if (c.big) lines.push(`${c.big.display} ${c.big.label}`);
  if (c.chart && !CHART[c.chart.type]) for (const p of c.chart.points) lines.push(`${p.label}: ${p.display}`);
  if (c.context) lines.push(plain(c.context));
  if (c.sources) lines.push(`Source: ${plain(c.sources)}`);
  return lines.join('\n');
}

export function storyDeck(s: StorySpec): DeckCommand[] {
  const cmds: DeckCommand[] = [];
  const [cover, ...rest] = s.cards;
  const close = rest[rest.length - 1]?.id === 'close' ? rest.pop() : undefined;
  cmds.push({ command: 'slide.new', params: { layout: 'title', at: 0, title: s.title, body: plain(cover?.context ?? '').replace(/ Tap to go faster\./, '') } });
  for (const c of rest) {
    cmds.push({ command: 'slide.new', params: { layout: c.chart && CHART[c.chart.type] ? 'titleOnly' : 'titleAndContent', title: `${c.kicker}: ${c.headline}`, ...(c.chart && CHART[c.chart.type] ? {} : { body: body(c) }) } });
    if (c.chart && CHART[c.chart.type]) {
      const pts = c.chart.points.filter((p) => p.value != null);
      // Below the title, on a 16:9 slide (960 × 540 points): [x, y, width, height].
      cmds.push({ command: 'insert.chart', params: { type: CHART[c.chart.type], rect: [60, 140, 840, 360], categories: pts.map((p) => p.label), series: [{ name: c.kicker, values: pts.map((p) => p.value) }] } });
    }
    cmds.push({ command: 'slide.notes', params: { text: body(c) } });
  }
  if (close) cmds.push({ command: 'slide.new', params: { layout: 'titleAndContent', title: close.headline, body: plain(close.context ?? '') } });
  return cmds;
}
