# Real-look assets (model3d/real_assets.py)

Every file here is CC0 1.0 (public domain dedication), from Poly Haven (https://polyhaven.com/license).

| file | what | source | author | licence |
|---|---|---|---|---|
| brick.jpg | brick walls: albedo detail and normal, 512 px for 2.01 m (Brick Wall 09) | https://polyhaven.com/a/brick_wall_09 | Rob Tuytel, Matterfield | CC0 1.0 |
| stone.jpg | the grain of limestone, granite and other dressed stone (the joints are drawn): albedo detail and normal, 512 px for 1.5 m (Plaster Grey 04) | https://polyhaven.com/a/plaster_grey_04 | Rob Tuytel | CC0 1.0 |
| concrete.jpg | cast concrete (form panels, tie holes): albedo detail and normal, 512 px for 2.71 m (Concrete Wall 008) | https://polyhaven.com/a/concrete_wall_008 | Dario Barresi, Charlotte Baglioni | CC0 1.0 |

The aerial photo (../photo_*.webp, ../photo_*/) is the City of Philadelphia's 2025 imagery: see model.json real.source and real.licence (City of Philadelphia open data terms), not CC0.

Made in the browser, no file (code in web/src/model/real/):

| what | how | source | licence |
|---|---|---|---|
| sky (sky.ts): sky light and what the glass reflects, for the sun of the moment | Preetham et al. 1999 analytic daylight, as three.js's Sky shader (examples/jsm/objects/Sky.js), no sun disc; city haze as Blender's; procedural fair-weather clouds and a procedural skyline below 15 degrees | https://github.com/mrdoob/three.js | MIT |
| trees (trees.ts, treegen.ts): branches and leaf cards, 4 forms by species, sized from the tree layer and the measured canopy (canopy.png) | EZ-Tree's generator, ported (no textures, no wind) | https://github.com/dgreenheck/ez-tree (Daniel Greenheck) | MIT |
| leaf image (trees.ts) | drawn on a canvas at load (procedural, no image file, no AI) | this repo | as the repo |
