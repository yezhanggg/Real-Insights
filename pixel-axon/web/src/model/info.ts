// The 3D city model's contract (written by the model pipeline into data/<site>/model/) and the small probe
// that finds it. This file stays in the main bundle; the loaders and the scene live in model/index.ts,
// which is only fetched when Model mode is opened.
//
// model.json: layers bottom to top, one meshopt-compressed .glb each. Y up, +X east, -Z north, metres,
// origin at the box centre, y = 0 at the box's lowest ground. buildings.glb has a _FEATURE_ID on every
// vertex, indexing buildings.json.

export type ModelLayerInfo = {
  id: string;
  label: string;
  file: string;
  color: string;
  count: number;
  source: string;
  detail?: { lines?: string[]; stations?: string[]; nodes?: string[] } & Record<string, unknown>;
};

export type ModelInfo = {
  site: string;
  crs: string;
  origin_xy: [number, number];
  ground_min_m: number;
  size_m: number;
  max_height_m: number;
  layers: ModelLayerInfo[];
  renders?: Record<string, string | undefined>; // assembled, exploded, section and any more (aerial, cityhall, drawing, ...)
  renders_large?: Record<string, string | undefined>; // bigger copies of the real renders, for the stage viewer
  renders_ids?: Record<string, string | undefined>; // ID passes of the real renders: the building at each pixel (ids.ts)
  poster?: string; // shown while the model loads (the drawing look, like the live model)
  explode?: { gap_m?: number };
  credits?: string[];
};

export type BuildingInfo = {
  id: string;
  name?: string | null;
  address?: string | null;
  height_m?: number | null;
  stories?: number | null;
  year_built?: number | null;
  use?: string | null;
  source?: string | null;
  market_value?: number | null; // OPA, summed over the footprint's records (tax year of the model build)
  ground_m?: number | null;
  // model3d/footprints.py: a building the City footprints miss (absent on City footprints): where its outline came from
  footprint?: "overture" | "osm" | "lidar" | null;
  footprint_ref?: string | null; // dataset, release and id of the outline (or how the lidar outline was made)
  footprint_vintage?: string | null;
  part_of?: number | null; // index of the City building it is part of (an edge or a court the City outline leaves out)
  part_of_name?: string | null; // that building's name or address in buildings.json
  footprint_note?: string | null; // a City footprint edited from the lidar (a taller neighbour's strip moved to it)
};

/** trees.json, when the model has one: one entry per tree id in trees.glb. */
export type TreeInfo = { species?: string | null; dbh_in?: number | null; height_m?: number | null; source?: string | null };

/** A model found for a site: its folder (with the trailing slash) and model.json. */
export type ModelRef = { base: string; info: ModelInfo };

const ROOT = `${import.meta.env.BASE_URL}data/`;
const probes = new Map<string, Promise<ModelRef | null>>();

/** The model folder for a site. `?model=<id>` loads data/<id>/model/ instead (the dev stand-in: ?model=_dev). */
export function modelBase(siteId: string): string {
  const want = new URLSearchParams(location.search).get("model");
  const id = want && /^[\w-]+$/.test(want) ? want : siteId;
  return id ? `${ROOT}${id}/model/` : `${ROOT}model/`;
}

/** model.json for a site, or null when the site has no model (a missing file, a dev server's index.html, or a
 *  model made for another site: model.json names its site). */
export function probeModel(siteId: string): Promise<ModelRef | null> {
  const base = modelBase(siteId);
  let p = probes.get(base);
  if (!p) {
    p = (async () => {
      try {
        const res = await fetch(base + "model.json");
        if (!res.ok) return null;
        const info = (await res.json()) as ModelInfo;
        return Array.isArray(info?.layers) && info.layers.length ? { base, info } : null;
      } catch {
        return null;
      }
    })();
    probes.set(base, p);
  }
  return p.then((ref) => (ref && (!ref.info.site || !siteId || ref.info.site === siteId) ? ref : null));
}

export const assetUrl = (ref: ModelRef, file: string) => (/^(https?:)?\//.test(file) ? file : ref.base + file);
