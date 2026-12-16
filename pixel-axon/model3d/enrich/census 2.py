"""The building's census tract and what the tract looks like: ACS 5-year estimates and real-estate tax balances.

    SITE=center-city .venv/bin/python model3d/enrich/census.py   # writes <work>/enrich/census.json

Tract: the 2020 census tract (TIGERweb, Census 2020 layer) holding the footprint's representative point.
People and housing: the U.S. Census Bureau's American Community Survey 5-year estimates for that tract, with their
90 % margins of error, read through the Census Reporter API (api.censusreporter.org, the Bureau's tables republished
as is, no key needed; the release it served is recorded). Taxes: the City's real-estate tax balances by census
tract (Department of Revenue, aggregated by the City; the per-account delinquency file is not used).

These describe the area around the building, never the building or the people in it. The tract values are stored
once in the top-level "tracts" table; each building holds the tract's index.
"""

from __future__ import annotations

import requests
from shapely.geometry import Point, shape

from _lib import CITY_LICENCE, UA, Index, arcgis, day, envelope, write

TIGER = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Tracts_Blocks/MapServer/10/query"
CR = "https://api.censusreporter.org/1.0/data/show/latest"
TAX = "https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services/real_estate_tax_balances_census_tract/FeatureServer/0"
TABLES = ["B01003", "B01002", "B19013", "B25064", "B25077", "B25002", "B25003", "B15003", "B17001", "B08301"]

TRACT_FIELDS = {
    "geoid": {"label": "Census tract GEOID (2020)"},
    "name": {"label": "Census tract"},
    "population": {"label": "Population", "note": "B01003. [estimate, margin of error] (90 %)."},
    "median_age": {"label": "Median age", "unit": "years", "note": "B01002."},
    "median_household_income": {"label": "Median household income", "unit": "USD", "note": "B19013, in the release's final-year dollars."},
    "median_gross_rent": {"label": "Median gross rent", "unit": "USD/month", "note": "B25064: contract rent plus utilities."},
    "median_home_value": {"label": "Median home value", "unit": "USD", "note": "B25077: owner-occupied units, owners' estimates."},
    "housing_units": {"label": "Housing units", "note": "B25002."},
    "vacancy_rate": {"label": "Vacant housing units", "unit": "%", "note": "Derived: B25002 vacant over all units (estimates only)."},
    "renter_share": {"label": "Renter-occupied", "unit": "%", "note": "Derived: B25003 renter-occupied over occupied units."},
    "bachelors_share": {"label": "Adults 25+ with a bachelor's degree or more", "unit": "%", "note": "Derived: B15003 bachelor's, master's, professional and doctorate over all adults 25 and over."},
    "poverty_share": {"label": "Below the poverty line", "unit": "%", "note": "Derived: B17001 below poverty over the population for whom poverty status is determined."},
    "walk_transit_share": {"label": "Workers who walk or take transit", "unit": "%", "note": "Derived: B08301 public transportation plus walked, over all workers 16 and over."},
    "tax_props_owing": {"label": "Properties with an overdue real-estate tax balance", "note": "City of Philadelphia, Department of Revenue: real estate tax balances by census tract (num_props)."},
    "tax_balance": {"label": "Overdue real-estate tax owed in the tract", "unit": "USD", "note": "Principal, interest, penalty and other, summed over the tract (balance)."},
    "tax_periods": {"label": "Tax years owed", "note": "min_period to max_period."},
}
FIELDS = {
    "tract": {"label": "Census tract", "note": "Index into the top-level 'tracts' table (one row per tract: ACS values as [estimate, margin of error], tax balances)."},
    "tract_share": {"label": "Share of the footprint in this tract", "note": "Derived; left out when the whole footprint is in one tract."},
}


def em(g: dict, t: str, c: str):
    e, m = g[t]["estimate"].get(c), g[t]["error"].get(c)
    return [e, m] if e is not None else None


def share(g: dict, t: str, num: list[str], den: str):
    tot = g[t]["estimate"].get(den)
    vals = [g[t]["estimate"].get(c) for c in num]
    if not tot or any(v is None for v in vals):
        return None
    return round(100 * sum(vals) / tot, 1)


def main() -> None:
    idx = Index()
    tr = arcgis(TIGER, {"where": "1=1", "outFields": "GEOID,NAME", **envelope(idx, pad=0.001)})
    tracts = [(f["properties"]["GEOID"], f["properties"]["NAME"], shape(f["geometry"])) for f in tr if f.get("geometry")]
    print(f"{idx.n} buildings; {len(tracts)} tracts around the box")
    geo = ",".join(f"14000US{t[0]}" for t in tracts)
    r = requests.get(CR, params={"table_ids": ",".join(TABLES), "geo_ids": geo}, headers=UA, timeout=120)
    r.raise_for_status()
    acs = r.json()
    rel = acs["release"]
    tax = {f["properties"]["census_tract"]: f["properties"] for f in arcgis(
        f"{TAX}/query", {"where": "1=1", "outFields": "census_tract,num_props,min_period,max_period,balance", "returnGeometry": "false"})}
    tax_date = day(requests.get(TAX, params={"f": "json"}, headers=UA, timeout=60).json()["editingInfo"]["dataLastEditDate"])

    rows, row_of = [], {}
    buildings, missing = {}, {}
    for i in range(idx.n):
        p = idx.props[i]
        pt = Point(p["lon"], p["lat"])
        hit = next((t for t in tracts if t[2].contains(pt)), None)
        if not hit:
            missing[str(i)] = "the footprint's point is in no census tract fetched"
            continue
        if hit[0] not in row_of:
            g = acs["data"].get(f"14000US{hit[0]}", {})
            row = {"geoid": hit[0], "name": hit[1]}
            if g:
                row.update({
                    "population": em(g, "B01003", "B01003001"),
                    "median_age": em(g, "B01002", "B01002001"),
                    "median_household_income": em(g, "B19013", "B19013001"),
                    "median_gross_rent": em(g, "B25064", "B25064001"),
                    "median_home_value": em(g, "B25077", "B25077001"),
                    "housing_units": em(g, "B25002", "B25002001"),
                    "vacancy_rate": share(g, "B25002", ["B25002003"], "B25002001"),
                    "renter_share": share(g, "B25003", ["B25003003"], "B25003001"),
                    "bachelors_share": share(g, "B15003", ["B15003022", "B15003023", "B15003024", "B15003025"], "B15003001"),
                    "poverty_share": share(g, "B17001", ["B17001002"], "B17001001"),
                    "walk_transit_share": share(g, "B08301", ["B08301010", "B08301019"], "B08301001"),
                })
            t = tax.get(hit[0])
            if t:
                row["tax_props_owing"] = t.get("num_props")
                row["tax_balance"] = round(t.get("balance") or 0)
                row["tax_periods"] = f"{t.get('min_period')}-{t.get('max_period')}"
            row_of[hit[0]] = len(rows)
            rows.append({k: v for k, v in row.items() if v is not None})
        rec = {"tract": row_of[hit[0]]}
        g = idx.ll[i]
        sh = g.intersection(hit[2]).area / g.area if g.area else 1
        if sh < 0.99:
            rec["tract_share"] = round(sh, 2)
        buildings[str(i)] = rec
    print(f"  {len(rows)} tracts used; ACS release {rel['name']}; tax balances {tax_date}")
    write("census", "Census tract", {
        "name": (f"U.S. Census Bureau, American Community Survey {rel['name']} ({rel['years']}) via the Census Reporter API; "
                 "2020 tracts from TIGERweb; City of Philadelphia, Department of Revenue: real estate tax balances by census tract"),
        "url": "https://www.census.gov/programs-surveys/acs",
        "licence": "Census Bureau data: public domain (U.S. Government work); City data: " + CITY_LICENCE,
        "vintage": f"{rel['name']} ({rel['years']}); tax balances updated {tax_date}",
    }, FIELDS, buildings, missing, idx.n, tracts=rows, tract_fields=TRACT_FIELDS)


if __name__ == "__main__":
    main()
