"""Public ownership and City status per building: public-body owners, City facilities, the City's vacancy indicator.

    SITE=center-city .venv/bin/python model3d/enrich/city.py     # writes <work>/enrich/city.json

Three City sources, aggregated per building, with no names of people:
  1. Public-body owner (OPA opa_properties_public.owner_1): each record's owner is matched against the patterns in
     PUBLIC (City of Philadelphia, its authorities, the School District, SEPTA, the Commonwealth, the United
     States...). Only the matched body's label is written, and the share of the building's records and market
     value it owns; an owner that is not a public body is never written, stored or printed (it is dropped as soon as
     it fails the patterns).
  2. City facilities (ArcGIS City_Facilities_pub, Department of Public Property): City-owned or City-leased
     buildings, with the facility's name and use; statues and monuments are left out. Joined by OPA account, else by
     point.
  3. The City's vacant-building indicator (ArcGIS Vacant_Indicators_Bldg, Planning Commission): a building that the
     City's model flags as likely vacant, with its score (build_rank) and update date. Joined by OPA account.
Real-estate tax delinquency is published per account only in a 2023 snapshot with owner names; the current
open data is by census tract, so it is shown with the tract (model3d/enrich/census.py), not per building.
"""

from __future__ import annotations

import re
from collections import defaultdict

from _lib import CITY_LICENCE, Index, arcgis, carto, day, envelope, write

AG = "https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services"
PUBLIC = [  # (label, pattern on OPA owner_1): public bodies only
    ("City of Philadelphia", r"CITY OF PHILA|^PHILA(DELPHIA)? CITY\b|^CITY OF PHILADELPHIA"),
    ("Philadelphia Redevelopment Authority", r"REDEVELOPMENT AUTH"),
    ("Philadelphia Housing Authority", r"HOUSING AUTH"),
    ("Philadelphia Land Bank", r"LAND BANK"),
    ("Philadelphia Authority for Industrial Development", r"AUTHORITY FOR INDUSTRIAL|^PAID$|PHILA AUTH FOR IND"),
    ("Philadelphia Parking Authority", r"PARKING AUTH"),
    ("School District of Philadelphia", r"SCHOOL DIST|BOARD OF EDUCATION|BOARD OF PUBLIC EDUC"),
    ("SEPTA", r"SOUTHEASTERN PA TRANS|SOUTHEASTERN PENNSYLVANIA TRANS|^SEPTA"),
    ("Philadelphia Municipal Authority", r"MUNICIPAL AUTH"),
    ("A Philadelphia municipal body (OPA owner \"PHILA MUNICIPAL\")", r"^PHILA(DELPHIA)? MUNICIPAL"),
    ("Commonwealth of Pennsylvania", r"COMMONWEALTH OF P|COMMONWEALTH OF PA|GENERAL STATE AUTH|STATE PUBLIC SCHOOL"),
    ("United States of America", r"UNITED STATES|^USA$|U S POSTAL|US POSTAL|GENERAL SERVICES ADM"),
    ("Pennsylvania Convention Center Authority", r"CONVENTION CENTER AUTH"),
]
PUBLIC_RE = [(lab, re.compile(p)) for lab, p in PUBLIC]

FIELDS = {
    "public_owner": {"label": "Public-body owner", "note": "OPA owner_1 matched to a public body (City, its authorities, School District, SEPTA, Commonwealth, United States). Owners that are not public bodies are never kept."},
    "public_records": {"label": "OPA records owned by a public body"},
    "public_value_share": {"label": "Share of market value owned by public bodies", "note": "Derived: market value of the public-body records over the building's OPA records."},
    "records": {"label": "OPA records checked"},
    "facility": {"label": "City facility", "note": "Department of Public Property facilities inventory: the facility's name."},
    "facility_type": {"label": "Facility type"},
    "facility_city_owned": {"label": "City-owned (facilities inventory)", "note": "cityowned = Y; N with use 'Lessee' means the City leases space here."},
    "facility_use": {"label": "City's use", "note": "Owned, Lessee, etc., as in the inventory."},
    "facilities": {"label": "City facilities here"},
    "vacant_indicator": {"label": "On the City's vacant-building indicator", "note": "Planning Commission's likely-vacant buildings, from L&I, water and other City records. An indicator, not an inspection."},
    "vacant_score": {"label": "Vacancy indicator score", "note": "build_rank as published (0 to 1; higher = more indicators)."},
    "vacant_updated": {"label": "Indicator updated"},
}


def main() -> None:
    idx = Index()
    opas = idx.opas()
    print(f"{idx.n} buildings, {len(opas)} OPA accounts; checking owners for public bodies ...")
    per: dict[int, list] = defaultdict(list)
    for k in range(0, len(opas), 500):
        lst = ",".join(f"'{o}'" for o in opas[k:k + 500])
        for r in carto(f"SELECT parcel_number, owner_1, market_value FROM opa_properties_public WHERE parcel_number IN ({lst})"):
            owner = (r.pop("owner_1") or "").upper()
            body = next((lab for lab, rx in PUBLIC_RE if rx.search(owner)), None)
            del owner  # the owner itself is never kept
            bs = idx.by_opa.get(str(r["parcel_number"]))
            if bs:  # a lot under several footprints counts once, under the largest
                per[max(bs, key=lambda b: idx.area[b])].append((body, float(r.get("market_value") or 0)))
    stamp = carto("SELECT max(assessment_date) AS m FROM opa_properties_public")[0]["m"]

    fac = arcgis(f"{AG}/City_Facilities_pub/FeatureServer/0/query", {
        "where": "status = 'A'", "outFields": "asset_name,asset_subt1_desc,cityowned,cityuse_desc,opa_id,editdate",
        **envelope(idx)})
    fac_by: dict[int, list] = defaultdict(list)
    for f in fac:
        a = f["properties"]
        if "Statue" in (a.get("asset_subt1_desc") or "") or "Monument" in (a.get("asset_subt1_desc") or ""):
            continue
        c = (f.get("geometry") or {}).get("coordinates") or [None, None]
        b, _ = idx.assign(a.get("opa_id"), c[0], c[1], buffer_m=1.0)
        if b is not None:
            fac_by[b].append(a)
    vac = arcgis(f"{AG}/Vacant_Indicators_Bldg/FeatureServer/0/query", {
        "where": "1=1", "outFields": "opa_id,build_rank,date_update", "returnGeometry": "false", **envelope(idx)})
    vac_by: dict[int, dict] = {}
    vac_date = ""
    for f in vac:
        a = f["properties"]
        vac_date = max(vac_date, day(a.get("date_update")) or "")
        for b in idx.by_opa.get(str(a.get("opa_id")), []):
            if b not in vac_by or (a.get("build_rank") or 0) > (vac_by[b].get("build_rank") or 0):
                vac_by[b] = a
    print(f"  {len(fac)} City facilities in the box, {len(vac)} vacant-indicator buildings")

    buildings, missing = {}, {}
    for i in range(idx.n):
        rec: dict = {}
        rs = per.get(i, [])
        pub = [(b, v) for b, v in rs if b]
        if rs:
            rec["records"] = len(rs)
        if pub:
            bodies = sorted({b for b, _ in pub}, key=lambda b: -sum(v for bb, v in pub if bb == b))
            rec["public_owner"] = bodies
            rec["public_records"] = len(pub)
            tot = sum(v for _, v in rs)
            if tot > 0:
                rec["public_value_share"] = round(sum(v for _, v in pub) / tot, 3)
        fs = fac_by.get(i)
        if fs:
            main = max(fs, key=lambda a: a.get("cityowned") == "Y")
            rec["facility"] = main.get("asset_name")
            rec["facility_type"] = (main.get("asset_subt1_desc") or "").replace("\\", " / ") or None
            rec["facility_city_owned"] = main.get("cityowned") == "Y"
            rec["facility_use"] = main.get("cityuse_desc")
            if len(fs) > 1:
                rec["facilities"] = len(fs)
        v = vac_by.get(i)
        if v:
            rec["vacant_indicator"] = True
            rec["vacant_score"] = round(float(v.get("build_rank") or 0), 2)
            rec["vacant_updated"] = day(v.get("date_update"))
        rec = {k: x for k, x in rec.items() if x is not None}
        if rs or fs or v:
            buildings[str(i)] = rec
        else:
            missing[str(i)] = "no OPA record on this footprint's lot to check, no City facility, not on the vacancy indicator"
    write("city", "Public ownership and City status", {
        "name": ("City of Philadelphia: OPA owner field classified to public bodies only (opa_properties_public); "
                 "Department of Public Property facilities (City_Facilities_pub); Planning Commission vacant-building "
                 "indicator (Vacant_Indicators_Bldg)"),
        "url": "https://opendataphilly.org/datasets/vacant-property-indicators/",
        "licence": CITY_LICENCE,
        "vintage": f"OPA records to {day(stamp)}; vacancy indicator updated {vac_date}; facilities inventory as of the fetch",
    }, FIELDS, buildings, missing, idx.n)


if __name__ == "__main__":
    main()
