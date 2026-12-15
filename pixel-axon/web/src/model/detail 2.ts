// buildings_detail.json (model3d/enrich.py): one record per building, in buildings.json order, merged from the
// City's open data, OpenStreetMap, Wikidata, Overture, FEMA and the Census, in two files. buildings_detail.json
// (about 0.4 MB; ModelScene prefetches it a few seconds after the model is up, a pin fetches it at once) holds what
// the hover tooltip, the card's header, badges and Overview need: the display name, the checks and a few fields per
// section (model3d/enrich.py CORE). buildings_detail_more.json holds the rest and every missing reason; it is
// fetched the first time a building is pinned (useDetailMore) and merged into the same records, so the components
// read one shape. Before it is merged, a section absent from a record means "not loaded yet", not "missing".
//
// Every section is named by its source key, so every value traces to sources[key] (name, licence, vintage) and
// sources[key].fields[field] (what it means, how it was derived). A section { _m } is missing, with its reason;
// an absent section means the source holds nothing for that building. Repeated strings are indexes into terms,
// overlays and districts (see the field notes in sources).
import { useEffect, useState } from "react";
import { loadSites, pickSite } from "../data";
import { assetUrl, probeModel } from "./info";

export type FieldMeta = { label?: string; unit?: string; note?: string };
export type SourceMeta = {
  title: string;
  name: string;
  url?: string;
  licence?: string;
  vintage?: string;
  fetched?: string;
  fields: Record<string, FieldMeta>;
  /** census only: what each column of Detail.tracts means */
  tract_fields?: Record<string, FieldMeta>;
};

/** A string, or an index into Detail.terms. */
export type Term = string | number;
type Missing = { _m?: string };

export type NameRec = { v: string | null; src: string | null; how?: string; other?: [string, string][] };

export type OpaRec = Missing & {
  records?: number;
  use?: Term; // the building type carrying the most market value (enrich/opa.py)
  use_value_share?: number;
  use_conflict?: string;
  main_parcel?: string;
  match?: Term;
  category?: Term;
  category_mix?: [string, number][];
  building_description?: Term;
  building_description_new?: Term;
  market_value?: number;
  taxable_value?: number;
  exempt_value?: number;
  market_value_per_m2?: number;
  livable_area_sqft?: number;
  land_area_sqft?: number;
  year_built?: number;
  year_built_estimated?: boolean;
  stories?: number;
  zoning?: string;
  exterior_condition_label?: Term;
  interior_condition_label?: Term;
  quality_grade?: Term;
  census_tract?: string;
};

export type AssessRec = Missing & {
  market_value_by_year?: (number | null)[]; // [first tax year, value, value next year, ...]
  market_value_latest?: number;
  n_parcels?: number;
  parcels_by_year?: Record<string, number>;
  change_pct_total?: number;
  change_pct_5y?: number;
  parcels_shared?: number;
  parcels_without_history?: number;
};

export type SaleRow = { date: string; price: number; parcels?: number };
export type SalesRec = Missing & {
  kind?: "condo" | "whole";
  n_parcels?: number;
  sales_count?: number;
  sales_count_10y?: number;
  first_sale_date?: string;
  latest_sale_date?: string;
  latest_sale_price?: number;
  latest_sale_parcels?: number;
  last_sales?: SaleRow[];
  unit_sales_5y?: number;
  unit_sales_prev_5y?: number;
  unit_median_price_5y?: number;
  unit_median_price_prev_5y?: number;
  latest_unit_sale_date?: string;
  bulk_sales?: number;
  nominal_dropped?: number;
  shared_with?: number[];
};

export type PermitsRec = Missing & {
  permits?: number;
  by_kind?: [Term, number][];
  first_date?: string;
  latest_date?: string;
  last_5y?: number;
  recent?: [string, Term, string | null, Term, string][]; // date, type, scope, status, number
  has_new_construction_permit?: boolean;
  new_construction_date?: string;
  has_demolition_permit?: boolean;
  demolition_date?: string;
  by_location?: number;
};

export type Designation = { first?: string; latest?: string; times?: number; status?: string; current?: boolean };
export type ViolationsRec = Missing & {
  violations_total?: number;
  violations_open?: number;
  violations_closed?: number;
  violations_other?: number;
  violations_first?: string;
  violations_latest?: string;
  violations_5y?: number;
  violations_top?: [Term, Term, number][]; // title, code, count
  violations_recent?: [string, Term, Term, Term][]; // date, code, title, status
  investigations_total?: number;
  investigations_cases?: number;
  investigations_failed?: number;
  investigations_latest?: { date?: string; outcome?: string };
  unsafe?: Designation;
  imminently_dangerous?: Designation;
  matched_by?: Term;
};

export type ZoningRec = Missing & {
  zoning?: string;
  zoning_name?: string;
  zoning_group?: string;
  zoning_share?: number;
  zoning_2?: string;
  zoning_2_share?: number;
  zoning_outside_share?: number;
  overlays?: number[]; // indexes into Detail.overlays
};

export type HistoricRec = Missing & {
  on_philadelphia_register?: boolean;
  phila_register_individual?: boolean;
  phila_register_address?: string;
  phila_register_designated?: string;
  phila_register_designated_2?: string;
  in_local_historic_district?: boolean;
  local_historic_district?: number; // index into Detail.districts
  nrhp_listed?: boolean;
  nrhp_name?: string;
  nrhp_refnum?: string;
  nrhp_listed_date?: string;
  nrhp_nhl?: boolean;
  nrhp_match?: string;
  in_nrhp_district?: boolean;
  nrhp_district?: number; // index into Detail.districts
  pa_shpo_status?: string;
  pa_shpo_resource?: string;
  pa_shpo_url?: string; // PA-SHARE resource id
};

export type EnergyRec = Missing & {
  year?: number;
  property_name?: string;
  address_reported?: string;
  property_type?: Term;
  floor_area_ft2?: number;
  floor_area_year?: number;
  floor_area_flag?: string;
  energy_star_score?: number;
  site_eui?: number;
  source_eui?: number;
  ghg_tco2e?: number;
  ghg_kgco2e_per_ft2?: number;
  water_kgal?: number;
  buildings_in_property?: number;
  year_built?: number;
  energy_star_series?: Record<string, number>;
  site_eui_series?: Record<string, number>;
  shares_property_with?: number[];
  property_main_building?: number;
  matched_by?: Term;
};

export type OsmRec = Missing & {
  osm_id?: string;
  osm_overlap?: number;
  osm_name?: string;
  alt_names?: string[];
  old_names?: string[];
  building?: Term;
  building_levels?: number;
  height?: number;
  min_height?: number;
  building_material?: Term;
  building_colour?: string;
  roof_shape?: Term;
  roof_material?: string;
  roof_colour?: string;
  architect?: string;
  start_date?: string;
  wikidata?: string;
  wikipedia?: string;
  website?: string;
  heritage?: string;
  nrhp_ref?: string;
  osm_parts?: number;
  from_parts?: string[];
  poi_total?: number;
  pois?: { name: string; type: string }[];
} & Partial<Record<`poi_${string}`, number>>;

export type WikidataRec = Missing & {
  qid?: string;
  label?: string;
  description?: string;
  kind?: string[];
  architects?: string[];
  built_year?: number;
  opened_year?: number;
  height_m?: number;
  floors?: number;
  style?: string[];
  heritage?: string[];
  nrhp_ref?: string;
  website?: string;
  wikipedia?: string;
  extract?: string;
  match?: string;
  also?: string[];
};

export type LicencesRec = Missing & {
  active?: number;
  ever?: number;
  active_by_group?: [Term, number][];
  rental_active?: number;
  rental_units?: number;
  rental_categories?: [string, number][]; // more
  high_rise_licence?: boolean;
  latest_issue?: string;
};

export type CertificatesRec = Missing & {
  co?: number;
  tco?: number;
  co_first?: string;
  co_latest?: string;
  co_latest_permit?: string; // more
  co_latest_doc?: string; // more: eCLIPSE "documentId&hash=..."
  variances?: number;
  denials?: number;
  latest_variance?: string;
};

export type CityRec = Missing & {
  records?: number;
  public_owner?: string[];
  public_records?: number;
  public_value_share?: number;
  facility?: string;
  facility_type?: Term;
  facility_city_owned?: boolean;
  facility_use?: Term;
  facilities?: number;
  vacant_indicator?: boolean;
  vacant_score?: number;
  vacant_updated?: string;
};

export type PwdRec = Missing & {
  parcels?: number;
  gross_area_sqft?: number;
  impervious_area_sqft?: number;
  impervious_share?: number;
  billing_class?: Term;
  credits?: boolean;
  charge_month?: number;
};

/** [estimate, 90 % margin of error] */
export type Est = [number | null, number | null];
export type Tract = {
  geoid: string;
  name: string;
  population?: Est;
  median_age?: Est;
  median_household_income?: Est;
  median_gross_rent?: Est;
  median_home_value?: Est;
  housing_units?: Est;
  vacancy_rate?: number;
  renter_share?: number;
  bachelors_share?: number;
  poverty_share?: number;
  walk_transit_share?: number;
  tax_props_owing?: number;
  tax_balance?: number;
  tax_periods?: string;
};
export type CensusRec = Missing & { tract?: number; tract_share?: number };

export type OverturePlacesRec = Missing & {
  places?: number;
  by_group?: [Term, number][];
  names?: [string, Term][]; // more
  brands?: string[]; // more
  sources?: Record<string, number>; // more
  low_confidence?: number;
};

export type OvertureBuildingsRec = Missing & {
  overture_id?: string;
  overlap?: number;
  height?: number;
  height_diff?: number;
  num_floors?: number;
  num_floors_underground?: number;
  subtype?: Term;
  class?: Term;
  facade_material?: Term;
  roof_shape?: Term;
  source?: Term;
  height_source?: Term;
  outlines?: number;
};

export type StructuresRec = Missing & {
  build_id?: number;
  overlap?: number;
  occ_cls?: Term;
  prim_occ?: Term;
  sec_occ?: Term;
  height?: number;
  height_diff?: number;
  area_m2?: number;
  source?: Term;
  image_date?: string;
  pop_median?: number;
};

/** Cross-source checks (model3d/enrich.py check()): disagreements, and display fixes with their evidence. */
export type ChecksRec = {
  c?: [string, string][]; // [kind, what disagrees]
  fix?: Partial<Record<"height_m" | "stories" | "year_built" | "address", [number | string, string, string]>>; // [value, sources, why]
};

export type DetailRec = {
  name: NameRec;
  checks?: ChecksRec;
  opa?: OpaRec;
  assessments?: AssessRec;
  sales?: SalesRec;
  permits?: PermitsRec;
  violations?: ViolationsRec;
  zoning?: ZoningRec;
  historic?: HistoricRec;
  energy?: EnergyRec;
  osm?: OsmRec;
  wikidata?: WikidataRec;
  licences?: LicencesRec;
  certificates?: CertificatesRec;
  city?: CityRec;
  pwd?: PwdRec;
  census?: CensusRec;
  overture_places?: OverturePlacesRec;
  overture_buildings?: OvertureBuildingsRec;
  structures?: StructuresRec;
};
export type SectionKey = Exclude<keyof DetailRec, "name" | "checks">;

/** A display fix from the cross-source checks: [value, sources, why], or undefined. */
export const fixOf = (r: DetailRec | undefined, f: keyof NonNullable<ChecksRec["fix"]>) => r?.checks?.fix?.[f];

export type ZoningRule = {
  name?: string;
  group?: string;
  intent?: string;
  code_section?: string;
  code_url?: string;
  limits?: Record<string, unknown>;
  source?: string;
};

export type Detail = {
  site: string;
  generated: string;
  sources: Record<string, SourceMeta>;
  overlays: string[];
  terms: string[];
  districts: { kind: "nrhp" | "local"; name: string; refnum: string | null; date: string | null }[];
  zoning_rules: Record<string, ZoningRule>;
  tracts?: Tract[];
  /** the second file's name (buildings_detail_more.json) */
  more?: string;
  buildings: DetailRec[];
};

/** A string field that may be stored as an index into terms. */
export const term = (d: Detail, x: Term | null | undefined): string | undefined =>
  x == null ? undefined : typeof x === "number" ? d.terms[x] : x;

/** The building's main use as OPA records it: the type carrying the most market value, else the older fields. */
export const mainUse = (d: Detail, o: OpaRec | undefined): string | undefined =>
  o ? (term(d, o.use) ?? term(d, o.building_description_new) ?? term(d, o.building_description)) : undefined;


/** A section's record, or undefined when it is missing (its reason is in `_m`). */
export function has<K extends SectionKey>(r: DetailRec | undefined, k: K): NonNullable<DetailRec[K]> | undefined {
  const s = r?.[k];
  return s && !s._m ? (s as NonNullable<DetailRec[K]>) : undefined;
}

const cache = new Map<string, Promise<Detail | null>>();
let latest: { site: string; detail: Detail; url: string } | null = null;

/** ?site= in the address: App writes it on a site switch; without it the first site is shown (App's pickSite). */
const currentSite = () => new URLSearchParams(location.search).get("site") ?? "";

/** buildings_detail.json for the current site's model, once; null when the model has none. */
export function loadDetail(site = currentSite()): Promise<Detail | null> {
  let p = cache.get(site);
  if (!p) {
    p = (async () => {
      const id = site || pickSite(await loadSites(), null)?.id;
      const ref = id ? await probeModel(id) : null;
      if (!ref) return null;
      try {
        const res = await fetch(assetUrl(ref, "buildings_detail.json"));
        if (!res.ok) return null;
        const d = (await res.json()) as Detail;
        if (!Array.isArray(d?.buildings)) return null;
        latest = { site, detail: d, url: d.more ? assetUrl(ref, d.more) : "" };
        return d;
      } catch {
        return null;
      }
    })();
    cache.set(site, p);
    p.then((d) => d || cache.delete(site)); // a failed fetch may be tried again on the next pin
  }
  return p;
}

/** The detail already loaded for the current site, without fetching (the hover tooltip's names). */
export function detailNow(): Detail | null {
  return latest && latest.site === currentSite() ? latest.detail : null;
}

const moreCache = new WeakMap<Detail, Promise<boolean>>();

/** Fetch buildings_detail_more.json once and merge its sections into the detail's records. True when merged (or
 *  when the detail has no second file); false when it failed (tried again next time). */
export function loadMore(d: Detail): Promise<boolean> {
  let p = moreCache.get(d);
  if (!p) {
    const url = latest?.detail === d ? latest.url : "";
    p = (async () => {
      if (!d.more) return true;
      if (!url) return false;
      try {
        const res = await fetch(url);
        if (!res.ok) return false;
        const m = (await res.json()) as { reasons?: string[]; buildings?: Record<string, Record<string, unknown>>[] };
        if (!Array.isArray(m?.buildings) || m.buildings.length !== d.buildings.length) return false;
        m.buildings.forEach((extra, i) => {
          const r = d.buildings[i] as unknown as Record<string, Record<string, unknown> | undefined>;
          for (const [k, v] of Object.entries(extra)) {
            // a missing section's reason is an index into m.reasons
            if (typeof v._m === "number") v._m = m.reasons?.[v._m] ?? "not recorded";
            r[k] = { ...(r[k] ?? {}), ...v };
          }
        });
        return true;
      } catch {
        return false;
      }
    })();
    moreCache.set(d, p);
    p.then((ok) => ok || moreCache.delete(d));
  }
  return p;
}

/** Whether the second file is merged into d: false while it loads (the fetch starts when `want`). */
export function useDetailMore(d: Detail | null | undefined, want: boolean): boolean {
  const [done, setDone] = useState<Detail | null>(null);
  useEffect(() => {
    if (!d || !want) return;
    let live = true;
    loadMore(d).then((ok) => live && ok && setDone(d));
    return () => {
      live = false;
    };
  }, [d, want]);
  return !!d && (done === d || !d.more);
}

/** The detail for the current site: undefined while loading (fetches the first time), null when there is none. */
export function useDetail(active: boolean): Detail | null | undefined {
  const [d, setD] = useState<Detail | null | undefined>(() => detailNow() ?? undefined);
  useEffect(() => {
    if (!active) return;
    let live = true;
    loadDetail().then((x) => live && setD(x));
    return () => {
      live = false;
    };
  }, [active]);
  return d;
}
