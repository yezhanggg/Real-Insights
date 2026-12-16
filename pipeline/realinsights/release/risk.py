"""Published risk indexes, shown as published with the publisher's name (never re-ranked or re-weighted):

- CDC/ATSDR Social Vulnerability Index 2022: the overall and four theme percentile ranks among all U.S. tracts (and,
  in the county file, among all U.S. counties); CDC publishes them 0-1 and the release stores them x 100.
- FEMA National Risk Index (December 2025, version 1.20.0), read from FEMA's own ArcGIS feature layers since the NRI
  download site moved into FEMA's Resilience Analysis and Planning Tool: the composite risk score and six hazards'
  risk scores (national percentiles, 0-100), each with FEMA's rating as a note.

Neither is rolled up: both are percentile ranks, published only for tracts and counties.
"""
from __future__ import annotations

import pandas as pd

from .common import download, log
from .rollup import RAW_X, Store, arcgis, num, say

SVI_URL = "https://svi.cdc.gov/Documents/Data/2022/csv/states/SVI_2022_US.csv"
SVI_COUNTY_URL = "https://svi.cdc.gov/Documents/Data/2022/csv/states_counties/SVI_2022_US_county.csv"
SVI_FIELDS = {"RPL_THEMES": "svi_overall", "RPL_THEME1": "svi_socioeconomic", "RPL_THEME2": "svi_household",
              "RPL_THEME3": "svi_minority_status", "RPL_THEME4": "svi_housing_transport"}

NRI = "https://services.arcgis.com/XG15cJAlne2vxtgt/arcgis/rest/services/{name}/FeatureServer/0"
NRI_FIELDS = {"RISK": "nri_risk", "IFLD": "nri_inland_flood", "CFLD": "nri_coastal_flood", "HWAV": "nri_heat_wave",
              "HRCN": "nri_hurricane", "WFIR": "nri_wildfire", "ERQK": "nri_earthquake"}


def svi() -> Store:
    """Tract and county percentile ranks, as CDC publishes them (−999 = no ranking: no residents or no estimate)."""
    s = Store()
    for url, kind in ((SVI_URL, "tract"), (SVI_COUNTY_URL, "county")):
        path = download(url, RAW_X / "svi" / url.rsplit("/", 1)[1])
        df = pd.read_csv(path, dtype={"FIPS": str, "STCNTY": str}, usecols=["FIPS", *SVI_FIELDS])
        df["FIPS"] = df["FIPS"].str.zfill(11 if kind == "tract" else 5)
        got = 0
        for row in df.itertuples(index=False):
            tok = f"{kind}/{row.FIPS}"
            for col, f in SVI_FIELDS.items():
                x = num(getattr(row, col))
                if x is None or x < 0:
                    s.miss(tok, f, "no_figure", "CDC gives no ranking here (no residents, or an estimate it needs is missing).")
                else:
                    s.put(tok, f, round(x * 100, 2))
                    got += 1
        say(s, f"CDC SVI 2022 {kind}: {len(df):,} rows, {(df['RPL_THEMES'] >= 0).sum():,} with an overall ranking")
    for f in SVI_FIELDS.values():
        s.prov[f] = {"source": "svi", "vintage": "2022"}
    s.vintages["svi"] = "2022"
    return s


def nri() -> Store:
    s = Store()
    cols = ["NRI_VER"] + [f"{h}_SCORE" if h == "RISK" else f"{h}_RISKS" for h in NRI_FIELDS] + [f"{h}_RATNG" if h == "RISK" else f"{h}_RISKR" for h in NRI_FIELDS]
    version = None
    for name, kind, key in (("National_Risk_Index_Census_Tracts", "tract", "TRACTFIPS"), ("National_Risk_Index_Counties", "county", "STCOFIPS")):
        rows = arcgis(NRI.format(name=name), RAW_X / "nri" / f"{name}.json", fields=",".join([key, *cols]))
        n = 0
        for r in rows:
            g = str(r.get(key) or "")
            if not g:
                continue
            tok = f"{kind}/{g.zfill(11 if kind == 'tract' else 5)}"
            version = version or r.get("NRI_VER")
            for h, f in NRI_FIELDS.items():
                score = num(r.get("RISK_SCORE" if h == "RISK" else f"{h}_RISKS"))
                rating = r.get("RISK_RATNG" if h == "RISK" else f"{h}_RISKR") or ""
                if score is None:
                    why = {"Not Applicable": "FEMA: not applicable here (the hazard is not modelled for this place).",
                           "Insufficient Data": "FEMA: insufficient data to rate this place."}.get(rating, "FEMA gives no score here.")
                    s.miss(tok, f, "no_figure", why)
                else:
                    note = f"FEMA rating: {rating}" + (" (FEMA expects no annual loss from this hazard here)." if rating == "No Rating" else ".")
                    s.put(tok, f, round(score, 2), note)
            n += 1
        say(s, f"FEMA National Risk Index {kind}: {n:,} rows ({version})")
    v = _nri_vintage(version)
    for f in NRI_FIELDS.values():
        s.prov[f] = {"source": "nri", "vintage": v}
    s.vintages["nri"] = v
    return s


def _nri_vintage(version: str | None) -> str:
    """'December 2025' -> '2025-12' style vintage text kept as FEMA writes it, with the version number."""
    return f"{version} (v1.20.0)" if version == "December 2025" else (version or "")


if __name__ == "__main__":  # a quick look: python -m realinsights.release.risk (from pipeline/)
    for st in (svi(), nri()):
        log(f"{len(st.v):,} places")
