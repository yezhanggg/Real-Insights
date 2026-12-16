---
title: Schematic floor plates (3D viewer)
approved: false
summary: Draft. A schematic floor plate per storey for each building in the 3D city model - floor count, floor-to-floor height (height divided by storeys), plate outline and area per floor from the model's stacked levels, and a gross floor area estimate - shown beside the OPA livable area and the benchmarking floor area, which come first. Modelled; not real floor plans. Not yet approved.
---

# Schematic floor plates (3D viewer)

**Status: draft, not yet approved.** Written 2026-12-15 for the CLM update plan
(`pixel-axon/docs/update-plan-2026-12-15.md`, B9). Until the author approves it, the viewer shows every value from
it labelled "modelled · not yet approved". Nothing from it goes into the Vision REAL core, Ask the map or the MCP
server.

Code: `pixel-axon/model3d/floors.py` → `pixel-axon/web/public/data/center-city/model/floors.json`;
loader `pixel-axon/web/src/model/dossier.ts` (`loadFloors`).

## Purpose

Give every building a labelled, schematic picture of its floors where real plans are not public. Real plans are
rarely published and usually copyrighted; where a public body or the owner publishes one, the building's dossier
links to it (`floor_plans`, "opens the source") and no image is re-hosted.

## Inputs

- **The model's building mesh** (`data/center-city/model3d/buildings.npz`, written by `model3d/buildings.py`):
  City of Philadelphia footprints extruded to nested levels found in the USGS 3DEP 2024 lidar (setbacks, towers,
  sloped roofs); buildings newer than the lidar use OpenStreetMap parts with heights, else the City's height.
- **Height** above the building's ground (`buildings.json` `height_m`, the lidar's top level, or OSM / City).
- **Storeys**, in this order: the cross-source checks' display fix (`buildings_detail.json` `checks.fix.stories`,
  used only where two independent sources agree with each other and not with the value replaced); else the
  pipeline's storeys (OPA, then OSM); else estimated as height ÷ 3.6 m, rounded, at least 1, and marked
  "estimated".
- **Reported areas**, for comparison only: the OPA livable area (City of Philadelphia Office of Property
  Assessment) and the floor area of the Philadelphia building energy benchmarking disclosure (latest year), both from the
  research packets (`model3d/research_packets.py`).

## Steps

1. Floor-to-floor height = height ÷ storeys. Storey *k* (0 = ground floor) spans *k* × ftf to (*k* + 1) × ftf above
   the building's ground.
2. The mesh's upward faces are the roofs of its stacked levels. The plate of storey *k* is the union, seen from
   above, of the roof faces that sit higher than the storey's mid-height (*k* + 0.5) × ftf: every level that reaches
   through that storey. Unions on a 1 cm grid; outlines simplified to 0.25 m; parts under 1 m² dropped.
3. Consecutive storeys with the same plate share one entry (`from`, `to`).
4. Gross floor area estimate = Σ plate area × storeys it covers.
5. The reported areas are listed first; the estimate beside them with the difference
   (estimate − reported) ÷ reported. An OPA area shared by several parcels, or a benchmarking property that holds
   several buildings, is marked as such.
6. A building whose floor-to-floor falls outside 2.4–6.5 m is flagged: its storeys or height are probably off.

## Result (2026-12-15 run)

933 buildings, 2,390 distinct plates; storeys estimated for 180 buildings; 31 flagged for an unlikely
floor-to-floor. Against the first reported area (848 buildings), the estimate's median difference is −2 %, and it
is within 25 % for 62 % of them. Comcast Center: estimate 111,175 m², OPA livable area 111,486 m² (−0.3 %).
City Hall, with no storey count and a 167 m tower, shows how far off a height-only estimate can be (+92 %).

## Limits

- Schematic only: no walls, rooms, stairs or cores (the core is a separate, more speculative method,
  `floor-core-estimate`).
- Assumes equal storey heights: tall lobbies, banking halls, mezzanines and mechanical floors are not seen, and a
  spire or a parapet inflates the height and so the floor-to-floor.
- Below-ground floors are not modelled. Courtyards and light wells show only where the lidar sees them.
- A level the lidar merges with its neighbour (party walls of row houses) gives one plate for both.
- Gross area by the model's outline, not the BOMA or OPA measure: a difference from a reported area is expected and
  is shown, not corrected.
