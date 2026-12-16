---
title: Estimated building core (3D viewer)
approved: false
summary: Draft. An estimated size and position of the service core (lifts, stairs, shafts) for buildings of six or more storeys in the 3D city model, drawn dashed on the schematic floor plates and labelled estimated, not surveyed. A rectangle at the typical plate's centre sized by a rule-of-thumb share of the plate by use. The speculative part of the floor plates, split out so the plates can be approved alone. Not yet approved.
---

# Estimated building core (3D viewer)

**Status: draft, not yet approved.** Written 2026-12-15 for the CLM update plan
(`pixel-axon/docs/update-plan-2026-12-15.md`, B9). Drawn dashed and labelled "estimated, not surveyed"; until the
author approves it, also "not yet approved". Nothing from it goes into the Vision REAL core, Ask the map or the MCP
server.

Code: `pixel-axon/model3d/floors.py` (`core_for`, `CORE_SHARE`) → `floors.json` (`core` per building).

## Purpose

Suggest where a tall building's core probably sits and how big it is, so a schematic plate reads as a floor, while
saying plainly that it is a guess.

## Inputs

- The schematic floor plates (`floor-plates`): outline and area per storey, storey count.
- Building use: the model's use, the OPA category and the benchmarking property type, sorted into office,
  residential, hotel or other.

## Steps

1. Only for buildings of 6 or more storeys (240 of 933 on 2026-12-15).
2. The typical plate: the plate entry that covers the most storeys (the lower one on a tie); its largest part.
3. Core share of that plate, by use: office 18 %, hotel 14 %, residential 12 %, other 15 %; 3 points more for
   buildings of 30 or more storeys (more lifts and shafts).
4. The core is a rectangle of that share × plate area, at the plate's centroid (or a point inside the plate when the
   centroid falls outside), turned like the plate's minimum rotated rectangle, with the same proportions capped at
   1 : 2.5, then clipped to the plate. One core per building, drawn on the storeys of the typical plate.

## Before approval

- The shares in step 3 are a rule of thumb from common practice for high-rise cores, not yet tied to a cited source.
  They are to be chosen against published core-to-floor ratios (for example CTBUH and BOMA material) and cited here
  before the author approves this method.

## Limits

- A rule of thumb, not a survey: real cores are often off-centre, split in two, or along a party wall (most Center
  City buildings on narrow lots have side cores).
- No source for any single building's core; never shown as fact, never used in a number shown elsewhere.
- Plate areas themselves are modelled (`floor-plates`), so the core inherits their errors.
