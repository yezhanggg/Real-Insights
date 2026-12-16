# Plan: Pixel Axon 3D, a more interactive Google Earth for real estate

Status: 2026-12-10. "Today" sections describe the code as it is.

**Decided (2026-12-15):** (full plan: [docs/update-plan-2026-12-15.md](docs/update-plan-2026-12-15.md))
- **Floor plans come back, as schematic floor plates.** This reverses 2026-12-12's "No floor-by-floor view for
  now", at the owner's request. P4 becomes "schematic floor plates" (modelled, labelled; methods `floor-plates` and
  `floor-core-estimate`, not yet approved). P10 stays link-only for real plans.
- **The engine stays** three + React Three Fiber. No 3D Tiles work in this update.
- **UI libraries: `motion` and `lucide-react`. No Tailwind:** the reference layout is ported to plain CSS on the
  tokens in `web/src/styles.css`.
- **Panels float over a full-bleed canvas.** The canvas never resizes when a panel opens or is dragged; the camera
  gets padding (`stagePad`) instead.
- **One clock:** `useSun` (`web/src/model/tools/sunStore.ts`) stays the single date and time; traffic follows it.
- **Proposals are always marked** (violet hatch, "Proposal" tag, in both looks, in screenshots and shared links).

**Decided (2026-12-12):**
- **Name: CLM, City Large Model.** The URL stays /pixel-axon so links keep working.
- **No floor-by-floor view for now** (P4 and P10 are parked).
- Mount Washington hidden (`"hidden": true` in sites.json; `?site=mt-washington` still opens it). Center City opens
  straight in the 3D model, real look.

**Decided (2026-12-10):**
- **No Google.** No Google Photorealistic 3D Tiles or any other keyed 3D basemap: we build every part ourselves
  from open data.
- **Focus now: make the 3D Center City box interactive** in the real look (P1, then P2). Scaling out (P7) waits.
- **Floor plans come next** after that (P4 floors, then P10 plans).

## 1. The goal in one paragraph

A 3D city you can fly around like Google Earth, but where every building is a real object with real data. It
looks like the real-look Blender renders. Click a building to get its name, address, height, age, use, value,
zoning, permits and neighbourhood, each with its source. Open it floor by floor: floors from the data, the
condo units on each floor, and later floor plans and availability. Turn on many more layers than Google Earth
has: zoning, flood, transit (moving vehicles in tunnels), permits, demographics, sun and shadow, and change
over time. Ask it questions in plain words. It starts with the 1 km Center City box and grows to all of
Philadelphia, then Pittsburgh.

## 2. Where we are today

| Part | State |
|---|---|
| Area | One 999 m box in Center City (and a voxel box on Mount Washington) |
| Data | 907 buildings from City footprints + 2024 lidar roofs (`model3d/`); OPA, DOR parcels, curbs, the PPR tree inventory, OSM transit; the City's 2025 3-inch aerial (8000 px over the box) |
| Building fields | address 906/907, use 835, market value 835, year built 817, stories 718, **name 217**; id = City BIN (objectid fallback) |
| Condo units | 6,483 OPA records in the box, **5,265 with a unit** (e.g. `1804`, `26C`, `P110`, `G41`); 2,824 are 3-4 digit numbers that encode a floor. Only 6 buildings are labelled "Condominium" today, so the unit-to-footprint match needs work |
| Live viewer | `web/`: React Three Fiber, three r187, WebGL2. The drawing look (clay + violet), explode, Cut, Colour by, GPU picking, pin card. One `.glb` per layer, meshopt-compressed, about 10 MB for the box |
| Real look | Blender only (`blender/real_look.py`): photo on roofs and ground, procedural facades from building data, leafy trees, physical sky. Five still renders at 3600 px, shown in `ui/RealStage.tsx` (zoom and pan, nothing to click) |
| Hosting | Static, built into `public/pixel-axon/` (31 MB, committed) and served at vision-real.co/pixel-axon |
| Platform | The main site already has the place-data core (`src/core/`), `/address` lookups (OPA and FEMA live), Ask the map (`api/agent.ts`), an MCP server, and Supabase (auth, files, releases) |

What does not scale: one `.glb` per layer for the whole area, data committed to git, the real look only
offline, and building info limited to the eight fields in `buildings.json`.

## 3. Rules carried over (these do not change)

1. **Real data only.** Every value shown has a source, a vintage and, when missing, a reason. The same rule as
   the platform (CLAUDE.md, docs/DATA.md).
2. **Label every inference.** Facades are inferred from use, age and height. Floor heights are estimated.
   Floors guessed from a unit number say so. Transit depths are approximate. The UI marks each one.
3. **Areas, not people.** No owner names, no mailing addresses, no grantor or grantee names from sales.
   Crime data only in aggregate (block or hex), never at one address.
4. **The agent never invents numbers.** Every number in an answer comes from a tool result (`untraced()`
   stays and its tests keep passing).
5. **AI-generated imagery is illustrative.** Higgsfield or any other generative video never shows data and
   never appears on an info card; it is labelled "AI-generated" wherever it is shown.
6. **Modelled estimates need an approved method** in `content/methods/` (solar potential, sunlight hours,
   floor areas, unit floors).
7. **We build it ourselves.** No Google 3D Tiles or other keyed 3D basemaps (decided). Paid data feeds
   (listings) are a decision for the owner, never a quiet default (section 14).

## 4. Target architecture

```
                 build time (Python + Node + Blender)                         run time (browser)
City open data ─┐
3DEP lidar ─────┼─► pipeline: per-tile build ─► 3D Tiles 1.1 (glb, meshopt) ─┐
City ortho ─────┤   (buildings, floors, ground,  imagery pyramid (KTX2/WebP)  ├─► CDN (R2 or Supabase Storage)
OSM, SEPTA ─────┘    trees, transit, layers)     building records (JSON/PMTiles)   │   immutable, versioned paths
                                                  release manifest              ▼
Blender ──► hero stills, ID passes, cinematic video, impostor + material textures   3D app (R3F + 3d-tiles-renderer)
                                                                                    ├─ picking ─► inspector card
live APIs (SEPTA, Indego, NWS, L&I, OPA) ─► api/*.ts (cache, provenance) ──────────► ├─ layers, tools, time, sun
src/core/ (buildings, floors, units, parcel, place) ─► api/data.ts, api/agent.ts, api/mcp.ts
Supabase ─► accounts, saved views, notes, lists, (later) owner uploads
```

### 4.1 Engine

- **Spec:** keep three.js + React Three Fiber (all current shaders, picking and UI carry over). Add
  `3d-tiles-renderer` (NASA-AMMOS, npm 0.5.x) for streaming tiles, LOD and the globe.
- **Spike first (P0):** confirm in that package: R3F bindings, globe/ellipsoid controls, XYZ or quantized-mesh
  terrain and imagery plugins, tile fade, custom materials per tile (our `onBeforeCompile` patches), and
  batch/feature ids in tiles (`EXT_mesh_features`) for picking.
- **Fallback:** CesiumJS (complete globe, but a second renderer, harder to restyle into this look).
- **Later:** WebGPU (three's `WebGPURenderer` + TSL). Not now: the current material patches are WebGL-only.

### 4.2 Coordinates

- Tiles in ECEF with an `RTC_CENTER`/tile transform; each tile's vertices are local metres (no float32 jitter).
- An ENU frame per city for UI work (the current "local frame": +X east, −Z north, Y up, metres).
- Heights: NAVD88 metres for display. Geoid offset applied for the globe (EGM/GEOID18).
- Every building keeps `ground_m` and `roof_m` in NAVD88 so floors and measurements are exact.

### 4.3 Tiles and levels of detail

| LOD | What | Where it shows |
|---|---|---|
| LOD0 | Footprints, flat, coloured by attribute | Whole city from high up |
| LOD1 | Footprint extruded to the lidar height, procedural facade | City scale |
| LOD2 | The current lidar build: nested level prisms, roof caps, setbacks, spires | Neighbourhood and street |
| LOD3 | Hand-built hero buildings in Blender (City Hall, Comcast towers, churches) | Optional, close up |

- Quadtree tiles of about 250 m at LOD2; geometric error set so that a tile opens before it looks blocky.
- Per tile: buildings, ground, trees (instances), parcels and street lines, each its own glTF primitive.
- Feature ids: the building index → BIN, through `EXT_mesh_features` / `EXT_structural_metadata`, or our own
  `_FEATURE_ID` + a per-tile id table.
- Imagery: the City ortho as a quadtree pyramid (web mercator XYZ or a tile-aligned pyramid), down to about
  7.5 cm; KTX2 (Basis UASTC near, ETC1S far) or WebP.
- Terrain: the 2024 lidar ground as quantized-mesh (or heightmap) tiles.

### 4.4 Where it lives

- Today it is a separate static app at `/pixel-axon`. The plan keeps it separate until P7. Then decide
  (section 14) whether it becomes the 3D mode of the main `/map`.
- **Data moves out of git** at P2: model files and tiles go to object storage with versioned paths
  (`/3d/<release>/...`), long cache headers and HTTP Range support. `public/pixel-axon/` then holds only the app.

### 4.5 State and URLs

- One Zustand store (as now), extended with: `camera` (lon, lat, height, heading, pitch), `selected` (BIN),
  `floor`, `unit`, `layers`, `time` (date for sun and history), `look` (drawing | real | night), `tool`.
- The URL holds all of it (`?b=1441017&floor=32&look=real&t=2026-06-21T18:00`), so every view is a link.
- `window.axon` keeps exposing the store for scripted checks.

## 5. Spec A: the real look in the live viewer

Goal: the browser view looks close to the Blender aerial, at 60 fps, and every building stays clickable.

### A1. Roofs and ground: the City's aerial photo

- Projected straight down in the shader: `uv = (xz − bounds_min) / size`, the same mapping as `photo_uv` in
  `real_look.py`. No UVs needed in the glTF.
- Walls use the facade shader (A2), roofs and ground use the photo. Split by face normal (`n.y > 0.7`) or by
  the wall/roof attribute that `building_attributes` already writes.
- Two modes:
  - **As flown** (default): the raw photo, unlit or near-unlit. Its real shadows are baked in, so it matches
    the April 2025 sun (azimuth 182.5°, elevation 46.5°). Walls are lit by that same sun.
  - **Live sun**: the shadow-lifted photo (`ortho_2025.jpg`) lit by a sun you can move (F3), with live shadows.
- Texture for the box: 8000 px split into 4×4 tiles of 2048 px, KTX2 with mipmaps (about 6-10 MB). City
  scale: the imagery pyramid (4.3).
- Feather the photo into the facade over the top 0.5 m of each wall, so roof edges do not show a hard seam.

### A2. Facades: the procedural shader, ported to GLSL

- **One source of truth.** Move `style_for()` out of `real_look.py` into the pipeline (`model3d/facade.py`).
  `buildings.json` (and the tile metadata) carries each building's facade parameters. Blender and the web
  both read them, so the two looks cannot drift.
- **Facade parameters per building:** family (brick, limestone, granite, concrete, glass curtain wall,
  ribbon, garage), base colour, trim colour, floor height, ground floor height, bay width, window width and
  height ratio, window type (punched | ribbon | curtain | storefront), mullion spacing, spandrel colour,
  glass tint and reflectance, cornice yes/no, weathering amount, and `inferred: true`.
- **Facade coordinates per vertex:** `pack.mjs` writes `_FACADE` (u = metres along the wall, centred; v =
  metres above the building's ground), computed as `building_attributes()` does today.
- **Shader layers** (fragment, per pixel):
  1. Floor and bay grid from (u, v) and the parameters.
  2. Window mask, frame, sill and recess depth (normal tilt for the recess).
  3. Glass: reflection of the sky environment (PMREM), Fresnel, tint; per-window variation (blinds,
     curtains, open or lit) from a hash of (building, floor, bay).
  4. **Interior mapping** behind the glass: fake rooms with parallax (ceiling, floor, back wall), so windows
     have depth without geometry. Cheap and the biggest single realism gain.
  5. Ground floor: storefront glass for retail, offices, banks and hotels.
  6. Material: brick coursing, stone joints, concrete panels, procedural noise for weathering and dirt near
     the street.
  7. Texture detail from Blender-baked tiling maps (brick, stone, concrete: albedo + normal, 512 px each,
     KTX2) so close-ups do not look flat.
- **Night look:** windows lit by use (offices mostly dark late, homes warm), streetlights as points,
  labelled "illustrative".

### A3. Trees

- The Blender trees (about 5,000 leaves each) are too heavy. Use instanced crowns: a low-poly crown of
  alpha-tested leaf cards (alpha-to-coverage), 14 variants baked from the Blender trees, sized to lidar
  height and crown.
- Far LOD: impostors (octahedral billboards baked in Blender).
- Species colour from the inventory; season switch (leaf-off as in the April photo, summer, autumn).
- Shadows: trees cast onto roofs and ground in both modes, since the April photo shows them bare.

### A4. Light, sky and post

- three's `Sky` (physical) with the sun from the date and time (F3), or the photo's sun in "as flown".
- Environment map from the sky (PMREM) for glass and wet surfaces.
- Tone mapping: `NeutralToneMapping` (Khronos PBR Neutral, the same as the Blender renders), with the same
  exposure rule (white roof in full sun just under white).
- N8AO (already used), a little bloom on lit windows at night, SMAA, distance haze (aerial perspective).
- Shadows: cascaded shadow maps at street level, one fitted map for the whole box from above.

### A5. Look switch

- Looks: **Drawing** (today's clay + violet), **Real**, **Night**, and the existing Colour by modes as overlays
  on either look.
- Switching looks cross-fades (the shader already blends two building colour textures).
- **Acceptance:** from the Blender "aerial" camera, the browser frame and the Blender still are shown side by
  side; a checklist (roof photo aligned, facade family right, window rhythm, sky, trees, tone) passes for the
  20 most visible buildings; 60 fps on an M1 MacBook Air at 1440×900.

## 6. Spec B: click a building, get its information

### B1. Picking

- **Live 3D:** the existing GPU picking twin (writes building index as colour) extended to tiles: the
  colour encodes (tile slot, feature id), then maps to BIN.
- **Blender stills (P1, quick win):** each real-look view also renders an **ID pass**: same camera, every
  building as a flat emission colour = its index + 1 (24-bit RGB, no anti-aliasing, PNG, about 1 s a view).
  In `RealStage`, the pixel under the pointer (after zoom and pan) gives the building. Hover draws its
  outline from the ID mask; click opens the same card as the live model.
- Hover: violet tint plus outline (live) or outline from the mask (stills); name tooltip after 150 ms.
- Touch: tap selects, second tap on the card opens details.
- Keyboard: Tab cycles named buildings in view; Enter opens; Esc closes.

### B2. The building record (data contract)

Every field is a `Val` (value + source + vintage + missing reason), the platform's rule:

```ts
type Val<T> = { v: T | null; src: string; asOf: string; missing?: string; method?: string; note?: string };

type Building = {
  bin: string;                      // City BIN; objectid fallback flagged
  name: Val<string>;                // City, else OSM, else none
  address: Val<string>;
  opa: string[];                    // OPA account numbers on this footprint
  parcel: string | null;            // DOR parcel
  ground_m: number; roof_m: number; height_m: Val<number>; heightSource: "lidar" | "osm" | "city";
  stories: Val<number>;
  yearBuilt: Val<number> & { estimate?: boolean };
  use: Val<string>;
  zoning: Val<string>;
  marketValue: Val<number>;         // sum of OPA records
  livableArea: Val<number>;         // OPA total_livable_area
  footprintArea_m2: number;
  grossFloorArea_m2: Val<number>;   // from floor plates (C2), method doc
  historic: Val<{ register: boolean; district: string | null }>;
  facade: FacadeStyle & { inferred: true };
  floors: FloorSummary;             // count, how they were found
  units: { count: number; matched: number };
  tile: string;
};
```

- Static fields ship with the tiles (fast, offline). Live fields (permits, violations, recent sales) come from
  `api/data.ts` through a new `src/core/buildings.ts`, cached per BIN, so the website, Ask the map and MCP
  all share one answer.

### B3. The inspector card

- Header: name (or address), use, height in m and ft, year built, a photo crop of its roof from the ortho.
- Tabs:
  - **Overview:** the record above; "how we know" chip on every value.
  - **Floors:** opens C (floor view).
  - **Property:** OPA values, livable area, assessments over years, sales (date and price only, from the
    Department of Records transfers; no names).
  - **Permits and safety:** L&I permits (new construction, alterations), violations, certificates; with dates.
  - **Zoning:** base district, overlays, what it allows (height, FAR) and how this building compares.
  - **Place:** the tract, ZIP and neighbourhood from the platform core (`/p/<token>`): people, income, rents.
  - **Sources:** every source, licence and vintage for this card.
- Actions: fly around (orbit), floors, share link, save to a list (accounts), "open at /address", "deal
  sketch" (`/deal`), copy BIN.
- Name coverage today is 217 of 907. **Spec:** add names from OSM `name`, Wikidata (building items with
  coordinates), the City's historic register and PHC; keep the source per name.

## 7. Spec C: floor by floor

### C1. Floors from data

- **Floor count:** OSM `building:levels`, else OPA stories (kept if 2.2-7.5 m a storey, as now), else
  estimated from height and use (labelled "estimated").
- **Floor heights:** ground floor by use (retail, office, hotel 4.5-5.5 m; residential 3.5 m), mechanical
  floors and the roof allowance by height class, then the rest split evenly. Each floor gets `z0`, `z1` in
  NAVD88 and `how` (osm_levels | opa_stories | estimated).
- **Floor plates:** the section of the building's level prisms (from `buildings.py`) at each floor's
  mid-height. So setbacks are real: a floor above a podium is smaller. Gives plate area per floor and an
  estimated gross floor area (method in `content/methods/floor-areas.md`), checked against OPA livable area.
- Pipeline output: `floors.json` per tile (or in tile metadata): per BIN, a list of
  `{ n, label, z0, z1, plate_m2, ring?, how }`.

### C2. Units on each floor

- OPA unit records → footprint: match by parcel/address (fix the gap: 5,265 unit records in the box but only
  6 buildings labelled condominium today).
- **Floor from the unit number:** `1804` → 18, `26C` → 26, `503` → 5; `P…`/`G…` → parking/garage; `PH…` →
  penthouse (top floors). Labelled "floor guessed from the unit number". Checked: guessed floor ≤ floor count,
  else "unknown".
- Per unit: unit number, assessed market value, livable area if present, last sale date and price.
  No owner names.
- Per floor: number of units, median value, share with a known floor.

### C3. The floor view (interaction)

1. Click a building → **Floors**. The camera eases around it; the other buildings fade to 15% (ghosts).
2. The building splits into floors with a gap (a per-building version of the explode, same easing).
3. Hover a floor: its plate glows violet; the card shows "Floor 18 of 25 · about 61-64 m up · plate about
   1,850 m² · 12 units (9 guessed from unit numbers)".
4. Scroll or arrow keys step floor by floor; a vertical floor ruler on the side does the same.
5. Click a floor: the floors above lift away; the plate shows from above with its outline and, if any, unit
   dots (positions unknown: shown as a list, not placed, until a floor plan exists).
6. Esc steps back out (floor → building → city).

### C4. Later: plans, interiors and availability (needs data, see section 14)

- **Floor plans:** owner-uploaded PDF/PNG/DXF or IFC (BIM) aligned to the plate (four-point align tool);
  stored in Supabase with row-level security; shown on the plate.
- **Units in place:** once a plan exists, units become rooms on the plate (clickable).
- **Availability:** a `listings` contract (unit, rent or price, beds, area, available date, source, fetched
  at). Sources to decide: owner submissions, a licensed feed, or a partner. No scraping.
- **Interiors:** for a few hero buildings, Blender-built interiors or Gaussian-splat captures.

## 8. Spec D: layers

Each layer is a manifest (like `content/layers/*.yaml`): id, title, source URL, licence, vintage, refresh
cadence, geometry kind, 3D style (drape | extrude | float | volume | billboard | moving), legend, fields,
privacy class (public | aggregate-only), method (if modelled).

| Group | Layer | Source | 3D style |
|---|---|---|---|
| Built | Buildings (LOD0-2) | City footprints + 3DEP lidar | Mesh |
| | Parcels, lot lines | DOR parcels | Drape lines |
| | Streets, curbs, sidewalks | Streets Dept curbs | Drape |
| | Construction pipeline | L&I new construction permits | Ghost massing at permitted stories (labelled) |
| | Historic buildings and districts | Philadelphia Historical Commission | Tint + boundary walls |
| Rules | Zoning base districts, overlays | City Planning | Drape + height envelope "max allowed" volumes |
| | Zoning envelope vs built | Zoning + buildings | Red/green: built over or under allowed |
| Property | Assessed value per m² | OPA | Colour buildings |
| | Sales (date, price) | Department of Records transfers (no names) | Pulses on parcels |
| | Vacancy | City vacancy indicators | Tint |
| Safety | L&I violations, unsafe structures | L&I | Pins on buildings |
| | Crime | Police incidents, **aggregated** to hex | Extruded hex bars |
| | Traffic crashes | PennDOT | Hex bars |
| Environment | Flood zones | FEMA NFHL (already in the core) | Water volume to base flood elevation |
| | Land cover | UVM 2018, CNN 2022 (already) | Drape |
| | Trees | PPR inventory + lidar (already) | Instances |
| | Heat | Landsat land surface temperature / heat vulnerability | Drape |
| | Solar potential per roof | Lidar roofs + sun (own method) | Roof colour |
| | Sunlight hours | Own shadow simulation (own method) | Ground and facade colour |
| Mobility | Subway and trolley tunnels | OSM (already, depths approximate) | Underground volumes |
| | SEPTA routes and stops | SEPTA GTFS | Lines, stops |
| | **SEPTA vehicles, live** | SEPTA real-time feeds | Moving trains and buses, in tunnels underground |
| | Indego bike share, live | Indego GBFS | Stations with bikes available |
| | Bike lanes | Streets Dept | Drape |
| People | Population, income, rent by tract | Vision REAL core (ACS) | Floating tract labels or extruded tracts |
| Time | Lidar 2015 vs 2024 change | 3DEP | New/removed buildings tinted |
| | Historic aerials | PASDA / City imagery years | Time slider on the ground |
| Live | Weather | NWS API | Sky, clouds, rain (illustrative) |

- Layer panel: groups, search, opacity, solo, legend, "what is this" with source and vintage.
- Up to 8 layers on at once; the URL keeps them.
- **First 10 to build (P5):** zoning, zoning envelope, historic, flood, assessed value, permits, violations,
  SEPTA routes, lidar change, tract data.

## 9. Spec E: navigation (the Google Earth part)

- **Globe to street:** start on the globe or the region, fly into the city, then the detailed area.
- Controls: drag to pan, right-drag or two-finger to orbit/tilt, scroll or pinch to zoom toward the pointer,
  double-click to fly in, keyboard (arrows, W A S D, +/−, Q/E to turn), compass with click-to-north, tilt
  toggle (2D/3D), "reset view".
- **Fly-to:** search result, building, place or bookmark: one smooth arc (up, across, down), ease in/out,
  duration by distance (0.8-3 s); a jump with reduced motion.
- **Street level:** a walk mode at 1.7 m on the ground or sidewalk, with collision against buildings.
- **Context outside the detailed area:** LOD1 buildings from footprints and City heights; imagery from NAIP
  (public domain) farther out; terrain from 3DEP. All built by us; no Google tiles (decided).
- **Labels:** street names, building names, landmarks; declutter by priority and distance.
- **Search:** address, building name, BIN, OPA account, place (tract, ZIP, neighbourhood), lon/lat.
- **Bookmarks and views:** save, name, share.

## 10. Spec F: tools

| Tool | Spec |
|---|---|
| Measure | Distance, height (ground to point, point to point), area on ground or roof; m and ft |
| Sun and shadow study | Date and time slider (sun from NOAA solar position), shadows live, play a day; "hours of sun" heatmap for a point, roof or park (method doc) |
| Cut and section | Today's Cut (height), plus a vertical section plane at any angle |
| X-ray | Buildings transparent to show tunnels, concourses and utilities layers |
| Explode | Today's layer explode, kept as the signature view |
| Compare | Swipe or split screen between two dates (2015 vs 2024 lidar, aerial years) or two looks |
| Filter and highlight | "Built before 1930 and taller than 40 m": matching buildings lit, the rest ghosted; counts in a panel |
| Viewshed | What can be seen from a point or a floor (from floor C3: "the view from floor 30") |
| Zoning envelope | Draw the maximum allowed volume on a parcel; compare to what stands |
| Screenshot and print | PNG at up to 4K with a source footer |
| Tours | Recorded camera path + layer states as JSON; play, share, export to video (WebCodecs) |
| Export | Selected buildings as CSV/GeoJSON with sources; a glTF of the view (open data only) |

## 11. Spec G: motion, animation and cinematic work

### G1. In the app (real time)

- Every change of state animates: camera arcs, look cross-fades, layer fades, explode, floor split, building
  grow-in on first load. One easing set (already in `motion.ts`), 60 fps.
- `prefers-reduced-motion`: jumps and fades only (already the rule).

### G2. Blender (offline, the "hero" quality)

1. Hero stills of each view at 3600 px (today), plus their **ID passes** (B1).
2. Cinematic videos: explode, fly-through along streets, a day timelapse with moving sun, night.
3. Assets for the web: tree leaf cards and impostors, tiling facade textures (brick, stone, concrete), sky
   reference.
4. Look-dev reference: the same camera in Blender and in the browser, compared (A5 acceptance).
5. LOD3 hero buildings, modelled by hand (optional).

### G3. Higgsfield (or similar AI video)

- For marketing and social clips only: start from our Blender stills or videos, generate stylised motion.
- Labelled "AI-generated, illustrative"; never used as a source of data, never in the inspector.
- Check its terms for commercial use and the rights to outputs before publishing.
- It cannot make anything clickable: interactivity comes from the 3D app only.

## 12. Spec H: AI (Ask the map in 3D) and MCP

- A chat box in the 3D app (the VisionPitts-Chat box, kept in step with the main site).
- Tools for the agent, each backed by `src/core/buildings.ts`:
  - `find_buildings(filter, area)`: by use, height, year, value, zoning, historic, units.
  - `get_building(bin | address | name)`, `building_floors(bin)`, `building_units(bin)`.
  - Actions: `fly_to`, `highlight`, `set_layers`, `set_time`, `open_floors`, `start_tour`.
- Example: "Which towers near Rittenhouse were built before 1930 and have condos?" → filter, highlight,
  a list with numbers from the tool, each with its source.
- `untraced()` covers the new tools: numbers only from tool results.
- MCP: the same tools on `/mcp`, so Claude (and other clients) can query buildings and floors.

## 13. Spec I-P: the rest

### I. Accounts and user data (Supabase, row-level security)

- Saved views, building lists ("my watchlist"), private notes on buildings and floors, tours.
- Share links (public read) for views and tours.
- Later: owner accounts that claim a building (verification) and upload floor plans and listings
  (moderation queue).

### J. Data pipeline and releases

- `model3d/` becomes tile-based: `tile.py <z/x/y>` builds one tile from cached sources; a runner builds all
  tiles in parallel and skips unchanged ones (hash of inputs).
- Steps per tile: lidar → surfaces; footprints + lidar → buildings (LOD1, LOD2); floors; facades; ground;
  trees; parcels; layers; pack (meshopt, KTX2); metadata.
- A release = tileset + records + manifest with sources and vintages, built into `data/out/3d/<release>/`
  (git-ignored) and published to object storage, like `pipeline/publish_release.py` does for place data.
- Refresh: OPA yearly (plus changes), L&I daily (live through the API), footprints and lidar on new versions.
- Validation in the pipeline: every building has a BIN, height within lidar range, floors sum to height,
  unit floors ≤ floor count, every layer has source/licence/vintage.
- Compute for all of Philadelphia (rough, to confirm in P0): the box used about 1.2 GB of lidar for 4 km²
  (about 0.3 GB/km²), so the city's ~370 km² is on the order of 100+ GB of LAZ. Process tile by tile; keep
  only derived surfaces.

### K. Performance budgets

| Measure | Desktop (M1 Air, 1440×900) | Phone (iPhone 13, Pixel 7) |
|---|---|---|
| Frame rate | 60 fps in the box, all default layers | 30 fps, device pixel ratio capped at 2 |
| First picture | < 2 s on 50 Mbit/s | < 3 s |
| Full-quality view | < 6 s | < 10 s |
| Download before first view | ≤ 8 MB | ≤ 5 MB |
| GPU memory (tile cache cap) | ≤ 1.2 GB | ≤ 500 MB |
| Pick → highlight | same frame | same frame |
| Card data | < 300 ms static, < 1.5 s live (cached after) | same |

- Techniques: tile LOD with screen-space error, frustum and occlusion culling, instancing (trees, windows are
  shader-only), meshopt + KTX2, shadow map updated only on change (already), quality tiers set by a quick
  GPU benchmark on first load.

### L. Hosting and cost

- App: Vercel (static, as now). Tiles and imagery: Cloudflare R2 (no egress fees) or Supabase Storage (already
  used) behind a CDN; immutable versioned paths.
- Live data: `api/*.ts` functions with caching (keys server-side only, per CLAUDE.md).
- Cost check in P0: storage for the city tileset and imagery pyramid, egress at 1k and 10k monthly users.

### M. Accessibility and mobile

- Every action has a keyboard path and a screen-reader label; the inspector is a real document (headings,
  tables), not text drawn in 3D.
- Text alternative for the 3D view: "what is in view" list (top buildings, layers on).
- Colour scales pass contrast and colour-blind checks; motion respects reduced motion.
- Phones: one-hand controls, bottom-sheet inspector, lower quality tier, the floor view as a vertical list.

### N. Licences, privacy and labels

- Attribution panel per view: City of Philadelphia open data terms, USGS (public domain), USDA NAIP, OSM
  (© contributors, **ODbL**: a published database that mixes OSM names/levels may carry share-alike; keep
  OSM-derived fields separable), SEPTA and Indego feed terms.
- No owner or grantee names anywhere (already the rule in `parcel.ts` and `fetch.py`).
- Crime and other sensitive layers only aggregated.
- Labels for inferred content: facades, floor heights, unit floors, transit depths, night lighting, weather.

### O. Testing

- Unit tests (vitest) for: unit-number → floor, floor heights, plate areas, facade parameter rules, URL state,
  `Val` formatting.
- Pipeline checks (pytest): the validation rules in J; golden values for 10 known buildings (Comcast
  Center 58 storeys and about 295 m, City Hall, Witherspoon Building, etc.).
- Picking tests (Playwright): click known screen points in fixed views → the right BIN, in the live model and
  on the ID-pass stills.
- Visual regression: `web/tools/shoot.mjs` views compared to stored images.
- Performance runs on the two reference devices per release.
- Before finishing any change: `npm run typecheck && npm test && npm run build` at the repo root, and
  `npm run build` in `pixel-axon/web`.

### P. Usage stats (privacy-light)

- Count: building opens, floor views, layers turned on, searches, tours played. No personal data; Vercel
  Analytics events.

## 14. Decisions for the owner

| # | Decision | Options | Suggestion |
|---|---|---|---|
| 1 | Engine | three.js + 3d-tiles-renderer / CesiumJS | three.js (keeps everything built) |
| 2 | Context beyond our area | **Decided: open data only, built by us. No Google.** | |
| 3 | Tile hosting | Cloudflare R2 / Supabase Storage | R2 for tiles, Supabase for user data |
| 4 | Where it lives | Separate `/pixel-axon` / the 3D mode of `/map` | Separate until P7, then merge |
| 5 | Default look | Photo as flown (baked shadows) / live sun | As flown, live sun one click away |
| 6 | Unit availability and plans | Owner uploads / licensed feed / partner / none yet | Owner uploads first; feed later |
| 7 | Crime layer | Off / aggregated hex | Aggregated, off by default |
| 8 | Pittsburgh | After Philadelphia / in parallel | After P7 |
| 9 | Higgsfield | Use for marketing clips / not at all | Marketing only, labelled |

## 15. Phases and acceptance

Order now: **P1 → P2 → P3 → P4 (floors) → P10 (floor plans)**, then layers and the rest. Sizes are rough. The long poles are data processing, render time and decisions, not writing code.

| Phase | What | Done when | Size |
|---|---|---|---|
| **P0** Foundations | Engine spike (4.1), data contracts (`Val`, Building, Floor, Unit), BIN check, cost check, data out of git plan | Spike renders the box as 3D Tiles with picking; contracts in code with tests | 1-2 sessions |
| **P1** Clickable stills ✅ done 2026-12-10 | ID passes for the 5 real-look views; hover outline and click card in `RealStage` | 20 known buildings pick correctly in every view | 1 session + a few minutes of Blender |
| **P2** Real look live 🟡 started 2026-12-11 | A1-A5 for the box; facade params shared with Blender; data moved to object storage | Side-by-side checklist passes; 60 fps on M1 Air | 4-6 sessions |
| **P3** Inspector v2 | B2-B3, `src/core/buildings.ts`, live L&I/OPA, more names, search, deep links | Every card value shows a source; Comcast Center card complete | 3-4 sessions |
| **P4** Floors (parked 2026-12-12) | C1-C3, unit matching fix, unit-floor guesses with labels | Floors and units for every building in the box; floor view on phone and desktop | 3-4 sessions |
| **P5** Layers and tools | First 10 layers (section 8), measure, sun study, compare, filter | Each layer has a manifest and legend; tools tested | 5-8 sessions |
| **P6** Live city | SEPTA vehicles, Indego, weather, night look | Trains move in the tunnels within 30 s of real time | 2-3 sessions |
| **P7** Scale out | Tile pipeline, all of Center City, then all of Philadelphia; globe and fly-in | Whole city streams within budgets (K) | Many sessions + days of compute |
| **P8** AI and MCP | Agent tools and actions, MCP tools, `untraced()` coverage | 20 test questions answered with traced numbers | 2-3 sessions |
| **P9** Accounts and sharing | Views, lists, notes, tours, video export | Shared links open the same view on another device | 3-4 sessions |
| **P10** Plans and availability | C4, after decision 6 | First building with a floor plan and units placed | Depends on data |

A "session" is a working block with Claude in this repo. Blender renders run on the Mac (about 8 min a
real-look view at 3600 px; ID passes in seconds).

### P2 progress (2026-12-11)

Done, first pass (`?look=real`, the Look switch in the Display card):
- `model3d/facade.py`: the facade rules moved out of `real_look.py`; Blender imports them, and the pipeline writes
  `facades.json` (one record per building, `inferred: true`). Same seed and order, so the Blender renders do not change.
- `manifest.py`: ships `facades.json` and `photo_2025.webp` (the 2025 ortho as flown, 4096 px, 2.5 MB, loaded only
  when the real look is opened), and a `real` block in `model.json` (photo, bounds, sun, source, licence).
- `web/src/model/realLook.ts`: A1 roofs and ground from the photo, unlit (as flown); A2 the Blender facade shader
  ported to GLSL (floors, bays, punched, ribbon, curtain, storefront, garage, brick, stone, weathering, cornice,
  interiors and blinds, coated glass reflecting a city sky), with fine detail averaged out with distance so it
  never shimmers; walls lit by the photo's sun. Hover, pin, Cut, explode and Colour by keep working.
- **Change from the spec:** facade coordinates (`_FACADE`) are worked out in the browser at load (about 0.6 s with
  the photo), not in `pack.mjs`: no extra download. Move them into the tiles at P7 if load time matters.
- Checked: same picks in both looks on 5 known buildings; 60 fps headless at 1440×900; `web/tools/shoot-real.mjs`.

Still to do for P2: live-sun mode (A1, F3) with the lifted photo; KTX2 photo tiles at full 8000 px; interior
mapping and baked tiling textures (A2.4, A2.7); instanced leaf-card trees (A3); physical sky, PMREM, cascaded shadows
(A4); look cross-fade and the night look (A5); the side-by-side checklist on 20 buildings and the M1 Air fps run;
data out of git (object storage).

### Round 2 (2026-12-12): data, tools, zoom

- **Building data:** ten fetchers in `model3d/enrich/` (OPA, assessment history, sales without names, L&I permits and
  violations, zoning with cited limits, historic designations, OSM, Wikidata, energy benchmarking), each writing
  `enrich/<source>.json` from `enrich/_index.geojson`; `model3d/enrich.py` merges them into `buildings_detail.json`
  (sources table, missing reasons, display names from Wikidata/OSM/City with the winner recorded, hand fixes in
  `NAME_FIXES`). `make model3d-enrich`. The building card (`ui/BuildingCard.tsx`) shows it in tabs with a source chip on
  every value. Most of P3 is done this way; live L&I/OPA through `src/core/buildings.ts` is still to do.
- **Tools card:** Sun (NOAA sun position, live shadows, hours-of-sun on the GPU), Snow (cover and days to melt,
  modelled), Flood (FEMA NFHL zones, bathtub water level with named gauge levels, flooded buildings). Click the
  ground for the probe circle: sun, snow and flood at that spot. Methods (all `approved: false`, waiting for the
  author): `content/methods/sunlight-hours.md`, `snow-persistence.md`, `flood-depth.md`.
- **Zoom** to 100 px/m toward the pointer; progressive loading (first model frame ~2.3 s, clickable ~4 s on 50 Mbit/s).

## 16. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| Procedural facades look fake up close | "Uncanny" city | Interior mapping, baked tiling textures, per-window variation; close-up checklist; LOD3 for heroes |
| Missing data (names 24%, stories 79% in the box) | Thin cards, estimated floors | More name sources; clear "estimated" labels; never fill gaps silently |
| Unit-to-building matching | Wrong unit counts | Match by parcel and address, report the match rate per building |
| Whole-city lidar volume | Long builds | Tile-by-tile, cache derived surfaces, parallel runs |
| Phone memory | Crashes on iOS Safari | Tile cache caps, quality tiers, tests on real devices |
| Licence mixing (OSM ODbL) | Legal exposure | Keep OSM fields separable |
| AI video mistaken for real | Trust | Label, keep out of the data views |
| Live feeds change or go down | Broken layers | Server-side adapters with caching and a clear "feed unavailable" state |

## 17. Files this plan will add or change (first phases)

- `blender/city_model.py`: `--id-pass` (P1).
- `model3d/facade.py` (new, P2): facade parameters, shared by Blender and web; `real_look.py` reads it.
- `model3d/pack.mjs`: `_FACADE` attribute; KTX2 photo tiles (P2).
- `model3d/floors.py`, `model3d/units.py` (new, P4).
- `model3d/manifest.py`: building record v2 with sources (P0/P3).
- `web/src/model/realLook.ts` (new, was `realMaterials.ts` here): photo projection, facade shader, glass, interior mapping (P2).
- `web/src/ui/RealStage.tsx`: ID-pass picking (P1). `web/src/ui/Inspector.tsx`, `FloorView.tsx` (P3, P4).
- `src/core/buildings.ts` (new) + `api/data.ts` routes + agent and MCP tools (P3, P8).
- `content/methods/floor-areas.md`, `unit-floors.md`, `sunlight-hours.md`, `solar-potential.md` (when built).
