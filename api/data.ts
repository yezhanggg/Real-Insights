// Vercel function: the place data API. The website reads it; the agent and the MCP server call the same core
// functions directly. GET only, public data, cached at the edge.
//
//   /api/data/place?t=pa/philadelphia              a datasheet
//   /api/data/search?q=Philadelphia, PA&limit=10   places by name
//   /api/data/top?state=pa&limit=25                the largest towns
//   /api/data/top?level=metro&limit=50             the largest metro areas
//   /api/data/screen?c={"state":"pa","filters":[…],"rank":{"field":"…"}}
//   /api/data/compare?p=pa/philadelphia,pa/pittsburgh,pa&base=pa&fields=a,b
//   /api/data/series?t=pa/philadelphia&field=median_gross_rent
//   /api/data/edges?t=pa/philadelphia&lens=median_gross_rent
//   /api/data/story?t=pa/philadelphia&kind=full
//   /api/data/parcel?address=1234 Market St, Philadelphia, PA   one address: places, flood zone, parcel record
//   /api/data/within?t=pa/philadelphia&level=zip&field=median_gross_rent   the places inside a place, ranked
//   /api/data/owners?t=county/42101&limit=25       the largest institutional owners (once their method is approved)
//   /api/data/tiles                                where the map's boundary shapes are, and which states have them
//   /api/data/catalog                              fields, sources and the release
//   /api/data/status                               is a data release loaded, and are its map shapes there
// (vercel.json rewrites /api/data/<name> to /api/data?path=<name>.)
//
// Until a data release is published (no data/out locally, no DATA_BASE_URL or content/data-release.yaml in production),
// every endpoint that reads it answers 503 { code: "no_release" } and nothing is cached, so the pages can say "on its
// way" instead of "no match", and the first request after publishing gets real answers.
import { catalog } from '../src/core/catalog.js';
import { comparePlaces } from '../src/core/compare.js';
import { findEdges } from '../src/core/edges.js';
import { CoreError, getPlace } from '../src/core/place.js';
import { screenPlaces } from '../src/core/screen.js';
import { searchPlaces, topPlaces } from '../src/core/search.js';
import { getSeries } from '../src/core/series.js';
import { serverData, tilesBase } from '../src/core/source-node.js';
import { rankWithin } from '../src/core/within.js';
import { topOwners } from '../src/core/owners.js';
import { buildStory, type StoryKind } from '../src/core/story.js';
import { lookupAddress } from '../src/core/parcel.js';
import type { ScreenCriteria } from '../src/core/types.js';

const json = (body: unknown, status = 200, cache = true) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*',
      'cache-control': cache && status === 200 ? 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400' : 'no-store',
    },
  });

const list = (s: string | null) => (s ? s.split(',').map((x) => x.trim()).filter(Boolean) : undefined);
const int = (s: string | null, d: number) => (s && /^\d+$/.test(s) ? Number(s) : d);

/** Endpoints that need a loaded data release (the address lookup, the catalog and the status work without one). */
const NEEDS_RELEASE = new Set(['place', 'search', 'top', 'screen', 'compare', 'series', 'edges', 'story', 'within', 'owners']);
export const NO_RELEASE = {
  code: 'no_release',
  message: 'Place data is on its way. The datasheets for every state, county, city, ZIP code and census tract are built and being published to the site.',
  hint: 'Check back soon.',
} as const;

export async function route(name: string, q: URLSearchParams): Promise<unknown> {
  const data = serverData();
  switch (name) {
    case 'place':
      return getPlace(data, q.get('t') ?? '');
    case 'search':
      return { results: await searchPlaces(data, q.get('q') ?? '', int(q.get('limit'), 10)) };
    case 'top':
      return { results: await topPlaces(data, q.get('state') ?? undefined, int(q.get('limit'), 25), q.get('level') === 'metro' ? 'metro' : 'town') };
    case 'screen': {
      let c: ScreenCriteria;
      try {
        c = JSON.parse(q.get('c') ?? '{}');
      } catch {
        throw new CoreError('bad_input', 'The screen criteria (c) must be JSON.');
      }
      return screenPlaces(data, { ...c, filters: Array.isArray(c.filters) ? c.filters : [] });
    }
    case 'compare':
      return comparePlaces(data, list(q.get('p')) ?? [], list(q.get('fields')), q.get('base') ?? undefined);
    case 'series':
      return getSeries(data, q.get('t') ?? '', q.get('field') ?? '');
    case 'edges':
      return findEdges(data, q.get('t') ?? '', q.get('lens') ?? undefined, q.get('limit') ? int(q.get('limit'), 5) : undefined);
    case 'story': {
      const k = q.get('kind');
      const kind: StoryKind = k === 'economy' || k === 'housing' || k === 'people' ? k : 'full';
      return buildStory(data, q.get('t') ?? '', kind);
    }
    case 'parcel':
      return lookupAddress(data, q.get('address') ?? '');
    case 'owners':
      return topOwners(data, q.get('t') ?? '', { limit: int(q.get('limit'), 25) });
    case 'within':
      return rankWithin(data, q.get('t') ?? '', { level: q.get('level') ?? undefined, field: q.get('field') ?? undefined, order: q.get('order') === 'asc' ? 'asc' : 'desc' });
    case 'tiles': {
      const [index, rel] = await Promise.all([data.tilesIndex(), data.release()]);
      return { release: rel?.id ?? null, base: index ? tilesBase() : null, states: index?.states ?? {}, levels: index?.levels ?? {} };
    }
    case 'status': {
      const [rel, index] = await Promise.all([data.release(), data.tilesIndex()]);
      return { release: rel ? { id: rel.id, built: rel.built ?? null } : null, tiles: !!(index && tilesBase()) };
    }
    case 'catalog':
      return { ...catalog, loaded: await data.release() };
    default:
      throw new CoreError('bad_input', `Unknown data endpoint "${name}".`, 'Try place, search, top, screen, compare, series, edges, story, parcel, within, owners, tiles, status or catalog.');
  }
}

export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const name = (url.searchParams.get('path') ?? url.pathname.replace(/^\/api\/data\/?/, '')).replace(/\/+$/, '');
  try {
    const loaded = !!(await serverData().release());
    if (!loaded && NEEDS_RELEASE.has(name)) return json({ ok: false, ...NO_RELEASE }, 503);
    // Answers about a missing release are not cached, so the site picks up a release as soon as it is published.
    return json({ ok: true, ...(await route(name, url.searchParams) as object) }, 200, loaded && name !== 'catalog' && name !== 'parcel' && name !== 'status');
  } catch (e) {
    if (e instanceof CoreError) return json({ ok: false, code: e.code, message: e.message, hint: e.hint }, e.code === 'not_found' ? 404 : e.code === 'no_data' ? 503 : 400);
    console.error('data', name, e);
    return json({ ok: false, code: 'error', message: 'Something went wrong reading the data.' }, 500);
  }
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS' } });
}
