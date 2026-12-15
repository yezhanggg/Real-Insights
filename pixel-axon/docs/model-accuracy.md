# How accurate is the Center City 3D model?

Measured by `model3d/accuracy.py` (numbers in `data/center-city/model3d/accuracy.json`; the model before this
round in `accuracy_before.json`). Run it after any change to the buildings:

    SITE=center-city .venv/bin/python model3d/accuracy.py [--fetch]        # --fetch: Wikipedia, Wikidata, NGS once

All heights are metres. "Lidar" is USGS 3DEP PA_17County_D24 (flown 2024-12-17 to 2025-04-02, 48 points/m²,
NAD83(2011) UTM 18N + NAVD88 GEOID18 per the LAZ header). Measured 2026-12-13.

## Summary

| What | Before | After |
|---|---|---|
| Roofs vs lidar, flat parts (cells 1 m from any step), RMSE | 1.88 m | **1.05 m** |
| Roofs vs lidar, flat parts, median abs / p95 abs | 0.08 / 2.12 m | 0.08 / 2.03 m |
| Roofs vs lidar, every interior cell, RMSE / median abs | 7.59 / 0.13 m | 7.44 / 0.13 m |
| Roofs, volume between model and lidar | 499,000 m³ | 473,000 m³ |
| Tallest 40: model top vs CTBUH height (27 with one), median abs | 2.7 m | **1.9 m** |
| same, mean abs / worst | 6.3 / 35.8 m | 3.4 / 12.7 m |
| same, within 5 % | 21 of 27 | 25 of 27 |
| Footprints vs lidar, IoU median (area-weighted) | 0.79 (0.84) | unchanged |
| Footprints vs lidar / 2025 photo, systematic shift | 0.12 m / 0.29 m | unchanged (none to fix) |
| Ground vs lidar ground returns, RMSE (bias) | 0.11 m (+0.05) | unchanged |
| Vertical datum vs NGS first-order benchmark JU0727 | lidar 0.07 m below | unchanged |

"Every interior cell" is dominated by where the edges of tower setbacks fall: a 0.5 m difference in where a 200 m
step lies gives a 200 m error in that cell. The flat-parts figure is the height error; the per-building lists in
`accuracy.json` give both.

## 1. Roof heights

The model's top surface, rasterised at 0.5 m from its triangles, against the lidar's robust surface (third-highest
return per cell, 3 x 3 median, which is what the roofs are read from) inside each footprint, 1 m in from its edge.
422,650 m² of roof measured. By height band (flat parts, RMSE): 0-15 m 0.74, 15-40 m 0.90, 40-100 m 0.90 (was 2.67),
100 m and up 1.54.

Worst 20 by RMSE: in `accuracy.json` `roofs.worst20` (also `worst20_by_volume`). Almost all have a small flat-part
error and a large step error, in two groups:

- Towers whose setback outlines are off by a pixel or two along very tall steps (Three Logan Square, One Liberty,
  Independence Blue Cross, Comcast Center, BNY Mellon). Three Logan also has a north wing where the lidar is mostly
  dropouts (glass): the reference itself is uncertain there.
- Low footprints next to towers (259-61 and 255-57 S 15th St, 259-61 S 17th St, 1516 Locust, 1708 Rittenhouse Sq):
  the City footprint reaches under the neighbouring tower, so lidar cells inside it are the tower. A footprint
  problem, not a height one.
- Vida Apartments (flat-part RMSE 16.5 m) is the one real height outlier left: to look at next.

## 2. Tall buildings

Model top above the building's ground (median lidar ground along its footprint) against CTBUH heights as listed in
Wikipedia's "List of tallest buildings in Philadelphia" (revision 1367863440; CTBUH height = architectural top,
spires in, antennas out), Wikidata P2048, OSM `height`, and the City's `max_hgt`. "Lidar highest return" is the
single highest return in the footprint: birds, cranes and noise included, so it is never the answer on its own.

| Building | Model before | Model after | Lidar highest return | CTBUH (Wikipedia) | OSM | City max_hgt |
|---|---|---|---|---|---|---|
| Comcast Innovation and Technology Center | 340.1 | 342.3 | 353.6 | 339.1 | 341.0 | 343.7 |
| Comcast Center | 294.8 | 294.8 | 411.5 | 296.7 | 296.7 | 299.6 |
| One Liberty Place | 290.7 | 293.6 | 300.5 | 288.0 | 288.0 | 251.5 |
| Two Liberty Place | 243.2 | 245.8 | 252.8 | 258.5 | 258.0 | 244.3 |
| BNY Mellon Center | 240.9 | 240.9 | 293.3 | 241.4 | 240.0 | 242.4 |
| Three Logan Square | 220.9 | 220.9 | 236.1 | 225.3 | 225.0 | 226.0 |
| Independence Blue Cross | 186.7 | 186.7 | 200.7 | 190.5 | 191.0 | 192.2 |
| The Laurel | 184.2 | 184.2 | 185.9 | 182.6 | 182.0 | 186.0 |
| The Shops at Liberty Place | 177.1 | 177.1 | 208.0 |  | 149.5 | 224.9 |
| W Hotel & Element | 209.9 | 175.6 | 239.9 | 188.1 | 189.0 | 178.4 |
| Two Commerce Square | 168.2 | 168.2 | 181.1 | 174.4 | 172.2 | 174.4 |
| City Hall | 159.6 | 166.8 | 175.9 | 167.0 | 167.0 | 170.1 |
| 1818 Market | 157.0 | 157.0 | 158.7 | 152.4 | 152.4 | 163.6 |
| PNC Center | 154.2 | 154.2 | 155.3 | 149.7 | 154.0 | 156.4 |
| Residences at the Ritz-Carlton | 175.2 | 152.5 | 196.9 | 157.9 | 157.8 | 166.4 |
| Five Penn Center (1601 Market) | 149.1 | 149.1 | 173.9 | 149.4 | 149.0 | 153.9 |
| Centre Square | 168.8 | 149.1 | 177.7 | 149.4 | 149.0 | 187.5 |
| One South Broad | 144.1 | 144.1 | 145.3 | 144.4 | 144.0 | 145.0 |
| Two Logan Square | 141.6 | 141.6 | 142.3 | 132.6 |  | 142.9 |
| 1700 Market | 131.0 | 131.0 | 137.9 | 131.1 | 140.0 | 132.2 |
| 1835 Market | 130.4 | 130.4 | 175.7 | 129.5 | 129.0 | 133.4 |
| The Ritz-Carlton | 158.9 | 123.1 | 191.8 | 123.1 | 119.7 | 147.7 |
| Wells Fargo (123 S Broad) | 121.7 | 121.7 | 189.1 | 123.5 | 123.0 | 123.4 |
| 2000 Market | 121.6 | 121.6 | 124.9 | 121.6 | 132.5 | 128.6 |
| Municipal Court (1339 Chestnut) | 132.4 | 118.9 | 124.9 |  | 79.2 | 132.2 |
| The Packard Building | 124.9 | 107.3 | 143.1 |  | 104.0 | 108.0 |

(All 40 in `accuracy.json` `tall`.) Decisions:

- **Cranes and a transient, not buildings** (W Hotel, Residences at the Ritz-Carlton, The Ritz-Carlton, Ten Penn
  Center, Packard Building, Centre Square). The returns above each roof are a sparse lattice (2-300 returns per 3 m,
  not a surface), a 2 x 2 to 3 x 3 m mast with a 60-70 m wide band at its top (a jib), or a column seen by one flight
  line within two seconds. They are capped at the published height in `model3d/heights_reviewed.json`, which cites
  the source and what the lidar shows for each. The W Hotel now sits at its main roof, 175.6 m, 12.5 m under CTBUH
  (617 ft): a sparse band of returns at 184-193 m over the whole roof (likely its crown screen) is not a surface the
  lidar resolves, and the crane stands in it.
- **Spire tops were cut to the slice median** (City Hall 159.6 -> 166.8 against 167.0, the top of William Penn's hat;
  spired churches 6-7 m taller). The topmost spire slice now reaches the highest return two flight lines saw on it.
- **Two Liberty Place: the lidar sees the needle to 252.8 m, CTBUH says 258.5 m.** The needle is narrower than a
  1.5 m slice; the model stops at 245.8 m. Left as lidar; the gap is the needle tip.
- **One Liberty Place 293.6 vs 288.0, 1818 Market 157 vs 152.4, PNC 154.2 vs 149.7, Two Logan 141.6 vs 132.6:** the
  lidar is right about what stands there (two or three flight lines, dense returns); CTBUH measures from the lowest
  pedestrian entrance and leaves out masts and plant. Kept.
- **Municipal Court 132.4 -> 118.9**, 1424-26 Chestnut St 114.9 -> 25.2, Boyd Theater 93.5 -> 13.8 and others (45
  buildings dropped by more than 4 m, most of them for this reason): "spires" on the footprint's rim were a taller
  neighbour's facade carried onto it by the 3 x 3 median. Spires are now read 1 m in from the edge.
- **Trade-off:** the 1 m rim rule also drops real tower strips that sit inside a low building's footprint less than
  about 2.5 m deep. Boyd Theater (93.5 -> 13.8) holds a 2.5 m strip of its taller neighbour (720 returns from all
  three flight lines) that no other footprint covers, so 12 m² of that tower is now missing; 1702 Walnut, 1837
  Chestnut and 1617 Walnut are similar. Per building, 24 got worse against the lidar by more than 0.2 m RMSE (together
  +1,700 m³, mostly these strips) and 4 got better by more than that (-28,100 m³, mostly Parc Rittenhouse's garage);
  their recorded heights (a tavern at 35.7 m, a theatre at 93.5 m) are now right. A footprint fix (give the strip to
  the tower) is the right repair.
- **The Shops at Liberty Place 177.1:** its City footprint includes part of a Liberty tower (City max_hgt 224.9 m).
  A footprint problem; left.
- **Parc Rittenhouse's garage (1708-16 Chancellor St) 62.0 -> 24.4 m, Icon Apartments 27.5 -> 23.0 / 23.2 m:** these
  took an OSM height because the lidar was "more than 40 % lower" (a rule for the old 2015 lidar). The 2024-25 lidar
  is the newer source; OSM is now used only where the lidar shows nothing standing.

## 3. Footprints

City L&I footprints (current) against the lidar's raised surface (more than 2.5 m above the ground), per building with
its neighbours masked out: IoU median 0.79 (area-weighted 0.84, p10 0.54). The best shift (0.5 m steps, within 2 m)
is zero for 59 % of buildings over 100 m² and over 1 m for 14 %; the area-weighted mean is 0.15 m west, 0.10 m north.
The dissolved blocks' street edges line up with the lidar's edges to (0.02 m E, -0.12 m N) and with the 2025 photo's
edges to (-0.29 m E, 0.04 m N). By quadrant the footprint-to-lidar shift stays within 0.55 m per axis. `align.py`'s shift
(0, -1.0 m: WGS84 vs NAD83(2011)) holds; there is no systematic misalignment to correct. Per-building offsets are in
`accuracy.json` `per_building`.

**Gaps: 123 raised, non-green blobs (16,200 m²) no footprint covers, 28 of them over 100 m².** The largest, checked
against the 2025 photo: a 2,350 m², 77 m building at the box's north-west corner (in neither the City data nor OSM);
the Josephine (1,600 m², 92 m; OSM footprint, no height); a wing of the Witherspoon Building (1,660 m², 48 m; OSM 50.5
m); a 1,500 m², 17.5 m building at the west edge (OSM); two parts of 3 Ben Franklin Parkway the City footprint leaves
out (70.6 m). Overture (2026-11-18 release) covers 31 of the 123. Since the second
round (below) the real buildings among them are added.

**Strays:** four footprints with almost nothing standing (City approx_hgt 0.3-0.6 m: three at 115 S 19th St, one at
1619-25 Arch St). They are ground-level structures the model already draws at 1-2 m, except 1619-25 Arch St at 9.3 m
from a few raised pixels; left marked in `accuracy.json` `footprints.strays`.

## 4. Ground and datum

Model ground (terrain, roadway and sidewalk meshes) against the mean lidar ground return per 0.5 m cell (415,000 m²):
RMSE 0.11 m, bias +0.05 m; roadways +0.04 m (the 3 cm lift), terrain elsewhere 0.00 m. **Sidewalks are 0.14 m high**:
ground.py raises them 0.15 m for a visible curb, but the lidar ground already holds the sidewalk's height. A design
choice, left as is; drop `CURB` to about 0.02 m in ground.py if the ground should be exact.

NAVD88: NGS benchmark JU0727 (first order, class I, adjusted 13.887 m NAVD88; disk flush with the walkway under City
Hall's north arch, recovered 2023) against lidar ground within 10 m (the open walkway either side of the arch): median
13.82 m (p10-p90 13.77-13.86), 0.07 m below. JU0726 (13.193 m, top of a granite step at 1010-1012 Arch St, recovered
2026) against the sidewalk within 5 m: 12.83 m, 0.36 m below, about the step's height. NGVD29 would put JU0727 at
14.204 m, 0.38 m higher: the lidar and the model are on NAVD88. Datasheets: https://www.ngs.noaa.gov/cgi-bin/ds_mark.prl?PidBox=JU0727

## 5. Ortho registration

The 2025 City photo (as registered by ortho.py, shift 0.03 m E, 0.15 m N) against the lidar's edges: (0.02 m E,
-0.13 m N) over the box; by quadrant within 0.37 m per axis. Registered to a pixel or two (12.5 cm pixels).

## What changed

- `model3d/lidar.py`: writes `top2`, the swath-confirmed top (each flight line's highest return per cell, then the
  second highest). The other arrays are byte-identical. Skips iCloud "name 2.laz" copies.
- `model3d/buildings.py` (geometry only): spires read 1 m in from the edge and from `top2`; the topmost spire slice
  reaches the confirmed tip; OSM heights only where the lidar shows nothing standing; reviewed caps from
  `model3d/heights_reviewed.json`. Ids and order unchanged (907 buildings, same ids, same order).
- `model3d/heights_reviewed.json` (new), `model3d/accuracy.py` (new).

## Better sources checked

- PASDA / City lidar: the 2024 USGS flight used here is the newest; PASDA's downtown 3D buildings (2008-10) and
  2015 scene are older (both in `model-raw/pasda/`).
- Overture buildings 2026-11-18 (`model-raw/overture/`): OSM plus Microsoft/Google ML footprints; covers 31 of the 123
  gaps; no heights better than the lidar.
- City of Philadelphia LOD2 / CityGML: a search of OpenDataPhilly and ArcGIS Online found none published by the City
  (only Esri tutorial and community scene layers).
- LOD2 roof reconstruction: 3DBAG's roofer (TU Delft, https://github.com/3DBAG/roofer) ships a macOS arm64 binary
  (v1.0.0), downloaded but not run here: this flight classes only ground (2) and unclassified (1), so it would need
  footprint-clipped, ground-filtered points per building, and its LOD2.2 output joined back to these ids and level
  structure. A good next step for pitched roofs and setbacks. City4CFD needs CGAL and CMake, which this machine does not have.

## Round 2 (2026-12-13): missing buildings added, tower strips given back

`model3d/footprints.py` (new; run after `align.py`, before `buildings.py`; `make model3d-layers` runs it) writes
`<work>/footprints.json`, which `buildings.load_footprints()` applies, so `buildings.py`, its `--attributes` refresh,
`enrich_index.py` and `accuracy.py` all read the same outlines. Before/after in `accuracy_gaps_before.json` /
`accuracy.json` (same as `accuracy_gaps_after.json`).

**Missing buildings.** The 123 gaps were checked by eye against the April 2025 photo and the lidar (decisions with
reasons in `model3d/footprints_reviewed.json`). 26 buildings are appended as ids 907-932 (ids 0-906 and their order
unchanged), from 30 gaps: 15 outlined by Overture 2026-11-18 (OSM outlines, one Microsoft ML) minus the City
footprints, 11 vectorised from the lidar (no Overture or OSM outline; labelled `footprint: "lidar"`, three of them the
City footprint's own open court, roofed). Each row carries `footprint` (overture / osm / lidar), `footprint_ref`
(release, GERS id, OSM way, or how the lidar outline was made), `footprint_vintage` and, for an edge or court of a
City building, `part_of` (its index) and `part_of_name`. Roofs come from the same lidar roof code; a lidar outline is
held to its own roof (its gap's 95th percentile + 1 m) so a neighbour's wall on its rim is not read as a tower, and
what in it continues a City footprint's roof at that height (a tower edge the City outline leaves out) goes to that
footprint. Added outlines and lidar parts take no OPA records of their own unless they are a separate Overture/OSM
building (the Josephine gets its OPA record; the City buildings keep theirs). Left out: 39 gaps of leaf-off trees and
street furniture, 36 under 4.5 m in streets and lots (vehicles, kiosks, sheds), 8 seen by one flight line (cranes,
birds), and 10 reviewed by hand (open canopy over 12th St, a sidewalk shed, a raised plaza, a tent, a trailer, a crane,
a pergola, an uncertain facade strip). Gaps now: 95, 5,321 m² (10 over 100 m², all of these kinds).

**Strips.** 60 strips (2,670 m²) of a taller neighbour's roof up to 4 m inside a low building's City footprint, more
than 8 m above its own median roof on the surface two flight lines confirm, with 80 % of the raised ring across the
edge in the neighbour's footprint, moved to the neighbour (both footprints' rows record it in `footprint_note`). Strips
found both ways between two footprints are left alone. OPA records stay matched to the City outlines as drawn.

| Building | Height before -> after | RMSE vs lidar before -> after | Volume error m³ |
|---|---|---|---|
| Boyd Theater (1910 Chestnut) | 13.8 -> 13.7 | 8.91 -> 1.07 | 679 -> 261 |
| 1702 Walnut St | 12.3 -> 12.2 | 4.38 -> 0.58 | 182 -> 22 |
| 1837 Chestnut St | 10.5 -> 10.4 | 5.23 -> 2.55 | 1,114 -> 707 |
| 1617 Walnut St | 11.8 -> 11.8 | 2.64 -> 0.58 | 138 -> 52 |
| 1516 Locust St | 113.0 -> 11.3 | 26.40 -> 0.11 | 859 -> 1 |
| 259-61 S 15th St | 11.5 -> 11.5 | 26.09 -> 0.15 | 860 -> 12 |
| 255-57 S 15th St | 14.5 -> 14.5 | 23.13 -> 0.56 | 704 -> 29 |
| 259-61 S 17th St | 13.5 -> 13.1 | 21.82 -> 0.46 | 498 -> 23 |
| Vida Apartments (flat-part RMSE 16.5 -> 0.19) | 104.5 -> 47.3 | 18.85 -> 1.09 | 3,455 -> 69 |
| Icon Apartments (one footprint) | 23.2 -> 23.2 | 17.26 -> 0.33 | 1,055 -> 20 |

The towers now hold those strips in their own meshes. Of the 900 City buildings measured both times, 48 got better by
more than 0.2 m RMSE and 2 worse (1714 Walnut 0.38 -> 1.03, 1839-41 Spruce 2.03 -> 2.37).

| What | Before | After |
|---|---|---|
| Buildings | 907 | 933 (26 added) |
| Roofs vs lidar, flat parts, RMSE | 1.05 m | 0.90 m |
| Roofs vs lidar, every interior cell, RMSE | 7.44 m | 7.28 m |
| Roof volume error, the 900 City buildings measured both times | 472,800 m³ | 461,300 m³ |
| Box-wide volume between model and lidar (every cell raised in either, not green) | 2.69 M m³ | 2.18 M m³ |
| of which lidar standing where the model has nothing or less | 1.83 M m³ | 1.28 M m³ |
| of which model above the lidar | 0.87 M m³ | 0.90 M m³ |
| Footprint IoU median (area-weighted) | 0.788 (0.837) | 0.799 (0.846) |
| Gaps (raised, not green, no footprint) | 123, 16,173 m² | 95, 5,321 m² |
| Tallest 40 vs CTBUH: with a CTBUH height / median abs / mean abs / within 5 % | 27 / 1.9 / 3.4 m / 25 | 28 / 1.9 / 3.2 m / 26 |

(The box-wide figure is computed in the box 1 m in from its edge, 0.5 m cells, model top above the lidar ground
against the lidar's robust surface; it counts the missing buildings that the per-footprint figures cannot.)

Consumers: `enrich_index.py`, `refresh_attributes`, the enrichment fetchers and `enrich.py` take the added rows
(buildings_detail*.json have 933 rows; a source with nothing for a new row gives its own missing reason); `facade.py`
appends their facades (the draws run in order, so earlier buildings only change where their own data changed); the
viewer's picking (index + 1 in 24 bits), feature lookup texture (1024 wide, rows as needed) and facade texture (one row
a building) take any count under 65,535 (`_FEATURE_ID` is uint16). **The Blender stills and their ID passes
(`renders/ids/real-*.bin`) predate this round:** they show and pick the 907 buildings as they were (indices still
right), miss the 26 new ones and the moved strips; run `make model3d-render-real model3d-ids` where Blender is.
