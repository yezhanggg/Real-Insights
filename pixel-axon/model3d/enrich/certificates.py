"""Certificates of occupancy (and zoning variances and denials) per building.

    SITE=center-city .venv/bin/python model3d/enrich/certificates.py   # writes <work>/enrich/certificates.json

Two City sources, both without names:
  - eCLIPSE permit documents (ArcGIS permit_documents, late 2019 on): certificates of occupancy, variances and
    denials, each with its permit number, date and a public link to the PDF;
  - the older Hansen permits (Carto table permits, 2007 to early 2020) filed as type of work CO (certificate of
    occupancy) or TCO (temporary certificate).
Joined to a building by OPA account (the footprint its point is in when a parcel spans several), else by point.
Only the document type, date, permit number, status and link are read (never opa_owner or any address field).
"""

from __future__ import annotations

from collections import Counter, defaultdict

from _lib import CITY_LICENCE, Index, arcgis, carto_box_and_opa, day, envelope, write

DOCS = "https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services/permit_documents/FeatureServer/0/query"
OUT_FIELDS = "documenttype,documentdate,permitnumber,permitstatus,opa_account_num,documentlink"
LINK = "https://eclipse.phila.gov/phillylmsprod/pub/ws/DocumentDownload/download?documentId="

FIELDS = {
    "co": {"label": "Certificates of occupancy", "note": "eCLIPSE certificates of occupancy (2020 on) plus Hansen CO permits (2007 to 2020)."},
    "tco": {"label": "Temporary certificates of occupancy", "note": "Hansen TCO permits, 2007 to 2020 (eCLIPSE files temporary ones as certificates)."},
    "co_first": {"label": "First certificate on record"},
    "co_latest": {"label": "Latest certificate"},
    "co_latest_permit": {"label": "Permit of the latest certificate"},
    "co_latest_doc": {"label": "Latest certificate (PDF)", "note": f"eCLIPSE document: {LINK}<documentId>&hash=<hash>, stored as 'documentId&hash=...'."},
    "variances": {"label": "Zoning variances (documents)", "note": "eCLIPSE variance documents, late 2019 on."},
    "denials": {"label": "Refusals (documents)", "note": "eCLIPSE denial documents (notices of refusal), late 2019 on."},
    "latest_variance": {"label": "Latest variance"},
}


def main() -> None:
    idx = Index()
    print(f"{idx.n} buildings; fetching eCLIPSE permit documents and Hansen CO permits ...")
    docs = arcgis(DOCS, {"where": "1=1", "outFields": OUT_FIELDS, **envelope(idx)})
    opas = idx.opas()
    for k in range(0, len(opas), 200):
        lst = ",".join(f"'{o}'" for o in opas[k:k + 200])
        docs += arcgis(DOCS, {"where": f"opa_account_num IN ({lst})", "outFields": OUT_FIELDS})
    seen, per = set(), defaultdict(list)
    for f in docs:
        a = f["properties"]
        key = (a.get("permitnumber"), a.get("documenttype"), a.get("documentdate"))
        if key in seen:
            continue
        seen.add(key)
        c = (f.get("geometry") or {}).get("coordinates") or [None, None]
        b, _ = idx.assign(a.get("opa_account_num"), c[0], c[1])
        if b is not None:
            per[b].append(("doc", a.get("documenttype"), day(a.get("documentdate")), a.get("permitnumber"), a.get("documentlink")))
    print(f"  {len(seen)} eCLIPSE documents")
    old = carto_box_and_opa("permits", "permitnumber, typeofwork, permitissuedate, opa_account_num", idx,
                            where="typeofwork IN ('CO','TCO')")
    for r in old:
        b, _ = idx.assign(r.get("opa_account_num"), r.get("lon"), r.get("lat"))
        if b is not None:
            per[b].append(("hansen", r["typeofwork"], day(r.get("permitissuedate")), r.get("permitnumber"), None))
    buildings, missing = {}, {}
    newest = ""
    for i in range(idx.n):
        rs = per.get(i)
        if not rs:
            missing[str(i)] = "no certificate of occupancy, variance or refusal filed under this building's OPA accounts or geocoded inside it (2007 on)"
            continue
        cos = [r for r in rs if r[1] in ("Certificate of Occupancy", "CO")]
        rec: dict = {}
        if cos:
            cos.sort(key=lambda r: r[2] or "")
            rec["co"] = len(cos)
            rec["co_first"], rec["co_latest"], rec["co_latest_permit"] = cos[0][2], cos[-1][2], cos[-1][3]
            link = next((r[4] for r in reversed(cos) if r[4]), None)
            if link and link.startswith(LINK):
                rec["co_latest_doc"] = link[len(LINK):]
            newest = max(newest, cos[-1][2] or "")
        n = Counter(r[1] for r in rs)
        if n["TCO"]:
            rec["tco"] = n["TCO"]
        if n["Variance"]:
            rec["variances"] = n["Variance"]
            rec["latest_variance"] = max(r[2] or "" for r in rs if r[1] == "Variance")
        if n["Denial"]:
            rec["denials"] = n["Denial"]
        buildings[str(i)] = rec
    write("certificates", "Certificates of occupancy (L&I)", {
        "name": ("City of Philadelphia, L&I: eCLIPSE permit documents (ArcGIS permit_documents: certificates of occupancy, "
                 "variances, denials) and Hansen permits of type CO/TCO (Carto table permits, 2007 to 2020)"),
        "url": "https://opendataphilly.org/datasets/licenses-and-inspections-permit-documents/",
        "licence": CITY_LICENCE,
        "vintage": f"documents to {newest or 'the fetch'}; Hansen 2007 to March 2020",
    }, FIELDS, buildings, missing, idx.n)


if __name__ == "__main__":
    main()
