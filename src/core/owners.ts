// The largest institutional owners of homes in a county or town, from owners/<county FIPS> in the release
// (pipeline/realinsights/release/owners.py, method content/methods/institutional-buyers.md). Names are companies on
// the public assessment roll; people are never listed. Nothing is answered until the method is approved.
import { methodApproved, sourceName } from './catalog.js';
import { CoreError, rowOrThrow } from './place.js';
import type { PlaceRef } from './types.js';
import { Data, num, refOf } from './values.js';

export const OWNERS_METHOD = 'institutional-buyers';

export interface TopOwner {
  rank: number;
  name: string;
  /** Residential parcels on the current roll (1–4 unit homes, apartment buildings, homes over shops). */
  parcels: number;
  homes1to4: number;
  /** Its 1–4 unit homes as a share of the place's (own_parcels_1to4), in percent; null when the place has no count. */
  shareOfHomes: number | null;
  /** How many name variants and linked companies were taken together. */
  names: number;
  /** Market purchases of 1–4 unit homes: past 12 months, since January 2021. */
  bought12m: number;
  boughtSince2021: number;
  /** 100+ residential parcels countywide. */
  large: boolean;
}
export interface TopOwnersResult {
  place: PlaceRef;
  county: string;
  source: string;
  sourceName: string;
  vintage: string;
  window?: string;
  since?: string;
  tiers: number[];
  /** null where the county publishes no owner names (Allegheny County). */
  owners: TopOwner[] | null;
  summary: { groups: number; groups100: number; parcels: number };
  release: string;
  notes: string[];
}

export async function topOwners(data: Data, token: string, opts: { limit?: number; approved?: boolean } = {}): Promise<TopOwnersResult> {
  if (!(opts.approved ?? methodApproved(OWNERS_METHOD)))
    throw new CoreError('no_data', 'Ownership figures are not published yet.', 'Their method (content/methods/institutional-buyers.md) awaits the author\'s approval.');
  const { row, level } = await rowOrThrow(data, token);
  if (level !== 'county' && level !== 'town') throw new CoreError('bad_input', 'The largest owners are listed for a county or a town.', 'Try county/42101 (Philadelphia) or pa/pittsburgh.');
  const county = level === 'county' ? row.t : row.p.find((p) => p.startsWith('county/'));
  const file = county ? await data.owners(county.split('/')[1]) : null;
  if (!file) throw new CoreError('not_found', `No ownership records for ${row.n} in this release.`, 'They cover Philadelphia and Allegheny County so far.');
  const limit = Math.max(1, Math.min(opts.limit ?? 25, 100));
  const list = file.lists[row.t];
  const notes = [...file.notes];
  if (!list && Object.keys(file.lists).length) notes.push(`The list is countywide (${file.county}); it is not split by town.`);
  // Companies only: a row that is not marked as one is never shown, so no person can be named.
  const raw = (list ?? file.lists[file.county] ?? null)?.filter((o) => o.kind === 'company') ?? null;
  const homes = list ? num(row, 'own_parcels_1to4') : null;
  return {
    place: refOf(row, level),
    county: file.county,
    source: file.source,
    sourceName: sourceName(file.source),
    vintage: file.vintage,
    ...(file.window ? { window: file.window } : {}),
    ...(file.since ? { since: file.since } : {}),
    tiers: file.tiers,
    owners: raw
      ? raw.slice(0, limit).map((o, i) => ({
          rank: i + 1,
          name: o.name,
          parcels: o.parcels,
          homes1to4: o.homes_1to4,
          shareOfHomes: homes ? Math.round((o.homes_1to4 / homes) * 10000) / 100 : null,
          names: o.names,
          bought12m: o.bought_12m,
          boughtSince2021: o.bought_since2021,
          large: o.tier >= 2,
        }))
      : null,
    summary: { groups: file.summary.groups, groups100: file.summary.groups_100, parcels: file.summary.parcels },
    release: file.release,
    notes,
  };
}
