# Pixel Axon: Mount Washington, Pittsburgh

![The exploded stack as 1.8 m dots, rendered in Blender at explode 0.8](docs/hero.jpg)

One square kilometre of Pittsburgh drawn as an exploded axonometric. Every 0.6 m aerial-photo
pixel is lifted to its lidar height, given a land-cover class, and the classes are pulled apart
into floating layers. The top layer shows the pixels where two land-cover maps disagree.

- `prep/` is a Python pipeline that takes NAIP, 3DEP lidar and two class maps and produces voxels.
- `web/` is a Vite + React Three Fiber viewer: one instanced mesh, explode, curl-noise dissolve,
  layers, sources, colour modes and camera presets.
- `blender/` builds the same voxels as a Blender scene for a hero still and glTF exports.

Personal project, separate from YZ-MUSA-FINAL.

## What is real and what is a stand-in

| Part | Status |
|---|---|
| Site grid | Real: UTM 17N, 0.6 m, 1665 × 1665 px (999 m), centred on (-80.0165, 40.4385) |
| Photo | Real: NAIP 2022-05-09 (2 quarter-quads), 4-band, from Planetary Computer |
| Lidar | Real: USGS 3DEP PA_WesternPA_2_2019, 7.9 M points (7.96 pts/m²), read from the public Entwine point cloud |
| Model slot (`05_model.py`) | **Stand-in.** "Rules 2022" is `prep/rules.py` on NAIP 2022 + lidar. The real mode runs the U-Net ensemble but needs the weights (`ADU_MODELS`) and the YZ-MUSA-FINAL checkout. |
| City slot (`04_uvm.py`) | **Stand-in.** "Rules 2019" is `prep/rules.py` on NAIP 2019-09-18 + lidar. The real mode reads the UVM 2019 raster (`UVM_PATH`). |

The viewer and the About sheet name the stand-ins as such: the layer labels read "Rules 2022" and
"Rules 2019", and a notice in the panel says so. With two rule maps three years apart, the
disagreement layer shows mostly change and seasonal effects (May vs September leaf, shadow and
mowing), not model error. Run the real steps 4 and 5 on the machine that holds the weights and the
raster, then re-run 6 and 7. Nothing else changes.

With the stand-ins, the two maps disagree on 11.1 % of pixels: 6.3 % in core pixels and 4.8 % in the
1-px edge band. The biggest confusions are hard surface vs open ground and tree vs building.
Sanity checks: 96.9 % of building pixels stand over 2.5 m, 92.2 % of tree pixels over 2 m, and
99.96 % of water pixels lie under 0.5 m.

## Run it

```sh
python -m venv .venv && .venv/bin/pip install -r requirements.txt   # or: conda env create -f environment.yml
make data          # 01–07 with both stand-ins; about 10 min, mostly the lidar download (cached in data/raw/ept)
make web && cd web && npx vite preview
```

The steps, one by one:

| Step | Writes | Notes |
|---|---|---|
| `prep/01_site.py` | `data/grid/site.json` | Prints the box and an OpenStreetMap link to check it |
| `prep/02_naip.py [--year 2019]` | `naip.tif`, `naip_2019.tif` | STAC search; NAIP's own grid lines up with ours, so there is no resampling shift |
| `prep/03_lidar.py [--source ept\|pc]` | `dtm.tif hag.tif lidar_class.tif lidar_density.tif` | `ept` (the default) gets points from the public bucket. `pc` reads Planetary Computer's 2 m 3DEP rasters if that host is reachable. |
| `prep/04_uvm.py [--standin]` | `uvm_class.tif` | Real: UVM's 7 classes are regrouped to 5 with `UVM_TO_MINE`. Unknown codes stop the run. |
| `prep/05_model.py --tree-offset X \| --standin` | `model_class.tif model_prob.tif` | Real: 3 members × 8-view TTA, with "other" split by `r34_c5_s0`. The tree offset must be given. |
| `prep/06_fuse.py [--show model\|city]` | `class.tif disagree.tif stats.json` | Disagreement is split into core and edge (the 1-px edge band of the city map). Prints a sanity table. |
| `prep/07_bake.py [--skip-blender]` | `data/out/voxels.bin meta.json terrain.bin naip.jpg voxels_06.npz` | Writes 1.8 m web voxels (a 3×3 block) and copies them to `web/public/data`, plus the full 0.6 m npz for Blender |
| `prep/preview.py [--zoom R C S]` | `preview.png` | Every grid side by side, to check each step |

Real steps 4 and 5 on the Mac:

```sh
UVM_PATH=/path/to/landcover_2019_allegheny3rivers.tif python prep/04_uvm.py
MUSA_REPO=~/YZ-MUSA-FINAL ADU_MODELS=~/musa-drive/models python prep/05_model.py --tree-offset <from the 2026-11-18 run>
python prep/06_fuse.py && python prep/07_bake.py
```

`PIXEL_AXON_DATA` moves `data/` elsewhere.

## Decisions

- **Box.** 999 m square, from the Point and the rivers in the north to the Grandview Avenue
  ridge in the south. It holds the Monongahela and the head of the Ohio, the Fort Pitt Bridge, the
  Duquesne Incline and the whole slope. The camera looks from the north-east, from the
  Point towards the hill.
- **Default source.** The model is the default and the city map is the comparison. The "Source"
  switch swaps them, and the disagreement layer is the same either way.
- **Classes.** Five classes (water, hard surface, open ground, tree, building), plus the base
  plate (00) and disagreement (06).
- **Lidar to raster.**
  - The DTM uses ground and water points, linearly interpolated with a light blur.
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
  points and moves the labels, so they stay sharp and readable at every zoom.
- **"How the pixels were made".** Yes, as the About sheet: six steps, the three dates
  (photo 2022, lidar 2019, city map 2019), and credits.

## Web viewer

```sh
cd web && npm install && npm run dev     # needs web/public/data from 07_bake.py
npm run build                            # static site in web/dist (relative paths, works from any folder)
node tools/shoot.mjs                     # screenshots of each view, with `vite preview` running
node tools/pack-artifact.mjs             # dist-artifact/: the .bin files as base64 text, for hosts that serve no binaries
```

- **Controls.**
  - Explode slider and play (Space).
  - Layer toggles with shares.
  - Source: model or city. Colour: classes or photo. Pixels as: dots (the default) or cubes.
  - Views: iso, plan oblique, plan and section.
  - Noise: dissolve, jitter and screen dither.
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

## Credits

- NAIP imagery, USDA Farm Production and Conservation, via Microsoft Planetary Computer.
- 3DEP lidar, USGS, via the public Entwine point cloud on AWS.
- UVM 2019 land cover, University of Vermont Spatial Analysis Lab, when the real city map is used.
- Simplex noise after Stefan Gustavson and Ashima Arts (MIT).
- Three.js, React Three Fiber, drei, postprocessing, N8AO.
- Pipeline, model and drawing: Ye Zhang, 2026.

## On the Vision REAL site

The viewer is served at [vision-real.vercel.app/pixel-axon](https://vision-real.vercel.app/pixel-axon) and linked from the
site header. It is a separate app, built ahead of time and committed: after `make data` (which writes
`web/public/data/`), run `npm run pixel-axon` at the repo root. That builds `web/` with base `/pixel-axon/` into
`public/pixel-axon/`; commit that folder. `vercel.json` keeps the main site's catch-all route away from `/pixel-axon`.
