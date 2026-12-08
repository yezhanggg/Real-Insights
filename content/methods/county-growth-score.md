---
title: County growth score
approved: false
summary: One score for how fast a county is growing, from its yearly growth rates in income, population, rent, home value, jobs and GDP, and its latest year of population change; counties are then ranked by it.
---

# County growth score

**Status: draft, not approved.** While `approved` is false, the pipeline does not compute the score or the rank,
and the site, Ask the map and the MCP server don't show them.

**To publish:**
1. Set `approved: true` above.
2. Run `npm run content`.
3. Rebuild the release with `python pipeline/build_release.py`.

## How it works

The score is a weighted sum of a county's yearly growth rates, each written as a fraction (0.03 = 3% a year):
- **Income:** `income_growth_yearly`, the ACS 5-year medians five years apart
- **Population:** the yearly rate from the Census population estimates, 2020 to the latest year
- **Rent:** `rent_growth_yearly`
- **Home value:** `home_value_growth_yearly`
- **Jobs:** `jobs_growth_yearly`, LEHD LODES over five years
- **GDP:** `gdp_growth_yearly`, BEA real GDP over five years
- **Last year's population:** `population_growth_1yr`

Rank 1 is the highest score.

The weights are the author's own and are kept outside this public repository, in
`nopush/methodology/county-growth-score.json`. Without that file the pipeline does not compute the score, even when
the method is approved.

Only counties with every input are scored and ranked; the others get no score, never a zero. Counties without every
input include:
- Connecticut's planning regions
- Virginia's cities that BEA combines with a neighboring county
- counties in Alaska and Michigan, which have no recent LODES files
