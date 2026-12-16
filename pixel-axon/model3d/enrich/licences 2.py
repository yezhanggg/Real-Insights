"""L&I business and rental licences per building: counts only, from the City's Carto table `business_licenses`.

    SITE=center-city .venv/bin/python model3d/enrich/licences.py     # writes <work>/enrich/licences.json

Every licence whose point is in the box, or that is filed under one of the buildings' OPA accounts, is joined to a
building by OPA account (the footprint its point is in when the parcel spans several), else by its point (2 m).
Only the licence type, status, dates, rental category and unit count are read: never the licensee's, owner's or
business name, or any address or contact field. The card shows counts, never who holds a licence.
"""

from __future__ import annotations

from collections import Counter, defaultdict

from _lib import CITY_LICENCE, TODAY, Index, carto, carto_box_and_opa, day, write

COLS = ("licensetype, licensestatus, rentalcategory, numberofunits, initialissuedate, mostrecentissuedate, "
        "expirationdate, opa_account_num")
GROUPS = [  # (group, test on the licence type)
    ("rental", lambda t: t == "Rental"),
    ("food", lambda t: t.startswith("Food") or "Sidewalk Cafe" in t),
    ("high_rise", lambda t: t == "High Rise"),
    ("parking", lambda t: "Garage" in t or "Parking" in t),
    ("assembly", lambda t: "Assembly" in t),
    ("vending", lambda t: t.startswith("Vendor")),
]
NOT_HERE = ("Tow Truck", "Dumpster License - Public ROW", "Handbill Distribution")  # vehicles and street use


def group_of(t: str) -> str:
    return next((g for g, f in GROUPS if f(t)), "other")


FIELDS = {
    "active": {"label": "Active licences", "note": "Licences with status Active at the fetch, of every type except tow trucks, public right-of-way dumpsters and handbills (filed at an office address, not used in the building)."},
    "ever": {"label": "Licences on record", "note": "All statuses (active, inactive, expired, closed), same types."},
    "active_by_group": {"label": "Active licences by kind", "note": "rental, food (incl. sidewalk cafes), high_rise (the City's high-rise building licence), parking, assembly (special assembly occupancy), vending, other."},
    "rental_active": {"label": "Active rental licences", "note": "One licence can cover many units."},
    "rental_units": {"label": "Units under active rental licences", "note": "Sum of numberofunits over the active rental licences: units licensed for rent, not units rented."},
    "rental_categories": {"label": "Rental categories (active)", "note": "As filed, e.g. Residential Dwellings, Rooming House/Boarding Home, Hotel."},
    "high_rise_licence": {"label": "Holds a City high-rise licence", "note": "An active 'High Rise' licence (buildings of 75 ft or more, which need one for their fire and life-safety systems)."},
    "latest_issue": {"label": "Most recent licence issued", "note": "Latest mostrecentissuedate among the licences (dates after today, used as placeholders, are left out)."},
}


def main() -> None:
    idx = Index()
    print(f"{idx.n} buildings; fetching licences from Carto ...")
    rows = carto_box_and_opa("business_licenses", COLS, idx)
    stamp = carto("SELECT max(mostrecentissuedate) AS m FROM business_licenses WHERE mostrecentissuedate <= now()")[0]["m"]
    per = defaultdict(list)
    how = Counter()
    for r in rows:
        t = (r.get("licensetype") or "").strip()
        if not t or t in NOT_HERE:
            continue
        b, h = idx.assign(r.get("opa_account_num"), r.get("lon"), r.get("lat"))
        if b is not None:
            per[b].append(r)
            how[h] += 1
    print(f"  attributed {sum(how.values())} licences: {dict(how)}")
    buildings, missing = {}, {}
    for i in range(idx.n):
        rs = per.get(i)
        if not rs:
            missing[str(i)] = "no L&I licence filed under this building's OPA accounts or geocoded inside its footprint"
            continue
        act = [r for r in rs if (r.get("licensestatus") or "") == "Active"]
        rec: dict = {"active": len(act), "ever": len(rs)}
        g = Counter(group_of(r["licensetype"].strip()) for r in act)
        if g:
            rec["active_by_group"] = dict(g.most_common())
        rent = [r for r in act if r["licensetype"].strip() == "Rental"]
        if rent:
            rec["rental_active"] = len(rent)
            units = sum(int(r.get("numberofunits") or 0) for r in rent)
            if units:
                rec["rental_units"] = units
            cats = Counter((r.get("rentalcategory") or "").strip() for r in rent if r.get("rentalcategory"))
            if cats:
                rec["rental_categories"] = [[k, n] for k, n in cats.most_common()]
        if any(r["licensetype"].strip() == "High Rise" for r in act):
            rec["high_rise_licence"] = True
        dates = [day(r.get("mostrecentissuedate")) for r in rs]
        dates = [d for d in dates if d and d <= TODAY.isoformat()]
        if dates:
            rec["latest_issue"] = max(dates)
        buildings[str(i)] = rec
    write("licences", "Business and rental licences (L&I)", {
        "name": "City of Philadelphia, Department of Licenses and Inspections: business licenses (Carto table business_licenses); counts only",
        "url": "https://opendataphilly.org/datasets/licenses-and-inspections-business-licenses/",
        "licence": CITY_LICENCE,
        "vintage": f"licences issued to {day(stamp)}; status as of the fetch",
    }, FIELDS, buildings, missing, idx.n)


if __name__ == "__main__":
    main()
