---
title: Sunlight hours (3D viewer)
approved: true
approved_by: Ye Zhang (author), 2026-12-13
summary: Hours of direct sun on the ground and roofs of a 3D model box for any day, and whether a spot is in sun or shadow at any moment, from the sun's NOAA position and the model's buildings, terrain and (optionally) tree crowns, worked out on the GPU in the browser. Clear sky; modelled.
---

# Sunlight hours (3D viewer)

**Status: approved by the author on 2026-12-13** for the CLM 3D viewer (`pixel-axon/web`), where the values show labelled "modelled". Nothing from it goes into the Vision REAL core, Ask the map or the MCP server.

**Change note, 2026-12-13 (after approval):** trees now come from a **measured canopy grid** instead of drawn crowns
(inventory points with crowns sized from trunk size): where the crowns are from the 2018 City / UVM land cover and
NAIP 2022, how high their tops and bottoms are from the 2024 lidar (`pixel-axon/model3d/canopy.py`). A third tree
setting, **bare** (winter), lets 60% of the sun through a crown's shade; it is modelled and labelled so, and the
author has not yet reviewed it (the approval above covers the in-leaf and no-trees settings). The steps,
the clear sky and the in-leaf rule (crowns solid) are unchanged. The validation below was added the same day.

Code: `pixel-axon/web/src/model/tools/sunMath.ts` (sun position), `shadowEngine.ts` (the shadow analysis),
`canopy.ts` (the canopy grid), `sun.ts` (the probe card's lines); `pixel-axon/model3d/canopy.py` (the canopy grid),
`pixel-axon/model3d/sun_validate.py` (the checks).

## Inputs

- **The model box** (`model.json`): its centre in UTM (`origin_xy`, EPSG:26918 for Center City), turned into
  latitude and longitude, and the grid's meridian convergence (about 0.1° at Center City) so the model's grid north
  turns to true north.
- **Buildings:** City of Philadelphia footprints with roofs from the USGS 3DEP 2024 lidar (setbacks, spires, sloped
  roofs), as built by the model pipeline.
- **Terrain:** the 2024 lidar ground, with the City's curbs and sidewalks.
- **Trees (three settings):** the measured canopy, 1 m cells over the box (`canopy.png`):
  - *where:* the cell is tree canopy in the Philadelphia Land Cover 2018 (University of Vermont Spatial Analysis Lab
    with the City, 2018 Tree Canopy Assessment; from 2017 NAIP and 2018 lidar) or green in NAIP 2022 (2022-05-10,
    NDVI over 0.12, the model's existing threshold), **and** the 2024 lidar has a return at least 2.5 m above the
    ground within a metre (so trees cut down since 2018, and lawns, drop out), **and** the lidar reaches the ground
    within a metre (leaf-off pulses pass through crowns, not roofs: roof gardens drop out), outside the City building
    footprints grown 2 m (facade echoes). Cells over 45 m (the model's existing cap on lidar trees, `trees.py`) are
    left out with their edges: in Center City the tops fall away past about 30 m, then a separate cluster sits at
    48 m and up, which is towers missing from the footprints.
  - *how high:* the crown top is the 95th percentile of the 2024 lidar returns over 2.5 m in the cell, the crown
    bottom their 10th percentile (cells with fewer than 4 such returns take their canopy neighbours' mean); under
    the bottom, the sun passes between trunks. The lidar is leaf-off (flown 2024-12-17 to 2025-04-02): branch tips
    give the tops; leaves sit at about the same height.
  - Result for Center City: 58,645 m² of canopy (5.9% of the box); tops 4.3 m (10th percentile), 10.3 m (median),
    21.1 m (90th), 38.1 m (highest); bottoms 6.4 m (median).
  - Settings: **in leaf** (crowns block all direct sun, as approved), **bare** (winter, modelled: 60% of the direct
    sun gets through a crown's shade, after Heisler 1986, where a leafless sugar maple cut clear-sky irradiance by
    nearly 40% and the same tree in leaf by about 80%), **no trees**.
  - A model without a canopy grid falls back to the tree layer's crowns, drawn solid.
- **Date and time:** US Eastern time with daylight saving time (the federal rule in force since 2007).

## Steps

1. **Sun position:** the NOAA Solar Calculator equations (after Meeus, *Astronomical Algorithms*): azimuth and
   elevation for the box centre, with atmospheric refraction. Sunrise and sunset when the sun's centre is 0.833°
   below the horizon (refraction plus the sun's radius), as NOAA defines them.
2. **The top surface:** the ground and buildings drawn straight down into a 1024 × 1024 grid over the box
   (about 1 m cells): the height and slope of the highest surface in each cell, and whether it is ground or roof.
   Trees are left out of this surface, so the hours are those of the ground under them and of the roofs.
3. **The day in steps:** sunrise to sunset cut into steps of about 15 minutes; the sun is placed at the middle of
   each step (a step whose middle is below the horizon counts no sun).
4. **Shadow test, each step:** the buildings and terrain are drawn from the sun into a 2048 × 2048 depth map
   covering the box, and the canopy (each run of cells along a row with the same top and bottom, to 0.5 m, as a box
   from crown bottom to top) into a second one. Each surface cell is lifted about a metre along its
   normal (to avoid self-shadowing at the map's resolution) and compared with the map at four neighbouring texels;
   its lit share (0, ¼, ½, ¾ or 1) is added, times what a crown lets through where the canopy map shades it (0 in
   leaf, 0.6 bare). A surface facing away from the sun is in shade.
5. **Hours:** lit steps × the step length. Shown on the ground and roofs as a colour ramp from 0 to the day's
   length, and read at a spot by the probe (rounded to 15 minutes).
6. **Sun now (probe):** the same shadow test for one point with the sun at the chosen moment.

## Limits

- **Clear sky all day.** These are hours of *possible* direct sun; clouds, haze and smoke are not counted.
- **Only the 1 km box casts shade.** Buildings and hills outside it do not, so spots near the box's edge get
  more sun than they do.
- **Resolution:** about 1 m on the ground and 0.2–0.7 m in the shadow maps; things lower than about 1 m (parapets,
  railings, cars) are ignored, and cells at roof edges may take the value of the ground beside them.
- **Model accuracy:** building heights and roof shapes are as good as the 2024 lidar build (see the model's own
  notes). Facades are not analysed, only up-facing surfaces.
- **Trees** in leaf are solid crowns: real crowns let some light through (about a fifth for Heisler's maple). The bare
  setting uses one share (60%) for every tree; real leafless crowns differ by species and size. The canopy extent is
  from 2018 and 2022 imagery checked against the 2024 lidar, so a tree planted or grown since 2022 may be missing,
  and a crown is a column from its bottom to its top in each 1 m cell (no rounded shape inside a cell).
- **Time steps:** about 15 minutes, so a value is good to roughly a quarter of an hour, before the limits above.

## Validation (2026-12-13)

`pixel-axon/model3d/sun_validate.py`; results in `data/center-city/model3d/sun_validate/report.json`.

**(a) Hours of sun against an independent CPU ray-cast.** 500 random spots within 400 m of the box centre (300 on
the ground at least 2 m from a building, 200 on roofs at least 2 m inside a footprint); 15-minute steps from sunrise
to sunset with the sun placed by pvlib's NREL SPA (not the viewer's NOAA code); the spot lifted 1 m; rays marched
in 0.5 m steps to the box edge. Engine minus ray-cast, hours of direct sun:

| Surface ray-cast | Day | Trees | Ground MAE (bias) | Roof MAE (bias) | All: within 0.5 h |
|---|---|---|---|---|---|
| Engine's own top surface | Mar 20 | none | 0.08 h (−0.02) | 0.44 h (−0.17) | 92% |
| Engine's own top surface | Jun 21 | none | 0.11 h (−0.04) | 0.55 h (−0.30) | 88% |
| Engine's own top surface | Dec 21 | none | 0.04 h (0.00) | 0.27 h (−0.07) | 94% |
| 2024 lidar surface (0.5 m) | Mar 20 | none / in leaf | 0.14 / 0.13 h | 0.90 / 0.90 h (+0.27) | 81% / 82% |
| 2024 lidar surface (0.5 m) | Jun 21 | none / in leaf | 0.17 / 0.25 h | 1.07 / 1.06 h (+0.05) | 80% / 76% |
| 2024 lidar surface (0.5 m) | Dec 21 | none / in leaf | 0.07 / 0.06 h | 0.62 / 0.62 h (+0.26) | 85% / 86% |

The first three rows test the GPU shadow test alone (same surface): on the ground it is good to about 5 minutes;
on roofs to about half an hour, a little short of sun (the shadow map's texels and the lift at roof edges and
setbacks). The last rows add the model's geometry against the raw lidar: on roofs the lidar holds rooftop plant,
parapets and cornices the model's roofs smooth away, which shade the lidar roof at low sun, so the model gives roofs
more sun than the raw lidar (+0.05 to +0.27 h on average, MAE 0.6–1.1 h). With trees in leaf, the ray-cast used
the same canopy grid as crown columns.

**(b) Canopy heights at the City's inventory trees** (1,393 trees in the box, PPR inventory 2026):

- 69.5% of inventory trees have canopy within 2 m (the rest, not checked one by one: trees under 2.5 m, trees inside
  the 2 m building margin, or trees gone since they were listed).
- Canopy top (highest within 2 m) against the 2024 lidar's highest return within 2 m (`lidar.py`'s own 0.5 m
  raster, building margins out): 957 trees, median difference 0.11 m, mean absolute 2.07 m, bias −1.76 m (the
  canopy top is the 95th percentile of a cell's returns, so it sits below the single highest return).
- Against the City's 2015 canopy outlines (heights from the 2015 lidar; mean top inside each outline): 252 crowns,
  mean absolute difference 3.87 m, bias +0.10 m (nine years of growth and loss between the two).
- Against the Meta / WRI canopy height map (imagery 2019-11-04, 1 m; for comparison only): 226 trees, Meta 6.3 m
  lower on average (mean absolute 7.35 m); Meta's map is known to under-read tall urban trees. Over the box Meta
  finds 27,328 m² of canopy over 2.5 m, ours 58,645 m² (overlap 20,288 m²).

## Sources

- NOAA Global Monitoring Laboratory, Solar Calculator and its equations (gml.noaa.gov/grad/solcalc).
- J. Meeus, *Astronomical Algorithms*, 2nd ed., Willmann-Bell, 1998.
- USGS 3D Elevation Program lidar, project PA_17County_D24 (flown 2024-12-17 to 2025-04-02), public domain.
- City of Philadelphia building footprints, curbs and parcels (OpenDataPhilly); Philadelphia Parks & Recreation
  tree inventory (2026), used in the canopy check.
- Philadelphia Land Cover 2018 (University of Vermont Spatial Analysis Lab with the City of Philadelphia, 2018 Tree
  Canopy Assessment), via OpenDataPhilly and PASDA.
- USDA NAIP 2022 imagery (2022-05-10), public domain.
- G. M. Heisler, "Effects of individual trees on the solar radiation climate of small buildings", *Urban Ecology* 9
  (1986): 337–359.
- For comparison only: Meta / WRI High Resolution Canopy Height Maps (Tolan et al. 2024, *Remote Sensing of
  Environment* 300: 113888), imagery of 2019-11-04 over the box; City of Philadelphia tree canopy outlines 2015
  (heights from the 2015 lidar).
