---
title: Flood depth at a water level (bathtub)
approved: true
approved_by: Ye Zhang (author), 2026-12-13
summary: In the 3D city model's Flood tool, the water drawn at a chosen water surface elevation (NAVD88), the depth at any spot (the level minus the 2024 lidar ground), the buildings whose lowest ground is below that level and the share of the model's ground under water. A bathtub model, illustrative only. It has no river flow, rain, drains, flood walls or timing.
---

# Flood depth at a water level (bathtub)

**Status: approved by the author on 2026-12-13** for the CLM 3D viewer (`pixel-axon/web`), where the values show labelled "modelled". Nothing from it goes into the Vision REAL core, Ask the map or the MCP server.

## What it shows

The Flood tool has two parts:

1. **FEMA's flood zones.** These are mapped facts from the National Flood Hazard Layer, not modelled. They show
   where FEMA puts the 1% and 0.2% annual chance floodplains, the regulatory floodway and the base flood elevations
   (BFEs). The FIRM panel's number and effective date are shown with the zones.
2. **Water at a chosen level.** This is the modelled part and the subject of this method. The viewer picks a water
   surface elevation in metres NAVD88 with a slider, or one of the named levels below. The model then shows:
   - the water wherever the ground is below that level
   - the depth at any spot
   - the buildings whose ground is below the level
   - the share of the box's ground under water

## How it works

- **Ground.** The ground is the USGS 3DEP lidar of 2024 (bare earth, `ground_min_m` in model.json, NAVD88). The
  water is drawn on the model's terrain mesh (2 m grid). The ground's elevation at a spot is `ground_min_m` plus
  the height of the point clicked on the ground.
- **Depth.** `depth = level − ground`. A spot is wet when the depth is above zero, and the water is shaded by depth.
  This is a *bathtub*: every spot below the level is wet, whether or not water could reach it.
- **Buildings.** For each building, the pipeline (`pixel-axon/model3d/flood.py`) samples the lidar ground every
  metre along the footprint's edge. It keeps the lowest point, the *lowest adjacent grade* used on FEMA elevation
  certificates, and the highest. A building is listed when its lowest adjacent grade is below the level. The depth
  shown is the level minus that lowest point.
- **Share of the box.** The share of the 1 m lidar ground cells inside the box that are below the level, from a
  curve the pipeline computes in 0.1 m steps.
- **Zone at a building.** This is the worst FEMA zone that any part of the footprint touches: floodway, then the 1%
  zone, then the 0.2% zone, then minimal hazard. The share of the footprint inside that zone is also recorded.

## Named levels

Every named level keeps its source and date, and the viewer shows them:

| Level | Source | Caveat |
|---|---|---|
| Mean higher high water | NOAA CO-OPS tidal datums, station 8545240 (Philadelphia, Delaware River), epoch 1983–2001 | Tide on the Delaware. The tidal Schuylkill below Fairmount Dam shares it, but not exactly. |
| Highest observed water | NOAA CO-OPS station 8545240 (2024-01-10) | As above. |
| NWS major flood stage | NWS gauge PHDP1, Schuylkill River near 30th St (USGS 01474501, gauge datum 0 ft NAVD88) | A stage category, not an event. |
| Hurricane Ida crest, 30th St | USGS 01474501, highest approved 15-minute gage height, 2021-09-02 | Measured at the river, about 650 m west of the box. |
| 1% annual chance BFE | FEMA NFHL, the nearest base flood elevation line to the box | The FIRM rounds BFEs to whole feet in NGVD29; converted with NGS NCAT, see Datums. |
| Floyd (1999) and Ida (2021) crests, Fairmount Dam | USGS 01474500 annual peak file, gauge datum 4.54 ft NAVD88 | Measured on the pool above the dam, about 1.7 km upstream. The water there stands higher than beside the box in the same flood. |

Each NWS impact statement at the 30th St gauge is shown when the level reaches its stage. These are the NWS's
observed effects; they are not modelled.

## Datums

Everything is in NAVD88. Philadelphia's FIRM over this box is panel 4207570183G, effective 2007-01-17, and its
study uses **NGVD29** feet. The pipeline converts it with NGS's NCAT service (VERTCON 3.0), read 2026-12-13 on a
3 × 3 lattice over the box and 2.5 km around it and interpolated at each feature. NAVD88 = NGVD29 **− 1.07 ft at the
box centre**. Over the lattice it runs from −1.12 to −1.02 ft, with sigma up to 2 cm. At the nearest BFE line it is
−1.09 ft.

There are two checks:

- **Gauge pair.** USGS gives the zero of gauge 01474500 as 4.54 ft NAVD88 (accuracy 0.08 ft). The NWS gives the
  same zero (gauge PADP1) as 5.74 ft NGVD29, which makes −1.20 ft. NCAT gives −1.12 ft at that gauge: 0.08 ft apart,
  the gauge zero's own accuracy.
- **VDatum.** NOAA's VDatum REST API returned error 412 for every request on 2026-12-13, so it gave no check.

*Corrected 2026-12-13, after approval:* the pipeline first used the gauge pair's single −1.20 ft. That moved FEMA's
nearest BFE from 5.43 m to 5.46 m NAVD88 (17.8 ft to 17.9 ft). The method itself is unchanged.

## What it does not do

- **No hydrodynamics.** There is no river flow, no flood wave, no timing or duration, and no wind or waves.
- **No connectivity.** Low spots are wet even where no path joins them to the river. Water does reach such places
  through drains and ramps: the NWS notes that at 16 ft at 30th St, the Vine Street Expressway floods from its
  on-ramps. But the model does not trace those paths.
- **No drainage or rain.** It leaves out storm sewers, combined sewer backflow, pumping and rainfall flooding.
- **No defences or buildings.** It ignores flood walls, bulkheads, door thresholds, basements and floor
  elevations. A building listed has its *ground* below the level, which says nothing about its first floor.
- **Ground as modelled.** The ground is bare-earth lidar. Under bridges and decks it is interpolated, and pits such
  as loading docks and ramps can be the lowest points.
- **It is not a flood map.** For insurance and regulation, FEMA's FIRM is the authority. The zones shown are FEMA's.

## Accuracy

- 3DEP lidar ground: about 0.1 m vertical (RMSE) on open ground, worse under trees and near walls.
- FEMA BFE lines: whole feet.
- Datum offset: NCAT's sigma is 2 cm at most; it agrees with the gauge pair to 0.08 ft.
- Gauge records: as published. USGS marks the Ida value at 30th St as approved.

Depths under about 0.2 m are within the noise.

## What the Center City box shows (built 2026-12-12)

- **Zones.** There is no 1% annual chance zone in the box. 1,979 m² at the north-west edge is in the 0.2% (shaded
  X) zone, and five buildings touch it.
- **Other flood models.** The river (connected) and rain ponding models, not yet approved, are in `flood-hand.md`.
- **The river.** The Schuylkill's 1% floodplain comes within about 24 m of the box's north-west corner. The
  nearest BFE line is about 440 m west: 19 ft NGVD29, which is 17.9 ft or 5.46 m NAVD88 (corrected 2026-12-13
  from 5.43 m; see Datums).
- **Ground.** The lowest lidar ground in the box is 4.96 m NAVD88, near 20th and Cuthbert Streets.
- **Ida.** Ida's crest at 30th St, 16.27 ft or 4.96 m NAVD88, was level with that lowest point.
- **Source and check.** The zones, BFE lines and panels come from FEMA's live NFHL service, read on 2026-12-12.
  When that service does not answer, the pipeline falls back to FEMA's county NFHL download (2023-09-30, via
  PASDA). Both copies, and PASDA's NFHL for Pennsylvania (version 202610), give the same zones in and around the
  box.
