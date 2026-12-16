---
title: Traffic volume model (3D viewer)
approved: false
summary: Draft. Hourly volumes of vehicles, bicycles and pedestrians on each street link of the CLM 3D model where no count exists, from gradient boosting quantile models trained on 14,472 DVRPC counts across Philadelphia County (street class, network betweenness, floor area nearby, transit stops, Indego docks and more), checked on spatially held-out 2 km cells. Held-out daily error (median absolute %) is 20% for vehicles, 58% for bicycles and 59% for pedestrians. Counted links show their real count with its year. Not yet approved.
---

# Traffic volume model (3D viewer)

**Status: draft, not yet approved.** Built 2026-12-15 for the CLM update plan
(`pixel-axon/docs/update-plan-2026-12-15.md`, workstream C1). The viewer labels every modelled value
"modelled · not yet approved". Nothing from it goes into the Vision REAL core, Ask the map or the MCP server.

Code: `pixel-axon/model3d/mobility/` (`fetch.py`, `features.py`, `train_volume.py`, `counts.py`, `demand.py`,
`pack.py`, `validate.py`). Numbers below are from `data/center-city/model3d/mobility/volume_model.json` and
`validate_report.json` (run 2026-12-15).

## What is real and what is modelled

- **Measured (real):** a link with a DVRPC count from 2010 or later snapped to it shows that count: its weekday
  hours from DVRPC's hourly detail, its record number, type and year. In the Center City graph (box + 300 m):
  177 vehicle links (counts 2011–2026), 69 bicycle links, 26 pedestrian links, all with measured hours.
  Two-way counts on two-way streets are split 50/50 between the directions (assumed: the API gives the two-way
  total). Counts before 2010 (378 vehicle records in the extent) are listed with the link, not used.
- **Modelled:** every other link (1,883 of 2,060 directed links for vehicles, 1,991 for bicycles, 2,034 for
  pedestrians): the model's median daily volume times an hour profile, with the 10% and 90% quantiles.

## Inputs

- **Counts:** DVRPC Travel Monitoring count locations in Philadelphia (arcgis.dvrpc.org, `trafficcounts`,
  `bicyclecounts`, `pedestriancounts`, fetched 2026-12-15: 29,511 traffic, 1,384 bicycle, 1,285 pedestrian
  records). The layer's `volume` is DVRPC's annual average daily volume. Vehicle types used: Volume, 15 min Volume,
  Class (Turning Movement, Manual Class and Crosswalk have no data in the count API). Hourly detail: DVRPC
  traffic-counts API v2 (`/volume/hourly/{record}`) for 1,838 records: all since 2010 in the graph extent, plus a
  random county sample.
- **Streets:** City of Philadelphia street centreline (41,252 segments; class, one-way, topology); City bike
  network (5,284 pieces, joined by `seg_id`); OSM lanes and maxspeed (Overpass, ways of the county bbox, matched
  to segments: lanes on 8,358 segments, speed on 4,153).
- **Land use and transit:** OPA floor area by use (livable area, else lot area × stories) summed on a 50 m grid
  (City Carto SQL, no parcel rows kept); SEPTA GTFS static release v202612200 (all bus, trolley, subway and rail
  stops); Indego GBFS stations (snapshot 2026-12-15).

## Steps

1. **Snap** each count (vehicles set 2008+, bicycles and pedestrians 2010+) to a centreline segment within
   45 m, preferring a street-name match; a directional count must lie along the segment. 14,472 snapped (8,250 by
   name), 3,334 with no segment, 9,708 older than the cut-off.
2. **Target**, per direction (vehicles, bicycles): a directional count as is; a two-way count on a one-way
   segment as is; a two-way count on a two-way segment halved. Pedestrians: per sidewalk, as counted. Log volume.
3. **Features** per segment: class (1 expressway … 5 local, other codes grouped), one-way, length, edge
   betweenness on the directed centreline graph (travel-time weights by class, 500 sampled sources), distance to
   City Hall, bike facility (none / sharrow / painted / separated), SEPTA stops and Indego stations within 200 m,
   floor area by use (residential, office, commercial, industrial, other) within 150 m, OSM lanes and speed
   (missing allowed), and the count year. Predictions use year 2024.
4. **Model** per mode: scikit-learn `HistGradientBoostingRegressor`, quantile loss at 0.1, 0.5 and 0.9 (400
   iterations, learning rate 0.05, 15 leaves, min 12 per leaf, class as a categorical feature).
5. **Hours:** the daily volume times a weekday hour profile: the mean share of the day by hour over the counts
   with hourly detail in the same mode, class group and direction (towards or away from City Hall), falling back
   to wider groups below 8 counts. Profiles from 823 vehicle, 451 bicycle and 442 pedestrian counts.
6. **Validation:** spatially blocked 5-fold cross-validation on 2 km grid cells (a cell's counts all in one
   fold). Baseline to beat: the training folds' median per class. Hourly check: the out-of-fold daily value times
   the profile from the other folds, against the count's measured weekday hours.

## Held-out error (spatially blocked folds)

Daily volume (per direction, or per sidewalk). MdAPE = median absolute percentage error; R² on log volume;
"in 10–90" = share of counts inside the model's 10–90% interval (80% if calibrated).

| Mode | Counts | Years | MdAPE | R² (log) | Within ×2 | In 10–90 | Class-median baseline MdAPE / R² |
|---|---|---|---|---|---|---|---|
| Vehicles | 11,887 | 2008–2026 | 20.4% | 0.78 | 82% | 70% | 43.8% / 0.31 |
| Bicycles | 1,312 | 2010–2026 | 58.4% | 0.21 | 51% | 52% | 77.4% / −0.16 |
| Pedestrians | 1,273 | 2010–2026 | 58.9% | 0.53 | 55% | 52% | 81.0% / 0.03 |

Counts set 2015 or later only: vehicles 29.1% (R² 0.68, n 4,430), bicycles 56.5% (0.17), pedestrians 58.9% (0.45).

Vehicles by class: expressway 7.8% (n 2,466), arterial 24.5% (5,361), collector 43.8% (1,853), local 62.3% (1,427),
other 18.5% (780). Bicycles: arterial 52%, collector 51%, local 82% (n 67), other 94% (n 125). Pedestrians:
arterial 64%, collector 51%, local 76%, other 53%.

Hourly (counted hours with at least 10 vehicles or 3 bicycles/people):

| Mode | Counts | MdAPE | R² (log) | GEH < 5 at 08:00 / 17:00 | Shape only (measured day × profile) |
|---|---|---|---|---|---|
| Vehicles | 823 | 31.5% | 0.72 | 39% / 37% | 14.2% |
| Bicycles | 451 | 61.4% | −0.76 | 78% / 75% | 22.2% |
| Pedestrians | 442 | 57.2% | 0.46 | 56% / 53% | 23.9% |

Most of the hourly error is the daily level, not the hour shape. The bicycle hourly R² is negative: hourly
bicycle volumes are small and noisy, and the model barely separates busy from quiet bike streets; its GEH looks
good only because the volumes are small.

At the counted links of the Center City graph (out of fold, the same checks `validate.py` runs): vehicles GEH < 5
on 43% (08:00) and 42% (17:00) of 177 links, bicycles 75% / 78% of 69, pedestrians 35% / 23% of 26. These links
show their measured counts, not these values.

Most important features (drop in held-out R² when shuffled): vehicles: class 0.56, residential floor area 0.15,
betweenness 0.10, year 0.08; bicycles: distance to City Hall 0.11, year 0.08, transit stops 0.04;
pedestrians: commercial floor area 0.22, distance to City Hall 0.09, year 0.04.

## Limits

- **Pedestrian and bicycle counts are thin** and the models are weak: about half of held-out counts are within a
  factor of 2. In Center City only 26 directed links have a pedestrian count and 69 a bicycle count. Treat the
  modelled pedestrian and bicycle volumes as an order of magnitude.
- **The 10–90% intervals are too narrow** (70% and 52% coverage instead of 80%).
- **Mixed years:** counts from 2008 to 2026, including 2020–21; year is a feature and predictions are for 2024,
  but there is no network-wide trend adjustment. Local streets have few counts (DVRPC counts busier roads), so
  their error is the largest (62% for vehicles).
- **Daily volumes are DVRPC's annual averages; the measured hours are raw weekday means** of the count days, so
  measured and modelled values are not on exactly the same footing (season, weekday).
- **Two-way counts are split 50/50** between directions; directional peaks on two-way streets are not measured.
- **Hours** come from group-average profiles; a single street's own peak (events, a garage exit) is not modelled.
- **Links without a matching centreline segment** (driveways, parking aisles, some service roads) take the
  nearest segment's area features and class "other": their volumes are rough.
- **No turning-movement counts:** DVRPC's turning-movement counts are not in its API, so turn ratios are
  modelled (proportional to downstream volume; see `street-microsim.md`).
- **Not a balanced flow:** link volumes are predicted one by one; at 08:00 72.6% of the graph's nodes balance
  inflow and outflow within GEH 5 (median GEH 1.0, 90th percentile 12.8). The simulation cannot reproduce every
  link at once.

## Sources

- Delaware Valley Regional Planning Commission, Travel Monitoring counts (dvrpc.org/traffic): ArcGIS count
  layers and the traffic-counts API v2, fetched 2026-12-15.
- City of Philadelphia open data (OpenDataPhilly): Street Centerline, Bike Network, Intersection Controls, Curbs,
  OPA properties (aggregated). Public use, provided as is.
- OpenStreetMap contributors (ODbL 1.0), via Overpass, base 2026-12-15.
- SEPTA GTFS static, release v202612200 (github.com/septadev/GTFS).
- Indego bike share GBFS 1.1 and trip data (2026 Q3).
- F. Pedregosa et al., "Scikit-learn: Machine Learning in Python", *JMLR* 12 (2011): 2825–2830
  (`HistGradientBoostingRegressor`, quantile loss).
