---
title: Snow melt after a real storm (3D viewer)
approved: false
summary: How many days a real Philadelphia storm's snow lies at each spot of the 3D model box, from the weather observed after it (NOAA GHCN-Daily at Philadelphia International Airport, NASA POWER sky) and each spot's direct sun on the day the storm ended. An enhanced temperature-index melt model with net longwave, tested against observed snow depth at seven Philadelphia stations (138 melt events, 2011–2026; off by about a day on average). Modelled, not a forecast.
---

# Snow melt after a real storm (3D viewer)

**Status: not yet approved.** Written 2026-12-13 to replace `snow-persistence.md` (approved 2026-12-13) in the CLM 3D
viewer's Snow tool (`pixel-axon/web`). The author must approve it before it goes live. Values show labelled
"modelled". Nothing from it goes into the Vision REAL core, Ask the map or the MCP server.

What changed from snow-persistence: real storms and the real weather after them instead of a typical January; a
day-by-day melt with the sky's light and longwave instead of round daily rates; a test against observed snow depth.

Code: `pixel-axon/model3d/snow_climate.py` (the data), `pixel-axon/web/src/model/tools/snowModel.ts` (the model),
`snowStore.ts` (state, loading), `SnowTool.tsx` (the map), `snow.ts` (the probe card), `web/src/ui/tools/SnowPanel.tsx`
(the controls), `pixel-axon/model3d/snow_calibrate.py` (the test). It builds on the sunlight hours method
(`sunlight-hours.md`) for each spot's hours of direct sun.

## Inputs (all real, with source and vintage)

- **Storms:** NOAA NCEI GHCN-Daily, Philadelphia International Airport (USW00013739), July 2011 to the latest day
  NCEI has (2026-12-06 when retrieved on 2026-12-13). A storm is a run of consecutive days with snowfall, 2.5 cm (1 in)
  or more in all, with 2.5 cm or more on the ground after it. The viewer lists the biggest storm of each winter: 13
  winters from 2011-12 to 2025-26. 2019-20 and 2022-23 have none (no storm of 1 in or more lay at the airport). The
  2026-27 winter had no such storm by 2026-12-06.
- **Water in the snow:** the liquid equivalent the airport gauge caught over the storm's days (GHCN PRCP). When that
  is under 5 cm of snow per cm of water, sleet or rain fell with it and much of that water ran off, so the NWS 10:1
  rule of thumb (snowfall ÷ 10) is used instead and the tool says so. On the list this is only March 13–14, 2017
  (15.2 cm of snow, 42.4 mm in the gauge). The station's own snow-water reports (WESD) are shown in the data but not
  used: they are sparse and sometimes far off (2.5 mm under 33 cm on 2014-01-22).
- **Weather after the storm, day by day:** highest and lowest temperature at the airport (GHCN TMAX, TMIN); sunlight
  on flat ground, its diffuse part and the longwave from the sky (NASA POWER daily, CERES SYN1deg: ALLSKY_SFC_SW_DWN,
  ALLSKY_SFC_SW_DIFF, ALLSKY_SFC_LW_DWN) at the box centre. GHCN has no cloud or sunshine records at the airport since
  the 1990s, so the sky comes from POWER. Up to 45 days after each storm.
- **Typical scenario** (any depth, not a real storm): a storm ending on January 25, then NOAA 1991–2020 daily normal
  highs and lows at the airport and NASA POWER's 2001–2025 monthly average sky. Depths 5 and 15 cm are round,
  illustrative sizes; water = depth ÷ 10.
- **Each spot's sun:** its hours of direct sun on the day the storm ended, from the shadow engine (2024 lidar model,
  bare trees), over the hours of daylight that day: f, from 0 (all-day shade) to 1 (sun all day).

## The model

An enhanced temperature-index model, hour by hour (Pellicciotti and others 2005, model D), with its radiation term
widened from shortwave to all-wave:

    melt in an hour (mm) = max(0, TF × T + SRF × ((1 − albedo) × G + L_sky − L_snow))   when T > TT, else 0

| Term | Value | Source |
|---|---|---|
| TF, temperature factor | 0.05 mm per hour per °C | Pellicciotti and others 2005, Table 2, model D |
| SRF, radiation factor | 0.0094 mm per hour per W/m² | same (0.01078 would be the pure physics of melting at 334 kJ/kg) |
| TT, no melt at or below | 1 °C | same |
| T, the hour's air temperature | a cosine between the day's observed low and high, the high at 3 PM | assumption |
| G, sunlight at the spot | diffuse part everywhere + direct part × f, spread over the day by the sun's height | NASA POWER, sun path from NOAA's equations (`sunMath.ts`) |
| Albedo | 0.713 − 0.112 log10(accumulated daily highs above 0 °C since the storm), at most 0.713 | Brock and others 2000 (deep snow), coefficients as in crampon (github.com/jlandmann/crampon, `point_albedo_brock`) |
| L_sky | longwave from the sky | NASA POWER ALLSKY_SFC_LW_DWN |
| L_snow | 0.99 × σ × (273.15 K)⁴ = 312 W/m², melting snow | emissivity 0.99 as in the Town Energy Balance urban model (TEB, `ini_surf_csts.F90`) and Crocus |

Why net longwave was added: Pellicciotti's factors were fitted on an Alpine glacier in summer. With them alone the
model melted Philadelphia's winter snow about twice as fast as observed (the January 2016 blizzard gone from open
ground in 4.4 days; at the airport it went between day 8.3 and day 9.3). In a winter night and on clear days the snow loses much more
longwave than it gains; with that loss counted, the same storm clears in 6.8 days. Nothing was fitted to get there.

- **Days until clear** at a spot: the first moment the summed melt reaches the snow's water (linear within a day).
  Days are counted from the end of the storm's last day.
- **Snow cover on a day:** the share of the water left. The map draws melt as a straight line in f between the exact
  values in all-day shade and all-day sun (the shader's form); the probe card gives the exact value at the spot. The
  line is within about 0.3 mm of the exact melt halfway (2016 storm, day 4: 14.5 vs 14.8 mm).
- New snow after the storm is listed but not added to the pack; rain is not added either.

## Test against observed snow depth (calibration and validation)

`model3d/snow_calibrate.py` (results in `data/center-city/model3d/snow_calibration.json`, git-ignored; run
2026-12-13). Its model is a line-for-line port of `snowModel.ts`; on the 13 airport storms the two agree to 0.01 day.

- **Stations** (GHCN-Daily, snow depth SNWD each morning): Philadelphia International Airport (USW00013739);
  Phila Franklin Institute co-op (USC00366886, about 1 km from the box centre); Phila Center City co-op (USC00366878);
  CoCoRaHS observers US1PAPH0034, 0002, 0004, 0006, 0008, 0012. Winters 2011-12 to 2025-26.
- **Events:** 224 storms at these stations; 138 usable. Left out: 46 where 1 cm or more of new snow fell before the
  snow was gone, 40 with gaps in the depth reports.
- **What is compared:** the model for open ground (f = 1: a snow board is in the open) with the airport's weather,
  against the first morning a station reports no snow on the ground (under 0.5 in). The observed time is a window:
  between the morning before (about 7 AM) and that morning. A model time inside the window counts as no error.
- **Calibration tried:** one scale k on all melt, fitted on odd winters (2011-12, 2013-14, …) and tested on even
  winters; and leave one winter out.

| Events | Model | Bias (days, + = model too slow) | Mean absolute error (days) | Inside the observed window |
|---|---|---|---|---|
| All 138 | as published (k = 1) | +0.57 | 1.12 | 38 |
| All, even winters (test) | k = 1 | +0.95 | 1.18 | 22 of 73 |
| All, even winters (test) | k = 1.45, fitted on odd winters | +0.64 | 0.96 | 24 of 73 |
| All, leave one winter out | k fitted each time (1.45–2.00) | +0.15 | 0.98 | 42 |
| Storms of 10 cm or more (46) | k = 1 | +0.28 | 1.10 | 17 |
| Storms of 10 cm or more, leave one winter out | k fitted each time (1.14–1.47) | −0.14 | 1.10 | 17 |
| Under 10 cm (92) | k = 1 | +0.72 | 1.13 | 21 |
| 10 to 20 cm (32) | k = 1 | +0.44 | 0.84 | 12 |
| 20 cm or more (14) | k = 1 | −0.09 | 1.67 | 5 |
| 20 cm or more (14) | k = 1.51, fitted on all | −1.31 | 1.53 | 2 |

By station (k = 1): airport 50 events, MAE 0.97 days, bias +0.55; Franklin Institute 33, 1.34, +1.04; Center City
co-op 16, 1.15, +0.66; CoCoRaHS 0034 7, 0.72, −0.60; 0002 25, 1.02, −0.05; 0004 6, 2.08, +2.08.

Snow depth day by day (a rough check: depth also falls as snow settles, which the model does not follow): the
model's share of water left against the observed share of the peak depth, each morning before it cleared, RMSE 0.34
(k = 1) and 0.36 (k = 1.51).

**Decision: k = 1, the published factors with net longwave, nothing fitted.** A fitted k helps the small storms
(they melt faster than the model, likely from warm ground under thin snow) but makes the big ones, the storms the
viewer lists, clear too early (20 cm or more: bias −1.3 days), and for storms of 10 cm or more it does not beat k = 1
when each winter is held out (1.10 vs 1.10 days). Also tried: the Franklin Institute's own temperatures for the Center
City stations. They fitted worse (Franklin Institute MAE 1.59 vs 1.34 days with the airport's), so the viewer uses the
airport's.

**What this means for a value in the viewer:** the day a spot clears is good to about a day for a typical storm and to
about two days for the biggest ones (the January 2016 blizzard: model 6.8 days on open ground, observed 8.3–9.3). The
test covers open ground only: there are no snow-depth records in shade, so the sun-versus-shade spread (for 2016, 6.8
days in full sun to 10.0 in all-day shade) is the model's alone. The two Center City co-op stations cleared 0.7 to 1 day sooner
than the model on average.

## Limits

- **Modelled, not a forecast.** The ranking of spots (which stay snowy longest) is what the map is for.
- Left out: plowing, shovelling and piles; salt; heated roofs (often clear first); wind drift; rain on snow;
  refreezing and the snow's cold content; heat from the ground and pavement; light reflected from walls; the warmer
  longwave of a street canyon (walls instead of open sky: shaded streets likely melt faster than modelled); city heat
  beyond what the airport reads; later storms.
- One sun map per storm (the day it ended), as the sun rises a little higher each day after.
- Water from the gauge (undercatch in wind, rain mixed in) or the 10:1 rule is uncertain by perhaps a quarter.
- It inherits every limit of the sunlight hours method (clear-sky hours, only the box casts shade, about 1 m cells).

## Sources

- NOAA NCEI, Global Historical Climatology Network – Daily (GHCN-Daily), stations above; NCEI Access Data Service,
  `https://www.ncei.noaa.gov/access/services/data/v1?dataset=daily-summaries`, retrieved 2026-12-13.
- NOAA NCEI, U.S. Climate Normals 1991–2020, monthly and daily, USW00013739; same service, retrieved 2026-12-13.
- NASA POWER (Prediction Of Worldwide Energy Resources), daily and climatology API (CERES SYN1deg),
  `https://power.larc.nasa.gov/api/temporal/daily/point`, retrieved 2026-12-13.
- F. Pellicciotti, B. Brock, U. Strasser, P. Burlando, M. Funk, J. Corripio, "An enhanced temperature-index glacier
  melt model including the shortwave radiation balance", *Journal of Glaciology* 51(175), 2005, Eq. 3 and Table 2.
- B. W. Brock, I. C. Willis, M. J. Sharp, "Measurement and parameterization of albedo variations at Haut Glacier
  d'Arolla, Switzerland", *Journal of Glaciology* 46(155), 2000; coefficients as implemented in crampon
  (`github.com/jlandmann/crampon`, `operational/mb_production.py`).
- Snow emissivity 0.99: TEB, Town Energy Balance model (`github.com/TEB-model/teb`, `src/teb/ini_surf_csts.F90`,
  `XEMISSN`), and Crocus (as in NASA LIS, `modi_ini_surf_csts.F90`).
- Also read for the structure (not used for values): SNOW-17 (Anderson 2006; the open implementation in
  `github.com/UW-Hydro/tonic`), the restricted degree-day method (Kustas, Rango and Uijlenhoet 1994, *Water Resources
  Research* 30; as `POTMELT_RESTRICTED` in the Raven framework, `github.com/CSHS-CWRA/RavenHydroFramework`).
