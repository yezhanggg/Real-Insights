"""Downloads for the ownership fields (owners.py): county parcel and deed records, cached by month under
pipeline/raw/release/owners/ (git-ignored). Each publisher updates these daily to monthly, so a new month's build
fetches them again; within a month the cached copy is reused.

Philadelphia (City of Philadelphia, OpenDataPhilly, through the city's Carto SQL API):
  opa_properties_public   every parcel: owner names, mailing address, category, building code, location
  rtt_summary             recorded documents from the Real Estate Transfer Tax: deeds with grantors, grantees,
                          consideration, recording date and the OPA account
Allegheny County (Office of Property Assessments and Department of Real Estate, via WPRDC, CC0):
  property assessments    every parcel: owner class (no names: County Ordinance 3478-07 keeps them out of the
                          open data), tax status, use, the change-notice (mailing) address
  property sale transactions  every recorded deed since 2012 with the assessor's sale validity code
"""
from __future__ import annotations

import datetime as dt
from pathlib import Path

import pandas as pd

from .common import RAW, download, log

PHL_SQL = "https://phl.carto.com/api/v2/sql"
WPRDC_DUMP = "https://data.wprdc.org/datastore/dump/{rid}"
ALLEGHENY_ASSESSMENTS = "65855e14-549e-4992-b5be-d629afc676fa"
ALLEGHENY_SALES = "5bbe6c55-bce6-4edb-9d04-68edeb6bf7b1"
FIRST_YEAR = 2018  # the yearly series starts here

OPA_COLS = [
    "parcel_number", "owner_1", "owner_2", "mailing_care_of", "mailing_address_1", "mailing_address_2", "mailing_street",
    "mailing_city_state", "mailing_zip", "category_code", "building_code_description", "building_code_description_new",
    "homestead_exemption", "zip_code", "location", "unit", "sale_date", "recording_date", "assessment_date",
]
# Every deed-like document; owners.py decides which count as sales.
RTT_TYPES = ["DEED", "SHERIFF'S DEED", "MISCELLANEOUS DEED", "MISCELLANEOUS DEED TAXABLE", "DEED - DECEASED ", "DEED LAND BANK",
             "DEED OF CONDEMNATION", "DEED RTT - OTHER", "DEED - ADVERSE POSSESSION", "DEED MISCELLANEOUS"]
RTT_COLS = ["document_id", "record_id", "document_type", "recording_date", "document_date", "grantors", "grantees", "total_consideration",
            "cash_consideration", "fair_market_value", "opa_account_num", "property_count", "street_address", "unit_num", "zip_code", "discrepancy"]
ALLEGHENY_ASSESS_COLS = [
    "PARID", "PROPERTYZIP", "MUNICODE", "MUNIDESC", "OWNERCODE", "OWNERDESC", "CLASS", "CLASSDESC", "USECODE", "USEDESC", "TAXCODE",
    "HOMESTEADFLAG", "RECORDDATE", "SALEDATE", "SALEPRICE", "SALECODE", "CHANGENOTICEADDRESS1", "CHANGENOTICEADDRESS2",
    "CHANGENOTICEADDRESS3", "CHANGENOTICEADDRESS4", "ASOFDATE",
]
ALLEGHENY_SALES_COLS = ["PARID", "RECORDDATE", "SALEDATE", "PRICE", "SALECODE", "SALEDESC", "INSTRTYP", "INSTRTYPDESC", "DEEDBOOK", "DEEDPAGE"]
# Parcel points for Allegheny County (the assessment file has no coordinates): WPRDC's parcel centroids (March 2025).
ALLEGHENY_CENTROIDS = ("https://data.wprdc.org/dataset/2536e5e2-253b-4c58-969d-687828bb94c6/resource/3fab7152-3f11-4788-8372-4c33f86ea813/"
                       "download/parcel_centroids_2025_march.csv")
CENTROIDS_VINTAGE = "2025-03"


def _month() -> str:
    return dt.date.today().strftime("%Y-%m")


def _dir(county: str) -> Path:
    return RAW / "owners" / county / _month()


def _whole(df: pd.DataFrame, path: Path, least: int) -> pd.DataFrame:
    """A download cut short arrives as a smaller file with no error: drop it, so the next run fetches it again."""
    if len(df) < least:
        path.unlink(missing_ok=True)
        raise RuntimeError(f"{path.name}: {len(df):,} rows, expected at least {least:,}; the download was probably cut short. Run again.")
    return df


def _carto(sql: str, dest: Path) -> Path:
    from urllib.parse import urlencode
    return download(f"{PHL_SQL}?{urlencode({'q': sql, 'format': 'csv'})}", dest)


def philadelphia() -> tuple[pd.DataFrame, pd.DataFrame]:
    """(parcels, deeds): the OPA roll with points, and every deed-like RTT document recorded since FIRST_YEAR."""
    d = _dir("phl")
    log("  Philadelphia OPA parcels")
    opa = _carto(f"SELECT {', '.join(OPA_COLS)}, ST_Y(the_geom) AS lat, ST_X(the_geom) AS lon FROM opa_properties_public", d / "opa.csv")
    parcels = _whole(pd.read_csv(opa, dtype=str, keep_default_na=False, na_values=[""]), opa, 500_000)
    types = ", ".join("'" + t.replace("'", "''") + "'" for t in RTT_TYPES)
    frames = []
    for y in range(FIRST_YEAR, dt.date.today().year + 1):
        log(f"  Philadelphia deeds recorded in {y}")
        p = _carto(f"SELECT {', '.join(RTT_COLS)}, ST_Y(the_geom) AS lat, ST_X(the_geom) AS lon FROM rtt_summary "
                   f"WHERE document_type IN ({types}) AND recording_date >= '{y}-01-01' AND recording_date < '{y + 1}-01-01'", d / f"rtt_{y}.csv")
        frames.append(pd.read_csv(p, dtype=str, keep_default_na=False, na_values=[""]))
    deeds = pd.concat(frames, ignore_index=True)
    return parcels, deeds


def allegheny() -> tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame]:
    """(parcels, sales, points): the assessment roll, every recorded sale since 2012, and parcel centroids."""
    from urllib.parse import urlencode
    d = _dir("allegheny")
    log("  Allegheny County assessments (WPRDC)")
    a = download(f"{WPRDC_DUMP.format(rid=ALLEGHENY_ASSESSMENTS)}?{urlencode({'fields': ','.join(ALLEGHENY_ASSESS_COLS)})}", d / "assessments.csv")
    log("  Allegheny County sale transactions (WPRDC)")
    s = download(f"{WPRDC_DUMP.format(rid=ALLEGHENY_SALES)}?{urlencode({'fields': ','.join(ALLEGHENY_SALES_COLS)})}", d / "sales.csv")
    log("  Allegheny County parcel centroids (WPRDC)")
    c = download(ALLEGHENY_CENTROIDS, RAW / "owners" / "allegheny" / f"centroids_{CENTROIDS_VINTAGE}.csv")
    parcels = _whole(pd.read_csv(a, dtype=str, keep_default_na=False, na_values=[""]), a, 500_000)
    sales = _whole(pd.read_csv(s, dtype=str, keep_default_na=False, na_values=[""]), s, 400_000)
    points = _whole(pd.read_csv(c, dtype={"PIN": str}, usecols=["PIN", "LAT", "LONG"]), c, 500_000).rename(columns={"PIN": "PARID", "LONG": "LON"})
    return parcels, sales, points


# Allegheny County's archived monthly rolls on WPRDC (owner class and mailing address as they stood then), so a sale's
# buyer can be typed from the first roll that shows it, even if the parcel has sold again since. 2017-09 predates the
# series; the zips hold 2019-08 to 2019-11 and 2020-01, -02, -03, -07, -08 and -11.
ALLEGHENY_SNAPSHOTS = {
    "s2019.zip": "https://data.wprdc.org/dataset/2b3df818-601e-4f06-b150-643557229491/resource/abb205ca-6ec1-4bf1-b7d9-f9fb23478161/download/selected-2019-assessments.zip",
    "s2020.zip": "https://data.wprdc.org/dataset/2b3df818-601e-4f06-b150-643557229491/resource/42c37141-aaff-46ef-9c76-faf4ef7b041a/download/selected-2020-assessments.csv.zip",
}
SNAPSHOT_COLS = ["PARID", "OWNERDESC", "TAXCODE", "USEDESC", "RECORDDATE", "SALEDATE",
                 "CHANGENOTICEADDRESS1", "CHANGENOTICEADDRESS2", "CHANGENOTICEADDRESS3", "CHANGENOTICEADDRESS4"]


def allegheny_snapshots() -> dict[str, pd.DataFrame]:
    """{'2019-08': roll, …}: each archived roll, only the columns owners.py needs (kept as a small file after the first read)."""
    import zipfile
    d = RAW / "owners" / "allegheny" / "snapshots"
    out: dict[str, pd.DataFrame] = {}
    for name, url in ALLEGHENY_SNAPSHOTS.items():
        z = download(url, d / name)
        with zipfile.ZipFile(z) as zf:
            for member in sorted(m for m in zf.namelist() if m.endswith("-assessments.csv")):
                label = member[:7]
                small = d / f"{label}.csv.gz"
                if not small.exists():
                    log(f"  Allegheny County roll of {label} (WPRDC archive)")
                    with zf.open(member) as f:
                        df = pd.read_csv(f, dtype=str, usecols=lambda c: c in SNAPSHOT_COLS, keep_default_na=False, na_values=[""])
                    _whole(df, small, 500_000)
                    df.to_csv(small, index=False, compression="gzip")
                out[label] = pd.read_csv(small, dtype=str, keep_default_na=False, na_values=[""])
    return out
