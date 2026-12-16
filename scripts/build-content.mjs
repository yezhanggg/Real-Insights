#!/usr/bin/env node
// Compiles content/ (site settings + data layers) into src/generated/content.json, the one file both the website
// and the agent read. It also writes public/feed.xml (RSS of datasets, newest first: email services can mail it to
// subscribers) and public/sitemap.xml.
//
//   node scripts/build-content.mjs              # published layers only (what `npm run build` ships)
//   node scripts/build-content.mjs --examples   # also content/examples/ (what `npm run dev` shows, badged "Example")
//
// Every check here fails loudly with the file name, so a broken post never reaches the site.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT = join(ROOT, 'content');
const PUBLIC = join(ROOT, 'public');
const withExamples = process.argv.includes('--examples') || process.env.INCLUDE_EXAMPLES === '1';

const problems = [];
const fail = (file, msg) => problems.push(`${file.replace(ROOT + '/', '')}: ${msg}`);

// ------------------------------------------------------------------ helpers
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
function checkView(v, file, where) {
  if (!v || typeof v !== 'object') return fail(file, `${where} needs lng and lat`), null;
  const { lng, lat } = v;
  if (!isNum(lng) || lng < -180 || lng > 180) return fail(file, `${where}.lng must be a longitude (−180 to 180)`), null;
  if (!isNum(lat) || lat < -85 || lat > 85) return fail(file, `${where}.lat must be a latitude (−85 to 85)`), null;
  const out = { lng, lat, zoom: isNum(v.zoom) ? v.zoom : 12, pitch: isNum(v.pitch) ? v.pitch : 50, bearing: isNum(v.bearing) ? v.bearing : -15 };
  if (typeof v.name === 'string') out.name = v.name;
  return out;
}

const toDate = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === 'string' ? v.slice(0, 10) : null);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function bboxOf(geojson) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  const walk = (c) => {
    if (typeof c[0] === 'number') {
      b[0] = Math.min(b[0], c[0]);
      b[1] = Math.min(b[1], c[1]);
      b[2] = Math.max(b[2], c[0]);
      b[3] = Math.max(b[3], c[1]);
    } else for (const x of c) walk(x);
  };
  for (const f of geojson.features ?? []) if (f.geometry) walk(f.geometry.coordinates ?? []);
  return Number.isFinite(b[0]) ? b.map((x) => Math.round(x * 1e5) / 1e5) : null;
}

/** Field list with type and, for numbers, min / max, so the Atlas legend and the agent can describe a layer. */
function fieldsOf(geojson) {
  const stats = new Map();
  for (const f of geojson.features ?? []) {
    for (const [k, v] of Object.entries(f.properties ?? {})) {
      const s = stats.get(k) ?? { name: k, type: null, min: Infinity, max: -Infinity, examples: new Set() };
      if (typeof v === 'number' && Number.isFinite(v)) {
        s.type ??= 'number';
        s.min = Math.min(s.min, v);
        s.max = Math.max(s.max, v);
      } else if (v != null && v !== '') {
        s.type = s.type === 'number' ? 'mixed' : 'text';
        if (s.examples.size < 4) s.examples.add(String(v).slice(0, 40));
      }
      stats.set(k, s);
    }
  }
  return [...stats.values()].map((s) =>
    s.type === 'number' ? { name: s.name, type: 'number', min: s.min, max: s.max } : { name: s.name, type: s.type ?? 'empty', examples: [...s.examples] },
  );
}

// ------------------------------------------------------------------ site
const siteFile = join(CONTENT, 'site.yaml');
const site = YAML.parse(readFileSync(siteFile, 'utf8'));
for (const k of ['title', 'tagline', 'author', 'url']) if (!site[k]) fail(siteFile, `needs "${k}"`);
site.url = String(site.url ?? '').replace(/\/$/, '');
site.home = checkView(site.home, siteFile, 'home');
site.gate = ['off', 'data', 'map'].includes(site.gate) ? site.gate : 'map';
site.launched = site.launched !== false;

// ------------------------------------------------------------------ layers
function readLayers(dir, example) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir).filter((n) => /\.ya?ml$/.test(n)).sort()) {
    const file = join(dir, name);
    let d;
    try {
      d = YAML.parse(readFileSync(file, 'utf8')) ?? {};
    } catch (e) {
      fail(file, `not valid YAML: ${e.message}`);
      continue;
    }
    const id = d.id ?? basename(name).replace(/\.ya?ml$/, '');
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) fail(file, 'id must be lowercase letters, numbers and dashes');
    for (const k of ['title', 'source']) if (!d[k]) fail(file, `needs "${k}"`);
    if (!d.data && !d.tiles) fail(file, 'needs "data" (a GeoJSON file under public/) or "tiles" (an XYZ raster URL)');
    const layer = {
      id,
      title: d.title,
      dek: d.dek ?? '',
      about: d.about ?? '',
      source: typeof d.source === 'string' ? { name: d.source } : d.source,
      license: d.license ?? null,
      updated: toDate(d.updated),
      tags: d.tags ?? [],
      place: d.place ? checkView(d.place, file, 'place') : null,
      style: d.style ?? {},
      legend: d.legend ?? null,
      popup: d.popup ?? null,
      // Optional cover photo for the "Latest updates" list (a URL, or a file under public/).
      image: typeof d.image === 'string' ? d.image : null,
      example: example || undefined,
    };
    if (d.data) {
      const rel = String(d.data).replace(/^\//, '');
      const path = join(PUBLIC, rel);
      layer.data = '/' + rel;
      if (!existsSync(path)) fail(file, `data file not found: public/${rel}`);
      else {
        try {
          const gj = JSON.parse(readFileSync(path, 'utf8'));
          layer.count = gj.features?.length ?? 0;
          layer.bbox = bboxOf(gj);
          layer.fields = fieldsOf(gj);
          layer.geometry = gj.features?.[0]?.geometry?.type?.replace('Multi', '') ?? null;
          layer.bytes = readFileSync(path).length;
        } catch (e) {
          fail(file, `public/${rel} is not valid GeoJSON: ${e.message}`);
        }
      }
    } else {
      layer.tiles = d.tiles;
      layer.geometry = 'Raster';
      layer.bbox = d.bbox ?? null;
    }
    out.push(layer);
  }
  return out;
}

const layers = [...readLayers(join(CONTENT, 'layers'), false), ...(withExamples ? readLayers(join(CONTENT, 'examples', 'layers'), true) : [])];
const seen = new Set();
for (const l of layers) {
  if (seen.has(l.id)) fail(join(CONTENT, 'layers'), `two layers share the id "${l.id}"`);
  seen.add(l.id);
}
// Newest first: the landing page and the feed list what changed most recently.
layers.sort((a, b) => (b.updated ?? '').localeCompare(a.updated ?? '') || a.title.localeCompare(b.title));

// ------------------------------------------------------------------ place data catalog (content/data/)
// sources.yaml + fields.yaml describe every value a place page can show; data-release.yaml (written by
// pipeline/publish_release.py) says which data release the site reads. Compiled into src/generated/catalog.json.
const UNITS = ['count', 'usd', 'usd_big', 'usd_month', 'pct', 'years', 'year', 'per_sqmi', 'ratio'];
const LEVELS = ['us', 'region', 'state', 'metro', 'county', 'town', 'zip', 'tract'];
const SERIES = ['acs_windows', 'pep', 'bps', 'sales_years'];
function readCatalog() {
  const dir = join(CONTENT, 'data');
  const sourcesFile = join(dir, 'sources.yaml');
  const fieldsFile = join(dir, 'fields.yaml');
  if (!existsSync(sourcesFile) || !existsSync(fieldsFile)) return null;
  const sources = YAML.parse(readFileSync(sourcesFile, 'utf8')) ?? [];
  const { sections = [], fields = [] } = YAML.parse(readFileSync(fieldsFile, 'utf8')) ?? {};
  const sourceIds = new Set();
  for (const s of sources) {
    for (const k of ['id', 'name', 'publisher', 'url', 'cadence']) if (!s[k]) fail(sourcesFile, `source ${s.id ?? '?'} needs "${k}"`);
    if (sourceIds.has(s.id)) fail(sourcesFile, `two sources share the id "${s.id}"`);
    sourceIds.add(s.id);
  }
  const sectionIds = new Set(sections.map((s) => s.id));
  const fieldIds = new Set();
  for (const f of fields) {
    const where = `field ${f.id ?? '?'}`;
    if (!/^[a-z][a-z0-9_]*$/.test(f.id ?? '')) fail(fieldsFile, `${where}: id must be lowercase letters, numbers and _`);
    if (fieldIds.has(f.id)) fail(fieldsFile, `two fields share the id "${f.id}"`);
    fieldIds.add(f.id);
    for (const k of ['label', 'section', 'unit', 'kind', 'source', 'levels', 'definition']) if (f[k] == null) fail(fieldsFile, `${where} needs "${k}"`);
    if (!sectionIds.has(f.section)) fail(fieldsFile, `${where}: unknown section "${f.section}"`);
    if (!UNITS.includes(f.unit)) fail(fieldsFile, `${where}: unit must be one of ${UNITS.join(', ')}`);
    if (!['level', 'rate'].includes(f.kind)) fail(fieldsFile, `${where}: kind must be level or rate`);
    if (f.series && !SERIES.includes(f.series)) fail(fieldsFile, `${where}: series must be one of ${SERIES.join(', ')}`);
    for (const l of f.levels ?? []) if (!LEVELS.includes(l)) fail(fieldsFile, `${where}: unknown level "${l}"`);
    const srcs = typeof f.source === 'string' ? [f.source] : Object.values(f.source ?? {});
    for (const s of srcs) if (!sourceIds.has(s)) fail(fieldsFile, `${where}: unknown source "${s}"`);
    if (f.source === 'derived' && !f.method) fail(fieldsFile, `${where}: a derived value needs a "method" in words`);
  }
  for (const f of fields) if (f.base && !fieldIds.has(f.base.field)) fail(fieldsFile, `field ${f.id}: base field "${f.base.field}" doesn't exist`);
  // Methods for modelled estimates: published only once the author marks them approved.
  const methods = [];
  const methodsDir = join(CONTENT, 'methods');
  if (existsSync(methodsDir))
    for (const name of readdirSync(methodsDir).filter((n) => n.endsWith('.md')).sort()) {
      const text = readFileSync(join(methodsDir, name), 'utf8');
      const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
      const meta = m ? YAML.parse(m[1]) ?? {} : {};
      methods.push({ id: basename(name, '.md'), title: meta.title ?? basename(name, '.md'), approved: meta.approved === true, summary: meta.summary ?? '' });
    }
  for (const f of fields) if (f.model && !methods.some((m) => m.id === f.model)) fail(fieldsFile, `field ${f.id}: no method "${f.model}" in content/methods/`);
  const releaseFile = join(CONTENT, 'data-release.yaml');
  const release = existsSync(releaseFile) ? YAML.parse(readFileSync(releaseFile, 'utf8')) ?? null : null;
  return { sources, sections, fields: fields.map(({ acs, ...rest }) => rest), methods, release };
}
const catalog = readCatalog();

if (problems.length) {
  console.error(`\n✗ content has ${problems.length} problem${problems.length > 1 ? 's' : ''}:\n  - ${problems.join('\n  - ')}\n`);
  process.exit(1);
}
mkdirSync(join(ROOT, 'src', 'generated'), { recursive: true });
writeFileSync(join(ROOT, 'src', 'generated', 'catalog.json'), JSON.stringify(catalog ?? { sources: [], sections: [], fields: [], methods: [], release: null }));

// ------------------------------------------------------------------ write
mkdirSync(join(ROOT, 'src', 'generated'), { recursive: true });
writeFileSync(join(ROOT, 'src', 'generated', 'content.json'), JSON.stringify({ site, layers, built: new Date().toISOString() }));

const published = layers.filter((l) => !l.example);
const rfc822 = (d) => new Date(`${d ?? new Date().toISOString().slice(0, 10)}T12:00:00Z`).toUTCString();
const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>${esc(site.title)}</title>
<link>${esc(site.url)}</link>
<description>${esc(site.tagline)}</description>
<language>en-us</language>
<atom:link href="${esc(site.url)}/feed.xml" rel="self" type="application/rss+xml"/>
${published
  .map(
    (l) => `<item>
<title>${esc(l.title)}</title>
<link>${esc(site.url)}/map/${l.id}</link>
<guid isPermaLink="false">${esc(l.id)}@${esc(l.updated ?? '')}</guid>
<pubDate>${rfc822(l.updated)}</pubDate>
<description>${esc(`${l.dek} Source: ${l.source?.name ?? ''}.`)}</description>
</item>`,
  )
  .join('\n')}
</channel>
</rss>
`;
writeFileSync(join(PUBLIC, 'feed.xml'), feed);
const urls = ['', '/map', ...published.map((l) => `/map/${l.id}`)];
writeFileSync(
  join(PUBLIC, 'sitemap.xml'),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${esc(site.url + u)}</loc></url>`).join('\n')}\n</urlset>\n`,
);

console.log(
  `✓ content: ${layers.length} layer${layers.length === 1 ? '' : 's'}${withExamples ? ' (examples included)' : ''}` +
    (catalog ? `, ${catalog.fields.length} place fields from ${catalog.sources.length} sources${catalog.release ? `, data release ${catalog.release.id}` : ', no data release yet'}` : ''),
);
