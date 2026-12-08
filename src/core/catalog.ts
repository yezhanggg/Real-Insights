// The field and source catalog (content/data/*.yaml, compiled by scripts/build-content.mjs).
import raw from '../generated/catalog.json' with { type: 'json' };
import type { Catalog, FieldDef, Level, SourceDef } from './types.js';

export const catalog = raw as unknown as Catalog;

const fieldById = new Map(catalog.fields.map((f) => [f.id, f]));
const sourceById = new Map(catalog.sources.map((s) => [s.id, s]));

export const field = (id: string): FieldDef | undefined => fieldById.get(id);
export const source = (id: string): SourceDef | undefined => sourceById.get(id);
export const sourceName = (id: string) => sourceById.get(id)?.name ?? id;

/** The source a field uses at one level (population is PEP for towns, ACS for tracts). */
export function sourceFor(f: FieldDef, level: Level): string {
  if (typeof f.source === 'string') return f.source;
  return f.source[level] ?? f.source.default ?? Object.values(f.source)[0];
}

/** A method for a modelled estimate is usable only when its author has approved it (content/methods/*.md). */
export const methodApproved = (id: string) => catalog.methods.some((m) => m.id === id && m.approved);

/** A modelled field exists only while its method is approved; until then nothing shows it or ranks by it. */
const live = (f: FieldDef) => !f.model || methodApproved(f.model);
export const liveFields = () => catalog.fields.filter(live);
export const fieldsAt = (level: Level) => catalog.fields.filter((f) => live(f) && f.levels.includes(level));
export const screenable = (level: Level) => catalog.fields.filter((f) => live(f) && f.screen && f.levels.includes(level));
export const sectionTitle = (id: string) => catalog.sections.find((s) => s.id === id)?.title ?? id;

