# make data         the stand-in pipeline end to end (no weights, no UVM raster needed)
# make real         the same with the city map and the U-Net ensemble (TREE_OFFSET=<x> make real)
# make web          build the viewer into web/dist
# make hero         render the Blender still to blender/renders/hero.png and export the glTFs
PY ?= .venv/bin/python
BPY ?= .venv-blender/bin/python

.PHONY: data real grid web dev hero preview

grid:
	$(PY) prep/01_site.py
	$(PY) prep/02_naip.py
	$(PY) prep/02_naip.py --year 2019
	$(PY) prep/03_lidar.py

data: grid
	$(PY) prep/04_uvm.py --standin
	$(PY) prep/05_model.py --standin
	$(PY) prep/06_fuse.py
	$(PY) prep/07_bake.py

real: grid
	$(PY) prep/04_uvm.py
	$(PY) prep/05_model.py --tree-offset $(TREE_OFFSET)
	$(PY) prep/06_fuse.py
	$(PY) prep/07_bake.py

preview:
	$(PY) prep/preview.py

web:
	cd web && npm install && npm run build

dev:
	cd web && npm run dev

hero:
	$(BPY) blender/build_scene.py --stride 3 --render blender/renders/hero.png --export blender/export   # 1.8 m dots, as in the viewer
