---
title: Snow persistence (3D viewer, illustrative)
approved: true
approved_by: Ye Zhang (author), 2026-12-13
summary: How long the snow of a storm lies at each spot of a 3D model box, from that spot's hours of direct sun on a late-January day and a typical Philadelphia January's warmth. A simple melt model, illustrative only; not a forecast.
---

# Snow persistence (3D viewer, illustrative)

**Status: approved by the author on 2026-12-13** for the CLM 3D viewer (`pixel-axon/web`), where the values show labelled "modelled". Nothing from it goes into the Vision REAL core, Ask the map or the MCP server.

**Change note, 2026-12-13:** facts checked against NOAA's own records. The January normal low at Philadelphia
International Airport is 26.0 °F (NOAA 1991–2020 Climate Normals, USW00013739; the text said "about 26 °F"), the
normal high 41.3 °F; the January 22–24, 2016 total of 22.4 in (56.9 cm) matches GHCN-Daily (76 + 493 mm on January 22
and 23). The viewer's Snow tool is being moved to a new method, `snow-melt.md` (real storms, the real weather after
them, tested against observed snow depth; not yet approved). Until the author approves it, this page describes the
approved method; the code paths below are the ones this method used.

Code: `pixel-axon/web/src/model/tools/snowStore.ts` (the model and its settings), `SnowTool.tsx` (the map),
`snow.ts` (the probe card's lines). It builds on the sunlight hours method (`sunlight-hours.md`).

## Inputs

- **The storm:** the snow depth the viewer picks. Presets: 5 cm and 15 cm (round, illustrative sizes) and the
  blizzard of January 22–24, 2016, **22.4 in (56.9 cm) at Philadelphia International Airport** (NWS Mount Holly
  storm summary for the event).
- **Winter sun at each spot:** hours of direct sun on January 25 from the sunlight hours method, with trees not
  casting shade (bare in winter).
- **Warmth:** a typical Philadelphia January: normal daily high about 41 °F and low about 26 °F at Philadelphia
  International Airport (NWS Mount Holly climate normals).

## Steps

1. **Water in the snow:** depth ÷ 10 (the NWS rule of thumb of 10 cm of new snow per cm of water). 15 cm of snow
   holds about 15 mm of water.
2. **Melt from the air, everywhere:** a degree-day factor of 2 mm of water per °C-day above freezing (a shaded-snow
   value) × about 1.9 °C-days a day (a sine-shaped day between the normal high and low): about 3.8 mm a day.
3. **Melt from the sun, per hour of direct sun:** about 0.6 mm of water (late-January beam on flat ground of about
   230 W/m² averaged over the sunlit hours, snow albedo about 0.75, latent heat of fusion 334 kJ/kg), times 0.5 for
   the share of days with sun (assumed).
4. **Days to melt** = water ÷ (air melt + sun melt × the spot's winter hours of sun). For 15 cm this runs from
   about 2 days in full sun to about 4 days in all-day shade; for the 2016 blizzard, about a week to about two weeks.
5. **Snow cover on a day:** snow lies where the days since the storm are fewer than the days to melt; it is drawn
   thinner and patchier as it nears melting out. Tree crowns hold a light cover for a day or so (drawing only).

## Limits

- **Illustrative, not a forecast and not fitted.** The factors are round, typical values from the snow-melt
  literature, not calibrated for Center City. Treat a value as good to perhaps ±50%; the *ranking* of spots (which
  stay snowy longest) is what the map is for.
- Left out: plowing and shovelled piles, heated roofs (which often clear first), wind drift, rain on snow, refreezing,
  later storms, the sun rising higher as the weeks go by, warm and cold spells, reflected light from walls, and
  city heat.
- It inherits every limit of the sunlight hours method (clear sky hours, only the box casts shade, about 1 m cells).

## Sources

- NWS Mount Holly (PHI), storm summary for the January 22–24, 2016 winter storm: storm totals, Philadelphia
  International Airport 22.4 in (ASOS).
- NWS Mount Holly, climate normals for Philadelphia (KPHL): January normal high 41.3 °F, normal low 26.0 °F (NOAA
  NCEI 1991–2020 Climate Normals, USW00013739).
- NWS snow-to-liquid ratio rule of thumb (10:1).
- R. Hock, "Temperature index melt modelling in mountain areas", *Journal of Hydrology* 282 (2003): degree-day
  factors and radiation terms.
