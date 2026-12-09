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
# make model3d-render  Blender renders of the 3D model (renders/*.jpg) and docs/center-city-model.jpg
PY ?= .venv/bin/python
MPY ?= .venv-model/bin/python
BPY ?= .venv-blender/bin/python
SITES ?= mt-washington center-city
export SITE

BLENDER ?= /Applications/Blender.app/Contents/MacOS/Blender
MODEL_SITE ?= center-city
MODEL_OUT = web/public/data/$(MODEL_SITE)/model

.PHONY: data real sites grid model-env web dev hero preview model3d model3d-fetch model3d-layers model3d-pack model3d-render model3d-anim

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
model3d: model3d-fetch model3d-layers model3d-pack

model3d-fetch:
	SITE=$(MODEL_SITE) $(PY) model3d/fetch.py

model3d-layers:
	SITE=$(MODEL_SITE) $(PY) model3d/lidar.py
	SITE=$(MODEL_SITE) $(PY) model3d/align.py
	SITE=$(MODEL_SITE) $(PY) model3d/buildings.py
	SITE=$(MODEL_SITE) $(PY) model3d/ground.py
	SITE=$(MODEL_SITE) $(PY) model3d/trees.py
	SITE=$(MODEL_SITE) $(PY) model3d/parcels.py
	SITE=$(MODEL_SITE) $(PY) model3d/transit.py

model3d-pack:
	cd model3d && npm install --no-audit --no-fund && node pack.mjs ../data/$(MODEL_SITE)/model3d ../$(MODEL_OUT)
	SITE=$(MODEL_SITE) $(PY) model3d/manifest.py

model3d-render:
	for v in assembled exploded section; do \
	  SITE=$(MODEL_SITE) $(BLENDER) -b -P blender/city_model.py -- --view $$v --render $(MODEL_OUT)/renders/$$v.jpg || exit 1; done
	SITE=$(MODEL_SITE) $(BLENDER) -b -P blender/city_model.py -- --view cityhall --no-lines --render $(MODEL_OUT)/renders/cityhall.jpg
	cp $(MODEL_OUT)/renders/exploded.jpg docs/center-city-model.jpg

model3d-anim:
	SITE=$(MODEL_SITE) $(BLENDER) -b -P blender/city_model.py -- --view exploded --anim $(MODEL_OUT)/renders/explode.mp4 --res 1280 854 --samples 24
