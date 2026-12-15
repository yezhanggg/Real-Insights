---
title: Solar irradiance on roofs and ground (3D viewer)
approved: false
summary: Sunlight energy reaching the ground and the up-facing roof surfaces of a 3D model box over a typical year and each month (kWh/m²), from a typical meteorological year of real weather (PVGIS on the NREL National Solar Radiation Database), with the direct sun shaded by the model's buildings, terrain and measured tree canopy and the sky light reduced by the sky the spot cannot see. Modelled; not a solar panel yield.
---

# Solar irradiance on roofs and ground (3D viewer)

**Status: not approved (waiting for the author).** Written 2026-12-13 for the CLM 3D viewer (`pixel-axon/web`),
Sun tool, "Solar" view and the probe card, where the values show labelled "modelled" and "not yet approved". Nothing
from it goes into the Vision REAL core, Ask the map or the MCP server.

Code: `pixel-axon/model3d/solar.py` (the weather), `pixel-axon/web/src/model/tools/solarData.ts` (the weather and the
sky patches), `shadowEngine.ts` (`solar`, `combine`, `solarAt`), `sun.ts` (the probe card's lines). It builds on the
approved method *Sunlight hours (3D viewer)* (`sunlight-hours.md`): the same top surface, shadow test and canopy.

## What it gives

For every ~1 m cell of the ground and of the up-facing roof surfaces: kWh/m² of sunlight (direct sun + sky light) in a
typical year and in each month. The colour scale runs from 0 to what open flat ground gets in the same period. The
probe card shows the year at the spot, its share of open flat ground, the sunniest and darkest months and the sky view.

## Inputs

- **Weather:** a typical meteorological year (TMY), hourly, for the box centre (39.9505 N, 75.1650 W): global
  horizontal (GHI), direct normal (DNI) and diffuse horizontal (DHI) irradiance, from the EU JRC's PVGIS 5.2 API with
  the `PVGIS-NSRDB` database (NREL National Solar Radiation Database, satellite-based, 2005–2015; typical months from
  2005, 2006, 2007, 2009, 2010, 2012, 2013). No horizon shading in the download (the model does its own shading).
  Fetched 2026-12-13. Year totals: GHI 1,523 kWh/m², DNI 1,649, DHI 600.
- **Sun position for each hour:** pvlib (NREL Solar Position Algorithm, apparent elevation). The hour stamps were
  checked: with the sun at the stamp itself, GHI = DNI cos Z + DHI holds to 0.5 W/m² on average; half an hour
  either side it misses by 22 W/m², so the stamps are used as they are.
- **Shading:** the model of the approved sunlight-hours method (2024 lidar buildings and terrain, the measured tree
  canopy in the chosen setting: in leaf, bare or none).

## Steps

1. **Direct sun in bins:** every TMY hour with the sun up and some direct sun goes into a bin by month, first or
   second half of the month and UTC hour (282 bins). A bin keeps its direct energy (sum of DNI over its hours,
   kWh/m² facing the sun) and the DNI-weighted mean direction of the sun. Binning moves the year's direct sun on a
   flat surface by 0.02% (checked in `solar.py`).
2. **Shaded direct sun:** for each bin, the shadow test of the sunlight-hours method (depth maps from the bin's sun
   direction; four taps; a crown's shade lets 0 or 0.6 through) gives each cell's lit share; the cell adds
   lit share × cos(angle between the sun and the surface's normal) × the bin's energy to its month.
3. **Sky light:** the sky is cut into the 145 patches of Tregenza (1987). Each patch is tested like a sun position;
   a cell adds lit share × cos(angle between the patch and the surface's normal) × the patch's weight (its solid
   angle / π, scaled so an open flat surface gets exactly 1). The sum is the cell's sky view factor. Month's sky light = sky view
   factor × the month's DHI (an even, isotropic sky, as Liu and Jordan; pvlib's `isotropic` model).
4. **Total:** a month's sunlight = its shaded direct sun + its sky light; the year is the sum of the months.
5. Accumulated in half-float GPU targets, at 1024 × 1024 cells over the box (about 1 m), in the browser.

## Limits

- **A typical year, not a forecast** or a given year: real years vary (the ERA5-based PVGIS 5.3 TMY gives GHI
  1,496 kWh/m², 2% less).
- **Isotropic sky:** the bright sky round the sun and near the horizon is spread evenly; on open flat roofs this
  changes little, on spots that see only part of the sky it can be several percent either way.
- **No reflected light** from the ground or from facades (glass towers can add real light to some spots).
- **Up-facing surfaces only** (ground, roofs; not walls); a roof's own tilt is in the cos factor.
- **Shading** has every limit of the sunlight-hours method: only the 1 km box casts shade, about 1 m cells, trees
  as crown columns, one leaf-off share for every tree. The tree setting holds all year (in leaf all year, or bare
  all year): the season of leaves is not modelled.
- **Not panel output:** this is the sunlight arriving; what a solar panel would make depends on the panel,
  its tilt, temperature and losses.

## Validation (2026-12-13)

`pixel-axon/model3d/sun_validate.py`; results in `data/center-city/model3d/sun_validate/report.json`.

**(c) Solar.**

- **Open flat roofs** (engine sky view ≥ 0.95, flat; 3 of the 200 roof samples): 1,498 kWh/m² a year (1,491–1,509)
  against the weather's own global horizontal 1,523 (−1.7%: they still lose a little low sun and sky) and PVGIS's
  horizontal-plane irradiation for the spot (PVcalc, NSRDB, angle 0) 1,495 (+0.2%). The top of the tallest roof
  sampled (about 300 m up, sky view 0.98): 1,509 (−0.9% of GHI).
- **The weather data close:** hour by hour GHI = DNI cos Z + DHI to 0.5 W/m² on average; beam on the horizontal +
  diffuse = 1.0004 × GHI over the year; binning moves the horizontal beam by 0.02%.
- **Against the CPU ray-cast** (`sun_validate.py`, the same weather bins and Tregenza sky, traced over the 2024 lidar
  surface with the canopy grid; trees in leaf; flat spots): ground, 293 spots, mean absolute difference 19 kWh/m²
  a year (1.3% of GHI), bias −13, sky view factor within 0.017; roofs, 187 spots, 101 kWh/m² (6.6% of GHI), bias
  +10, sky view within 0.065. The roofs differ for the reason in the sunlight-hours check: rooftop plant and
  parapets in the raw lidar.

## Sources

- European Commission Joint Research Centre, PVGIS 5.2, TMY tool with PVGIS-NSRDB (re.jrc.ec.europa.eu/api/v5_2/tmy).
- NREL, National Solar Radiation Database (nsrdb.nrel.gov), via PVGIS.
- W. F. Holmgren, C. W. Hansen, M. A. Mikofski, "pvlib python: a python package for modeling solar energy
  systems", *Journal of Open Source Software* 3(29), 884 (2018); NREL SPA (Reda and Andreas 2004).
- P. R. Tregenza, "Subdivision of the sky hemisphere for luminance measurements", *Lighting Research and
  Technology* 19(1) (1987): 13–14.
- B. Y. H. Liu and R. C. Jordan, "The interrelationship and characteristic distribution of direct, diffuse and
  total solar radiation", *Solar Energy* 4(3) (1960): 1–19.
- The sources of the sunlight-hours method (lidar, footprints, canopy, NOAA).
