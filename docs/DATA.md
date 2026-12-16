# Place data

Vision REAL holds public data for:
- the nation and the four Census regions
- every metro area (the 393 metropolitan statistical areas OMB delineated in July 2023)
- every state, county, city or town, ZIP code and census tract

It comes from federal sources. One set of TypeScript functions (`src/core/`) answers every question about it, and three things call them:
- the website (through `api/data.ts`)
- "Ask the map" (`api/agent.ts`)
- the MCP server (`api/mcp.ts`)

So a reader, the map's assistant and a connected AI model all get the same numbers.

## Rules

1. **Every value is a record.** Each one carries:
   - its number and its formatted text
   - its source and vintage
   - its margin of error and reliability (ACS)
   - a basis note when it comes from a larger place
   - a reason when it is missing

   That holds everywhere: datasheets, comparisons, screens, series and edges.
2. **Missing is never zero.** The reasons a value can be missing:
   - `not_published_at_level`
   - `no_figure`
   - `suppressed` (the source withheld it)
   - `not_loaded`
   - `small_base`
3. **Honest arithmetic:**
   - Rates and shares are compared in percentage points; amounts in percent.
   - Counts are not compared as percents across different kinds of places.
   - Shares resting on too few cases don't pass screens.
   - Money can be shown after inflation (CPI-U).
   - Unusual years are flagged with a plain ratio, never an invented cause.
4. **Only author-approved methods.** Shares, growth, density and real dollars are plain arithmetic. A modelled estimate (supportable rent, missing homes, forecasts) is published only once its method is written in `content/methods/<id>.md` with `approved: true` in its front matter.
5. **Areas, not people.** The address lookup returns a parcel's use, building, zoning, value and sales, never an owner's name or mailing address.

## The catalog: `content/data/`

| File | What it holds |
|---|---|
| `sources.yaml` | Each source: name, publisher, link, license, cadence, when the next release usually lands |
| `fields.yaml` | Each value (see below) |
| `../methods/*.md` | Methods for modelled estimates (the county growth score; institutional buyers and owners), each unpublished until approved |
| `../data-release.yaml` | Which release the site reads, written by `pipeline/publish_release.py` |

`scripts/build-content.mjs` checks them and compiles them into `src/generated/catalog.json`.

**What a field in `fields.yaml` holds:**
- `label`, `definition`, `section`
- `unit`: `count`, `usd`, `usd_month`, `pct` (0–100), `years`, `year`, `per_sqmi` or `ratio`
- `kind`: `level` or `rate`
- `source`: one id, or one per level, e.g. population is PEP for towns and ACS for tracts
- `levels`: `us region state metro county town zip tract`
- `series`: `acs_windows`, `pep`, `bps` or `sales_years` (calendar years by sale date, then the past 12 months)
- `screen`: usable in Find markets
- `money`: can be restated after inflation
- `base`: the denominator a screen requires, e.g. ≥ 50 permitted homes
- `method`: for derived values
- `acs`: how the pipeline builds it from ACS variables
  - `est` for a published median
  - `sum` for counts, with a root-sum-square margin
  - `num`/`den`/`den_minus` for shares, with the ACS proportion formula
  - `complement: true` for an "everyone but" share, 100 − num/den, with the margin of num/den (residents who moved = all but those in the same house; this keeps the margin tighter than adding many small categories)

**To add a value:**
1. Add it to `fields.yaml`.
2. Rebuild the release: `python pipeline/build_release.py`.
3. Run the tests.

## Sources loaded (draft release `2026-12-16`; the site still reads `2026-12-09` until it is published)

| Source | What | Vintage | Levels |
|---|---|---|---|
| Census ACS 5-year | People and ages, race and origin, language, household types, moves, education, veterans, disability, health insurance, internet, income (medians by tenure, earnings, income bands), work, housing (bedrooms, value bands, year moved in), rent (rent bands), all with 90% margins | 2020–2024, plus 2005–09, 2010–14 and 2015–19 for history | all (metros read at the Census's metro geography) |
| Census Population Estimates | Population, 2020 → 2025 | 2025 | nation, regions, states, metros, counties, towns |
| Census Building Permits Survey | Permitted homes, 2010 → 2025, with value and units in buildings of 5+ | 2025 | nation, regions, states, metros, counties, towns |
| Census LEHD LODES | Jobs located here (by workplace), the share paying over $3,333 a month, jobs per resident; 2019 for five-year job growth | 2024 (and 2019) | all (metros summed from their counties) |
| BEA regional accounts | GDP (current dollars) and real GDP growth (CAGDP1); personal income per resident (CAINC1) | 2024 | nation, states, metros (summed from their counties; no real GDP growth), counties |
| OMB metro delineation (Census list 1) | Which counties make up each metropolitan statistical area | July 2023 | metros |
| BLS CPI-U (via FRED) | Yearly averages, to restate dollars | through 2025 | — |
| Census Gazetteer and cartographic boundaries | Names, land area, interior points, neighboring tracts | 2024 | — |
| CDC/ATSDR Social Vulnerability Index | Overall and four themes, national percentile ranks as published | 2022 (ACS 2018–2022) | counties, tracts |
| FEMA National Risk Index | Composite risk score and six hazards (inland flooding, coastal flooding, heat wave, hurricane, wildfire, earthquake), national percentiles with FEMA's ratings | December 2025 (v1.20.0) | counties, tracts |
| HUD Housing Choice Vouchers by tract | Vouchers in use; per 100 renter households (ACS) | September 2026 | all (summed from tracts) |
| HUD Qualified Census Tracts | 1 or 0 per tract; QCT tracts in larger places | 2027 (2026 not loaded) | all but ZIPs |
| HUD Difficult Development Areas | 1 or 0 per ZIP (Small Area DDAs, non-metropolitan DDA counties); DDA ZIPs in larger places | 2027 (2026 not loaded) | nation, regions, states, metros, counties, ZIPs |
| Qualified Opportunity Zones | 1 or 0 per tract; zone tracts in larger places | 2018 round (on 2010 tracts) and 2027 round | all but ZIPs |
| HUD LIHTC database | Tax credit properties and their low-income homes | placed in service through 2022 | all |
| EPA Smart Location Database v3 | National Walkability Index; transit frequency within ¼ mile (D4C), household-weighted from block groups | 2021 (2019 households) | all |
| NCES Common Core of Data | Open regular public schools | 2024–25 | all |
| Seven metros: agencies' GTFS, FEMA NFHL, USFS/NLCD tree canopy, OpenStreetMap | Weekday departures within 400 m and per household, households near frequent transit; land in the 1% flood zone; tree canopy; grocery stores, pharmacies, clinics and hospitals, parks | one Wednesday per metro; NFHL as served; 2021; OSM of the build day | counties, towns, ZIPs and tracts in the core counties of Philadelphia, Pittsburgh, New York, Chicago, Los Angeles, San Francisco and Seattle |

**Notes on the sources:**
- **Demographics** (ACS detailed tables B01001, B03002, B05012, B06009, B07003, B11001, B11005, B11007, B11012, B16007, B19001, B20002, B21001, B25039, B25041, B25063, B25075, B25119, B27010, B28001, B28002, C16002, C18108) are on every datasheet, in Compare and to the agent and MCP. Race, national origin, language, household types, veterans and disability are described but never screened or ranked: race, national origin, familial status and disability are protected under the Fair Housing Act (marital and veteran status in some states), so those fields have no `screen: true`, and a test keeps it so. Dollar bands (income, rent, home value) are in dollars of the survey's last year and are not restated for inflation.
- **Towns:**
  - Census places: cities, boroughs, villages and CDPs.
  - In the 12 states where townships are governments (CT, ME, MA, MI, MN, NH, NJ, NY, PA, RI, VT, WI), also county subdivisions.
  - A borough that is both appears once.
  - A name shared within a state gets its county added (`pa/abington-township`, `pa/springfield-delaware`…).
  - A place's county is the one holding its Gazetteer interior point; when that point lies in the water off the
    cartographic (shoreline-clipped) county shapes, the county holding most of its land, else the nearest county
    (`geo._place_county()`). Before release 2026-12-16 those places were dropped: 23 of them, among them San Francisco
    (its point is in the Pacific), Santa Monica, Manhattan Beach, Coronado, Monterey, South San Francisco, Dunedin and
    Portland (Maine). Portland (ME), Keansburg (NJ) and the city of Rye (NY) used to appear as county subdivisions
    instead; they are now the place, like every other city that is both, with the same values. Rye's tokens changed
    with it: the city is `ny/rye` (was `ny/rye-westchester-city`) and the town `ny/rye-westchester` (was
    `ny/rye-westchester-town`). Their datasheet point is moved onto their land, so the map doesn't fly to the sea.
- **Metro areas** are the 393 metropolitan statistical areas of OMB's July 2023 delineation (Census list 1; micropolitan areas are left out), 6 of them in Puerto Rico. `pipeline/realinsights/release/geo.py` (`metros()`) reads the list.
  - Token: `metro/<slug>` from the CBSA title's names, `metro/philadelphia-camden-wilmington`. Names shared by several metros all take their states (`metro/springfield-il`, `metro/columbus-ga-al`, `metro/albany-or`); the CBSA code is added if that still clashes. The name is the full title ("Philadelphia-Camden-Wilmington, PA-NJ-DE-MD"); a metro's only parent is the nation, and it is benchmarked against the nation.
  - **ACS** is read at the Census's metro geography, with its own margins. Its history and the yearly income, rent and home value growth use an earlier window only when the metro had the same counties then: the metro's published population that window must equal the sum of its counties of today (the ACS controls both to the same estimates). 87 metros were drawn with other counties for 2015–2019 (Connecticut's planning regions, Chicago, Atlanta, Cleveland…), so they show no ACS growth, and say why.
  - **Population estimates**: the Census's metro file (`cbsa-est2025-alldata.csv`). It has no Puerto Rico metros, which take the ACS population.
  - **Permits**: from 2024 the Census's metro (CBSA) files, on the July 2023 boundaries. Its older metro files use older boundaries, so earlier years are the sum of the metro's counties, as the Census adds them (its 2024 and 2025 metro figures equal that sum for every metro; counties not in the county files add nothing). Each permit value says so.
  - **Jobs** (LODES) are summed from the member counties, and each value says so.
  - **GDP and personal income per resident** (BEA): BEA's bulk files have counties only, so a metro's GDP is the sum of its counties' and its income per resident is their personal income over their population, which is how BEA builds its own metro figures. Counties BEA publishes only combined (Virginia's independent cities with a county, Kalawao with Maui) are placed through BEA's combined areas. Real GDP growth is left out for metros (`not_loaded`, with the reason): chained dollars do not add up across counties, and BEA publishes metro real GDP only through its API. Puerto Rico's metros have no BEA figures.
  - **Adding a source at the metro level:** `geo.to_metro()` rolls county or tract figures up to metros (sums, or a share as summed numerator over summed denominator; any member missing gives no figure, never zero) and `geo.metro_note()` writes the note that says so; the top of `geo.py` shows how.
- **ZIPs** are ZCTAs, filed under their main county.
- **Permits** come from the Census's own yearly files:
  - Where a permit office did not report every month, the Census estimated the rest, and each value says so. Scranton, for example, did not report at all, so its figures are Census estimates.
  - State files give value in thousands of dollars, and the pipeline converts them.

- **Affordability and growth** are plain arithmetic on the loaded values. They follow the public checks of the author's County Screen (Deepblue-Dashboards), which also uses CoStar figures; those are licensed and stay out.
  - **Ratios:**
    - rent as a share of income: median rent × 12 ÷ median household income
    - home value as a multiple of income
    - property tax as a share of home value: median real estate taxes paid ÷ median home value

    Each is a ratio of two medians: a gauge, not any one household's figure.
  - **Yearly growth rates (compound):**
    - median income, rent and home value between the two latest non-overlapping ACS 5-year estimates, five years apart, before inflation (towns and up)
    - jobs, LODES over five years (every level)
    - real GDP, BEA over five years (nation, states, counties)
    - population over the last year (estimates)
  - **BEA gaps:**
    - BEA combines some Virginia independent cities with a neighboring county, so those carry a note instead of a figure.
    - Connecticut's planning regions start in 2024, so they have no GDP growth yet.
- **The county growth score** (`growth_score`, `growth_rank`) is a modelled value. It exists only while `content/methods/county-growth-score.md` says `approved: true` and its weights are on the building machine (`nopush/methodology/county-growth-score.json`, outside this public repository). Until then:
  - the pipeline doesn't compute it
  - `fieldsAt()`, `screenable()` and `liveFields()` leave it out, so no page, ranking, agent answer or MCP tool shows it

  A field with `model:` in `fields.yaml` works this way generally.
- **Ownership and buyers** (section `ownership`, method `content/methods/institutional-buyers.md`, approved 2026-12-08) come from county parcel and deed records, so far for Philadelphia (OPA assessments and Real Estate Transfer Tax deeds, `phl_parcels`) and Allegheny County (WPRDC assessments and sale transactions, `allegheny_parcels`), and the towns, ZIPs and tracts in them. `pipeline/realinsights/release/owners.py` builds them; every rule and threshold is in the method.
  - Values: market sales of 1–4 unit homes (past 12 months, since 2021, yearly from 2018) and the shares bought by companies, by institutional owners (a company group with 10 or more residential parcels in the county; 100 or more for large ones) and by private buyers; sheriff's sales; and the shares of the 1–4 unit homes on the roll owned by companies and institutions, or mailed outside the county or the state.
  - Every value names its county source and window (in the file's provenance, or per row in `s` where a file holds both counties); rows elsewhere leave the fields out, and a datasheet leaves the section out (`partial: true` on the section). A ZIP partly outside the county says how much of its land is covered; one mostly outside gets none.
  - Thin data: a share on fewer than 10 sales or homes is `small_base`; one on fewer than 30 sales (50 homes) carries the usual "read with care" note through `base` and stays out of screens and rankings.
  - Allegheny County leaves owner names out of its open data (County Ordinance 3478-07): owner types are the county's own classes, owners are grouped by mailing address, and a sale's buyer is the owner on the first county roll that records the sale (WPRDC's archived 2019–2020 monthly rolls, then today's; each share says for what part of its sales), and no owners are named.
  - `owners/<county fips>` lists the largest institutional owners; `topOwners()` (`src/core/owners.ts`, `/api/data/owners`, the MCP tool `top_owners`) reads it. **Naming rule (approved by the author):** companies only, as named on the public roll (Philadelphia). The pipeline skips any group whose name reads as a person's and marks every entry `kind: company`; `topOwners()` drops anything else, and a test keeps it so. A person is never named. The datasheet shows the list for Philadelphia's county and city.
- **Jobs** (LODES) are summed from census blocks to every level through LODES's own block crosswalk. LODES keeps Connecticut's 2020 blocks in its old counties, so each block is placed in its planning region by its town (the same county subdivision code in both), as the release's Connecticut counties, towns and tracts are (until December 2026 they read zero jobs). LODES lists only blocks with jobs, so a place in a loaded state with none has zero jobs, not a missing figure. A state whose newest file is late falls back up to two years, and its values say which year.

- **Need, risk and access** (sections `need`, `risk`, `access`; `pipeline/realinsights/release/extras.py` runs `hud.py`, `risk.py` and `access.py`, and writes their values into each release file just before it is saved). Each source is loaded on its own: one that fails is reported in the build log and its fields read as not loaded.
  - **Published indexes are shown as published**, with the publisher's name: the SVI's percentile ranks (CDC's 0–1 shown as a percent) and the National Risk Index's scores (with FEMA's rating as the value's note). They are never re-ranked, re-weighted or added up to larger places, so they exist for tracts and counties only. Both weigh race and ethnicity, disability or family types (the NRI through its social vulnerability input), so none of them is screened or ranked, and a pipeline test keeps it so.
  - **Roll-ups from tracts:** counts (vouchers, QCT and Opportunity Zone tracts, tax credit properties, schools) are summed; shares are summed numerators over summed denominators; the walkability index and EPA's transit frequency are averaged weighted by households. Counties, states, regions, the nation and metros take every tract in them; a town takes the tracts whose center is in it and a ZIP the tracts with most of their land in it (the "within" rule). Tax credit properties and schools are placed in towns and ZIPs by their own points instead.
  - **Vouchers:** HUD withholds tracts with 10 or fewer voucher holders (`suppressed`, never zero); a larger place adds up the tracts HUD reports and says how many it withheld. Per 100 renter households uses the ACS renters of the same tracts.
  - **QCT, DDA, Opportunity Zones:** a tract carries 1 or 0 (a ZIP, for DDAs), a larger place the count. The 2018 Opportunity Zones were designated on 2010 tracts; a 2020 tract counts when at least half its land lay in one (Census 2010–2020 tract relationship file), and a tract partly in one says how much. A ZIP in a non-metropolitan DDA county counts as a DDA, with a note.
  - **LIHTC:** HUD warns that properties geocoded only to a ZIP code or county may land in the wrong tract, so tracts, towns and ZIPs count those geocoded to an address, block group or tract; counties and up count every geocoded property. Only property fields are read, never the contact, company or telephone fields.
  - **EPA Smart Location Database v3** is published for 2010 block groups (2019 households, transit schedules around 2020). Each 2010 block group's households are split among 2020 block groups by land (Census 2010–2020 block group relationship file), then averaged into 2020 tracts and up. Where EPA had no transit schedules (−99999), D4C is missing, never zero; a place where most households have no figure gets none.
- **Seven metros in depth** (sections `transit`, `environment`, `services`, `evictions`, all `partial: true`; `metros.py`): the core counties are Philadelphia, Delaware, Montgomery, Bucks and Chester (Philadelphia); Allegheny (Pittsburgh); the five boroughs (New York); Cook (Chicago); Los Angeles; San Francisco; King (Seattle). Values exist for those counties, their tracts, and the towns and ZIPs at least 98% inside them (Chicago is 98.9% in Cook County; the feeds, flood map, canopy and OpenStreetMap queries reach past the county line, so the rest is counted too, and only the frequent-stop share is limited to the core counties' blocks); everywhere else the fields are left out (not loaded), so the datasheet leaves the sections out. They are not rolled up to metros: the core counties are not whole metros.
  - **Transit** (VisionPitts' measures): weekday departures at stops within 400 m of the place (stop_times of the day's trips, no-pickup stops left out, frequency-based trips counted per run), per ACS household (a place with fewer than 400 households is divided by 400); and the share of households (2020 Census blocks, DHC occupied homes, by the block's internal point) within 400 m of a stop with 64 or more departures that day. One representative Wednesday per metro: of the Wednesdays from five weeks back to nine weeks ahead, the one when the most feeds run, then the most trips (holiday weeks run less). Each value's vintage names the day and the feeds.
  - **Flood zones:** FEMA NFHL Special Flood Hazard Areas (layer 28, SFHA_TF = 'T') over each place's land, with TIGER 2024 area water removed (rivers inside the zone would otherwise count). FEMA's flood areas tile the map without overlapping, so a place's share adds up its intersections (capped at 100%). When FEMA's service refuses connections, Esri's Living Atlas copy of the effective NFHL is read instead, and the vintage says so.
  - **Tree canopy:** USFS/NLCD tree canopy cover 2021 (30 m, read from MRLC's WCS), averaged over the 30 m cells whose centers fall on the place's land.
  - **Everyday services:** OpenStreetMap, one query per county through the public Overpass API; when it is at capacity (its public instance asks automated clients to use their own copy of the data), Geofabrik's daily state extracts read locally with GDAL's OSM driver (`pipeline/raw/release/extra/osm_pbf/`, 2.6 GB for the six extracts; each county's result is cached in `extra/osm/`, so the extracts can be deleted after a build). Each element is counted once (grocery, then pharmacy, then clinics and hospitals, then parks) where its point or center falls.
- **Not loaded yet, and why:**
  - **HUD CHAS 2018–2022** and the **2026 QCT and DDA lists**: HUD User (www.huduser.gov) answers scripted downloads with HTTP 202 and `x-amzn-waf-action: challenge`. HUD's open-data site has only CHAS 2016–2020 and the 2025 and 2027 lists, so the 2027 lists are loaded and CHAS and the 2026 lists are not. `hud.chas()` reads HUD's CSV zips and data dictionary once they are downloaded by hand into `pipeline/raw/release/extra/hud_user/` (and `QCT2026CSV.zip` for the 2026 QCTs).
  - **HUD Fair Market Rents, Small Area FMRs and income limits:** the HUD User API needs a token; `hud.fmr()` runs once `HUD_API_KEY` is in this repo's `.env`.
  - **Eviction Lab:** evictionlab.org answers scripts with HTTP 403 (CloudFront); `metros.evictions()` reads its Eviction Tracking System CSV once it is placed in `pipeline/raw/release/extra/eviction/`. Its license needs checking before publishing.
  - **Three Los Angeles GTFS feeds** (Metrolink, Torrance Transit, Glendale Beeline): their sites answer scripts with HTTP 403, so Los Angeles transit counts the other twelve feeds, and the build log names those used.
  - **Adding the hand-downloaded files:** put them where the loaders look, then rebuild the release and its tiles (`python pipeline/build_release.py --release <id>`, `python pipeline/build_tiles.py --release <id>`):
    - CHAS: `pipeline/raw/release/extra/hud_user/2018thru2022-{140,050,160,060,040,010}-csv.zip` (tract, county, place, county subdivision, state, nation) and `CHAS-data-dictionary-18-22.xlsx`, from https://www.huduser.gov/portal/datasets/cp.html. The tract file and the dictionary are required; a missing other level is skipped and logged.
    - QCT 2026: `pipeline/raw/release/extra/hud_user/QCT2026CSV.zip`, from https://www.huduser.gov/portal/datasets/qct.html. (No loader reads a hand-downloaded 2026 DDA file yet; the 2027 DDAs are loaded.)
    - FMR, Small Area FMR, income limits: `HUD_API_KEY=<token>` in this repo's `.env` (never a `VITE_` variable); responses are cached in `pipeline/raw/release/extra/hud_api/<year>/`.
    - Eviction Lab: the Eviction Tracking System CSVs, any file name ending `.csv`, in `pipeline/raw/release/extra/eviction/`.
    - `docs/MAP-DATA-PLAN.md` keeps the table of what is blocked.

**Next sources:**
- BLS LAUS (monthly unemployment) and QCEW/OEWS wages: BLS refuses scripted downloads, so these need a free BLS API key (`BLS_API_KEY`, registration at data.bls.gov). Until then, job growth comes from LODES. QCEW and OEWS are county and metro figures, so towns would get them with a `basis` label.
- HUD Fair Market Rents, Small Area FMRs and income limits: HUD's site blocks scripted downloads too. The fields and the fetch code are in place (`hud.fmr()`); they load once a free HUD User API token is in this repo's `.env` as `HUD_API_KEY`.

## The release files

`pipeline/build_release.py` writes `data/out/<release>/` (git-ignored). Every file is gzipped JSON:

| Key | Holds |
|---|---|
| `release` | id, build time, vintages, counts, CPI-U by year |
| `table/us` | the nation and the four regions |
| `table/state` | every state |
| `table/metro` | every metro area |
| `table/county/<state fips>` | one state's counties |
| `table/town/<state fips>` | one state's towns |
| `table/zip/<first 3 digits>` | ZIPs |
| `table/tract/<county fips>` | one county's tracts |
| `series/<same key>` | history for the rows of that table |
| `adj/<county fips>` | neighboring tract pairs (sharing an edge, not a corner) |
| `search` | name → token for states, metro areas, counties, towns and ZIPs ("Pittsburgh metro" puts the metro first). Forgives a missing comma before the state ("Pittsburgh PA"), short forms (Saint/St., Mount/Mt., Fort/Ft.), kind words ("Township", "Borough"), a few nicknames (NYC, Philly) and, when nothing else matches, a typo or two |
| `screen/<metro\|town\|county\|zip>` | the screenable fields of every place, for Find markets (a metro's row carries its states, so "in New Jersey" finds every metro reaching into it) |
| `within/<state fips>` | what lies inside what: a county's towns and ZIPs, a town's ZIPs and tracts, a ZIP's tracts (for the "within" rankings) |
| `within/metro/<slug>` | a metro area's counties, towns, ZIPs and tracts |
| `owners/<county fips>` | the largest institutional owners in a county with parcel records, with the names they hold their homes under (once `institutional-buyers` is approved) |
| `tiles/…` | the map's boundary shapes (`pipeline/build_tiles.py`, below) |

**What a table holds:**
- `fields: {id: {source, vintage}}`: provenance once per file
- `rows`, each with:
  - `t` token, `n` name, `k` kind, `p` parents
  - `lat`, `lon`, `a` land area
  - `w` where it is (ZIPs and tracts only): the town sharing most of a ZIP's land, or the town a tract sits in, else the county. The API adds it to the place as `area` and to `qualifier` ("Pittsburgh, Pennsylvania")
  - `v` values: a number, `[estimate, margin]` or `null`
  - `m` missing reasons, `b` basis, `s` per-row provenance, `x` per-value notes
  - `f` flags: `special_use`, `water`, `small_population`

The API expands rows into full value records. `src/core/types.ts` is the reference.

## Building and publishing

```bash
# Once: a Python with geopandas (pipeline/ uses uv; any env with geopandas, pandas, requests, pyyaml works)
python pipeline/build_release.py --states pa        # a quick test
python pipeline/build_release.py --states pa --release zz-owners --draft institutional-buyers
                                                    # a scratch release with a method not yet approved; publish_release.py refuses it
python pipeline/build_release.py                    # the whole country (~10 minutes; downloads are cached in pipeline/raw/release/)
python pipeline/build_tiles.py                      # the map's boundary shapes (~10 minutes the first time, needs tippecanoe)
python pipeline/publish_release.py                  # upload to Supabase Storage, write content/data-release.yaml
```

- **Development:** `npm run dev` reads the newest folder under `data/out/`.
- **Production:** functions read `DATA_BASE_URL/<release>/…`, the public Supabase Storage bucket `data` that `publish_release.py` creates. They cache files in memory, and responses are cached at the edge for an hour.

## Keeping it current

- `python pipeline/check_sources.py` says whether the ACS, the population estimates or the permit survey has published a vintage newer than the release in use.
- The builders pick the newest years themselves: the ACS year from the Census API (or `--acs-year`), with the Gazetteer and boundary files of the same year; population estimates and permits from the newest files on the Census servers. History windows stay 2005–09, 2010–14, 2015–19 and so on, plus the current one.
- `.github/workflows/data-refresh.yml` runs the check every Monday and, when something is newer, rebuilds, publishes and opens a pull request that switches `content/data-release.yaml` to the new release.

## Map shapes

`pipeline/build_tiles.py` writes PMTiles from the Census cartographic boundaries into `data/out/<release>/tiles/`. These are the map's six boundary layers:
- `state.pmtiles`: every state, zoom 0–8
- `metro.pmtiles`: every metro area (the release's 393), zoom 2–10, 2.8 MB
- `county.pmtiles`: every county, zoom 2–10
- `town/<st>.pmtiles`: a state's cities and towns, zoom 5–13. These are the release's towns: incorporated places, plus the townships and towns of the township states (PA, NJ, New England, NY, MI, MN, WI), plus census-designated places elsewhere. In the township states, census-designated places lie inside townships, so only the township is drawn; the CDPs still have datasheets.
- `zip/<st>.pmtiles`: a state's ZCTAs (filed under their main county's state), zoom 5–12
- `tract/<st>.pmtiles`: a state's tracts, without water tracts, zoom 6–13
- `index.json`: each state's bounding box, and which files exist

`--levels state,town` rebuilds only some levels (`--levels metro` adds the metro file to a release that has the rest). Each shape carries its token `t`, and for states, metros, counties and towns its name `n` (ZIP and tract names are read off the token). Clicking a shape opens its datasheet from `/api/data`, so the numbers always come with their source and vintage. Every file stays under Supabase's 50 MB limit: the largest is Texas tracts at 11 MB, and the total is 353 MB. The dev server serves them at `/data-tiles/` with Range requests; in production the map reads them from Storage.

## Within: the places inside a place

`within/<state fips>` (built by `geo.within()` in the pipeline) says which places lie inside which:
- **County → towns:** by the town's interior point, as its parents say.
- **County → ZIPs:** the ZIP's main county.
- **Town → ZIPs:** ZIPs with at least half their land in the town, from the 2020 ZCTA–place and ZCTA–county-subdivision relationship files.
- **Town → tracts:** by the tract's interior point.
- **ZIP → tracts:** tracts with more of their land in that ZIP than in any other, from the 2020 ZCTA–tract file.
- **Metro → counties, towns, ZIPs and tracts** (`within/metro/<slug>`, `geo.metro_within()`): the counties OMB lists, then the towns whose county is one of them (by interior point), the ZIPs whose main county is, and every tract in them.
- **Nation → metros:** every metro area (the metro table).

A state's counties and towns, and a county's tracts, are whole table files already, so they are not listed. `rankWithin()` (`src/core/within.ts`, `/api/data/within`, the MCP tool `rank_within`) ranks those places by one value:
- Places with no figure are listed last, with the count, and never counted as zero.
- Parks, airports, water and tracts under 500 people are left out of tract rankings, and counted.
- The parent's own figure is given for medians, rates and shares (not for counts).
- The answer says, in words, how membership was decided.

## Checks

- **`src/core/core.test.ts`** runs on a small fixture release (`src/core/__fixtures__/release.ts`). Each fix for a problem found in Almanac's answers is a test:
  - points vs percent
  - special tracts out of edges
  - reasons for missing values
  - provenance in compare
  - screen denominators
  - the number check on Visions cards
  - race, origin, family and disability fields stay out of screens and rankings
- **`pipeline/tests/test_extras.py`** (`python -m pytest pipeline/tests`, with the pipeline's Python) checks the sources of December 2026 against the publishers' own files: CDC's SVI for downtown Pittsburgh's tract 42003020100 (0.3945 overall) and for Allegheny and Philadelphia counties, FEMA's NRI for the same tract (99.09, Very High); CHAS on the same tract and Allegheny County once HUD's files are on the machine (until then, that CHAS reads as not loaded, never zero); that missing values keep their reasons; that the metro-only fields stay out of other places; and that the SVI, NRI and voucher fields are never screened.
- **The national build reproduces** the Census's own figures:
  - Philadelphia median gross rent, 2020–2024: $1,397 ±$14
  - Center City tract 42101000500: $1,884 ±$145
  - Fort Dodge, Iowa: 24,837 people (2025)
