---
title: River water and rain ponding (3D viewer Flood tool)
approved: false
summary: In the 3D city model's Flood tool, two models beyond the bathtub. River - the water of the Schuylkill or the Delaware at a chosen level at its gauge, spread over every spot joined to the river across the 2024 lidar ground below that level, with the pool above Fairmount Dam set from a fit to ten floods measured at both Schuylkill gauges. Rain ponding - a rainfall depth routed downhill into the ground's hollows with the storm drains blocked (an upper bound). Both modelled, both scored against measured and mapped evidence below. Not yet approved.
---

# River water and rain ponding (3D viewer Flood tool)

**Status: not approved.** Written 2026-12-13 for the CLM 3D viewer (`pixel-axon/web`). The author must approve it
before anyone relies on it. Until then the viewer labels both models "modelled" and "not yet approved". Nothing from
it goes into the Vision REAL core, Ask the map or the MCP server. The bathtub keeps its own approved method,
`flood-depth.md`.

Pipeline: `pixel-axon/model3d/flood_hand.py` (`make model3d-flood`, after `flood.py`). It writes `flood_hand.json` (sources,
gauges, reference levels, per-building lines, validation) and `flood_grid.bin` (the terrain mesh's 2 m lattice).

## 1. River water

### What the viewer does

The viewer picks a river (Schuylkill or Delaware) and a water level at that river's gauge, in metres NAVD88:

- **Schuylkill:** USGS 01474501, near 30th St. Its gauge datum is 0 ft NAVD88, so the stage is the elevation.
- **Delaware:** NOAA 8545240, Pier 12 North.

Every spot the river can reach across the ground below that level is drawn under water. The water surface there is
the river's level, and its depth is that level minus the 2024 lidar ground. The viewer lists the buildings with water
at their edge and the share of the box under water. The probe gives either the depth at a spot or the level at which
the river first reaches it.

### How it works

1. **DEM.** The USGS 3DEP bare-earth DEM is read at 3 m from the 3DEPElevation ImageServer (read 2026-12-13). The
   extent is UTM 18N 481,500–490,500 E and 4,413,000–4,427,100 N. It holds both rivers beside the box, both banks, and
   South Philadelphia down past the confluence. Over Philadelphia the DEM is the 2024 PA_17County_D24 lidar, the
   survey the model is built from. In the box it matches the model's own 1 m lidar ground: median 0.00 m, 5th to 95th
   percentile −0.07 to +0.07 m.
2. **Rivers.** The channels are NHD's large-scale river polygons (StreamRiver, FType 460), named from NHD's flowlines.
   The Schuylkill is split at Fairmount Dam, using NHD's dam line (FType 343). Each reach is seeded only from its own
   flat lidar-day water surface:
   - **Tidal Schuylkill:** −1.20 m at 30th St.
   - **Fairmount pool:** 1.81 m at USGS 01474500.
   - **Delaware:** −1.49 m at Pier 12.

   The polygon's edge cells are left out as seeds: they take the heights of the banks and bridges.
3. **Connected water.** For each reach, a morphological reconstruction (a priority flood seeded at the river's water
   cells, 8 neighbours) gives every cell the lowest level at which it joins the river through cells all under water.
   A cell is wet when the river's level is above that value.
4. **The pool above Fairmount Dam.** The pool's level is read from a least-squares fit, not from the level at 30th St.
   The fit uses every high-water event since the 30th St gauge opened: each day with a daily maximum of 7 ft or more,
   ten events from 2018 to 2024. For each event, the highest 15-minute level at both gauges, from USGS NWIS:
   `pool = 2.961 + 0.698 × level at 30th St` (m NAVD88).
   - Below the lowest fitted event, the fit is joined linearly to the lidar day's pair of surfaces (one simultaneous
     observation of both reaches). It never goes below 1.81 m.
   - The pool spreads only over land whose nearest river water is the pool. Water spilling from it farther down would
     run into the lower tidal river.
5. **Delaware and the tidal Schuylkill.** These share one tide, so a Delaware level also spreads up the tidal Schuylkill.
   The model treats that surface as flat.

### The course lab's HAND, and why the viewer does not draw it

The course lab (MUSA 6950, lab 4) computes HAND (height above nearest drainage) with pysheds: fill pits, fill
depressions, resolve flats, D8 flow direction, accumulation, then HAND against a channel mask. The pipeline runs these
same steps, with the NHD rivers as the channel mask. The lab's accumulation threshold is not used: Center City's
streams are buried in sewers, so a threshold draws "streams" down the streets. The pipeline scores this HAND beside the
other models (section 3). Its flow paths decide which river a cell belongs to, and in the city they say where rain
runs, not where a rising river goes:

- Only 8% of the box drains to a river channel at all.
- It reaches only 35% of FEMA's 1% floodplain beside the box.

The viewer therefore draws the connected model. HAND stays in the pipeline as the lab's baseline and is reported in
`flood_hand.json` under `validation`.

### Reference levels (presets)

Each preset keeps its source. A level measured on the pool is shown at the 30th St level the pool fit gives for it.

| Preset | Level, m NAVD88 | Source |
|---|---|---|
| NWS action / minor / moderate / major, 30th St | 1.52 / 2.74 / 3.35 / 4.27 | NOAA NWPS flood categories, gauge PHDP1 (5, 9, 11, 14 ft) |
| Hurricane Ida crest, 30th St, 2021-09-02 | 4.96 | USGS 01474501, highest approved 15-minute value, 16.27 ft |
| FEMA 1% BFE nearest the box | 5.46 | FEMA NFHL BFE line, 19 ft NGVD29, NGS NCAT shift −1.09 ft there |
| Floyd (1999) at the dam pool | 5.68 measured; 3.90 at 30th St by the fit | USGS 01474500 annual peaks |
| Ida at the dam pool | 6.37 measured; 4.88 at 30th St by the fit | USGS 01474500 annual peaks |
| Delaware: MHHW, record tide (2024-01-10) | 1.09, 2.30 | NOAA CO-OPS 8545240 datums, epoch 1983–2001 |
| Delaware: NWS minor / moderate / major | 1.55 / 1.86 / 2.16 | NWPS gauge PHBP1, ft above MLLW; MLLW = −0.945 m NAVD88 (CO-OPS) |
| Delaware: FEMA 1% BFE beside Center City | 3.03 | FEMA NFHL static BFE 11 ft NGVD29, NGS NCAT shift −1.06 ft there |

For Ida at the dam, the fit gives 4.88 m at 30th St. The measured value there was 4.96 m, so the fit is 0.08 m low.

### What it shows for the box

- **Schuylkill.** The river first reaches the box at **5.59 m at the 30th St gauge** (18.4 ft), at the north-west
  corner, where the ground is 5.45 m. That is 0.13 m above FEMA's 1% level nearest the box (5.46 m) and 0.63 m above
  Ida's crest (4.96 m).
  - This matches FEMA's map: no 1% zone in the box, and a 0.2% zone at that same north-west edge.
  - At 7.00 m, the river covers under 0.1% of the box and reaches 7 buildings. At 8.00 m, it covers 2.7% and
    reaches 33.
- **Delaware.** The Delaware reaches the box only at the same 5.59 m, by way of the tidal Schuylkill. That is 3.3 m
  above its record tide.
- **Bathtub comparison.** At Ida's 4.96 m the bathtub just reaches the box's lowest point (4.96 m, near 20th and
  Cuthbert). The connected model shows that hollow is not joined to the river at that level.

## 2. Rain ponding

The viewer picks a rainfall depth in mm, from 0 to 300. Water is drawn in the ground's hollows at the level that rain
fills them to.

- **Ground.** The model's 1 m lidar ground (2024, bare earth) of the box and 20 m around it. The City's building
  footprints are raised as walls.
- **Hollows.** Depressions are found with pysheds (fill pits, then fill depressions; depth = filled − ground). Hollows
  at least 5 cm deep and 4 m² are drawn: 470 of them. 79 of the 470 are courtyards walled in by buildings, with no
  outlet but their drains, and fill only with the rain that falls in them. The other 391 hold 16,801 m³ before they
  spill; the deepest is 5.1 m (a ramp or sunken entrance in the bare-earth ground).
- **Routing.** Rain on the open ground runs down the D8 flow paths of the filled and flat-resolved ground to the first
  hollow on its way. Rain on roofs is left out, because Philadelphia's downspouts drain to the sewers. A full hollow
  spills to the next one downstream. Water in each hollow stands at the level its own depth-volume curve gives.
  Levels are computed in 5 mm steps and drawn between them.
- **No drains, no soaking in, no timing.** This is an upper bound for a storm whose inlets are full or blocked.
- **Buildings.** A building is listed when the water at its edge (1 m outside the footprint) is deeper than a curb,
  15 cm. Thinner water stands against most walls in a 1 m bare-earth ground that misses sidewalk cross-slopes; listed
  that way, almost every building would count.

### Reference rainfalls

| Preset | mm | Source |
|---|---|---|
| 10-year 1-hour, 100-year 1-hour | 52, 74 | NOAA Atlas 14 vol. 2 v3, partial-duration series, at the box centre |
| 10-year 24-hour, 100-year 24-hour | 123, 197 | as above |
| Hurricane Ida, 2021-09-01 | 60.2 | NOAA NCEI GHCN-Daily USW00013739 (Philadelphia airport, about 10 km SW) |

With the drains blocked:

| Rain | Share of the box under water | Buildings with water over 15 cm at the edge |
|---|---|---|
| 74 mm | 3.6% | 216 |
| 197 mm | 4.0% | 333 |

## 3. Validation (run every time the pipeline runs; numbers from 2026-12-13)

### USGS high-water marks (STN)

These could not be scored. The STN Services endpoint
(`stn.wim.usgs.gov/STNServices/HWMs/FilteredHWMs.json`) now redirects to `apps.usgs.gov/stnweb`, which refused the
requests. The pipeline tries again every run and records the result.

### NWS impact statements at 30th St

For each statement that names a street spot, the spot was built from the City's street centerlines. The table gives
the level at 30th St at which each model first wets the spot, against the NWS stage (ft NAVD88). The 13 ft statement
(the road under 30th St) is not scored, because the NWS says that water comes through drains.

| Spot | NWS | Connected | Lab HAND | Bathtub |
|---|---|---|---|---|
| Vine St Expressway, 22nd St to Broad St | 16.0 | 14.2 (−1.8) | 30.3 (+14.3) | 3.7 (−12.3) |
| 25th St and Locust St | 9.5 | 11.1 (+1.6) | never (drains elsewhere) | 9.2 (−0.3) |
| S 24th St, Ludlow St to Armory St | 10.0 | 12.2 (+2.2) | 4.7 (−5.3) | 12.2 (+2.2) |
| **Mean absolute error** | | **1.9 ft** (bias +0.7) | 9.8 ft (2 spots) | 4.9 ft |

### FEMA's 1% floodplain beside the box

FEMA's zones A, AE and floodway in the box and 800 m around it cover 0.47 km² of land. Each model's wet land was
compared with them at the 1% level (5.46 m), on the 3 m grid, with the river channel left out:

| Model | Hit rate | False alarm ratio | CSI |
|---|---|---|---|
| Connected | 0.68 | 0.04 | **0.66** |
| Bathtub | 0.68 | 0.11 | 0.63 |
| Lab HAND | 0.35 | 0.09 | 0.34 |

### FEMA's 1% profile

The 30th St level is set to the BFE nearest the box. The model's water surface at the 10 FEMA BFE lines on the
Schuylkill within 2.5 km is then compared with FEMA's elevation at each line:

- RMSE 0.72 m, bias +0.28 m, largest error 1.22 m.
- Within 1.5 km of the box: RMSE 0.59 m over 4 lines.

The model holds the tidal reach flat, while FEMA's profile falls about 1.5 m downstream. The model is therefore high
downstream and low upstream of 30th St.

### Pool above Fairmount Dam

The pool level is predicted from the level at 30th St over the ten events:

| Prediction | RMSE |
|---|---|
| Fit, leave-one-out | 0.37 m |
| Plain HAND's constant rise above the lidar-day surface | 0.99 m |

The worst event for the fit was 2021-10-29, +1.01 m. On that day a Delaware surge raised the tidal reach while the
pool stayed low.

## Datums

Everything is in NAVD88. FEMA's NGVD29 elevations are converted with NGS NCAT (VERTCON 3.0), interpolated at each
feature from a 3 × 3 lattice over the box and 2.5 km around it:

- At the box centre: −1.07 ft. Over the lattice: −1.12 to −1.02 ft, sigma up to 2 cm.
- Check against a gauge pair: USGS 01474500's zero is 4.54 ft NAVD88 and the NWS's is 5.74 ft NGVD29, which gives
  −1.20 ft. NCAT gives −1.12 ft at that gauge, 0.08 ft apart. That equals the gauge zero's stated accuracy.
- NOAA's VDatum REST API returned error 412 on 2026-12-13, so it gave no check.

## What it does not do

- **Static water only.** There is no river flow, flood wave, timing, duration, wind or waves. The level is held flat
  along each reach, while FEMA's 1% profile drops about 1.5 m over 2 km of the tidal reach.
- **Drains and defences.**
  - The river model has no storm-sewer backflow, so water that comes up through drains is missed (the NWS's 13 ft
    statement).
  - It has no flood walls, bulkheads or doors.
  - It has no underpasses or bridges. The DEM is bare earth: water passes under bridges and through cut-outs that
    walls would close, and thin walls are lost at 3 m.
- **Ground as surveyed.** Ramps, loading docks and sunken plazas in the lidar ground are real hollows to the models,
  which is why some buildings show deep water at their edge.
- **Rain is an upper bound.** No drains, no soaking in, no rain from outside the box's 20 m margin, and no flow along
  gutters.
- **Not a flood map.** FEMA's FIRM is the authority for insurance and regulation.

## Accuracy, in short

| Check | Connected | Bathtub | Lab HAND |
|---|---|---|---|
| NWS spots, mean absolute error | 1.9 ft (0.57 m) | 4.9 ft | 9.8 ft |
| FEMA's 1% extent, CSI | 0.66 | 0.63 | 0.34 |

Other figures:

- **FEMA's 1% profile:** RMSE 0.72 m.
- **Pool fit:** 0.37 m.
- **Lidar ground:** about 0.1 m.
- **Datum:** about 0.1 ft.

Expect any onset level here to be good to about half a metre at best, and treat depths under about 0.3 m as noise.
