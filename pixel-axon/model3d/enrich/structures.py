"""FEMA / ORNL USA Structures per building: occupancy class (typology), height and floor area, as a cross-check.

    SITE=center-city .venv/bin/python model3d/enrich/structures.py   # writes <work>/enrich/structures.json

Source: USA Structures (FEMA Geospatial Response Office with Oak Ridge National Laboratory and USGS), the national
inventory of structures over 450 sq ft, each with an occupancy class from the FEMA data standard (residential,
commercial, government, education...), a primary occupancy, a height and footprint area, and the imagery it was
drawn from. Public domain. Read from its public ArcGIS view layer, only the columns in OUT (no address fields).

Join: the USA Structures outline that overlaps the footprint most, covering at least 50 % of the larger of the two
(USA Structures often merges a row or block into one outline; those are not matched to single footprints).
Its occupancy is a classification from land-use and point data, not an inspection; its height comes from lidar or
imagery as SOURCE/VAL_METHOD say. POP_MEDIAN is a modelled night-time population estimate, labelled as such.
"""

from __future__ import annotations

from collections import Counter

import shapely
from shapely.geometry import shape

from _lib import Index, arcgis, day, envelope, to_m, write

URL = "https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/USA_Structures_View/FeatureServer/0/query"
OUT = "BUILD_ID,OCC_CLS,PRIM_OCC,SEC_OCC,HEIGHT,SQMETERS,SOURCE,IMAGE_DATE,VAL_METHOD,PROD_DATE,POP_MEDIAN"

FIELDS = {
    "build_id": {"label": "USA Structures id"},
    "overlap": {"label": "Overlap with the model's footprint", "note": "Intersection over the larger of the two outlines (at least 0.5): outlines that merge a whole row or block are not matched."},
    "occ_cls": {"label": "Occupancy class (FEMA)", "note": "Top-level class of the FEMA Building Occupancy Classification standard (2018)."},
    "prim_occ": {"label": "Primary occupancy (FEMA)"},
    "sec_occ": {"label": "Secondary occupancy (FEMA)"},
    "height": {"label": "Height (USA Structures)", "unit": "m", "note": "As published (HEIGHT); its method is in VAL_METHOD/SOURCE."},
    "height_diff": {"label": "USA Structures height minus the lidar height", "unit": "m", "note": "Derived."},
    "area_m2": {"label": "Footprint area (USA Structures)", "unit": "m²"},
    "source": {"label": "Outline source"},
    "image_date": {"label": "Imagery date of the outline"},
    "pop_median": {"label": "Modelled night-time population", "note": "POP_MEDIAN: an ORNL model estimate (median of a 95 % interval), not a count. Shown as an estimate."},
}


def main() -> None:
    idx = Index()
    print(f"{idx.n} buildings; fetching USA Structures ...")
    fs = arcgis(URL, {"where": "1=1", "outFields": OUT, **envelope(idx)}, page=2000)
    fs = [f for f in fs if f.get("geometry")]
    geoms = [to_m(shape(f["geometry"])) for f in fs]
    tree = shapely.STRtree(geoms)
    prod = Counter(day(f["properties"].get("PROD_DATE")) for f in fs)
    print(f"  {len(fs)} structures; produced {prod.most_common(2)}")
    buildings, missing = {}, {}
    for i in range(idx.n):
        fp = idx.geoms[i]
        best = None
        for j in tree.query(fp, predicate="intersects"):
            j = int(j)
            inter = fp.intersection(geoms[j]).area
            ov = inter / max(fp.area, geoms[j].area, 1e-6)  # of the larger: a block-sized outline over a row is no match
            if ov >= 0.5 and (best is None or inter > best[0]):
                best = (inter, ov, j)
        if not best:
            missing[str(i)] = "no USA Structures outline matches this footprint one to one (USA Structures often draws a row or block as one outline)"
            continue
        _, ov, j = best
        a = fs[j]["properties"]
        rec = {"build_id": a.get("BUILD_ID"), "overlap": round(min(ov, 1.0), 2), "occ_cls": a.get("OCC_CLS"),
               "prim_occ": a.get("PRIM_OCC"), "sec_occ": a.get("SEC_OCC") if a.get("SEC_OCC") not in ("", "Unclassified") else None,
               "source": a.get("SOURCE"), "image_date": day(a.get("IMAGE_DATE"))}
        h = a.get("HEIGHT")
        if h and h > 0:
            rec["height"] = round(h, 1)
            if idx.props[i].get("height_m"):
                rec["height_diff"] = round(h - idx.props[i]["height_m"], 1)
        if a.get("SQMETERS"):
            rec["area_m2"] = round(a["SQMETERS"])
        if a.get("POP_MEDIAN") is not None and a["POP_MEDIAN"] >= 0:
            rec["pop_median"] = round(a["POP_MEDIAN"], 1)
        buildings[str(i)] = {k: v for k, v in rec.items() if v not in (None, "")}
    write("structures", "USA Structures (FEMA)", {
        "name": "FEMA Geospatial Response Office, ORNL and USGS: USA Structures (ArcGIS USA_Structures_View)",
        "url": "https://gis-fema.hub.arcgis.com/pages/usa-structures",
        "licence": "Public domain (U.S. Government work)",
        "vintage": "produced " + ", ".join(f"{d}" for d, _ in prod.most_common(2) if d),
    }, FIELDS, buildings, missing, idx.n)


if __name__ == "__main__":
    main()
