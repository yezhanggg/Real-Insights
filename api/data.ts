// Vercel function: the place data API. The website reads it; the agent and the MCP server call the same core
// functions directly. GET only, public data, cached at the edge.
//
//   /api/data/place?t=pa/philadelphia              a datasheet
//   /api/data/search?q=Philadelphia, PA&limit=10   places by name
//   /api/data/top?state=pa&limit=25                the largest towns
//   /api/data/screen?c={"state":"pa","filters":[…],"rank":{"field":"…"}}
//   /api/data/compare?p=pa/philadelphia,pa/pittsburgh,pa&base=pa&fields=a,b
//   /api/data/series?t=pa/philadelphia&field=median_gross_rent
//   /api/data/edges?t=pa/philadelphia&lens=median_gross_rent
//   /api/data/story?t=pa/philadelphia&kind=full
//   /api/data/parcel?address=1234 Market St, Philadelphia, PA   one address: places, flood zone, parcel record
//   /api/data/within?t=pa/philadelphia&level=zip&field=median_gross_rent   the places inside a place, ranked
//   /api/data/tiles                                where the map's boundary shapes are, and which states have them
//   /api/data/catalog                              fields, sources and the release
// (vercel.json rewrites /api/data/<name> to /api/data?path=<name>.)
import { catalog } from '../src/core/catalog.js';
import { comparePlaces } from '../src/core/compare.js';
import { findEdges } from '../src/core/edges.js';
import { CoreError, getPlace } from '../src/core/place.js';
import { screenPlaces } from '../src/core/screen.js';
import { searchPlaces, topPlaces } from '../src/core/search.js';
import { getSeries } from '../src/core/series.js';
import { serverData, tilesBase } from '../src/core/source-node.js';
import { rankWithin } from '../src/core/within.js';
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

export async function route(name: string, q: URLSearchParams): Promise<unknown> {
  const data = serverData();
  switch (name) {
    case 'place':
      return getPlace(data, q.get('t') ?? '');
    case 'search':
      return { results: await searchPlaces(data, q.get('q') ?? '', int(q.get('limit'), 10)) };
    case 'top':
      return { results: await topPlaces(data, q.get('state') ?? undefined, int(q.get('limit'), 25)) };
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
    case 'within':
      return rankWithin(data, q.get('t') ?? '', { level: q.get('level') ?? undefined, field: q.get('field') ?? undefined, order: q.get('order') === 'asc' ? 'asc' : 'desc' });
    case 'tiles': {
      const index = await data.tilesIndex();
      return { base: index ? tilesBase() : null, states: index?.states ?? {}, levels: index?.levels ?? {} };
    }
    case 'catalog':
      return { ...catalog, loaded: await data.release() };
    default:
      throw new CoreError('bad_input', `Unknown data endpoint "${name}".`, 'Try place, search, top, screen, compare, series, edges, story, parcel, within, tiles or catalog.');
  }
}

export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const name = (url.searchParams.get('path') ?? url.pathname.replace(/^\/api\/data\/?/, '')).replace(/\/+$/, '');
  try {
    return json({ ok: true, ...(await route(name, url.searchParams) as object) }, 200, name !== 'catalog' && name !== 'parcel');
  } catch (e) {
    if (e instanceof CoreError) return json({ ok: false, code: e.code, message: e.message, hint: e.hint }, e.code === 'not_found' ? 404 : e.code === 'no_data' ? 503 : 400);
    console.error('data', name, e);
    return json({ ok: false, code: 'error', message: 'Something went wrong reading the data.' }, 500);
  }
}

export function OPTIONS(): Response {
  return new Response(null, { status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS' } });
}
