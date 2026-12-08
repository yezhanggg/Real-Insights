import { describe, expect, it } from 'vitest';
import { FIXTURE } from './__fixtures__/release.js';
import { storyDeck } from './deck.js';
import { MemorySource } from './source-node.js';
import { buildStory } from './story.js';
import { Data } from './values.js';

describe('story deck', () => {
  it('makes a title slide, one slide per card with charts and notes, and a closing slide', async () => {
    const story = await buildStory(new Data(new MemorySource(FIXTURE)), 'pa/philadelphia');
    const cmds = storyDeck(story);
    const slides = cmds.filter((c) => c.command === 'slide.new');
    expect(slides.length).toBe(story.cards.length);
    expect(slides[0].params).toMatchObject({ layout: 'title', title: 'Philadelphia, Pennsylvania' });
    const charts = cmds.filter((c) => c.command === 'insert.chart');
    expect(charts.length).toBe(story.cards.filter((c) => c.chart && ['line', 'columns', 'bars'].includes(c.chart.type)).length);
    for (const c of charts) expect((c.params.series as { values: unknown[] }[])[0].values.every((v) => typeof v === 'number')).toBe(true);
    // Every content slide carries its sources in the notes.
    expect(cmds.filter((c) => c.command === 'slide.notes').every((c) => /Source: .*\d{4}/.test(String(c.params.text)))).toBe(true);
  });
});
