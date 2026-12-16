# Map and Places: data to load (plan, 2026-12-15)

Goal: Map and Places carry the same scope of data as VisionPitts (/Users/ye/Documents/Ye-Zhang-Vision-Pitts),
for every major metro, not only Pittsburgh. "Explore map" is renamed "Map".

## 1. What we have

**Published (release 2026-12-09, what the site reads today):**
- Every state, county, town, ZIP and tract: ACS 5-year (126 fields), population estimates, building permits,
  LODES jobs, BEA GDP and income, CPI.
- Philadelphia and Allegheny County only: parcels and institutional buyers.
- Levels: us, region, state, county, town, zip, tract. No metro level.

**Built, not published (draft release `2026-12-16` in `data/out/`, 2026-12-15):** steps 1–3 below in one release.
`content/data-release.yaml` still names 2026-12-09; publishing waits for the owner (`python pipeline/publish_release.py`).
- Everything in 2026-12-09, plus the **metro level** (393 metros: table, series, search, screen, `within/metro/…`).
- **National sources:** CDC SVI 2022 and FEMA NRI (tracts, counties), HUD vouchers, QCT 2027, Small Area DDA 2027,
  Opportunity Zones 2018 and 2027, LIHTC, EPA Smart Location, NCES schools (every level they roll up to).
- **Seven metros in depth:** GTFS transit, NFHL flood share, tree canopy, OSM services (core counties).
- **Parcels and ownership** (Philadelphia, Allegheny), as in 2026-12-09.
- **Map tiles for every level**, metro included (`tiles/`, 356 MB; largest file under Supabase's 50 MB limit).
- **San Francisco and 22 other coastal towns are back** (their Gazetteer point is in the water, so they were dropped
  until now; see docs/DATA.md, "Towns").
- BEA moved to its 2025 county GDP (all GDP and GDP growth values changed with it); Connecticut's LODES jobs fixed.

**Blocked (fields exist and read "not loaded", never zero):**

| Source | Why | How to load it |
|---|---|---|
| HUD CHAS 2018–2022 | HUD User's firewall (AWS WAF) answers scripts with a challenge | Download by hand from https://www.huduser.gov/portal/datasets/cp.html: the 2018–2022 CSV zips for tract (`2018thru2022-140-csv.zip`), county (`-050-`), place (`-160-`), county subdivision (`-060-`), state (`-040-`) and nation (`-010-`), and `CHAS-data-dictionary-18-22.xlsx`, into `pipeline/raw/release/extra/hud_user/`; rebuild |
| HUD QCT 2026 | Same (only 2025 and 2027 are on HUD's open-data site; 2027 is loaded) | `QCT2026CSV.zip` from https://www.huduser.gov/portal/datasets/qct.html into `pipeline/raw/release/extra/hud_user/`; rebuild |
| HUD Small Area DDA 2026 | Same; 2027 is loaded | No loader yet for a hand-downloaded file (2027 covers the current year's designations) |
| HUD FMR, Small Area FMR, income limits | The HUD User API needs a token | Register at https://www.huduser.gov/hudapi/public/register, put `HUD_API_KEY=…` in this repo's `.env`; rebuild (`hud.fmr()`) |
| Eviction Lab (Eviction Tracking System) | evictionlab.org answers scripts with HTTP 403 (CloudFront) | Download the ETS CSVs (by tract or ZIP) from https://evictionlab.org/eviction-tracking/ into `pipeline/raw/release/extra/eviction/`; check the license before publishing; rebuild |
| Three Los Angeles GTFS feeds (Metrolink, Torrance Transit, Glendale Beeline) | Their sites answer scripts with HTTP 403 | Los Angeles transit counts the other twelve feeds (the build log names them) |

A rebuild is `python pipeline/build_release.py --release <id>` then `python pipeline/build_tiles.py --release <id>`
(about 20 minutes and 6 minutes; downloads are cached in `pipeline/raw/release/`).

## 2. What VisionPitts has that we don't

| Topic | VisionPitts source (Pittsburgh only) | What we load (how far) |
|---|---|---|
| Renters with low incomes, cost burden | HUD CHAS 2018–2022, tables 7 and 8 | CHAS national files: tract, county, place, state |
| Social vulnerability | CDC SVI 2022 (PA) | CDC SVI 2022, every US tract and county |
| Housing vouchers | HUD HCV by tract | HUD HCV by tract, national |
| Evictions | Eviction Lab tracking (Pittsburgh) | Eviction Lab Eviction Tracking System, every city it covers (by ZIP or tract) |
| Subsidy areas | QCT, DDA, Opportunity Zones, CDBG | HUD QCT and Small Area DDA 2026 and 2027, Opportunity Zones, national |
| Tax credit homes | HUD LIHTC database | HUD LIHTC database, national, counted per tract and up |
| Rent limits and FMR | HUD FMR, SAFMR, income limits (HUD API) | FMR by county, Small Area FMR by ZIP, income limits by county. Code ready; loads once a HUD API token is put in this repo's `.env` as `HUD_API_KEY` |
| Transit | PRT GTFS: departures per household, frequent-stop access | All metros: EPA Smart Location Database (transit frequency, walkability, block group to tract). Seven metros: their own GTFS feeds, same measure as VisionPitts |
| Flood | FEMA NFHL flood zones, HAND screen | All tracts: FEMA National Risk Index (riverine and coastal flood, heat, and the rest). Seven metros: share of land in the FEMA 1% flood zone (NFHL) |
| Tree canopy | Allegheny canopy 2020 | USFS/NLCD tree canopy 2021 averaged per tract (seven metros first) |
| Schools | NCES directory | NCES public schools, national, counted per tract and up |
| Everyday services | OSM (grocery, pharmacy, clinic...) | OSM for the seven metros, counted per tract |
| Land use and zoning | City zoning, county assessments | City open data for the seven cities (later step) |
| Rent and income history | ACS yearly 2014–2024 | ACS 5-year medians each year 2014–2024, for rent, income and home value |
| Block groups | ACS by block group | Later step (bigger tiles) |

**Not loaded, and why:**
- Asking rents from RentHub/Dewey: licensed data, not public. The owner decides.
- Reinvestment Fund Market Value Analysis: only some cities publish it (Philadelphia, Pittsburgh). Later, as a local layer.
- Owner names: never (areas, not people).

## 3. The metro level (new)

- Every metro area from the OMB 2023 list (CBSA; metropolitan areas only).
- Token: `metro/<slug>`, e.g. `metro/philadelphia-camden-wilmington`.
- Values:
  - ACS is published at the metro level, so it is read directly with its own margins.
  - Population estimates, building permits and BEA GDP are also published by metro.
  - LODES jobs are summed from the metro's counties.
- Release files: `table/metro/...`, `tiles/metro.pmtiles`, the search index, and `within/` (a metro's counties, towns, ZIPs and tracts).
- Map: a "Metro" outline layer, and a metro list on the map (largest 50 metros first): Philadelphia, Pittsburgh,
  New York, Chicago, Los Angeles, San Francisco, Seattle, then the rest. A click flies to the metro and opens its
  datasheet.

## 4. Order

1. Metro level, end to end (pipeline, core, map, search). Rename "Explore map" to "Map".
2. National sources: SVI, CHAS, HCV, QCT/DDA/OZ, LIHTC, National Risk Index, EPA Smart Location, NCES schools,
   HUD FMR/SAFMR/income limits.
3. The seven metros in depth: GTFS transit, NFHL flood share, tree canopy, OSM services, Eviction Lab.
4. Later: zoning and parcels for New York (PLUTO), Chicago, Los Angeles, San Francisco and Seattle; block groups;
   the next 18 metros in depth.

## 5. Rules (same as docs/DATA.md)

- Every value keeps its source, vintage and missing reason. Missing is never zero.
- SVI, the National Risk Index and the Smart Location indexes are published scores: we show them as published,
  with the publisher's name, and do not re-weight them. Any score we compute ourselves needs a method in
  `content/methods/` that the owner approves.
- Data releases stay out of git (`data/out/`). Publishing a release to Supabase is done only when the owner asks.
