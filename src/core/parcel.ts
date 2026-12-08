// One street address: where it is (tract, ZIP, town, county), its FEMA flood zone, and — in Philadelphia and
// Allegheny County (Pittsburgh) — the parcel's public assessment record. Read live from each publisher at request time.
// Areas, not people: owner names and mailing addresses are never requested or returned.
import { parse } from './tokens.js';
import type { PlaceRef } from './types.js';
import { Data, refOf } from './values.js';

export interface Fact {
  label: string;
  value: string;
  source: string;
  url: string;
}
export interface ParcelResult {
  status: 'found' | 'not_found' | 'unavailable';
  query: string;
  matchedAddress?: string;
  location?: { lat: number; lon: number };
  places: PlaceRef[];
  flood?: { zone: string | null; inSpecialFloodHazardArea: boolean | null; panel?: string; text: string };
  parcel?: { id: string; facts: Fact[]; source: string; url: string };
  checkedOn: string;
  notes: string[];
}

const GEOCODER = 'https://geocoding.geo.census.gov/geocoder/geographies/onelineaddress';
const NFHL = 'https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28/query';
const OPA = 'https://phl.carto.com/api/v2/sql';
const WPRDC = 'https://data.wprdc.org/api/3/action/datastore_search';
const ALLEGHENY_RESOURCE = '65855e14-549e-4992-b5be-d629afc676fa';

async function getJson(url: string, ms = 15000): Promise<unknown> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(t);
  }
}
const money = (v: unknown) => (typeof v === 'number' && v > 0 ? `$${Math.round(v).toLocaleString('en-US')}` : null);
const num = (v: unknown, unit = '') => (typeof v === 'number' && v > 0 ? `${Math.round(v).toLocaleString('en-US')}${unit}` : null);
const sql = (s: string) => s.replace(/'/g, "''");

export async function lookupAddress(data: Data, address: string): Promise<ParcelResult> {
  const checkedOn = new Date().toISOString().slice(0, 10);
  const q = String(address ?? '').trim().slice(0, 200);
  const out: ParcelResult = { status: 'not_found', query: q, places: [], checkedOn, notes: [] };
  if (q.length < 6) return { ...out, notes: ['Give a street address with its city and state.'] };
  let g: { addressMatches?: { matchedAddress: string; coordinates: { x: number; y: number }; geographies: Record<string, { GEOID: string; NAME: string }[]> }[] };
  try {
    const u = `${GEOCODER}?${new URLSearchParams({ address: q, benchmark: 'Public_AR_Current', vintage: 'Current_Current', layers: 'Census Tracts,Counties,Incorporated Places,2020 Census ZIP Code Tabulation Areas', format: 'json' })}`;
    g = ((await getJson(u, 20000)) as { result: typeof g }).result;
  } catch (e) {
    return { ...out, status: 'unavailable', notes: [`The Census Geocoder did not answer (${(e as Error).message}). Try again shortly.`] };
  }
  const m = g.addressMatches?.[0];
  if (!m) return { ...out, notes: ['The Census Geocoder found no match. Check the spelling, add the ZIP code, or the address may be too new for its records.'] };
  out.status = 'found';
  out.matchedAddress = m.matchedAddress;
  out.location = { lat: m.coordinates.y, lon: m.coordinates.x };
  if ((g.addressMatches?.length ?? 0) > 1) out.notes.push(`The geocoder matched ${g.addressMatches!.length} addresses; this is the first (${m.matchedAddress}). Check it is the right one.`);

  // The places it sits in, as tokens (the tract's parents give its town).
  const tract = m.geographies['Census Tracts']?.[0]?.GEOID;
  const zcta = m.geographies['2020 Census ZIP Code Tabulation Areas']?.[0]?.GEOID;
  const county = m.geographies['Counties']?.[0]?.GEOID;
  const tokens = [tract && `tract/${tract}`, zcta && `zip/${zcta}`].filter(Boolean) as string[];
  const tractHit = tract ? await data.row(`tract/${tract}`) : null;
  for (const p of tractHit?.row.p ?? (county ? [`county/${county}`] : [])) if (!tokens.includes(p) && !['us'].includes(p) && !p.startsWith('region/')) tokens.push(p);
  for (const t of tokens) {
    const ref = (await data.ref(t)) ?? (parse(t) && t.startsWith('tract/') && tractHit ? refOf(tractHit.row, 'tract') : null);
    if (ref) out.places.push(ref);
  }

  // FEMA's National Flood Hazard Layer at the point.
  try {
    const u = `${NFHL}?${new URLSearchParams({ geometry: `${m.coordinates.x},${m.coordinates.y}`, geometryType: 'esriGeometryPoint', inSR: '4326', spatialRel: 'esriSpatialRelIntersects', outFields: 'FLD_ZONE,ZONE_SUBTY,SFHA_TF,DFIRM_ID', returnGeometry: 'false', f: 'json' })}`;
    const f = (await getJson(u)) as { features?: { attributes: Record<string, string> }[] };
    const a = f.features?.[0]?.attributes;
    out.flood = a
      ? {
          zone: a.FLD_ZONE ?? null,
          inSpecialFloodHazardArea: a.SFHA_TF === 'T',
          panel: a.DFIRM_ID,
          text: `FEMA flood zone ${a.FLD_ZONE}${a.ZONE_SUBTY ? ` (${a.ZONE_SUBTY.toLowerCase()})` : ''}: ${a.SFHA_TF === 'T' ? 'inside' : 'outside'} the 1% annual chance (100-year) floodplain.`,
        }
      : { zone: null, inSpecialFloodHazardArea: null, text: 'No FEMA flood zone is mapped at this point (the area may not be studied).' };
  } catch {
    out.notes.push('FEMA\'s flood map service did not answer; the flood zone is not known yet.');
  }

  // The parcel record, where a county publishes it openly.
  const [, num0, street] = m.matchedAddress.match(/^(\d+)[A-Z-]*\s+([^,]+),/) ?? [];
  try {
    if (county === '42101' && num0 && street) {
      const cols = 'parcel_number,location,category_code_description,building_code_description,total_area,total_livable_area,year_built,number_stories,number_of_bedrooms,market_value,sale_date,sale_price,zoning';
      const u = `${OPA}?q=${encodeURIComponent(`SELECT ${cols} FROM opa_properties_public WHERE location ILIKE '${sql(`${num0} ${street}`)}%' ORDER BY market_value DESC NULLS LAST LIMIT 1`)}`;
      const r = ((await getJson(u)) as { rows?: Record<string, unknown>[] }).rows?.[0];
      if (r) {
        const src = 'City of Philadelphia, Office of Property Assessment (OPA)';
        const url = `https://property.phila.gov/?p=${r.parcel_number}`;
        const facts: [string, string | null][] = [
          ['Use', String(r.category_code_description ?? '') || null],
          ['Building', String(r.building_code_description ?? '') || null],
          ['Zoning', String(r.zoning ?? '') || null],
          ['Lot area', num(r.total_area, ' sq ft')],
          ['Livable area', num(r.total_livable_area, ' sq ft')],
          ['Year built', r.year_built && r.year_built !== '0' ? String(r.year_built) : null],
          ['Stories', num(r.number_stories)],
          ['Market value (assessment)', money(r.market_value)],
          ['Last sale', r.sale_date ? `${String(r.sale_date).slice(0, 10)}${money(r.sale_price) ? `, ${money(r.sale_price)}` : ''}` : null],
        ];
        out.parcel = { id: String(r.parcel_number), source: src, url, facts: facts.filter(([, v]) => v).map(([label, value]) => ({ label, value: value!, source: src, url })) };
        if (typeof r.sale_price === 'number' && r.sale_price < 1000) out.notes.push('A sale price under $1,000 is usually a transfer between related parties, not a market sale.');
      }
    } else if (county === '42003' && num0 && street) {
      const u = `${WPRDC}?${new URLSearchParams({ resource_id: ALLEGHENY_RESOURCE, q: `${num0} ${street}`, limit: '10' })}`;
      const rows = ((await getJson(u)) as { result?: { records?: Record<string, unknown>[] } }).result?.records ?? [];
      const r = rows.find((x) => String(x.PROPERTYHOUSENUM) === num0 && String(x.PROPERTYADDRESS ?? '').toUpperCase().startsWith(street.toUpperCase().split(' ')[0])) ?? null;
      if (r) {
        const src = 'Allegheny County Office of Property Assessments, via WPRDC';
        const url = `https://www2.alleghenycounty.us/RealEstate/GeneralInfo?ID=${r.PARID}`;
        const facts: [string, string | null][] = [
          ['Municipality', String(r.MUNIDESC ?? '').replace(/\s+/g, ' ') || null],
          ['Class', String(r.CLASSDESC ?? '') || null],
          ['Use', String(r.USEDESC ?? '') || null],
          ['Lot area', num(r.LOTAREA, ' sq ft')],
          ['Year built', num(r.YEARBLT)?.replace(/,/g, '') ?? null],
          ['Fair market value (assessment)', money(r.FAIRMARKETTOTAL)],
          ['Last sale', r.SALEDATE ? `${r.SALEDATE}${money(r.SALEPRICE) ? `, ${money(r.SALEPRICE)}` : ''}` : null],
          ['Abatement', r.ABATEMENTFLAG === 'Y' ? 'Yes' : null],
        ];
        out.parcel = { id: String(r.PARID), source: src, url, facts: facts.filter(([, v]) => v).map(([label, value]) => ({ label, value: value!, source: src, url })) };
      }
    } else out.notes.push('Parcel records are connected for Philadelphia and Allegheny County so far; elsewhere, check the county assessor.');
  } catch {
    out.notes.push('The county\'s parcel records did not answer; try again shortly.');
  }
  if ((county === '42101' || county === '42003') && !out.parcel) out.notes.push('No parcel record matched this address exactly; a corner or a condominium can be filed under another address.');
  out.notes.push('Owner names are not shown: Vision REAL describes places, not people.');
  return out;
}
