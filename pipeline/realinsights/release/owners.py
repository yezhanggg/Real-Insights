"""Ownership and buyers, from county parcel and deed records: Philadelphia (OPA assessments and Real Estate Transfer
Tax deeds) and Allegheny County (WPRDC assessments and sale transactions). The method, with every threshold, is
content/methods/institutional-buyers.md; this module follows it. build_release.py builds it only while that method
is approved, or when named with --draft for a scratch release that is never published.

What it adds to a release (docs/DATA.md):
  table/county/42, table/town/42, table/zip/<z3>, table/tract/<county>
      the ownership fields (content/data/fields.yaml, section "ownership") for the two counties and the towns, ZIPs and
      tracts in them; every other row leaves the fields out, so they read as not loaded
  series/…   yearly sales counts and buyer shares, 2018 to the last full year, then the past 12 months
  owners/<county fips>   the largest institutional owners by residential parcels (Philadelphia: names are on the
      public roll; Allegheny County's open data has no owner names, so its file says so instead)

Run alone for a quick look (no release written):
    python -m realinsights.release.owners          (from pipeline/)
"""
from __future__ import annotations

from collections import Counter, defaultdict
from typing import Any

import geopandas as gpd
import numpy as np
import pandas as pd

from . import owners_fetch as fetch
from .common import RAW, download, log
from .owners_names import Groups, address_key, classify, classify_many, clean, expand_truncated, name_key

METHOD = "institutional-buyers"
COUNTIES = {"42101": "Philadelphia", "42003": "Allegheny County"}
SOURCE = {"42101": "phl_parcels", "42003": "allegheny_parcels"}
TIERS = (10, 100)  # residential parcels held countywide: institutional, large institutional
MIN_PRICE = 1000  # below this a deed is a nominal transfer, not a sale
MIN_BASE = 10  # fewer sales or homes than this: no share at all (small_base); fields.yaml's `base` flags thin data above it
MIN_KNOWN = 75  # Allegheny: % of sales whose buyer type is known; below it the share is left out
SINCE = pd.Timestamp("2021-01-01")
FIRST_YEAR = fetch.FIRST_YEAR
TOP = 25

SALES_12M = ["own_sales_12m", "own_entity_buyer_share_12m", "own_inst_buyer_share_12m", "own_private_buyer_share_12m", "own_sheriff_sales_12m"]
SALES_SINCE = ["own_sales_since2021", "own_entity_buyer_share_since2021", "own_inst_buyer_share_since2021", "own_inst100_buyer_share_since2021"]
STOCK = ["own_parcels_1to4", "own_entity_share_stock", "own_inst_share_stock", "own_inst100_share_stock", "own_absentee_share", "own_out_of_state_share"]
FIELDS = SALES_12M + SALES_SINCE + STOCK
SERIES = ["own_sales_12m", "own_entity_buyer_share_12m", "own_inst_buyer_share_12m", "own_sheriff_sales_12m"]

# Allegheny County use codes: 1–4 unit homes, and the other residential parcels that count toward a portfolio.
ALLEGHENY_ONE4 = {"SINGLE FAMILY", "TWO FAMILY", "THREE FAMILY", "FOUR FAMILY", "TOWNHOUSE", "ROWHOUSE", "CONDOMINIUM"}
# The assessor's sale validity codes that are market sales (a bank's REO sale and a short sale included); the rest are
# family transfers, corrections, quit claims, related companies, government and court transfers.
ALLEGHENY_ARM = {"0", "14", "H", "16", "37", "AA", "DT", "27", "6", "19", "BK", "33", "34"}
ALLEGHENY_NOT_A_TRANSFER = {"CO", "CF", "DC", "ML", "OR", "CJ"}  # corrective, confirmatory, declarations, leases…


# ------------------------------------------------------------------ preparing each county's records
def _window(recorded: pd.Series) -> tuple[pd.Timestamp, pd.Timestamp]:
    """The past 12 months of sales, by sale date. Recordings run until the last month that looks complete (at least 60%
    of the median month of the year before: publishers post the newest weeks late); a deed is recorded a couple of weeks
    after the sale, so the window ends a month before that."""
    m = recorded.dt.to_period("M").value_counts().sort_index()
    m = m[m.index <= pd.Timestamp.today().to_period("M")]
    end = m.index[-1]
    for p in reversed(m.index[-6:]):
        prior = m[(m.index < p) & (m.index >= p - 12)]
        if len(prior) and m[p] >= 0.6 * prior.median():
            end = p
            break
    stop = (end - 1).to_timestamp(how="end").normalize()
    return (stop - pd.DateOffset(years=1) + pd.Timedelta(days=1)).normalize(), stop


def _sale_date(sold: pd.Series, recorded: pd.Series) -> pd.Series:
    """The date on the deed when it is plausible (up to two years before recording), else the recording date."""
    lag = (recorded - sold).dt.days
    return sold.where((lag >= 0) & (lag <= 730), recorded)


def _zip5(z: pd.Series) -> pd.Series:
    return z.fillna("").astype(str).str.replace(r"\D", "", regex=True).str[:5]


def philadelphia(parcels: pd.DataFrame, deeds: pd.DataFrame) -> dict:
    p = parcels.copy()
    p["pid"] = p["parcel_number"].astype(str).str.strip()
    p = p.drop_duplicates("pid").copy()
    cat = p["category_code"].fillna("")
    old, new = p["building_code_description"].fillna(""), p["building_code_description_new"].fillna("")
    big = old.str.contains(r"APTS (?:5-50|51-100|100\+)", regex=True) | new.str.contains(r"MID RISE|HIGH RISE|GARDEN", regex=True)
    p["one4"] = (cat == "1") | ((cat == "2") & ~big)
    p["res"] = cat.isin(["1", "2", "3", "14"])
    o1, o2 = p["owner_1"].map(expand_truncated), p["owner_2"].map(expand_truncated)
    joined = (o1.fillna("") + " " + o2.fillna("")).str.strip()
    p["cls"] = joined.map(classify)
    p["owner"] = joined.map(clean)
    first = o1.map(classify)
    p["nkey"] = np.where(first != "individual", o1.map(name_key), joined.map(name_key))
    unit = p["mailing_address_1"].where(p["mailing_address_1"].fillna("").str.contains(r"\d"), "")
    street = p["mailing_street"].fillna(p["mailing_address_1"])
    p["akey"] = [address_key(f"{s} {u}" if u else s, z) for s, u, z in zip(street, unit.fillna(""), p["mailing_zip"])]
    z = _zip5(p["mailing_zip"])
    st = p["mailing_city_state"].fillna("").str.strip().str[-2:]
    has = street.notna() & (z.str.len() == 5)
    p["mail_out"] = np.where(has, (~z.str.startswith("191")).astype(float), np.nan)
    p["mail_oos"] = np.where(st.str.len() == 2, (st != "PA").astype(float), np.nan)
    p["lat"], p["lon"] = pd.to_numeric(p["lat"], errors="coerce"), pd.to_numeric(p["lon"], errors="coerce")

    # Deeds: matched to a parcel by OPA account, else by address (with the condo unit).
    d = deeds.copy()
    d["rec"] = pd.to_datetime(d["recording_date"].str[:10], errors="coerce")
    d["date"] = _sale_date(pd.to_datetime(d["document_date"].str[:10], errors="coerce"), d["rec"])
    d = d[d["date"] >= pd.Timestamp(f"{FIRST_YEAR}-01-01")]
    d["kind"] = np.select([d["document_type"] == "DEED", d["document_type"] == "SHERIFF'S DEED"], ["deed", "sheriff"], "other")
    d = d[d["kind"] != "other"].copy()
    addr = lambda s: s.fillna("").map(clean).str.replace(r"\b(?:UNIT|APT|STE)\b", " ", regex=True).str.replace(r"\s+", " ", regex=True).str.strip()
    loc = addr(p["location"].fillna("") + " " + p["unit"].fillna(""))
    one = loc[~loc.duplicated(keep=False) & (loc != "")]
    by_addr = dict(zip(one, p.loc[one.index, "pid"]))
    acct = d["opa_account_num"].fillna("").str.strip()
    known = set(p["pid"])
    d["pid"] = np.where(acct.isin(known), acct, addr(d["street_address"]).map(by_addr))
    matched = d["pid"].notna()
    log(f"    Philadelphia deeds since {FIRST_YEAR}: {len(d):,} deeds and sheriff's deeds, {matched.mean():.1%} matched to a parcel")
    d = d[matched].drop_duplicates(["document_id", "pid"])
    price = pd.to_numeric(d["total_consideration"], errors="coerce")
    fmv = pd.to_numeric(d["fair_market_value"], errors="coerce")
    rel = [_related(a, b, x, f) for a, b, x, f in zip(d["grantors"], d["grantees"], price, fmv)]
    arm = (d["kind"] == "deed") & (price >= MIN_PRICE) & ~np.array(rel, dtype=bool)
    d["kind"] = np.where(d["kind"] == "sheriff", "sheriff", np.where(arm, "arm", "nominal"))
    buyer = d["grantees"].map(classify_many)
    d["cls"] = buyer.map(lambda t: t[0])
    d["nkey"] = [name_key(w) if c == "entity" else None for c, w in buyer]
    d = d[d["kind"] != "nominal"]

    # Owner groups: entity names, linked when they share a mailing address (see link_addresses).
    g = Groups()
    ent = p[p["cls"] == "entity"]
    for n in ent["nkey"]:
        g.find("n:" + n)
    for n, a in link_addresses(ent):
        g.union("n:" + n, "a:" + a)
    for n in d["nkey"].dropna():
        g.find("n:" + n)
    p["grp"] = [g.find("n:" + n) if c == "entity" else None for c, n in zip(p["cls"], p["nkey"])]
    d["grp"] = [g.find("n:" + n) if isinstance(n, str) else None for n in d["nkey"]]
    # A company that bought a parcel and still owns it is the same owner, whatever spelling the deed used.
    latest = d["date"].values >= d["pid"].map(d.groupby("pid")["date"].max()).values
    owner_grp = d["pid"].map(p.set_index("pid")["grp"])
    d["grp"] = np.where(latest & (d["cls"] == "entity") & owner_grp.notna(), owner_grp, d["grp"])
    holds = p[p["res"] & p["grp"].notna()].groupby("grp").size()
    res_pid = set(p.loc[p["res"], "pid"])
    bought = d[d["grp"].notna() & d["pid"].isin(res_pid)].drop_duplicates(["grp", "pid"]).groupby("grp").size()
    size = pd.concat([holds, bought], axis=1).fillna(0).max(axis=1)
    names = Counter()
    for grp, owner in zip(p["grp"], p["owner"]):
        if grp:
            names[(grp, owner)] += 1
    roll = pd.Timestamp.today().strftime("%Y-%m")
    return _finish("42101", p, d, size, names=names, nkeys=p[p["grp"].notna()].groupby("grp")["nkey"].nunique(), roll=roll)


SERVICE_NAMES = 25  # owner names sharing one mailing address before it reads as a service address…
SERVICE_PER_NAME = 10  # …unless those owners hold this many parcels each on average (one investor's series of LLCs)


def link_addresses(ent: pd.DataFrame) -> list[tuple[str, str]]:
    """(name key, address key) pairs that link owner names into one group. Each name links only through its own main
    mailing address (the one on most of its parcels), so groups don't chain from address to address; and an address
    that is the main address of more than SERVICE_NAMES names, holding fewer than SERVICE_PER_NAME parcels per name,
    is an agent's, accountant's or manager's office and links nobody."""
    e = ent[ent["akey"].notna()]
    if e.empty:
        return []
    pairs = e.groupby(["nkey", "akey"]).size().reset_index(name="n")
    main = pairs.sort_values(["nkey", "n", "akey"], ascending=[True, False, True]).drop_duplicates("nkey")
    main["held"] = main["nkey"].map(e.groupby("nkey").size())
    by = main.groupby("akey").agg(names=("nkey", "size"), held=("held", "sum"))
    ok = by[(by["names"] <= SERVICE_NAMES) | (by["held"] / by["names"] >= SERVICE_PER_NAME)].index
    main = main[main["akey"].isin(ok)]
    return list(zip(main["nkey"], main["akey"]))


def _surnames(names: list[str]) -> set[str]:
    return {n.split()[0] for n in names if classify(n) == "individual" and n.split() and len(n.split()[0]) > 2}


def _related(grantors: Any, grantees: Any, price: float, fmv: float) -> bool:
    """A transfer between related parties: a name on both sides (or one company name in two legal forms), or people
    sharing a surname at under half the assessed value."""
    a = [clean(x) for x in str(grantors or "").split(";") if x.strip()]
    b = [clean(x) for x in str(grantees or "").split(";") if x.strip()]
    if not a or not b:
        return False
    if set(a) & set(b) or ({name_key(x) for x in a} & {name_key(x) for x in b}):
        return True
    low = not (fmv and fmv > 0) or (price == price and price < 0.5 * fmv)
    return bool(low and _surnames(a) & _surnames(b))


def _allegheny_owner(df: pd.DataFrame) -> pd.DataFrame:
    """pid, the owner type (from the county's owner class and tax status), the mailing-address key, and whether the
    parcel is a 1–4 unit home or residential, for the current roll or an archived one."""
    out = pd.DataFrame({"pid": df["PARID"].astype(str).str.strip()}, index=df.index)
    use = df["USEDESC"].fillna("").str.strip()
    out["one4"] = use.isin(ALLEGHENY_ONE4)
    out["res"] = out["one4"] | use.str.startswith("APART") | (use == "OFFICE/APARTMENTS OVER")
    owner = df["OWNERDESC"].fillna("")
    a1, a2 = df["CHANGENOTICEADDRESS1"].fillna("").str.strip(), df["CHANGENOTICEADDRESS2"].fillna("").str.strip()
    public_addr = a2.str.contains("CITY-COUNTY BUILDING")
    out["cls"] = np.select([owner.str.startswith("REGULAR"), owner.str.startswith("CORP") & ((df["TAXCODE"] == "E") | public_addr), owner.str.startswith("CORP")],
                           ["individual", "public", "entity"], "unknown")
    line = np.where(a2.str.contains(r"\d") & ~public_addr, a1 + " " + a2, a1)
    out["akey"] = [address_key(x, z) for x, z in zip(line, df["CHANGENOTICEADDRESS4"])]
    grp = np.where(out["akey"].notna(), "a:" + out["akey"].fillna(""), "p:" + out["pid"])
    out["grp"] = pd.Series(grp, index=df.index).where(out["cls"] == "entity", None)
    out["rec"] = pd.to_datetime(df["RECORDDATE"], errors="coerce", format="mixed")
    out["sold"] = pd.to_datetime(df["SALEDATE"], errors="coerce", format="mixed")
    return out.drop_duplicates("pid")


def allegheny(parcels: pd.DataFrame, sales: pd.DataFrame, points: pd.DataFrame, rolls: dict[str, pd.DataFrame] | None = None) -> dict:
    p = parcels.copy()
    p["pid"] = p["PARID"].astype(str).str.strip()
    p = p.drop_duplicates("pid").copy()
    own = _allegheny_owner(p).set_index("pid")
    for k in ("one4", "res", "cls", "akey", "grp"):
        p[k] = p["pid"].map(own[k])
    z = _zip5(p["CHANGENOTICEADDRESS4"])
    st = p["CHANGENOTICEADDRESS3"].fillna("").str.strip().str[-2:]
    inside = _county_zips("42003")
    zctas = _county_zips(None)
    out = np.where(z.isin(inside) | z.str.startswith("152"), 0.0, np.where(z.isin(zctas) | ((st.str.len() == 2) & (st != "PA")), 1.0, np.nan))
    p["mail_out"] = np.where(z.str.len() == 5, out, np.nan)
    p["mail_oos"] = np.where(st.str.len() == 2, (st != "PA").astype(float), np.nan)
    pts = points.drop_duplicates("PARID").set_index("PARID")
    p["lat"], p["lon"] = p["pid"].map(pts["LAT"]), p["pid"].map(pts["LON"])

    s = sales.copy()
    s["pid"] = s["PARID"].astype(str).str.strip()
    s["rec"] = pd.to_datetime(s["RECORDDATE"], errors="coerce")
    s = s[s["rec"].notna()]
    s["sold"] = pd.to_datetime(s["SALEDATE"], errors="coerce")
    s["date"] = _sale_date(s["sold"], s["rec"])
    transfers = s[~s["INSTRTYP"].isin(ALLEGHENY_NOT_A_TRANSFER) & (s["SALECODE"] != "99")]
    last = transfers.groupby("pid")["rec"].max()
    s = s[s["date"] >= pd.Timestamp(f"{FIRST_YEAR}-01-01")].drop_duplicates(["pid", "date", "SALECODE", "INSTRTYP"])
    price = pd.to_numeric(s["PRICE"], errors="coerce")
    sheriff = (s["SALECODE"] == "1") | (s["INSTRTYP"] == "SD")
    arm = s["SALECODE"].isin(ALLEGHENY_ARM) & (price >= MIN_PRICE) & ~s["INSTRTYP"].isin(ALLEGHENY_NOT_A_TRANSFER | {"QC"}) & ~sheriff
    s["kind"] = np.select([sheriff, arm], ["sheriff", "arm"], "nominal")
    s = s[s["kind"] != "nominal"].drop_duplicates(["pid", "date", "kind"]).reset_index(drop=True)

    # No buyer names. A sale's buyer is the owner on the first roll that records that sale (its recording or sale date
    # as the parcel's latest): the archived monthly rolls of 2019–2020 first, then today's. Failing that, today's owner
    # where the parcel has not changed hands since.
    s["cls"], s["grp"], s["typed_by"] = "unknown", None, None
    archived = {k: _allegheny_owner(v) for k, v in sorted((rolls or {}).items())}
    for label, r in [*archived.items(), ("current", _allegheny_owner(p))]:
        todo = s["cls"] == "unknown"
        if not todo.any():
            break
        m = s.loc[todo, ["pid", "rec", "sold"]].reset_index().merge(r[["pid", "rec", "sold", "cls", "grp"]], on="pid", suffixes=("", "_r"))
        hit = m[(m["rec"] == m["rec_r"]) | (m["sold"].notna() & (m["sold"] == m["sold_r"]))].drop_duplicates("index").set_index("index")
        s.loc[hit.index, "cls"] = hit["cls"]
        s.loc[hit.index, "grp"] = hit["grp"]
        s.loc[hit.index, "typed_by"] = label
    latest = s["rec"].values >= s["pid"].map(last).fillna(pd.Timestamp("1900-01-01")).values
    rest = (s["cls"] == "unknown") & latest
    cur = p.set_index("pid")
    s.loc[rest, "cls"] = s.loc[rest, "pid"].map(cur["cls"]).fillna("unknown")
    s.loc[rest, "grp"] = s.loc[rest, "pid"].map(cur["grp"])
    s.loc[rest, "typed_by"] = "current"
    s["cls"] = s["cls"].fillna("unknown")
    s["grp"] = s["grp"].where(s["cls"] == "entity", None)
    arm_s = s[s["kind"] == "arm"]
    log("    Allegheny County buyer types: " + ", ".join(f"{y}: {(g['cls'] != 'unknown').mean():.0%}" for y, g in arm_s.groupby(arm_s["date"].dt.year))
        + f" (archived rolls typed {int(arm_s['typed_by'].isin(list(archived)).sum()):,} sales)")
    # A group's size: the most residential parcels it held on any roll, today's or an archived one.
    held = [p[p["res"] & p["grp"].notna()].groupby("grp").size()] + [r[r["res"] & r["grp"].notna()].groupby("grp").size() for r in archived.values()]
    size = pd.concat(held, axis=1).fillna(0).max(axis=1).astype(float)
    roll = str(p["ASOFDATE"].dropna().max())[:7] if "ASOFDATE" in p else pd.Timestamp.today().strftime("%Y-%m")
    return _finish("42003", p, s, size, names=None, nkeys=None, roll=roll)


def _county_zips(county: str | None) -> set[str]:
    """ZCTAs with at least half their land in the county (every ZCTA when county is None), from the 2020 Census
    ZCTA–county relationship file the release already uses."""
    from .geo import ZCTA_COUNTY
    rel = pd.read_csv(download(ZCTA_COUNTY, RAW / "rel" / "zcta_county.txt"), sep="|", dtype=str)
    rel = rel[rel["GEOID_ZCTA5_20"].notna()].copy()
    if county is None:
        return set(rel["GEOID_ZCTA5_20"])
    for c in ("AREALAND_PART", "AREALAND_ZCTA5_20"):
        rel[c] = pd.to_numeric(rel[c], errors="coerce").fillna(0)
    r = rel[(rel["GEOID_COUNTY_20"] == county) & (rel["AREALAND_PART"] >= 0.5 * rel["AREALAND_ZCTA5_20"])]
    return set(r["GEOID_ZCTA5_20"])


def _finish(fips: str, p: pd.DataFrame, s: pd.DataFrame, size: pd.Series, names, nkeys, roll: str) -> dict:
    tier = size.map(lambda n: 2 if n >= TIERS[1] else 1 if n >= TIERS[0] else 0)
    p["tier"] = p["grp"].map(tier).fillna(0).astype(int)
    s["tier"] = s["grp"].map(tier).fillna(0).astype(int)
    one4 = set(p.loc[p["one4"], "pid"])
    s["one4"] = s["pid"].isin(one4)
    start, end = _window(s["rec"])
    out = {"fips": fips, "parcels": p, "sales": s, "size": size, "tier": tier, "names": names, "nkeys": nkeys, "roll": roll,
           "start": start, "end": end}
    log(f"    {COUNTIES[fips]}: {len(p):,} parcels ({p['one4'].sum():,} homes in 1–4 unit buildings), {int((s['kind'] == 'arm').sum()):,} market sales "
        f"and {int((s['kind'] == 'sheriff').sum()):,} sheriff's sales since {FIRST_YEAR}; past 12 months {start:%Y-%m-%d} to {end:%Y-%m-%d}; "
        f"{int((tier >= 1).sum()):,} institutional owner groups (≥ {TIERS[0]}), {int((tier >= 2).sum()):,} with ≥ {TIERS[1]}")
    return out


# ------------------------------------------------------------------ places: tract, ZIP, town, county
def place_columns(c: dict, towns: pd.DataFrame | None) -> pd.DataFrame:
    """Each parcel's tract, ZIP (ZCTA) and towns, by its point. A parcel with no point counts only countywide."""
    from .geo import shapes
    p = c["parcels"]
    ok = p["lat"].notna() & p["lon"].notna()
    pts = gpd.GeoDataFrame({"pid": p.loc[ok, "pid"].values}, geometry=gpd.points_from_xy(p.loc[ok, "lon"], p.loc[ok, "lat"]), crs="EPSG:4326")

    def join(polys: gpd.GeoDataFrame, key: str) -> pd.Series:
        j = gpd.sjoin(pts, polys[[key, "geometry"]].to_crs("EPSG:4326"), how="left", predicate="within")
        j = j[~j.index.duplicated(keep="first")]
        return pd.Series(j[key].values, index=j["pid"].values)

    st = c["fips"][:2]
    tr = shapes("tract", area=st)
    cols = pd.DataFrame(index=p["pid"].values)
    cols["tract"] = join(tr[tr["GEOID"].str[:5] == c["fips"]], "GEOID")
    zc = shapes("zcta520", year=2020)
    zc = zc.rename(columns={"ZCTA5CE20": "ZCTA"}) if "ZCTA5CE20" in zc else zc.rename(columns={"GEOID20": "ZCTA"})
    cols["zip"] = join(zc.cx[-81:-74.5, 39.5:41.5], "ZCTA")
    cols["town"] = None
    cols["town2"] = None
    if towns is not None:
        mine = towns[towns["county"] == f"county/{c['fips']}"]
        place_tok = dict(zip(mine.loc[mine["acs"] == "place", "GEOID"], mine.loc[mine["acs"] == "place", "token"]))
        cs_tok = dict(zip(mine.loc[mine["acs"] != "place", "GEOID"], mine.loc[mine["acs"] != "place", "token"]))
        pl = shapes("place")
        pl = pl[pl["GEOID"].isin(place_tok)]
        cs = shapes("cousub")
        cs = cs[cs["GEOID"].isin(cs_tok)]
        cols["town"] = join(pl, "GEOID").map(place_tok) if len(pl) else None
        cols["town2"] = join(cs, "GEOID").map(cs_tok) if len(cs) else None
    log(f"    {COUNTIES[c['fips']]}: {ok.mean():.2%} of parcels have a point; {cols['tract'].notna().mean():.2%} fall in a tract")
    return cols


def _shares(df: pd.DataFrame, by: str) -> pd.DataFrame:
    """Per area: counts and shares for the parcels (or sales) in df, grouped by column `by`."""
    known = df["cls"] != "unknown"
    t = pd.DataFrame({
        "n": df.groupby(by).size(),
        "known": known.groupby(df[by]).sum(),
        "entity": (df["cls"] == "entity").groupby(df[by]).sum(),
        "inst": ((df["cls"] == "entity") & (df["tier"] >= 1)).groupby(df[by]).sum(),
        "inst100": ((df["cls"] == "entity") & (df["tier"] >= 2)).groupby(df[by]).sum(),
        "private": ((df["cls"] == "individual") | ((df["cls"] == "entity") & (df["tier"] == 0))).groupby(df[by]).sum(),
    })
    return t.fillna(0)


def _pct(a: float, b: float) -> float | None:
    return round(100 * a / b, 1) if b else None


class Ownership:
    """Computes every ownership value for the covered places, then adds them to release files as the build writes
    them (Builder.put calls augment)."""

    def __init__(self, towns: pd.DataFrame | None, only: set[str] | None):
        self.counties: dict[str, dict] = {}
        log("ownership and buyers (county parcel and deed records)")
        if only is None or "42" in only:
            self.counties["42101"] = philadelphia(*fetch.philadelphia())
            self.counties["42003"] = allegheny(*fetch.allegheny(), rolls=fetch.allegheny_snapshots())
        self.values: dict[str, dict] = {}
        self.series: dict[str, dict] = {}
        ends = [c["end"] for c in self.counties.values()]
        self.years = [str(y) for y in range(FIRST_YEAR, min((e.year if e.month == 12 else e.year - 1) for e in ends) + 1)] if ends else []
        self.labels = self.years + ["Past 12 months"]
        self.written: set[str] = set()
        self.cover = self._zip_cover()
        for fips, c in self.counties.items():
            self._compute(fips, c, place_columns(c, towns))

    # ---------------------------------------------------------------- values
    def prov(self, fips: str) -> dict[str, dict[str, str]]:
        c = self.counties[fips]
        w12 = f"{c['start']:%Y-%m} to {c['end']:%Y-%m}"
        since = f"{SINCE:%Y-%m} to {c['end']:%Y-%m}"
        src = SOURCE[fips]
        return {**{f: {"source": src, "vintage": w12} for f in SALES_12M}, **{f: {"source": src, "vintage": since} for f in SALES_SINCE},
                **{f: {"source": src, "vintage": c["roll"]} for f in STOCK}}

    def joint(self) -> dict[str, dict[str, str]]:
        """Provenance for a file that holds both counties' places: computed from each county's records, both windows."""
        return {f: {"source": "derived", "vintage": "; ".join(f"{COUNTIES[c]} {self.prov(c)[f]['vintage']}" for c in self.counties)} for f in FIELDS}

    def _zip_cover(self) -> dict[str, dict[str, float]]:
        """For each ZCTA: the share of its land in each covered county."""
        from .geo import ZCTA_COUNTY
        rel = pd.read_csv(download(ZCTA_COUNTY, RAW / "rel" / "zcta_county.txt"), sep="|", dtype=str)
        rel = rel[rel["GEOID_ZCTA5_20"].notna() & rel["GEOID_COUNTY_20"].isin(COUNTIES)].copy()
        for k in ("AREALAND_PART", "AREALAND_ZCTA5_20"):
            rel[k] = pd.to_numeric(rel[k], errors="coerce").fillna(0)
        out: dict[str, dict[str, float]] = defaultdict(dict)
        for z, cty, part, whole in zip(rel["GEOID_ZCTA5_20"], rel["GEOID_COUNTY_20"], rel["AREALAND_PART"], rel["AREALAND_ZCTA5_20"]):
            if whole > 0:
                out[z][cty] = part / whole
        return out

    def _compute(self, fips: str, c: dict, cols: pd.DataFrame) -> None:
        p, s = c["parcels"].copy(), c["sales"].copy()
        for k in ("tract", "zip", "town", "town2"):
            p[k] = p["pid"].map(cols[k])
        p["tract"] = np.where(p["tract"].notna(), "tract/" + p["tract"].astype(str), None)
        p["zip"] = np.where(p["zip"].notna(), "zip/" + p["zip"].astype(str), None)
        p["county"] = f"county/{fips}"
        if fips == "42101":
            p["town"] = "pa/philadelphia"
        s = s.merge(p[["pid", "county", "town", "town2", "zip", "tract"]], on="pid", how="left")
        stock = p[p["one4"]]
        arm = s[(s["kind"] == "arm") & s["one4"]]
        sheriff = s[(s["kind"] == "sheriff") & s["one4"]]
        w12 = (arm["date"] >= c["start"]) & (arm["date"] <= c["end"])
        sh12 = (sheriff["date"] >= c["start"]) & (sheriff["date"] <= c["end"])
        since = (arm["date"] >= SINCE) & (arm["date"] <= c["end"])
        prov = self.prov(fips)
        for by in ("county", "town", "town2", "zip", "tract"):
            if p[by].isna().all():
                continue
            st = _shares(stock, by)
            out_n, mail_n = stock.groupby(by)["mail_out"].sum(), stock.groupby(by)["mail_out"].count()
            oos_n, oos_d = stock.groupby(by)["mail_oos"].sum(), stock.groupby(by)["mail_oos"].count()
            a12, asi = _shares(arm[w12], by), _shares(arm[since], by)
            sh = sheriff[sh12].groupby(by).size()
            years = {y: _shares(arm[arm["date"].dt.year == int(y)], by) for y in self.years}
            shy = {y: sheriff[sheriff["date"].dt.year == int(y)].groupby(by).size() for y in self.years}
            for tok in st.index.union(a12.index):
                if not isinstance(tok, str):
                    continue
                if by == "zip":
                    land = self.cover.get(tok.split("/")[1], {}).get(fips, 0)
                    if land < 0.5:
                        continue  # mostly outside the county: its figure would describe a sliver
                row = self._row(fips, tok, st, a12, asi, sh, mail_n, out_n, oos_d, oos_n)
                if by == "zip" and land < 0.995:
                    note = f"Covers the part of this ZIP in {COUNTIES[fips]} ({land:.0%} of its land)."
                    for f in FIELDS:
                        if row["v"].get(f) is not None:
                            row["x"][f] = (row["x"].get(f, "") + " " + note).strip()
                row["s"] = prov
                self.values[tok] = row
                self.series[tok] = self._series(fips, tok, years, shy, a12, sh)
        log(f"    {COUNTIES[fips]}: values for {len([t for t in self.values if self.values[t]['fips'] == fips]):,} places")

    def _row(self, fips: str, tok: str, st, a12, asi, sh, mail_n, out_n, oos_d, oos_n) -> dict:
        v: dict[str, Any] = {}
        m: dict[str, str] = {}
        x: dict[str, str] = {}
        g = lambda t, k: float(t.at[tok, k]) if tok in t.index else 0.0

        def share(fid: str, num: float, den: float, total: float | None = None) -> None:
            if den < MIN_BASE:
                v[fid], m[fid] = None, "small_base"
                return
            if total is not None and fips == "42003":
                known = 100 * den / total if total else 0
                if known < MIN_KNOWN:
                    v[fid], m[fid] = None, "no_figure"
                    x[fid] = (f"Allegheny County publishes no buyer names, so a buyer's type comes from the owner on the first county roll that records "
                              f"the sale; that is known for only {known:.0f}% of these sales, too few to report.")
                    return
                if known < 95:
                    x[fid] = (f"Buyer type known for {known:.0f}% of these sales: Allegheny County publishes no buyer names, so it is the owner on the "
                              f"first county roll that records the sale (archived 2019–2020 rolls, then today's).")
            v[fid] = _pct(num, den)

        n12, k12 = g(a12, "n"), g(a12, "known")
        v["own_sales_12m"] = int(n12)
        share("own_entity_buyer_share_12m", g(a12, "entity"), k12, n12)
        share("own_inst_buyer_share_12m", g(a12, "inst"), k12, n12)
        share("own_private_buyer_share_12m", g(a12, "private"), k12, n12)
        v["own_sheriff_sales_12m"] = int(sh.get(tok, 0))
        ns, ks = g(asi, "n"), g(asi, "known")
        v["own_sales_since2021"] = int(ns)
        share("own_entity_buyer_share_since2021", g(asi, "entity"), ks, ns)
        share("own_inst_buyer_share_since2021", g(asi, "inst"), ks, ns)
        share("own_inst100_buyer_share_since2021", g(asi, "inst100"), ks, ns)
        v["own_parcels_1to4"] = int(g(st, "n"))
        kst = g(st, "known")
        share("own_entity_share_stock", g(st, "entity"), kst)
        share("own_inst_share_stock", g(st, "inst"), kst)
        share("own_inst100_share_stock", g(st, "inst100"), kst)
        share("own_absentee_share", float(out_n.get(tok, 0)), float(mail_n.get(tok, 0)))
        share("own_out_of_state_share", float(oos_n.get(tok, 0)), float(oos_d.get(tok, 0)))
        return {"fips": fips, "v": v, "m": m, "x": x}

    def _series(self, fips: str, tok: str, years: dict, shy: dict, a12, sh) -> dict[str, list]:
        out: dict[str, list] = {f: [] for f in SERIES}
        for y in self.years + ["12m"]:
            t = years[y] if y != "12m" else a12
            n = float(t.at[tok, "n"]) if tok in t.index else 0.0
            k = float(t.at[tok, "known"]) if tok in t.index else 0.0
            ok = k >= MIN_BASE and (fips != "42003" or (n and 100 * k / n >= MIN_KNOWN))
            out["own_sales_12m"].append(int(n))
            out["own_entity_buyer_share_12m"].append(_pct(float(t.at[tok, "entity"]), k) if ok else None)
            out["own_inst_buyer_share_12m"].append(_pct(float(t.at[tok, "inst"]), k) if ok else None)
            out["own_sheriff_sales_12m"].append(int((shy[y] if y != "12m" else sh).get(tok, 0)))
        return out

    # ---------------------------------------------------------------- the top owners
    def top(self, fips: str) -> dict:
        c = self.counties[fips]
        base = {"county": f"county/{fips}", "source": SOURCE[fips], "vintage": c["roll"], "tiers": list(TIERS)}
        p, s = c["parcels"], c["sales"]
        inst = c["size"][c["tier"] >= 1]
        summary = {"groups": int(len(inst)), "groups_100": int((c["tier"] >= 2).sum()),
                   "parcels": int(p[p["res"] & (p["tier"] >= 1)].shape[0])}
        if c["names"] is None:
            return {**base, "lists": {}, "summary": summary,
                    "notes": ["Allegheny County's open property data leaves out owner names (County Ordinance 3478-07), so its institutional owners "
                              "are grouped by shared mailing address and are not named."]}
        arm = s[(s["kind"] == "arm") & s["one4"]]
        b12 = arm[(arm["date"] >= c["start"]) & (arm["date"] <= c["end"])].groupby("grp").size()
        bsi = arm[(arm["date"] >= SINCE)].groupby("grp").size()
        res = p[p["res"] & p["grp"].notna()]
        holds = res.groupby("grp").size()
        homes = res[res["one4"]].groupby("grp").size()
        label: dict[str, tuple[int, str]] = {}
        for (grp, owner), n in c["names"].items():
            if grp in inst.index and (grp not in label or n > label[grp][0]):
                label[grp] = (n, owner)
        rows = []
        for grp in holds[holds.index.isin(inst.index)].sort_values(ascending=False).index:
            if len(rows) == TOP:
                break
            name = label.get(grp, (0, grp.split(":", 1)[1]))[1]
            # Companies only: a name that reads as a person's is never listed, whatever group it landed in.
            if classify(name) != "entity":
                continue
            rows.append({"name": name, "kind": "company", "parcels": int(holds[grp]), "homes_1to4": int(homes.get(grp, 0)),
                         "names": int(c["nkeys"].get(grp, 1)), "bought_12m": int(b12.get(grp, 0)), "bought_since2021": int(bsi.get(grp, 0)),
                         "tier": int(c["tier"][grp])})
        towns = ["pa/philadelphia"] if fips == "42101" else []
        lists = {f"county/{fips}": rows, **{t: rows for t in towns}}
        return {**base, "window": f"{c['start']:%Y-%m} to {c['end']:%Y-%m}", "since": f"{SINCE:%Y-%m} to {c['end']:%Y-%m}", "lists": lists, "summary": summary,
                "notes": ["Owners are grouped when their names match apart from legal form (LLC, Inc., LP) or they share a mailing address; "
                          "a group's name is the one on most of its parcels.",
                          "Parcels: residential parcels on the current roll (1–4 unit homes, apartment buildings, homes over shops). "
                          "Bought: market sales of 1–4 unit homes, by recording date."]}

    # ---------------------------------------------------------------- adding them to release files
    def augment(self, key: str, obj: Any) -> list[tuple[str, Any]]:
        """Adds ownership values to one release file before it is written; returns other files to write with it."""
        extra: list[tuple[str, Any]] = []
        if key.startswith("table/") and isinstance(obj, dict) and "rows" in obj:
            fields = obj.setdefault("fields", {})
            here = [r for r in obj["rows"] if r["t"] in self.values]
            # One county's places: its provenance once for the file. Both counties' (the Pennsylvania county and town
            # files): both windows for the file, and each row names its own.
            from_ = {self.values[r["t"]]["fips"] for r in here}
            one = next(iter(from_)) if len(from_) == 1 else None
            for f in FIELDS:
                fields.pop(f, None)
            if one:
                fields.update(self.prov(one))
            elif from_:
                fields.update(self.joint())
            for r in obj["rows"]:
                got = self.values.get(r["t"])
                for f in FIELDS:
                    r["v"].pop(f, None)
                    r.get("m", {}).pop(f, None)
                    r.get("x", {}).pop(f, None)
                    r.get("s", {}).pop(f, None)
                if got:
                    r["v"].update(got["v"])
                    if got["m"]:
                        r.setdefault("m", {}).update(got["m"])
                    if got["x"]:
                        r.setdefault("x", {}).update(got["x"])
                    if not one:
                        r.setdefault("s", {}).update(got["s"])
                for k in ("m", "x", "s"):
                    if k in r and not r[k]:
                        del r[k]
            if here and (key.startswith("table/tract/") or key.startswith("table/zip/")):
                # The build writes no history for tracts and ZIPs: this writes theirs (merged if the build ever does).
                skey = key.replace("table/", "series/", 1)
                if skey not in self.written:
                    extra.append((skey, self._series_obj(skey, obj)))
        elif key.startswith("series/") and isinstance(obj, dict):
            self._merge_series(obj, key)
        elif key.startswith("screen/") and isinstance(obj, dict) and self.counties:
            # One provenance per screen file: both counties' windows.
            j = self.joint()
            for f in FIELDS:
                if f in obj.get("prov", {}):
                    obj["prov"][f] = j[f]
        elif key == "release":
            obj.setdefault("vintages", {}).update({SOURCE[f]: c["roll"] for f, c in self.counties.items()})
            for fips in self.counties:
                extra.append((f"owners/{fips}", {"release": obj.get("id"), **self.top(fips)}))
        return extra

    def _series_obj(self, skey: str, table: dict) -> dict:
        obj = {"level": table["level"], "shard": table["shard"], "release": table["release"], "fields": {}, "rows": {}}
        self._merge_series(obj, skey, tokens=[r["t"] for r in table["rows"]])
        return obj

    def _merge_series(self, obj: dict, key: str, tokens: list[str] | None = None) -> None:
        self.written.add(key)
        rows = obj.setdefault("rows", {})
        toks = tokens if tokens is not None else [t for t in self.series if _shard_of(t) == key.replace("series/", "table/", 1)]
        hit = False
        for t in toks:
            ser = self.series.get(t)
            if not ser:
                continue
            hit = True
            mine = {f: pts for f, pts in ser.items() if sum(p is not None for p in pts) >= 2}
            if mine:
                rows.setdefault(t, {}).update(mine)
        if hit:
            from_ = {self.values[t]["fips"] for t in toks if t in self.values}
            src = SOURCE[next(iter(from_))] if len(from_) == 1 else "derived"
            obj.setdefault("fields", {}).update({f: {"source": src, "labels": self.labels} for f in SERIES})


def _shard_of(token: str) -> str:
    kind, _, rest = token.partition("/")
    if kind == "county":
        return f"table/county/{rest[:2]}"
    if kind == "tract":
        return f"table/tract/{rest[:5]}"
    if kind == "zip":
        return f"table/zip/{rest[:3]}"
    return "table/town/42"  # towns: the two covered counties are in Pennsylvania


if __name__ == "__main__":
    import sys
    o = Ownership(None, {"42"})
    for t in ("county/42101", "county/42003"):
        print(t, o.values[t]["v"], o.values[t]["x"] or "")
    for f in o.counties:
        top = o.top(f)
        print(f, top["summary"])
        for r in top["lists"].get(f"county/{f}", [])[:25]:
            print("   ", r)
    sys.exit(0)
