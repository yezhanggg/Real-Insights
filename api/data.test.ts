// The data API before a data release is published (the live site until hosting is set up), and where production
// reads the release and the map tiles from.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const env = { ...process.env };
beforeAll(() => {
  // No local release, and every hosted file answers 404: the state of the site before publishing.
  process.env.DATA_DIR = '/nonexistent-release-for-tests';
  vi.stubGlobal('fetch', vi.fn(async () => new Response('not found', { status: 404 })));
});
afterAll(() => {
  process.env = env;
  vi.unstubAllGlobals();
});

const get = async (path: string) => {
  const { GET } = await import('./data');
  const r = await GET(new Request(`https://example.test/api/data/${path}`));
  return { status: r.status, cache: r.headers.get('cache-control'), body: (await r.json()) as Record<string, unknown> };
};

describe('the data API with no release', () => {
  it('says so in status, uncached', async () => {
    const r = await get('status');
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ ok: true, release: null, tiles: false });
    expect(r.cache).toBe('no-store');
  });
  it('answers no_release (503) for datasheets, search and rankings, never "no match" or a raw error', async () => {
    for (const path of ['place?t=pa/pittsburgh', 'search?q=Pittsburgh', 'top', 'within?t=pa', 'story?t=pa', 'compare?p=pa,oh']) {
      const r = await get(path);
      expect(r.status, path).toBe(503);
      expect(r.body, path).toMatchObject({ ok: false, code: 'no_release' });
      expect(r.cache, path).toBe('no-store');
    }
  });
  it('gives the map no tiles base, uncached', async () => {
    const r = await get('tiles');
    expect(r.body).toMatchObject({ ok: true, release: null, base: null });
    expect(r.cache).toBe('no-store');
  });
});

describe('where production reads the release', () => {
  it('joins DATA_BASE_URL and DATA_RELEASE, and puts the tiles beside the data', async () => {
    const { remoteRelease, tilesBase } = await import('../src/core/source-node.js');
    process.env.DATA_BASE_URL = 'https://host.example/storage/v1/object/public/data/';
    process.env.DATA_RELEASE = '2026-11-21';
    expect(remoteRelease()).toBe('https://host.example/storage/v1/object/public/data/2026-11-21');
    expect(tilesBase()).toBe('https://host.example/storage/v1/object/public/data/2026-11-21/tiles');
    process.env.TILES_BASE_URL = 'https://tiles.example/2026-11-21/';
    expect(tilesBase()).toBe('https://tiles.example/2026-11-21');
    delete process.env.TILES_BASE_URL;
  });
});
