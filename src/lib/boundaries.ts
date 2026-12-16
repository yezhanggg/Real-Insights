// The boundary layers: outlines of states, metro areas, counties, cities and towns, ZIP codes or census tracts, one
// kind at a time, with no fill. Hover shows a shape's name; a click selects it and opens its datasheet in the right
// panel. The shapes are PMTiles beside the data release (pipeline/build_tiles.py): states, metro areas and counties
// are one national file each, the rest one file a state, and only the states in view load. Each shape's id is its place token, so the
// hovered and selected shapes are marked with feature state.
import maplibregl, { type Map as MLMap, type MapMouseEvent } from 'maplibre-gl';
import { Protocol } from 'pmtiles';
import { getData } from './api';
import { VIOLET } from './map';
import { parse } from '../core/tokens';
import { useApp, type BoundaryLevel } from './store';

export const BOUNDARIES: { id: BoundaryLevel; label: string; one: string; minzoom: number }[] = [
  { id: 'state', label: 'State', one: 'states', minzoom: 0 },
  { id: 'metro', label: 'Metro', one: 'metro areas', minzoom: 2 },
  { id: 'county', label: 'County', one: 'counties', minzoom: 3 },
  { id: 'town', label: 'City', one: 'cities and towns', minzoom: 6 },
  { id: 'zip', label: 'ZIP', one: 'ZIP codes', minzoom: 7 },
  { id: 'tract', label: 'Tract', one: 'census tracts', minzoom: 8.5 },
];
const MIN = Object.fromEntries(BOUNDARIES.map((b) => [b.id, b.minzoom])) as Record<BoundaryLevel, number>;
/** The kind of place whose outlines suit a zoom: a few to a few dozen shapes on screen. */
export const levelForZoom = (z: number): BoundaryLevel => (z >= 11.5 ? 'tract' : z >= 9.5 ? 'town' : z >= 5.5 ? 'county' : 'state');
const NATIONAL = new Set<BoundaryLevel>(['state', 'metro', 'county']);
const WIDTH: Record<BoundaryLevel, number> = { state: 1.8, metro: 1.6, county: 1.4, town: 1.3, zip: 1.2, tract: 1 };
const MAX_STATES = 8;

interface TilesInfo {
  /** The data release in use; null before one is published. */
  release?: string | null;
  base: string | null;
  states: Record<string, { bbox?: [number, number, number, number]; town?: boolean; zip?: boolean; tract?: boolean }>;
  levels: { state?: boolean; metro?: boolean; county?: boolean };
}
let tilesInfo: Promise<TilesInfo> | null = null;
export const loadTiles = () => (tilesInfo ??= getData<TilesInfo>('tiles').catch((e) => ((tilesInfo = null), Promise.reject(e))));

let protocolAdded = false;
function addProtocol() {
  if (protocolAdded) return;
  maplibregl.addProtocol('pmtiles', new Protocol().tile);
  protocolAdded = true;
}

const srcId = (level: BoundaryLevel, st: string) => (NATIONAL.has(level) ? `bd-${level}` : `bd-${level}-${st}`);
const levelOfSrc = (src: string) => src.split('-')[1] as BoundaryLevel;
const sources = new Set<string>();
let hovered: { src: string; id: string } | null = null;
let selected: string | null = null;
let tip: maplibregl.Popup | null = null;

/** The kind of shape a token is drawn as, when it is one of the boundary layers. */
export function boundaryOf(token: string): BoundaryLevel | null {
  const l = parse(token)?.level;
  return l === 'state' || l === 'metro' || l === 'county' || l === 'town' || l === 'zip' || l === 'tract' ? l : null;
}

function bboxOf(b: [number, number, number, number]): [number, number, number, number] {
  // Alaska crosses the date line; its box would cover the world.
  return b[2] - b[0] > 180 ? [-180, b[1], -129.9, b[3]] : b;
}

function statesInView(map: MLMap, info: TilesInfo, level: BoundaryLevel): string[] {
  const b = map.getBounds();
  const c = map.getCenter();
  const out: { st: string; d: number }[] = [];
  for (const [st, s] of Object.entries(info.states)) {
    if (!s.bbox || !s[level as 'town' | 'zip' | 'tract']) continue;
    const [w, so, e, n] = bboxOf(s.bbox);
    if (e < b.getWest() || w > b.getEast() || n < b.getSouth() || so > b.getNorth()) continue;
    const inside = c.lng >= w && c.lng <= e && c.lat >= so && c.lat <= n;
    out.push({ st, d: inside ? 0 : Math.hypot((w + e) / 2 - c.lng, (so + n) / 2 - c.lat) });
  }
  return out.sort((x, y) => x.d - y.d).slice(0, MAX_STATES).map((x) => x.st);
}

function before(map: MLMap): string | undefined {
  if (map.getLayer('buildings-3d')) return 'buildings-3d';
  return map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
}

function ensureSource(map: MLMap, info: TilesInfo, level: BoundaryLevel, st: string): string {
  const id = srcId(level, st);
  if (map.getSource(id)) return id;
  addProtocol();
  const base = info.base!.startsWith('/') ? `${location.origin}${info.base}` : info.base!;
  const file = NATIONAL.has(level) ? `${level}.pmtiles` : `${level}/${st}.pmtiles`;
  map.addSource(id, { type: 'vector', url: `pmtiles://${base}/${file}`, promoteId: 't', attribution: 'Boundaries: U.S. Census Bureau' });
  const at = before(map);
  const sel = ['boolean', ['feature-state', 'sel'], false];
  const hov = ['boolean', ['feature-state', 'hover'], false];
  map.addLayer(
    {
      id: `${id}-fill`,
      type: 'fill',
      source: id,
      'source-layer': level,
      minzoom: MIN[level],
      // Outlines only: no colouring by value. The selected shape gets the faintest tint so it reads as picked.
      paint: { 'fill-color': VIOLET, 'fill-opacity': ['case', sel, 0.07, hov, 0.04, 0] },
    } as unknown as maplibregl.FillLayerSpecification,
    at,
  );
  map.addLayer(
    {
      id: `${id}-line`,
      type: 'line',
      source: id,
      'source-layer': level,
      minzoom: MIN[level],
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': ['case', sel, VIOLET, hov, '#7c3aed', '#334155'],
        'line-opacity': ['case', sel, 1, hov, 0.95, 0.72],
        'line-width': ['case', sel, 3, hov, WIDTH[level] + 1, WIDTH[level]],
      },
    } as unknown as maplibregl.LineLayerSpecification,
    at,
  );
  sources.add(id);
  if (selected && boundaryOf(selected) === level) map.setFeatureState({ source: id, sourceLayer: level, id: selected }, { sel: true });
  return id;
}

function show(map: MLMap, level: BoundaryLevel | null) {
  for (const src of sources) {
    const vis = levelOfSrc(src) === level ? 'visible' : 'none';
    for (const id of [`${src}-fill`, `${src}-line`]) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', vis);
  }
}

/** Bring the map in step with the store: show the chosen kind of shape, loading the states in view. */
export async function syncBoundaries(map: MLMap) {
  const { boundary: level } = useApp.getState();
  show(map, level);
  if (!level) return useApp.setState({ boundaryInfo: null });
  let info: TilesInfo;
  try {
    info = await loadTiles();
  } catch {
    if (useApp.getState().boundary === level) useApp.setState({ boundaryInfo: { status: 'error', message: 'The boundary shapes didn’t load.' } });
    return;
  }
  if (useApp.getState().boundary !== level) return;
  // Before a data release is published there are no shapes to draw (the live site until then): say so plainly.
  if (!info.release) return useApp.setState({ boundaryInfo: { status: 'soon', message: 'Boundary shapes go up with the place data, which is on its way. Search, datasets and Ask the map work now.' } });
  if (!info.base) return useApp.setState({ boundaryInfo: { status: 'no_tiles', message: 'Boundary shapes for this data release are on their way. Search a place to open its datasheet in the meantime.' } });
  const one = BOUNDARIES.find((b) => b.id === level)!;
  if (NATIONAL.has(level) && !info.levels[level as 'state' | 'metro' | 'county']) return useApp.setState({ boundaryInfo: { status: 'no_tiles', message: `The ${one.one} aren’t drawn for this data release yet. Pick another kind of place.` } });
  if (map.getZoom() < MIN[level]) return useApp.setState({ boundaryInfo: { status: 'zoom', message: `Zoom in to see ${one.one}.` } });
  if (NATIONAL.has(level)) ensureSource(map, info, level, '');
  else {
    const states = statesInView(map, info, level);
    if (!states.length) return useApp.setState({ boundaryInfo: { status: 'zoom', message: 'Move the map over the United States.' } });
    for (const st of states) ensureSource(map, info, level, st);
  }
  show(map, level);
  useApp.setState({ boundaryInfo: { status: 'ok' } });
}

/** Outline the selected place (and only it), wherever its shape is loaded. */
export function syncSelected(map: MLMap) {
  const want = useApp.getState().place;
  if (want === selected) return;
  for (const src of sources) {
    const lv = levelOfSrc(src);
    if (selected && boundaryOf(selected) === lv) map.setFeatureState({ source: src, sourceLayer: lv, id: selected }, { sel: false });
    if (want && boundaryOf(want) === lv) map.setFeatureState({ source: src, sourceLayer: lv, id: want }, { sel: true });
  }
  selected = want;
}

/** The bounding box of a place's outline, from the shape tiles loaded so far; null when none are. */
export function shapeBounds(map: MLMap, token: string): [number, number, number, number] | null {
  const level = boundaryOf(token);
  if (!level) return null;
  let b: [number, number, number, number] | null = null;
  const grow = (c: number[]) => {
    const [x, y] = c;
    b = b ? [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)] : [x, y, x, y];
  };
  for (const src of sources) {
    if (levelOfSrc(src) !== level || !map.getSource(src)) continue;
    for (const f of map.querySourceFeatures(src, { sourceLayer: level, filter: ['==', ['get', 't'], token] })) {
      const g = f.geometry;
      const rings = g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : [];
      for (const ring of rings) for (const c of ring) grow(c);
    }
  }
  return b;
}

function visibleFills(map: MLMap): string[] {
  const level = useApp.getState().boundary;
  if (!level) return [];
  return [...sources].filter((s) => levelOfSrc(s) === level).map((s) => `${s}-fill`).filter((id) => map.getLayer(id));
}

function featureAt(map: MLMap, p: maplibregl.PointLike) {
  const layers = visibleFills(map);
  return layers.length ? map.queryRenderedFeatures(p, { layers })[0] : undefined;
}

/** A shape's name for the hover label: from the tile, or read off the token (ZIPs and tracts). */
export function shapeName(token: string, n?: unknown): string {
  if (typeof n === 'string' && n) return n;
  if (token.startsWith('zip/')) return `ZIP ${token.slice(4)}`;
  if (token.startsWith('tract/')) {
    const c = token.slice(-6);
    return `Tract ${c.slice(0, 4).replace(/^0+(?=\d)/, '')}${c.slice(4) === '00' ? '' : `.${c.slice(4)}`}`;
  }
  return token;
}

/** Hover: mark the shape under the pointer and show its name. True when the pointer is over one. */
export function boundaryHover(map: MLMap, e: MapMouseEvent): boolean {
  const f = featureAt(map, e.point);
  const id = f?.properties?.t as string | undefined;
  if (hovered && (hovered.id !== id || hovered.src !== f?.source)) {
    if (map.getSource(hovered.src)) map.setFeatureState({ source: hovered.src, sourceLayer: levelOfSrc(hovered.src), id: hovered.id }, { hover: false });
    hovered = null;
  }
  if (!f || !id) {
    tip?.remove();
    return false;
  }
  if (!hovered) {
    hovered = { src: f.source, id };
    map.setFeatureState({ source: f.source, sourceLayer: levelOfSrc(f.source), id }, { hover: true });
  }
  tip ??= new maplibregl.Popup({ closeButton: false, closeOnClick: false, offset: 14, className: 'bd-tip', maxWidth: '260px' });
  tip.setLngLat(e.lngLat).setText(shapeName(id, f.properties?.n));
  if (!tip.isOpen()) tip.addTo(map);
  return true;
}

export function boundaryLeave(map: MLMap) {
  if (hovered && map.getSource(hovered.src)) map.setFeatureState({ source: hovered.src, sourceLayer: levelOfSrc(hovered.src), id: hovered.id }, { hover: false });
  hovered = null;
  tip?.remove();
}

/** A click on a shape selects its place. True when the click was on one. */
export function boundaryClick(map: MLMap, e: MapMouseEvent): boolean {
  const id = featureAt(map, e.point)?.properties?.t as string | undefined;
  if (!id) return false;
  selectPlace(id, { fly: false });
  return true;
}

/** Select a place: its datasheet opens in the right panel, its kind of shape is drawn, and the map goes to it. */
export function selectPlace(token: string, { fly = true }: { fly?: boolean } = {}) {
  const s = useApp.getState();
  const level = boundaryOf(token);
  s.set({ place: token, placeFly: fly, panelOpen: true, feature: null, ...(level && fly ? { boundary: level } : {}) });
}

/** Forget the map's shape sources (the map was removed). */
export function resetBoundaries() {
  sources.clear();
  hovered = null;
  selected = null;
  tip?.remove();
  tip = null;
}
