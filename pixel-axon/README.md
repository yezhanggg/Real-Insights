# Pixel Axon: Mount Washington, Pittsburgh and Center City, Philadelphia

![The exploded stack as 1.8 m dots, rendered in Blender at explode 0.8](docs/hero.jpg)

One square kilometre of a city drawn as an exploded axonometric. Every 0.6 m aerial-photo pixel is
lifted to its lidar height, given a land-cover class, and the classes are pulled apart into floating
layers. The top layer shows the pixels where two land-cover maps disagree: a CNN model run on the 2022
photo, and the city's own land cover map.

- `prep/` is a Python pipeline that takes NAIP, 3DEP lidar and two class maps and produces voxels, one
  site at a time.
- `web/` is a Vite + React Three Fiber viewer: one instanced mesh, explode, curl-noise dissolve,
  layers, sources, colour modes, camera presets and a switch between the sites.
- `blender/` builds the same voxels as a Blender scene for a hero still and glTF exports.

Personal project, separate from YZ-MUSA-FINAL.

## Sites

| id | Place | Box (999 m square, 0.6 m pixels) |
|---|---|---|
| `mt-washington` (default) | Mount Washington, Pittsburgh | UTM 17N, centred on (-80.0165, 40.4385): the Point, the rivers, the Fort Pitt Bridge, the Duquesne Incline and the slope up to Grandview Avenue |
| `center-city` | Center City, Philadelphia | UTM 18N, centred on (-75.1680, 39.9517), 380 m west of City Hall: City Hall, Dilworth and LOVE Park, the Comcast towers, Liberty Place and all of Rittenhouse Square, about 20th to 13th Street and Race to Spruce |

`config.SITES` holds each site's box, sources, model and landmarks. `SITE=<id>` picks the site for
every script (the first site when unset).

## What is real

Everything. Photo, heights and both class maps are real data; nothing is a stand-in.

| Part | Mount Washington | Center City |
|---|---|---|
| Photo | NAIP 2022-05-09 (2 quarter-quads), 4-band, Planetary Computer | NAIP 2022-05-10 (1 quarter-quad) |
| Lidar | USGS 3DEP `PA_WesternPA_2_2019`: 7.9 M points (7.96 pts/m²), public Entwine point cloud | USGS 3DEP `USGS_LPC_DE_DelawareValley_HD_2015_LAS_2017`, flown 2015: 11.7 M points (11.7 pts/m²). The only 3DEP survey over Center City in the Entwine catalogue |
| Model slot (`05_model.py`), "CNN 2022" | The Nov 18 ensemble of the MUSA lot model on NAIP 2022, tree offset 0.25 | The same ensemble, tree offset 0 |
| City slot (`04_uvm.py`) | "UVM 2010": Pittsburgh Land Cover 2010, UVM Spatial Analysis Lab (2010 NAIP, 2006 lidar) | "UVM 2018": Philadelphia Land Cover 2018, UVM with the City (2017 NAIP, 2018 lidar) |

`prep/rules.py` (a transparent rule classifier on NAIP and lidar height) stays as a fallback for a
machine without the weights or the rasters (`make data`). The viewer labels it "Rules 2022" / "Rules
2019" when it is used; the baked data in `web/public/data/` does not use it.

### The model

The model slot holds the best segmentation model found on this Mac, picked on held-out scores:

| Candidate | Where it was scored (held out) | mIoU |
|---|---|---|
| **Nov 18 ensemble**: DeepLabV3+ ResNet-34, U-Net EfficientNet-B2 and U-Net ResNet-34 at 512 px (`dlv3lov_c4_s1`, `effb2lov_c4_s1`, `r34c512lov_c4_s1`), mean softmax of 8 flips and turns each, "other" split into water and hard surface by `r34_c5_s0` | Chesapeake test, 27 boxes, 4 classes | 0.709 |
| | Pittsburgh city test, 9 boxes, 5 classes / 4 classes | **0.734** / 0.716 |
| | Philadelphia city test, 12 boxes, 4 classes (building, tree, open, hard) | 0.487 |
| `ft_c5_philadelphia` (r34_c5_s0 fine-tuned on 22 Philadelphia boxes) | Philadelphia city test, same 12 boxes | 0.510 |
| Assignment 6 U-Net, RGB (course `UNET`, 7 classes regrouped to 5) | Philadelphia city test, same 12 boxes | 0.364 |
| Assignment 6 U-Net, NIR-R-G | Philadelphia city test, same 12 boxes | 0.190 |
| Best single checkpoint (`effb2lov_c5_s0`) | Pittsburgh city test, 5 classes | 0.734 (0.711 as 4 classes) |

- **Pittsburgh**: the ensemble. It was chosen on validation boxes only; on the held-out Pittsburgh
  test it ties the best single checkpoint (0.734) and beats it as 4 classes (0.716 against 0.711), and
  it is the model the MUSA lot pipeline has used since Nov 18. Its tree offset (0.25) was picked on the
  Pittsburgh validation boxes.
- **Philadelphia**: also the ensemble. The Philadelphia fine-tune scores 0.02 higher on the 12
  rowhouse-heavy test boxes, but it learned from labels of the same 2018 city map it would be compared
  with, so the disagreement layer would no longer compare two independent maps. In the Center City box
  it also agrees less with that map (62 % of pixels against 67 %) and calls 4.8 % of the box water.
  The ensemble's tree offset (0) was picked on the 6 Philadelphia validation boxes. Switching is one
  line: `"model": UNET_PHILADELPHIA` in `config.py`.
- **The course U-Nets** (Lab 9 / Assignment 6, small 3-level U-Net trained on Philadelphia tiles of the
  course NAIP) lose clearly on NAIP 2022, even though their training tiles may overlap these test boxes.
  The Assignment 5 checkpoint is an object detector, not a segmentation model.
- Weak spots, from the MUSA diagnosis: in Philadelphia, tree and open score low for every NAIP 2022
  model (early-May leaf, deep shadow between rowhouses; IoU 0.27 and 0.28 here), while building and
  hard surface hold up (0.72 and 0.69).

The Philadelphia scores come from the same city test boxes as the MUSA city checks (labels from the
2018 raster plus building footprints); the fine-tune's recorded score (0.408 with the empty "other"
class, 0.510 without) is reproduced exactly, so the environment matches the one the scores were made in.

### What the two maps say

| | Mount Washington | Center City |
|---|---|---|
| Disagreement, all / core / 1-px edge band | 23.0 % / 18.2 % / 4.8 % | 33.5 % / 28.4 % / 5.1 % |
| Model shares: water, hard, open, tree, building | 24.1, 31.5, 8.9, 23.3, 12.2 % | 3.1, 34.8, 1.4, 3.2, 57.5 % |
| City map shares | 25.1, 23.7, 14.9, 27.1, 9.2 % | 0.0, 43.2, 3.3, 6.5, 47.0 % |
| IoU model vs city: water, hard, open, tree, building | 0.90, 0.59, 0.30, 0.68, 0.52 | –, 0.48, 0.10, 0.28, 0.59 |
| Biggest confusions (city → model, share of the box) | open → hard 4.3 %, tree → hard 3.4 %, tree → open 2.6 % | hard → building 15.6 %, building → hard 6.8 %, tree → hard 2.4 % |
| Building pixels over 2.5 m: model / city | 81.8 % / 90.4 % | 78.7 % / 98.3 % |

How to read them:

- **Mount Washington** compares a 2022 model with a 2010 map, so the disagreement mixes twelve years of
  change, two seasons of leaf and model error. Most of it is in the houses on the hill: yards and lots
  the 2010 map calls grass or tree that the model calls paving, bare ground or building. The rivers agree
  (water IoU 0.90).
- **Center City** is mostly model error. The city map, built with lidar and footprints, lines up with
  the lidar to the pixel (building IoU 0.74 against lidar heights over 2.5 m, best at zero shift). The
  model runs buildings together across narrow streets and plazas: two thirds of its hard → building
  pixels are at street level in the lidar. It also calls deep tower shadows water (3.1 % of the box,
  94 % of it dark shadow, over half of it on roofs): there is no water in the box, so all of it shows as
  disagreement. NAIP is not a true orthophoto either, so the towers lean in the photo and do not sit
  exactly on their lidar footprints.
- **Lidar dates.** The Center City lidar was flown in 2015. Towers finished later have photo but no
  height: the Comcast Technology Center (2018) site is a foundation pit almost 20 m deep in the lidar.

## Run it

```sh
python -m venv .venv && .venv/bin/pip install -r requirements.txt   # or: conda env create -f environment.yml
make model-env     # .venv-model: requirements.txt + torch + segmentation-models-pytorch (Apple MPS, CUDA or CPU)
make real                     # the default site (Mount Washington), all 7 steps
SITE=center-city make real    # or: make real SITE=center-city
make sites                    # every site in turn
make web && cd web && npx vite preview
```

`make real` needs, besides the public NAIP and lidar:

- the model checkpoints, `ADU_MODELS/<run>/best.pt` (default `~/musa-drive/models`; `ADU_DATA_DIR`
  moves the drive), and the MUSA repo for `pipeline.vision.model` (`MUSA_REPO`, default
  `~/Documents/YZ-MUSA-FINAL`). Neither is in this repository.
- the city maps: Pittsburgh's is downloaded from UVM on first use into `data/mt-washington/raw/landcover/`;
  Philadelphia's is read from the MUSA drive (`raw/landcover/philadelphia/landcover_2018.tif`, from
  OpenDataPhilly / PASDA) or `CITY_MAP_PATH`.

Without them, `make data` runs the same pipeline with `rules.py` in both class slots.

Each site works in `data/<site>/` (`raw/` downloads and the lidar cache, `grid/` the 0.6 m rasters,
`out/` the baked files) and bakes to `web/public/data/<site>/`. `web/public/data/sites.json` lists every
baked site in `config.SITES` order; the first is the viewer's default. All of it is git-ignored.
`PIXEL_AXON_DATA` moves `data/`.

The steps, one by one (each reads `SITE`):

| Step | Writes (in `data/<site>/`) | Notes |
|---|---|---|
| `prep/01_site.py` | `grid/site.json` | Prints the box and an OpenStreetMap link to check it |
| `prep/02_naip.py [--year 2019]` | `naip.tif`, `naip_2019.tif` | STAC search, Pennsylvania items only; NAIP's own grid lines up with ours, so there is no resampling shift. 2019 is only for the rules stand-in |
| `prep/03_lidar.py [--source ept\|pc]` | `dtm.tif hag.tif lidar_class.tif lidar_density.tif` | `ept` (the default) gets points from the public bucket, cached in `raw/ept/`. Single-pixel spikes more than 20 m above every neighbour (birds) are lowered. `pc` reads Planetary Computer's 2 m 3DEP rasters if that host is reachable. |
| `prep/04_uvm.py [--standin]` | `uvm_class.tif` | The city map's 7 UVM classes regrouped to 5 with `UVM_TO_MINE`. Unknown codes stop the run. |
| `prep/05_model.py [--standin]` | `model_class.tif model_prob.tif` | Run with `.venv-model`. The site's model and tree offset come from `config.py`; `--members`, `--splitter` and `--tree-offset` override them. |
| `prep/06_fuse.py [--show model\|city]` | `class.tif disagree.tif stats.json` | Disagreement is split into core and edge (the 1-px edge band of the city map). Prints a sanity table. |
| `prep/07_bake.py [--skip-blender]` | `out/voxels.bin meta.json terrain.bin naip.jpg voxels_06.npz` | Writes 1.8 m web voxels (a 3×3 block), copies them to `web/public/data/<site>/` and rewrites `sites.json`, plus the full 0.6 m npz for Blender |
| `prep/preview.py [--zoom R C S]` | `grid/preview.png` | Every grid side by side, to check each step |

## Decisions

- **Boxes.** 999 m square each.
  - Mount Washington: from the Point and the rivers in the north to the Grandview Avenue ridge in
    the south. It holds the Monongahela and the head of the Ohio, the Fort Pitt Bridge, the Duquesne
    Incline and the whole slope. The camera looks from the north-east, from the Point towards the hill.
  - Center City: City Hall sits 380 m east of the centre so the box can hold all of Rittenhouse Square
    as well; the Comcast Center and One Liberty Place (about 295 m) are the tallest columns.
- **Heights per site.** Lidar heights are clipped at 60 m in Pittsburgh (building columns capped at
  40 m: on the slope, retaining walls and cliff edges read as tall "buildings") and at 360 m in
  Philadelphia, which needs the towers.
- **Default source.** The model is the default and the city map is the comparison. The "Source"
  switch swaps them, and the disagreement layer is the same either way.
- **Classes.** Five classes (water, hard surface, open ground, tree, building), plus the base
  plate (00) and disagreement (06).
- **Lidar to raster.**
  - The DTM uses ground and water points, linearly interpolated with a light blur. The 2015
    Philadelphia survey classifies only ground, noise and "unclassified", which is enough for this.
  - HAG is DSM minus DTM.
  - Bridge decks (class 17) are kept as decks: lifted to deck height, 1.5 m thick, flagged.
- **Water.** Water is drawn flat. Each water body gets one level, and the rivers are pooled to one level.
- **Web voxels.**
  - 1.8 m voxels: a 3×3 block of 0.6 m pixels, 308,025 in all.
  - Class is the block's majority. Buildings and trees rise to the block's maximum height above
    ground; water, hard surface and open ground are 0.3 m slabs on the mean ground.
  - The bin is 6.8 MB: packed fields, 4-byte aligned, sorted by class.
- **Colour.**
  - Each class has four shades, chosen by an 8×8 Bayer dither on brightness, so the photo shows
    through the class colours.
  - "Photo" colour mode shows the NAIP RGB itself.
- **Noise.**
  - Simplex jitter on height and brightness is stored in the data and applied in the shader, so
    it can be switched off.
  - The dissolve is curl noise, and each voxel's timing comes from its seed.
  - Reduced motion or a small screen turns the dissolve off.
- **Dots.** Each pixel is drawn as a round dot at the top of its column, the way a lidar point
  cloud looks. The web dot is a camera-facing disc lit as a sphere. It is 0.9 of a voxel wide but
  never under about 1.6 screen pixels, so the stack reads as solid when zoomed out and breaks
  into dots as you zoom in. Cubes (full-height columns) are one click away.
- **Labels.** Labels are a 2D DOM overlay, not 3D text. Each frame the scene projects the anchor
  points and moves the labels, so they stay sharp and readable at every zoom. Landmarks are lines in
  `config.SITES[site]["landmarks"]`, in grid rows and columns or in lon/lat, labelled at their middle
  point: the Incline and Grandview Avenue; City Hall, Rittenhouse Square, the Comcast Center and One
  Liberty Place.
- **"How the pixels were made".** Yes, as the About sheet: six steps, the dates (photo 2022; lidar
  2019 / 2015; city map 2010 / 2018), and credits, all read from each site's `meta.json`.

## Web viewer

```sh
cd web && npm install && npm run dev     # needs web/public/data/sites.json and <site>/ from 07_bake.py
npm run build                            # static site in web/dist (relative paths, works from any folder)
node tools/shoot.mjs                     # screenshots of each view, with `vite preview` running
node tools/pack-artifact.mjs             # dist-artifact/: the .bin files as base64 text, for hosts that serve no binaries
```

- **Layout.** The drawing fills the page; a Back pill sits top-left and the Pixel REAL mark heads the
  right column. On phones the drawing is on top and the cards follow.
- **Controls** (right column, top to bottom).
  - Site switcher (Mount Washington | Center City), hidden with one site; `?site=<id>` in the URL.
    Switching dissolves the drawing out and gathers the next site in.
  - Explode: play (Space) and a slider. Exploded heights compress logarithmically per site
    (`s·ln(1+h/s)`, tallest column at 90% of the gap), so Center City's towers stay in their layer.
  - Layers: click to hide or show, double-click or Alt-click to show only one; the class-map toggle
    (model | city map, labels from meta) sits in the header.
  - Display: views (iso, plan oblique, plan, section; the camera glides), Classes | Photo, Dots | Cubes.
  - "How the pixels were made" opens the About sheet, written from `meta.sources`.
  - The store still has noise (dissolve, jitter, dither) and false colour; the panel no longer shows them.
- **Hovering** over the disagreement layer shows both classes and whether the pixel is core or edge.
- **Shader.** `src/scene/shaders.ts` holds the explode, dissolve, jitter and dither.
- **Store.** `window.axon` exposes the store for scripted checks.

## Blender

bpy 4.2 runs as a Python module, so no Blender install is needed:

```sh
python3.11 -m venv .venv-blender && .venv-blender/bin/pip install bpy==4.2.0 "numpy<2"
make hero    # blender/renders/hero.png + blender/export/base.glb, frames.glb
.venv-blender/bin/python blender/build_scene.py --stride 3 --res 960 640 --samples 16 --render /tmp/test.png   # quick look
```

- **Options.**
  - `--explode 0..1`, `--photo 0..1` (mix the photo colour into the palette), `--shape dots|cubes`.
  - `--save scene.blend` keeps the scene to work on by hand. `--no-labels` leaves out the labels.
- **Scene.**
  - The voxels are points with attributes, instanced as dots (or cubes) by a geometry-nodes tree.
  - The tree has an Explode input, the same formula as the shader: `z·mix(1,K,E) + layer·gap·E`.
  - Changing the input in Blender re-explodes the scene.
- **Hero still.** The still (`docs/hero.jpg`) also works as the viewer's loading image or as a
  thumbnail when the page is shared.

## 3D model (Center City)

![The Center City model in the real look, from the south-east: lidar roofs on City footprints, the City's 2025 aerial photo on roofs and ground, facades from each building's data, leafy trees](docs/center-city-aerial.jpg)

![The Center City model exploded, real look: transit, ground, land cover, parcels, trees and buildings](docs/center-city-model.jpg)

A detailed 3D model of the same 999 m Center City box, built only from open data, in six layers that
explode apart like the voxel axon: underground transit, ground (terrain, NAIP photo, streets and
sidewalks), the CNN 2022 land cover, parcels, trees and buildings. `model3d/` builds the layers and
packs them as glTF for the web; `blender/city_model.py` renders them.

```sh
make model3d                 # fetch (about 1.2 GB of lidar, once), build every layer, pack into web/public/data/center-city/model/
make model3d-render          # Blender stills, drawing look: renders/{assembled,exploded,section,cityhall}.jpg
make model3d-render-real     # the real look: 3600 px masters in data/center-city/model3d/renders/, 2400 px renders/real-*.jpg,
                             # docs/center-city-{model,aerial}.jpg (about 8 min a view on an M3 Pro)
make model3d-anim            # the real look's explode animation: data/center-city/model3d/renders/real-explode.mp4
make model3d-ids             # the real renders' ID passes (renders/ids/real-*.bin, about 15 s a view): clickable renders
```

`make model3d` runs, with `SITE=center-city` (`MODEL_SITE` in the Makefile):

| Step | What it does |
|---|---|
| `model3d/fetch.py` | Downloads the sources into `data/<site>/model-raw/` (git-ignored) and lists them in `sources.json` |
| `model3d/lidar.py` | The 2024 lidar tiles to 0.5 m surfaces and a 1 m ground model on the local frame (`data/<site>/model3d/lidar_2024.npz`) |
| `model3d/align.py` | The shift that lines the lon/lat layers up with the lidar (0 m east, 1.0 m south here) and `ground_min` |
| `model3d/buildings.py`, `ground.py`, `trees.py`, `parcels.py`, `transit.py` | One layer each: `<layer>_web.glb` (uncompressed), `<layer>.npz` for Blender, stats |
| `model3d/pack.mjs` | glTF-Transform: weld and meshopt compression (16-bit positions, `_FEATURE_ID` kept exact) |
| `model3d/ortho.py` | The City's 3-inch aerial photo over the box for the real look (see "Real look"): fetched, registered to the lidar, its sun found; `ortho_2025_raw.jpg`, `ortho_2025.jpg` (shadows lifted), `ortho.json` |
| `model3d/manifest.py` | `model.json`, `buildings.json` and `trees.json` next to the `.glb` files |

The lidar step needs `laspy` with `lazrs` (in `requirements.txt`); packing needs Node (`model3d/package.json`).
Blender 5.3 (`/Applications/Blender.app`, `BLENDER=` to change) renders; on a Mac it uses the GPU (Metal).

### Sources

| Layer | Source | Vintage | Licence |
|---|---|---|---|
| Roofs, terrain, tree heights | USGS 3DEP lidar [PA_17County_D24](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/LPC/Projects/PA_17County_D24/), four 1 km LAZ tiles found through the [TNM API](https://tnmaccess.nationalmap.gov/api/v1/products), 48 points/m² in the box, classed ground / unclassified only | flown 2024-12-17 to 2025-04-02 (leaf-off) | Public domain |
| Building footprints, names, addresses | City of Philadelphia, L&I [building footprints](https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services/LI_BUILDING_FOOTPRINTS/FeatureServer/0) (OpenDataPhilly) | current (fetched 2026-12-08) | City of Philadelphia open data terms (public use, as is) |
| Year built, stories, use, market value | City of Philadelphia, Office of Property Assessment, [OPA properties](https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services/OPA_PROPERTIES_PUBLIC/FeatureServer/0); no owner fields are fetched | 2026 assessment | City open data terms |
| Streets | City Streets Department [curbs](https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services/Curbs/FeatureServer/0) (polygons of drivable pavement and of the blocks inside the curbs) | current | City open data terms |
| Parcels | City Department of Records [DOR parcels](https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services/DOR_Parcel/FeatureServer/0) (active lots); PWD parcels only to place OPA records | current | City open data terms |
| Trees | Philadelphia Parks & Recreation [tree inventory](https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services/ppr_tree_inventory_2026/FeatureServer/0) (species, trunk size) | 2026 snapshot | City open data terms |
| Underground transit, building names and levels | OpenStreetMap through the [Overpass API](https://overpass-api.de): `railway=subway/tram/rail` with `tunnel`/`layer<0`, platforms, stations, `subway_entrance`, corridors at layer -1 | 2026-12-09 | © OpenStreetMap contributors, ODbL 1.0 |
| Photo, land cover | NAIP 2022 and the CNN 2022 classes already in `data/<site>/grid/` | 2022-05-10 | Public domain; Pixel Axon |
| Roofs and ground in the real-look renders | City of Philadelphia aerial imagery, 3 in (7.6 cm), true ortho, RGB: four half-mile tiles from PASDA's Imagery2025, read as Cloud-Optimized GeoTIFFs from the [Source Cooperative mirror](https://source.coop/nlebovits/phl-aerial-imagery) (only the blocks over the box) | 2025 (spring; the sun in the photo, found from its shadows: azimuth 182.5°, elevation 46.5°) | City of Philadelphia open data terms |

Looked at and not used:

- **City 3D models on PASDA** ([3D_Models](https://www.pasda.psu.edu/download/philacity/data/3D_Models/)): the 2010
  "downtown" model (exported 2009, 354 objects in the box, 150 faces each) and the 2015 scene geodatabase
  (859 buildings, elsewhere). Good shapes, but 15 years old: no Comcast Technology Center, W Hotel or Laurel.
- **OpenStreetMap / Overture buildings** (Overture 2026-11-18: 1,403 buildings in the box, 1,400 of them OSM
  footprints, heights from OSM or from USGS lidar): one height per building and many towers mapped as parts,
  so whole-building heights are those of the podium (Comcast Center: 9 m, City Hall: 30 m). Matched to
  this model's buildings, the median difference is 2.2 m, but 6.7 m on footprints over 1,000 m².
- **The 2015 lidar** the voxel axon uses (Entwine, 11.7 points/m²): a fallback (`lidar.py --source 2015`);
  the Comcast Technology Center site is a pit in it.
- Google Photorealistic 3D Tiles, Mapbox and Cesium ion: keyed and not open, so not used.

### Layers

Local frame (as in the web files): metres, origin at the box centre (`origin_xy` in EPSG:26918), glTF Y-up,
+X east, -Z north; y = 0 at the box's lowest lidar ground (`ground_min_m`, NAVD88). The open vector data
(lon/lat) is shifted 1.0 m south onto the lidar by `align.py` (footprint/lidar overlap 0.743 to 0.758).

- **Buildings** (907, `buildings.glb` 2.6 MB, 745,000 triangles): each City footprint gets a roof from the 2024 lidar inside it.
  - The surface is the third-highest return of each 0.5 m cell, after dropping returns that float more
    than 8 m above the next one down (haze, birds: 200,000 cells had some, up to 120 m over Comcast Center).
  - Levels: the footprint's roof heights are split where they jump by more than 0.6 m, leaving out pixels
    whose 3 x 3 neighbourhood spans more than 1.5 m (tower facades fill every height between a podium and
    its top). Each level is the set of pixels at or above it, cleaned, kept inside the level below and
    simplified (0.35 m), snapped to the footprint within 0.75 m, so a building is a stack of nested prisms: podiums, setbacks,
    penthouses. What rises above the highest roof (spires, City Hall's tower and statue) is cut in
    2.5 m slices; a small part more than 15 m above the rest is dropped as stray returns.
  - Pitched roofs, domes and crowns get a cap that follows the lidar on a 1.5 m mesh instead of a flat top.
    Rooftop plant (fans, cooling towers, bulkheads) on a flat roof also reads as slope, so a level only
    counts as sloped if it keeps its slope through a 3 m grey opening (the lower envelope, which plant
    narrower than 6 m does not survive): median slope above 0.12 and less than 38 % of it flat. That keeps
    St Mark's, Holy Trinity, the Academy of Music, City Hall's mansards and the Ritz-Carlton's dome (113
    sloped levels) and flattens the Wanamaker Building, 1701 Market, the Packard Building and the rest of
    the 608 levels the slope test alone picked (whose plant had been smoothed into lumps). A flattened
    level sits at the median of its lower envelope; a sloped cap follows a 1.5 m opening of the lidar, so
    vents and finials go and ridges stay. The plant still shows, in the photo, in the real-look renders.
  - Newest source per building: the lidar (2024-25) is newer than every building in the box, so all but
    three use it. Where OSM says a building is more than 1.6 times taller than the lidar sees, OSM building
    parts with heights (or the OSM height) are used instead (`source: "osm"`); with the 2015 lidar this
    rule picks up the Comcast Technology Center, the W Hotel, The Laurel, 1919 Market and The Harper.
    `source: "city"` (the City's height) is only used where the lidar has no data.
  - Attributes: name (City, else OSM), address (City), stories (OSM levels, else OPA, kept only if
    2.2 to 7.5 m a storey), year built (OPA; OPA's 1900 is often an estimate), use (OPA building code,
    "Condominium (...)" for buildings with 4 or more unit records), market value (sum of the OPA records,
    an extra key), ground height. `buildings.glb` is one mesh; `_FEATURE_ID` (uint16) is the index into
    `buildings.json`. Not watertight as one shell, but every prism is closed, so it renders cleanly.
- **Ground** (`ground.glb` 3.9 MB): the 2024 lidar ground on a 2 m mesh with NAIP 2022 (2048 px JPEG) as a
  slab 2 m deep; `roadway` = the City's drivable-pavement polygons, 3 cm up; `sidewalk` = the blocks inside
  the curbs minus the active DOR parcels, 15 cm up with curb faces. Parks and private open land show the photo.
- **Land cover** (`landcover.glb` 2.1 MB): the same terrain as a 1 m slab with the CNN 2022 classes
  (1665 px lossless WebP, nearest filtering) in the voxel palette.
- **Parcels** (1,059 lots, `parcels.glb` 0.1 MB): DOR lot lines, unioned so shared lines are drawn once,
  25 cm above the terrain, as glTF lines.
- **Trees** (2,393, `trees.glb` 0.8 MB, `trees.json`): 1,413 inventory trees with heights from the lidar
  (highest return within the crown, else 3 m + 0.45 m per inch of trunk) and 980 crowns the lidar sees
  that the inventory does not (canopy peaks at least 5 m high, 2 m clear of buildings and green in the
  NAIP near-infrared). Low-poly crowns on trunks; `_FEATURE_ID` indexes `trees.json`.
- **Transit** (`transit.glb` 0.1 MB): the Broad Street Line, the Market-Frankford Line, the subway-surface
  trolley tunnel, the Regional Rail Commuter Connection and PATCO, from OSM. Tunnels are the tracks of a
  line buffered 2.4 m, 5 m tall; platforms, concourses (3.5 m slabs 1 m below the street) and entrance
  shafts. **Depths are approximate**: open data gives the stacking (OSM `layer`), not depths, so top of rail
  is 1 m + 4.5 m per layer below the street (layer -2: 10 m, -3: 14.5 m, -4: 19 m), which keeps the real
  order where lines cross.

### Renders

`blender/city_model.py` builds the scene from the `.npz` layers (fast; no glTF import). One scene
property, `explode` (0..1), drives every layer's height through drivers (75 m between layer bases), the
dashed leaders at the four corners and the layer frames, so keyframing it animates the whole model.
Views: `--view assembled | exploded | section | cityhall | plan`, `--explode`, `--res`, `--samples`,
`--save scene.blend`, `--anim out.mp4`. The look: white page, clay buildings (Cycles, sky light and a
soft sun, ambient occlusion), violet #7c3aed linework on the buildings (roof outlines and real corners,
written by `buildings.py` as `buildings_edges.npz` and drawn as thin tubes; Freestyle was too slow on
900,000 triangles), violet parcels, leaders and transit, the photo washed towards white. The film is
transparent and the render is put on a white page. The City Hall close-up is drawn without linework. The section cuts every mesh along Market Street (`bmesh` bisect; north of the cut
stays) and shows the cut faces as a violet poche, with a 26 m block of earth under the ground. The
tunnels sit inside that block and show only where they cross the cut; the exploded view shows them whole.
Views also include `aerial` (the whole box in perspective from the south-east, framed to fit) and `--cam X Y Z TX TY TZ LENS`
(any perspective camera). `--id-pass ids.bin` renders the same camera once more with every building as a flat
colour that encodes its index in `buildings.json` (one sample, no filter, everything else black), and writes it
run-length encoded (`b"PXID"`, version, width, height, then (run, id) uint16 pairs per row; id 0 = no building).
`model.json` lists them as `renders_ids`; the stage viewer (`web/src/ui/RealStage.tsx`, `web/src/model/ids.ts`)
reads the building under the pointer from it, through the zoom and pan, so hovering a render outlines a building
and shows its tooltip and a click pins it, with the same card as the live model. `--anim` renders transparent PNG frames and has ffmpeg put them on a white page (H.264);
in an animation the land cover, parcels, transit, labels and frames show only once the layers have parted.

### Real look

`--look real` (`blender/real_look.py`) renders the same layers as a photograph would show them:

- **Roofs and ground**: the City's 2025 3-inch aerial photo (`model3d/ortho.py`), projected straight down at
  12.5 cm (8000 px over the box). It is a true ortho, so roofs sit on their footprints; registered to the lidar
  by correlating the photo's edges with the lidar surface's (0.15 m north). Every roof shows its real plant,
  skylights and gravel and every street its markings, crossings, bus lanes and cars.
- **Light**: a physical sky (multiple scattering, hazed towards the horizon as city air is) and a sun from the
  direction the photo was lit from, found by matching the lidar's building shadows to the photo's dark pixels
  (azimuth 182.5°, elevation 46.5°); the sun-to-sky ratio (3.1) is measured on the photo's shadow edges. The
  photo already holds the buildings' real shadows, so the sun that lights roofs and ground (light linking) is
  cast only by the leafy trees, which the April photo shows bare; a second, identical sun lights everything
  else with every shadow. Both fall in the same place. (`ortho.py` also writes the photo with its shadows
  lifted, `ortho_2025.jpg`, used when `--sun AZ EL` asks for another sun.)
- **Facades**: a procedural shader driven by `buildings.json`. Each wall is laid out in floors (from the stories
  and height where they agree, else by use) and bays, centred on the wall, measured from the building's
  ground: punched windows with frames, recesses, interiors and blinds that vary window by window, coated
  glass that reflects the sky; storefronts on the ground floor of shops, offices, banks and hotels; ribbon
  windows, glass curtain walls with mullions and spandrels, open garage decks; brick, limestone, granite and
  concrete with coursing, cornices and weathering. The style comes from use, year built and height (pre-war
  brick and limestone, 1980s granite towers, post-2000 glass, a few towers by name). **It is an inference from
  those fields, not a survey of each facade**: windows, materials and colours are plausible, not recorded.
- **Trees**: every tree of the trees layer (inventory and lidar crowns) as one of 14 leafy trees (trunk, branches,
  about 5,000 leaves in clumps), sized to its lidar height and crown, turned at random.
- **Colour**: Khronos PBR Neutral (base colours stay true), exposure set so a white roof in full sun sits just
  under white, then a gentle S-curve. The diagram layers (land cover, parcels, leaders, labels, the violet
  poche) are drawn flat in their own colours, compensated for the view transform.
- Buildings are shaded smooth below 32° (domes and pitched roofs), sharp above (corners).

## Credits

- NAIP imagery, USDA Farm Production and Conservation, via Microsoft Planetary Computer.
- 3DEP lidar, USGS, via the public Entwine point cloud on AWS.
- 3DEP surveys PA_WesternPA_2_2019 (Pittsburgh) and DE_DelawareValley_HD_2015 (Philadelphia).
- Pittsburgh Land Cover 2010, University of Vermont Spatial Analysis Laboratory.
- Philadelphia Land Cover 2018, City of Philadelphia and the University of Vermont Spatial Analysis
  Laboratory, via OpenDataPhilly and PASDA.
  OpenDataPhilly lists it under the City of Philadelphia License as "Public Use; Free" (checked
  2026-12-08, [listing](https://opendataphilly.org/datasets/philadelphia-land-cover-raster/)); the viewer
  credits the City and UVM SAL in its About sheet. Pittsburgh's 2010 map is used with the author's
  agreement (2026-12-08) because the 2019 raster does not cover the Mount Washington box.
- The land cover model: Ye Zhang's MUSA lot model (trained on Chesapeake Bay Program land cover 2022
  with NAIP), checkpoints not included here.
- Simplex noise after Stefan Gustavson and Ashima Arts (MIT).
- Three.js, React Three Fiber, drei, postprocessing, N8AO.
- Pipeline, model and drawing: Ye Zhang, 2026.

## On the Vision REAL site

The viewer is served at [www.vision-real.co/pixel-axon](https://www.vision-real.co/pixel-axon) and linked from the
site header. It is a separate app, built ahead of time and committed: after `make sites` (which writes
`web/public/data/sites.json` and one folder per site), run `npm run pixel-axon` at the repo root. That builds `web/` with base `/pixel-axon/` into
`public/pixel-axon/`; commit that folder. `vercel.json` keeps the main site's catch-all route away from `/pixel-axon`.
