"""Stormwater billing per building: the Water Department's parcel gross and impervious area and monthly charge.

    SITE=center-city .venv/bin/python model3d/enrich/pwd.py      # writes <work>/enrich/pwd.json

Source: the Philadelphia Water Department's Stormwater Parcel Viewer map service (pv_data_WM, layer 0 "Parcels"),
the data behind stormwater.phila.gov/parcelviewer. It carries the billing fields the open "PWD Stormwater Billing
Parcels" download leaves out: impervious area, credits and the charge. Only area, billing class, credit and charge
fields are read (never OWNER1/OWNER2 or the address).

Join: each PWD parcel goes to the footprint that covers the most of it (so areas and charges add up across
buildings); a footprint gets the parcels assigned to it. A footprint whose parcel went to a larger footprint is
missing, naming it. Areas are the parcel's (lot), not the building's: a tower and its plaza share one parcel.
"""

from __future__ import annotations

from collections import defaultdict

from shapely.geometry import shape

from _lib import CITY_LICENCE, Index, arcgis, envelope, to_m, write

URL = "https://stormwater.phila.gov/arcgis/rest/services/parcel_viewer/pv_data_WM/MapServer/0/query"
OUT = ("PARCELID,BRT_ID,BILLING_CLASS,GROSS_AREA,IMPERV_AREA,GROSS_CREDIT,IMPERV_CREDIT,NPDES_CREDIT,"
       "FINAL_GROSS,FINAL_IMPERV,PARCEL_CHARGE,METER_CHARGE,FINAL_CHARGE")
MIN_SHARE = 0.05  # a parcel must have at least this share of its area under the footprint to count at all

FIELDS = {
    "parcels": {"label": "PWD parcels", "note": "Water Department billing parcels assigned to this footprint (each parcel to the footprint covering most of it)."},
    "gross_area_sqft": {"label": "Parcel gross area", "unit": "sq ft", "note": "GROSS_AREA, summed: the lot, less public rights of way."},
    "impervious_area_sqft": {"label": "Impervious area", "unit": "sq ft", "note": "IMPERV_AREA, summed: roofs, paving and other hard surfaces measured by PWD from aerial imagery."},
    "impervious_share": {"label": "Impervious share of the lot", "note": "Derived: impervious over gross area."},
    "billing_class": {"label": "Billing class", "note": "As published (e.g. Non-Residential, Condominium, Residential: residential parcels pay a flat stormwater rate)."},
    "credits": {"label": "Stormwater credits", "note": "True when any gross, impervious or NPDES credit is recorded (green infrastructure or managed runoff lowers the charge)."},
    "charge_month": {"label": "Stormwater charge a month", "unit": "USD", "note": "FINAL_CHARGE (else PARCEL_CHARGE), summed: the monthly stormwater charge PWD bills these parcels."},
}


def main() -> None:
    idx = Index()
    print(f"{idx.n} buildings; fetching PWD stormwater parcels ...")
    feats = arcgis(URL, {"where": "1=1", "outFields": OUT, **envelope(idx, pad=0.0002)})
    print(f"  {len(feats)} parcels")
    owner: dict[int, list] = defaultdict(list)
    lost: dict[int, int] = {}
    for f in feats:
        if not f.get("geometry"):
            continue
        g = to_m(shape(f["geometry"]))
        if g.is_empty or g.area <= 0:
            continue
        hits = [(idx.geoms[int(i)].intersection(g).area, int(i)) for i in idx.tree.query(g, predicate="intersects")]
        hits = [(a, i) for a, i in hits if a >= MIN_SHARE * g.area or a >= 0.5 * idx.area[i]]
        if not hits:
            continue
        a, best = max(hits)
        owner[best].append(f["properties"])
        for _, i in hits:
            if i != best:
                lost[i] = best
    buildings, missing = {}, {}
    for i in range(idx.n):
        ps = owner.get(i)
        if not ps:
            missing[str(i)] = (f"its PWD parcel is counted under building {lost[i]} ({idx.props[lost[i]].get('address') or 'the same lot'}), which covers more of it"
                               if i in lost else "no PWD billing parcel under this footprint")
            continue
        num = lambda k: sum(float(p.get(k) or 0) for p in ps)  # noqa: E731
        gross, imp = num("GROSS_AREA"), num("IMPERV_AREA")
        rec: dict = {"parcels": len(ps)}
        if gross > 0:
            rec["gross_area_sqft"] = round(gross)
            rec["impervious_area_sqft"] = round(imp)
            rec["impervious_share"] = round(min(imp / gross, 1.0), 3)
        classes = sorted({(p.get("BILLING_CLASS") or "").strip() for p in ps} - {""})
        if classes:
            rec["billing_class"] = ", ".join(classes)
        if any(float(p.get(k) or 0) > 0 for p in ps for k in ("GROSS_CREDIT", "IMPERV_CREDIT", "NPDES_CREDIT")):
            rec["credits"] = True
        ch = sum(float(p.get("FINAL_CHARGE") or p.get("PARCEL_CHARGE") or 0) for p in ps)
        if ch > 0:
            rec["charge_month"] = round(ch, 2)
        buildings[str(i)] = rec
    write("pwd", "Stormwater (PWD)", {
        "name": "Philadelphia Water Department: Stormwater Parcel Viewer data (map service pv_data_WM, layer Parcels); owner fields not read",
        "url": "https://stormwater.phila.gov/parcelviewer/",
        "licence": CITY_LICENCE,
        "vintage": "billing parcels as of the fetch (PWD updates them with each bill cycle)",
    }, FIELDS, buildings, missing, idx.n)


if __name__ == "__main__":
    main()
