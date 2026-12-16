---
title: Pedestrian and bike activity (3D viewer)
approved: false
summary: Draft. People on the sidewalks and crossings and bikes on the streets of the 3D city model, by hour. Volumes are the few DVRPC pedestrian and bicycle counts where they exist and the trained volume model elsewhere (counts are thin - 4 pedestrian and 6 crosswalk counts since 2015 in the box - so most values are modelled). People walk the sidewalk graph choosing ways by volume and wait for the walk phase at signalised crossings (assumed timing); bikes ride bike lanes, else the kerb side of the right lane. Not yet approved.
---

# Pedestrian and bike activity (3D viewer)

**Status: draft, not yet approved.** Written 2026-12-15 for the CLM update plan
(`pixel-axon/docs/update-plan-2026-12-15.md`, C1–C2). The viewer shows these values "modelled · not yet approved"
unless a count is on the street, which it names with its year.

Code: `pixel-axon/model3d/mobility/` (`counts.py`, `train_volume.py`, `demand.py`, `pack.py`) for the volumes;
`pixel-axon/web/src/mobility/sim.worker.ts` (`Walkers`, and `LaneFleet` for bikes) and `data.ts` in the viewer.

## Purpose

Put people on the sidewalks and bikes on the streets in believable numbers for the hour, and show the hourly
pedestrian and bike volume of a clicked street with its source.

## Inputs

- DVRPC pedestrian, crosswalk and bicycle counts (few in the box; all of Philadelphia County for training).
- The trained volume model's pedestrian and bike targets (`traffic-volume-model`), with its held-out error.
- Indego GBFS stations and quarterly trip files; SEPTA subway entrances; City bike network (and OSM cycleways);
  floor area by use near each street; the OSM sidewalk, footway and crossing graph, gaps filled from the City
  sidewalk polygon.

## Steps

1. **Volumes.** Per street and direction, per hour: the counted hours where a count is snapped, else the counted
   daily total times the model's hour profile, else the model's median daily volume times its hour profile. A
   pedestrian volume belongs to the sidewalk beside the street. Each walkway carries the pack's stand-in daily pedestrian volume (`walk_ped_daily`, modelled), spread over the
   day by the pedestrian hour profile of its nearest street (`walk_link`).
2. **People in the viewer.** The number on the ways is the sum over walkways of q × length / (1.35 m/s × 3600),
   capped at 4,000 ("showing 1 in N" above that). New people appear part-way along a walkway weighted by
   q × length (leaving a building), walk 150–800 m at 1.15–1.55 m/s keeping to their right, choose the next way at
   each node in proportion to its volume (not straight back), and fade out when the walk ends or at the edge of the
   walk extent. At a signalised crossing (`walk_signal` in the pack) they start only in the walk phase of the approaches running along the
   crossing (the green minus its last 13 s; the signals' timing is assumed, see `street-microsim`); at other
   crossings some wait 0.5–3.5 s.
3. **Bikes in the viewer.** The same street simulation as cars (`street-microsim`), on its own (bikes and cars ignore
   each other): 3.6–5.8 m/s, 1.0 m right of the kerb-side lane's centre (1.6 m on a separated lane), no
   expressways, turns by the next street's bike volume, slowing at stop signs rather than stopping; capped at 400.
4. **Walk and pedal motion** is drawn from each agent's phase (stride about 0.72 m); people and bikes show only when
   the view is close enough to see them.

## Validation

- Planned: compare the modelled pedestrian and bike volumes with the held-out counts (in
  `traffic-volume-model.md`), and the simulated people per hour across a counted crosswalk with its count.
- Done (2026-12-15, pack v1.1): people and bikes stay on their graph; 03:00 shows 119 people and 10 bikes against
  3,422 and 171 at 17:00 (one weekday run).

## Limits

- **Very few counts in the box:** pedestrian volumes are the least certain values in the traffic layer.
- People do not avoid each other, enter buildings or stand in groups; no weather, season or event effects.
- Bikes do not interact with cars or obey every signal rule; Indego bikes are not shown as such.
