---
title: Scenario massing, FAR and shadow change (3D viewer)
approved: false
summary: Draft. For a proposal made in the 3D city model's Edit tool - gross floor area as the sum of the massing's floor plates, floor area ratio against the base zoning district's limit (bonuses and overlays not applied; not a zoning determination), height against the district's height limit where one is stated, and the change in hours of direct sun from the approved sunlight-hours method run with and without the scenario. Not yet approved.
---

# Scenario massing, FAR and shadow change (3D viewer)

**Status: draft, not yet approved.** Written 2026-12-15 for the CLM update plan
(`pixel-axon/docs/update-plan-2026-12-15.md`, workstream D). The viewer labels every number from this method
"modelled · not yet approved" until `approved` is set to true here. Everything a scenario changes is drawn and
labelled as a proposal: a violet hatch and a "Proposal" tag on the model, a "Scenario: N changes, not real" pill on
the stage, and the scenario itself in the page's address (`?sc=`), so a shared link is marked too.

Code: `pixel-axon/web/src/edit/` (`geom.ts` plates and setbacks, `massing.ts` the 3D massing, `impact.ts` the
numbers and the shadow change, `ops.ts` the scenario's edits), `pixel-axon/web/src/model/tools/shadowEngine.ts`
(`setScenario`, the scenario in the shadow analysis), `pixel-axon/model3d/lots.py` (lots and districts).

## Inputs

- **Lots** (`model3d/lots.py` → `lots.json`): for each building in the model, the City of Philadelphia Department
  of Records parcels it stands on, merged into one lot. A parcel joins a building's lot when it shares at least a
  quarter of the smaller of the two (footprint or parcel) and at least 4 m² with the footprint. Only active parcels
  (status 1 and 3) count, as in the model's parcel lines. Lot area is measured in UTM 18N (EPSG:26918; its scale
  factor here is within 0.04% of 1). In Center City 930 of 933 buildings get a lot; the other three are built on their
  footprint and say so.
- **Zoning district:** the base district covering the largest share of the building's footprint, from the City's
  Zoning_BaseDistricts layer (`model3d/enrich/zoning.py`). Overlays are listed but not applied.
- **District limits:** `zoning_rules[district].limits` in `buildings_detail.json`, transcribed from the City
  Planning Commission's Zoning Quick Guide (February 2026), which reproduces Title 14's dimensional tables
  (§ 14-701). `max_far_pct` is the base FAR as a percentage of lot area (CMX-5: 1,200%, and 1,600% on lots in the
  Center City FAR map, shown beside it); `max_height_ft` is the height limit where a district states one. Each
  number cites the code section and the guide's page.
- **The proposal:** a building's lot (or its old footprint), or an outline drawn on the ground; floors; floor-to-
  floor height (2.8 to 6 m); setbacks (from a given floor up, the plate steps in by a given distance from the one
  below); use (a label only; it changes no number yet).
- **Sunlight hours:** the approved `sunlight-hours` method, run in the same shadow engine, for the sun tool's day and
  tree setting.

## Steps

1. **Plates.** The base outline is extruded floor by floor. At each setback the plate is moved inward by the setback
   distance: every edge offset along its inward normal, corners mitred (sharp, as a drawn setback is). The offset is
   done the straight-skeleton way, so it is exact for any simple outline: corners travel in straight lines, an edge
   that shrinks to nothing is dropped, and a reflex corner that reaches the opposite side splits the plate in two.
   A setback deeper than the plate is wide ends the massing there, and the viewer says how many floors fit.
2. **GFA** = the sum of the plate areas (m², and ft² at 10.7639 ft² per m²). Gross, not net: no deduction for cores,
   shafts or mechanical floors.
3. **FAR** = GFA ÷ lot area. For a drawn outline, the lot is the DOR lot under the outline's middle; if there is none,
   the outline's own area, and the viewer says so. The FAR is set against the base district's `max_far_pct` ÷ 100.
   Districts with no FAR limit in their base rules (CMX-1, SP-PO-A: dimensions follow an adjacent district; RM-1,
   RSA-5, CMX-2: height and coverage rules instead) say so instead of a number.
4. **Height** = floors × floor-to-floor, set against `max_height_ft` × 0.3048 where the district states it.
5. **Shadow change.** The sunlight-hours map is made twice for the chosen day: as built, and with the scenario (the
   buildings taken down left out of the top surface and the sun's depth maps, the proposal massings put in). For
   each cell of the 1024 × 1024 grid (about 0.95 m²) the difference is hours lost (positive) or gained. Cells whose
   own surface changes (a lot cleared or built on: a different height, or ground instead of roof) are left out and
   their area reported separately. The viewer reports the area losing more than one hour and the area gaining more
   than one hour, and draws the difference on the ground and roofs where it is over a quarter of an hour (violet:
   less sun, amber: more).

## Checks

- **Plates against an independent calculation (2026-12-15).** The viewer's GFA for three Center City lots was
  compared with a hand calculation in Shapely (plate areas from `Polygon.area`, setbacks from
  `buffer(-d, join_style="mitre")`), on the same rings from `lots.json`:

  | Lot | Floors, setbacks | Hand calculation | Viewer | Difference |
  |---|---|---|---|---|
  | 1724 Arch St (1 parcel, 306 m²) | 5, none | 1,529.0 m² | 1,529.0 m² | 0.00% |
  | 1701 John F Kennedy Blvd (9-corner lot, 3,629 m²) | 12, 3 m in from floor 5 | 37,698.1 m² | 37,698.1 m² | 0.00% |
  | 200 S Broad St (18-corner lot, 6,508 m²) | 30, 4 m in from floor 7, 3 m more from floor 21 | 150,004.1 m² | 150,004.1 m² | 0.00% |

  The setback offset alone was then checked on every lot in the box (930 lots, insets of 1, 3 and 6 m, 2,802 cases)
  against Shapely's mitred buffer: none differs by more than 0.5% of the plate.
- **Lot area against the DOR parcels:** the rings in `lots.json` are simplified by 3 cm; their area is within 0.1% of
  the parcels' own (`lot_m2`, which the FAR uses).

## Limits

- **Base district limits only:** FAR bonuses (mixed-income housing, public space, green building and others), the
  Center City FAR map's higher limit (shown, not applied), overlays (/CTR and others), occupied-area and yard rules,
  variances and the code's finer definitions of floor area are not applied. **Not a zoning determination.**
- A lot is the merged DOR parcels under a building; condominium parcels and air-rights parcels are counted by their
  ground area. A lot partly outside the model's box is measured whole, and the viewer says so.
- The massing is a plain extrusion with stepped setbacks: no roof forms, cores, floor-plate efficiency or structure.
- The shadow change inherits the sunlight-hours method's limits (clear sky, the tree setting chosen, a 15-minute
  step, about 1 m cells). Shadows that fall outside the model's box are not counted.
- Street edits (closures, bike lanes, plazas, lane changes) are drawn here but their traffic effect belongs to
  `scenario-traffic-impact`.
