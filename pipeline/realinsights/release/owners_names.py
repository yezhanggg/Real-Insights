"""Owner and buyer types from names and mailing addresses (content/methods/institutional-buyers.md).

classify(name)      -> 'individual' | 'entity' | 'lender' | 'public'   (public = government and non-profits)
name_key(name)      -> the name with punctuation, spacing and legal-form words normalized, so "ABC HOMES, L.L.C." and
                       "ABC HOMES LLC" (and "ABC HOMES INC") consolidate
address_key(...)    -> a normalized mailing address (street line + 5-digit ZIP), or None when it can't link owners

Every rule is a plain word list, so a reader can check why an owner landed where it did. Order matters: a few public
names that contain lender words (a land bank) first, then lenders and the GSEs (a bank is also a corporation), then
government, then non-profits, then private entities; anything else is a person.
"""
from __future__ import annotations

import re

# ------------------------------------------------------------------ word lists
LENDER = [
    r"BANK", r"BANCORP", r"NATIONAL ASSOCIATION", r"FSB", r"SAVINGS", r"MORTGAGE", r"LOAN SERVICING", r"LOAN SERVICES",
    r"LOAN TRUST", r"LOAN COMPANY", r"LOAN ASSOCIATION", r"LOAN MANAGEMENT", r"LOAN FUND", r"LENDING", r"CREDIT UNION",
    r"FEDERAL NATIONAL MORTGAGE", r"FANNIE MAE", r"FEDERAL HOME LOAN", r"FREDDIE MAC", r"SECRETARY OF HOUSING",
    r"HOUSING AND URBAN DEVELOPMENT", r"SECRETARY OF VETERANS", r"VETERANS AFFAIRS", r"SERVICING", r"TRUST COMPANY",
    r"AS TRUSTEE", r"NATIONSTAR", r"PENNYMAC", r"NEWREZ", r"MR COOPER", r"SHELLPOINT", r"OCWEN", r"SELENE FINANCE",
    r"MIDFIRST", r"CITIMORTGAGE", r"WELLS FARGO", r"JPMORGAN", r"DEUTSCHE", r"HSBC", r"MTGLQ",
    r"CHRISTIANA TRUST", r"WILMINGTON TRUST", r"BANK OF NEW YORK", r"US BANK", r"U S BANK",
]
# Public bodies whose names hold a lender word, and self-directed retirement accounts (a person's investments held by a
# trust company): settled before the lender list.
PUBLIC_FIRST = [r"LAND BANK", r"HOUSING AUTHORITY", r"HOUSING AUTH", r"PHADC", r"HOUSING FINANCE AGENCY"]
IRA = [r"IRA", r"FBO", r"CUST", r"CUSTODIAN", r"ROTH"]
GOVERNMENT = [
    r"CITY OF", r"COUNTY OF", r"COMMONWEALTH OF", r"STATE OF", r"UNITED STATES", r"BOROUGH OF", r"TOWNSHIP OF",
    r"MUNICIPALITY OF", r"HOUSING AUTHORITY", r"REDEVELOPMENT AUTHORITY", r"URBAN REDEVELOPMENT", r"LAND BANK", r"AUTHORITY",
    r"SCHOOL DISTRICT", r"BOARD OF EDUCATION", r"SEPTA", r"SOUTHEASTERN PENNSYLVANIA TRANSPORTATION", r"DEPARTMENT OF",
    r"DEPT OF", r"PHILADELPHIA HOUSING DEVELOPMENT", r"PHDC", r"PENNSYLVANIA HOUSING FINANCE", r"PIDC", r"GOVERNMENT",
    r"COMMISSIONERS",
]
NONPROFIT = [
    r"CHURCH", r"PARISH", r"ARCHDIOCESE", r"DIOCESE", r"CONGREGATION", r"MINISTRY", r"MINISTRIES", r"MOSQUE", r"MASJID",
    r"SYNAGOGUE", r"CATHEDRAL", r"BAPTIST", r"METHODIST", r"EPISCOPAL", r"LUTHERAN", r"PRESBYTERIAN", r"CATHOLIC",
    r"TABERNACLE", r"GOSPEL", r"ISLAMIC", r"UNIVERSITY", r"COLLEGE", r"SCHOOL", r"ACADEMY", r"SEMINARY", r"HOSPITAL",
    r"HEALTH SYSTEM", r"MEDICAL CENTER", r"FOUNDATION", r"COMMUNITY DEVELOPMENT", r"CDC", r"HABITAT FOR HUMANITY",
    r"COMMUNITY LAND TRUST", r"YMCA", r"YWCA", r"SALVATION ARMY", r"CHARITIES", r"CHARITABLE", r"NONPROFIT", r"NON PROFIT",
    r"INSTITUTE", r"MUSEUM", r"LIBRARY", r"CEMETERY", r"SISTERS OF", r"BROTHERS OF", r"ORDER OF", r"HOMEOWNERS ASSOCIATION",
    r"FELLOWSHIP", r"UNIV", r"UNIV OF", r"MISSIONARY", r"DELIVERANCE", r"HOLINESS", r"APOSTOLIC", r"PENTECOSTAL",
    r"CONDOMINIUM ASSOCIATION", r"CIVIC ASSOCIATION", r"NEIGHBORHOOD", r"TRUSTEES OF", r"ASSOCIATION", r"SOCIETY",
]
# A legal form or a word only businesses use. TRUST alone counts; a household's own trust (below) does not.
ENTITY = [
    r"LLC", r"L L C", r"INC", r"INCORPORATED", r"CORP", r"CORPORATION", r"COMPANY", r"LP", r"L P", r"LLP", r"LTD", r"LIMITED",
    r"PARTNERSHIP", r"PARTNERS", r"HOLDING", r"HOLDINGS", r"PROPERTY", r"PROPERTIES", r"REALTY", r"REAL ESTATE", r"INVESTMENT",
    r"INVESTMENTS", r"INVESTORS", r"VENTURE", r"VENTURES", r"CAPITAL", r"GROUP", r"ENTERPRISE", r"ENTERPRISES", r"ASSOCIATES",
    r"DEVELOPMENT", r"DEVELOPERS", r"MANAGEMENT", r"RENTAL", r"RENTALS", r"HOMES", r"HOUSING", r"ACQUISITION", r"ACQUISITIONS",
    r"EQUITY", r"EQUITIES", r"FUND", r"TRUST", r"ASSETS", r"BUILDERS", r"CONSTRUCTION", r"SERVICES",
    r"RESIDENTIAL", r"BORROWER", r"OWNER", r"ESTATES", r"SFR", r"APARTMENTS", r"APTS", r"TOWER", r"TOWERS", r"PLAZA", r"LOFTS",
    r"COMMONS", r"CONDOMINIUM", r"CONDOMINIUMS", r"INSURANCE", r"REIT", r"LEASING", r"PARTNERS", r"ASSOC", r"PROP", r"PROPS",
    r"HLDGS", r"INVEST", r"MGMT", r"REALTY", r"COMMUNICATIONS", r"SYSTEMS", r"SOLUTIONS", r"INDUSTRIES", r"BUILDING",
]
# Words that make a business only as the last word: "LAST FIRST" names never end in them.
ENTITY_END = [r"HOUSE", r"VILLAGE", r"GARDENS", r"MANOR", r"ARMS", r"COURTS", r"CENTER", r"PLACE", r"SQUARE"]
# Words that keep a name personal: a decedent's estate, heirs, and a household's own trust.
PERSONAL = [r"ESTATE OF", r"HEIRS", r"REVOCABLE", r"LIVING TRUST", r"FAMILY TRUST", r"IRREVOCABLE", r"TRUST AGREEMENT", r"U A", r"U/A", r"DECEASED"]
# Words that mark a non-profit even when the name ends in INC (a church or a university can be incorporated); the rest
# of NONPROFIT applies only to names without a business form.
STRONG_NONPROFIT = {r"CHURCH", r"PARISH", r"ARCHDIOCESE", r"DIOCESE", r"CONGREGATION", r"MINISTRY", r"MINISTRIES", r"MOSQUE", r"MASJID",
                    r"SYNAGOGUE", r"UNIVERSITY", r"COLLEGE", r"SEMINARY", r"HOSPITAL", r"HABITAT FOR HUMANITY", r"COMMUNITY DEVELOPMENT",
                    r"COMMUNITY LAND TRUST", r"YMCA", r"YWCA", r"SALVATION ARMY", r"TRUSTEES OF"}


def _rx(words) -> re.Pattern:
    return re.compile(r"(?<![A-Z0-9])(?:" + "|".join(sorted(words, key=len, reverse=True)) + r")(?![A-Z0-9])")


RX_LENDER, RX_GOV, RX_NP, RX_ENTITY, RX_PERSONAL = map(_rx, (LENDER, GOVERNMENT, NONPROFIT, ENTITY, PERSONAL))
RX_NP_STRONG, RX_PUBLIC_FIRST, RX_IRA = _rx(STRONG_NONPROFIT), _rx(PUBLIC_FIRST), _rx(IRA)
RX_ENTITY_END = re.compile(r"\s(?:" + "|".join(ENTITY_END) + r")$")
RX_TRUST = re.compile(r"(?<![A-Z0-9])TRUST(?![A-Z0-9])")
# Every word the lists use, for names cut short by a 25- or 40-character field ("PHILADELPHIA HOUSING AUTH").
VOCAB = sorted({w for lst in (ENTITY, NONPROFIT, GOVERNMENT, LENDER, ENTITY_END) for phrase in lst for w in phrase.split() if len(w) > 3},
               key=lambda w: (w not in {x for p in ENTITY for x in p.split()}, len(w)))
RX_FORM = re.compile(r"(?<![A-Z0-9])(?:LLC|L L C|INC|CORP|LP|L P|LLP|LTD)(?![A-Z0-9])|\sCO$")
# Forms a church, university or hospital doesn't take (they incorporate as INC or CORP, or not at all).
RX_PRIVATE_FORM = re.compile(r"(?<![A-Z0-9])(?:LLC|L L C|LP|L P|LLP|LTD)(?![A-Z0-9])|\sCO$")


def clean(name: str | None) -> str:
    """Upper case, punctuation to spaces (keeping & as AND), single spaces."""
    if not isinstance(name, str):
        return ""
    s = name.upper().replace("&", " AND ")
    s = re.sub(r"[.,'’`\"()]", "", s)
    s = re.sub(r"[^A-Z0-9/ ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def expand_truncated(name: str | None, cut: tuple[int, ...] = (25, 40)) -> str | None:
    """A name exactly as long as the field that holds it may be cut short: its last word, when it begins a list word,
    is completed ("…HOUSING AUTH" -> "…HOUSING AUTHORITY", "…REAL ESTA" -> "…REAL ESTATE"). Business words win ties."""
    if not isinstance(name, str) or len(name) not in cut:
        return name
    head, _, last = name.rstrip().rpartition(" ")
    if len(last) < 2 or not head:
        return name
    for w in VOCAB:
        if w.startswith(last.upper()) and w != last.upper():
            return f"{head} {w}"
    if last.upper() in ("L", "LL", "LIM"):
        return f"{head} LLC"
    return name


def _hit(rx: re.Pattern, s: str) -> bool:
    """A list word in the name; in a two-word name a word in first place is a surname ("CHURCH ALLYSON", "BANK DAVID"),
    while one in last place is an organization ("GRACE CHURCH", "CITIZENS BANK")."""
    two = s.count(" ") == 1
    return any(not (two and m.start() == 0 and m.end() < len(s)) for m in rx.finditer(s))


def classify(name: str | None) -> str:
    s = clean(name)
    if not s:
        return "unknown"
    if _hit(RX_PUBLIC_FIRST, s):
        return "public"
    if RX_IRA.search(s):
        return "entity"
    if _hit(RX_LENDER, s):
        return "lender"
    if _hit(RX_GOV, s):
        return "public"
    form = bool(RX_FORM.search(s))
    if not RX_PRIVATE_FORM.search(s) and (_hit(RX_NP_STRONG, s) or (_hit(RX_NP, s) and not form)):
        return "public"
    if RX_PERSONAL.search(s) and not form:
        return "individual"
    if form or re.search(r"\d", s) or RX_ENTITY_END.search(s):
        return "entity"
    hits = {m.group(0) for m in RX_ENTITY.finditer(s)}
    if hits - {"TRUST"}:
        return "entity"
    # A trust named only for people ("SMITH JOHN TRUST", "SMITH FAMILY TRUST") is a household's, not a business.
    return "individual"


RANK = {"public": 4, "lender": 3, "entity": 2, "individual": 1, "unknown": 0}


def classify_many(names: str | None, sep: str = ";") -> tuple[str, str | None]:
    """A deed's grantees ("A;B"): (type, the name that set it). Any non-person wins over people; between non-persons,
    public > lender > entity (a city agency taking title with a bank is a public transfer)."""
    if not isinstance(names, str) or not names.strip():
        return "unknown", None
    best, who = "unknown", None
    for n in names.split(sep):
        t = classify(n)
        if RANK[t] > RANK[best]:
            best, who = t, n.strip()
    return best, who


# ------------------------------------------------------------------ consolidation keys
SUFFIX = re.compile(r"(?:\s+(?:LLC|L L C|INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LP|L P|LLP|LTD|LIMITED|LIMITED PARTNERSHIP|THE))+$")


def name_key(name: str | None) -> str:
    """'ABC Homes, L.L.C.' -> 'ABC HOMES'. Legal-form words at the end are dropped, so the LLC, the Inc and the LP of
    one name consolidate; a leading THE goes too."""
    s = clean(name)
    s = re.sub(r"^THE\s+", "", s)
    s = SUFFIX.sub("", s).strip()
    return s


STREET_WORDS = {
    "STREET": "ST", "AVENUE": "AVE", "AV": "AVE", "ROAD": "RD", "DRIVE": "DR", "BOULEVARD": "BLVD", "LANE": "LN", "PLACE": "PL",
    "COURT": "CT", "PARKWAY": "PKWY", "HIGHWAY": "HWY", "SUITE": "STE", "FLOOR": "FL", "NORTH": "N", "SOUTH": "S", "EAST": "E",
    "WEST": "W", "APARTMENT": "APT", "TERRACE": "TER", "CIRCLE": "CIR", "SQUARE": "SQ", "PIKE": "PIKE", "TRAIL": "TRL",
}
# Registered-agent offices: thousands of unrelated companies list them, so they never link owners.
AGENT_ADDRESSES = {
    "1209 ORANGE ST|19801", "251 LITTLE FALLS DR|19808", "2711 CENTERVILLE RD|19808", "1013 CENTRE RD|19805",
    "3411 SILVERSIDE RD|19810", "8 THE GRN|19901", "8 THE GREEN|19901", "16192 COASTAL HWY|19958", "1000 N WEST ST|19801",
    "919 N MARKET ST|19801", "2140 S DUPONT HWY|19934", "108 W 13TH ST|19801", "300 DELAWARE AVE|19801",
}


def address_key(street: str | None, zip_code: str | None) -> str | None:
    s = clean(street)
    if not s:
        return None
    s = re.sub(r"\bP\s*O\s*BOX\b|\bPOST OFFICE BOX\b|\bPOB\b|\bBOX\b", "PO BOX", s)
    s = re.sub(r"\bPO PO BOX\b", "PO BOX", s)
    s = " ".join(STREET_WORDS.get(w, w) for w in s.split())
    s = re.sub(r"\s+(?:STE|FL|APT|UNIT|RM)\s*$", "", s)
    z = re.sub(r"\D", "", str(zip_code or ""))[:5]
    if not re.search(r"\d", s) or len(z) < 5:
        return None  # "GENERAL DELIVERY" or no ZIP: too vague to link anyone
    k = f"{s}|{z}"
    return None if k in AGENT_ADDRESSES else k


class Groups:
    """Union-find over keys: entity name keys, linked when they share a mailing address."""

    def __init__(self) -> None:
        self.parent: dict[str, str] = {}

    def find(self, x: str) -> str:
        p = self.parent.setdefault(x, x)
        while p != self.parent.setdefault(p, p):
            self.parent[p] = self.parent[self.parent[p]]
            p = self.parent[p]
        self.parent[x] = p
        return p

    def union(self, a: str, b: str) -> None:
        ra, rb = self.find(a), self.find(b)
        if ra != rb:
            self.parent[max(ra, rb)] = min(ra, rb)
