# One site per run. The site comes from SITE (config.SITES; the first one when unset):
#   SITE=center-city make real      or      make real SITE=center-city
#
# make real         the real pipeline: lidar, NAIP, the city land cover map and the land cover model
#                   (needs .venv-model, the model checkpoints and the MUSA repo: see README)
# make sites        make real for every site, then the viewer's sites.json lists them all
# make data         the stand-in pipeline end to end: rules.py in both class slots (no weights, no raster)
# make preview      data/<site>/grid/preview.png, every grid side by side
# make web          build the viewer into web/dist
# make hero         render the Blender still to blender/renders/hero.png and export the glTFs
# make model3d      the open-data 3D model of the box (Center City): fetch, lidar, layers, glTF packing,
#                   into web/public/data/<site>/model/ (see README, "3D model")
# make model3d-render  Blender renders of the 3D model in the drawing look (renders/*.jpg)
# make model3d-render-real  the real look (the City's aerial photo, facades, leafy trees, sky): 3600 px masters in
#                   data/<site>/model3d/renders/, 2400 px copies in renders/real-*.jpg, docs/center-city-{model,aerial}.jpg
# make model3d-ids  the real renders' ID passes (which building is at each pixel; renders/ids/real-*.bin), so the
#                   stage viewer can hover and click buildings on them (about 15 s a view)
# make model3d-enrich  more data on every building (OPA, assessments, sales, permits, violations, zoning, historic,
#                   OSM, Wikidata, energy, licences, certificates, City status, PWD stormwater, census tract, Overture,
#                   USA Structures) merged into buildings_detail.json (+ _more.json, loaded with the card's tabs)
# make model3d-flood   FEMA flood zones and named water levels for the Flood tool (flood.json), then the river
#                   (connected, with the lab's HAND scored beside it) and rain ponding models with their validation
#                   (flood_hand.json, flood_grid.bin; needs pysheds and scikit-image in the venv)
# make model3d-snow    NOAA storms, normals and NASA POWER sky for the Snow tool (snow_climate.json); its melt test
# make model3d-sun     the Sun tool's measured tree canopy (canopy.png: 2018 land cover, NAIP 2022, 2024 lidar) and a
#                   typical year of sunlight (solar.json: PVGIS on the NREL NSRDB); model3d-sun-check: its validation
# make model3d-anim the real look's explode animation (data/<site>/model3d/renders/real-explode.mp4)
PY ?= .venv/bin/python
MPY ?= .venv-model/bin/python
BPY ?= .venv-blender/bin/python
SITES ?= mt-washington center-city
export SITE

BLENDER ?= /Applications/Blender.app/Contents/MacOS/Blender
MODEL_SITE ?= center-city
MODEL_OUT = web/public/data/$(MODEL_SITE)/model
MODEL_MASTERS = data/$(MODEL_SITE)/model3d/renders

.PHONY: data real sites grid model-env web dev hero preview model3d model3d-fetch model3d-layers model3d-ortho model3d-pack model3d-render model3d-render-real model3d-ids model3d-anim model3d-enrich model3d-flood model3d-snow model3d-sun model3d-sun-check

grid:
	$(PY) prep/01_site.py
	$(PY) prep/02_naip.py
	$(PY) prep/03_lidar.py

real: grid
	$(PY) prep/04_uvm.py
	$(MPY) prep/05_model.py
	$(PY) prep/06_fuse.py
	$(PY) prep/07_bake.py

sites:
	for s in $(SITES); do $(MAKE) real SITE=$$s || exit 1; done

data: grid
	$(PY) prep/02_naip.py --year 2019
	$(PY) prep/04_uvm.py --standin
	$(PY) prep/05_model.py --standin
	$(PY) prep/06_fuse.py
	$(PY) prep/07_bake.py

model-env:
	python3 -m venv .venv-model && .venv-model/bin/pip install -r requirements-model.txt

preview:
	$(PY) prep/preview.py

web:
	cd web && npm install && npm run build

dev:
	cd web && npm run dev

hero:
	$(BPY) blender/build_scene.py --npz data/$(or $(SITE),mt-washington)/out/voxels_06.npz --stride 3 --render blender/renders/hero.png --export blender/export   # 1.8 m dots, as in the viewer

# ---------------------------------------------------------------- 3D model (model3d/, blender/city_model.py)
model3d: model3d-fetch model3d-layers model3d-ortho model3d-pack

model3d-fetch:
	SITE=$(MODEL_SITE) $(PY) model3d/fetch.py

model3d-layers:
	SITE=$(MODEL_SITE) $(PY) model3d/lidar.py
	SITE=$(MODEL_SITE) $(PY) model3d/align.py
	SITE=$(MODEL_SITE) $(PY) model3d/footprints.py
	SITE=$(MODEL_SITE) $(PY) model3d/buildings.py
	SITE=$(MODEL_SITE) $(PY) model3d/ground.py
	SITE=$(MODEL_SITE) $(PY) model3d/trees.py
	SITE=$(MODEL_SITE) $(PY) model3d/parcels.py
	SITE=$(MODEL_SITE) $(PY) model3d/transit.py

model3d-ortho:
	SITE=$(MODEL_SITE) $(PY) model3d/ortho.py

model3d-pack:
	cd model3d && npm install --no-audit --no-fund && node pack.mjs ../data/$(MODEL_SITE)/model3d ../$(MODEL_OUT)
	SITE=$(MODEL_SITE) $(PY) model3d/facade.py
	SITE=$(MODEL_SITE) $(PY) model3d/manifest.py

model3d-render:
	for v in assembled exploded section; do \
	  SITE=$(MODEL_SITE) $(BLENDER) -b -P blender/city_model.py -- --view $$v --render $(MODEL_OUT)/renders/$$v.jpg || exit 1; done
	SITE=$(MODEL_SITE) $(BLENDER) -b -P blender/city_model.py -- --view cityhall --no-lines --render $(MODEL_OUT)/renders/cityhall.jpg

model3d-render-real:
	for v in aerial assembled exploded section cityhall; do \
	  SITE=$(MODEL_SITE) $(BLENDER) -b -P blender/city_model.py -- --look real --view $$v --res 3600 2400 --samples 160 --quality 95 \
	    --render $(MODEL_MASTERS)/real-$$v.jpg --web $(MODEL_OUT)/renders/real-$$v.jpg || exit 1; done
	cp $(MODEL_OUT)/renders/real-exploded.jpg docs/center-city-model.jpg
	cp $(MODEL_OUT)/renders/real-aerial.jpg docs/center-city-aerial.jpg
	mkdir -p $(MODEL_OUT)/renders/large && for v in aerial assembled exploded section cityhall; do \
	  $(PY) -c "from PIL import Image; Image.open('$(MODEL_MASTERS)/real-$$v.jpg').save('$(MODEL_OUT)/renders/large/real-$$v.jpg', quality=84, optimize=True, progressive=True)"; done
	SITE=$(MODEL_SITE) $(PY) model3d/manifest.py

model3d-ids:
	for v in aerial assembled exploded section cityhall; do \
	  SITE=$(MODEL_SITE) $(BLENDER) -b -P blender/city_model.py -- --look real --view $$v --res 1800 1200 \
	    --id-pass $(MODEL_OUT)/renders/ids/real-$$v.bin || exit 1; done
	SITE=$(MODEL_SITE) $(PY) model3d/manifest.py

model3d-anim:
	SITE=$(MODEL_SITE) $(BLENDER) -b -P blender/city_model.py -- --look real --view exploded --anim $(MODEL_MASTERS)/real-explode.mp4 \
	  --res 1920 1280 --samples 36 --fps 30 --seconds 8

ENRICH = opa assessments sales permits violations zoning historic osm wikidata energy licences certificates city pwd census overture structures

model3d-enrich:
	SITE=$(MODEL_SITE) $(PY) model3d/buildings.py --attributes
	SITE=$(MODEL_SITE) $(PY) model3d/enrich_index.py
	for e in $(ENRICH); do SITE=$(MODEL_SITE) $(PY) model3d/enrich/$$e.py || exit 1; done
	SITE=$(MODEL_SITE) $(PY) model3d/enrich.py

model3d-flood:
	SITE=$(MODEL_SITE) $(PY) model3d/flood.py
	SITE=$(MODEL_SITE) $(PY) model3d/flood_hand.py

model3d-sun:
	SITE=$(MODEL_SITE) $(PY) model3d/canopy.py
	SITE=$(MODEL_SITE) $(PY) model3d/solar.py

# needs the dev server on 5252 (cd web && npx vite --port 5252) for the GPU half
model3d-sun-check:
	SITE=$(MODEL_SITE) $(PY) model3d/sun_validate.py prep
	cd web && node tools/validate-sun.mjs
	SITE=$(MODEL_SITE) $(PY) model3d/sun_validate.py check

model3d-snow:
	SITE=$(MODEL_SITE) $(PY) model3d/snow_climate.py
	SITE=$(MODEL_SITE) $(PY) model3d/snow_calibrate.py
