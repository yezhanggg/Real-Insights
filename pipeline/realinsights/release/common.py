"""Shared pieces of the data release build: paths, cached downloads, the field catalog, slugs."""
from __future__ import annotations

import gzip
import json
import re
import time
import unicodedata
from pathlib import Path
from typing import Any

import requests
import yaml

from ..paths import ROOT

RAW = ROOT / "pipeline" / "raw" / "release"
OUT = ROOT / "data" / "out"
FIELDS_YAML = ROOT / "content" / "data" / "fields.yaml"
UA: dict[str, str] = {}  # the default client name: FRED refuses unknown ones

# The ACS 5-year release the build reads (its last year), and the Gazetteer and boundary files of the same year.
# build_release.py sets it from --acs-year or the newest year the Census API publishes.
ACS_YEAR = 2024


def set_acs_year(y: int) -> None:
    global ACS_YEAR
    ACS_YEAR = int(y)


def acs_windows(y: int | None = None) -> list[int]:
    """Non-overlapping 5-year windows for history: 2005-09, 2010-14, 2015-19, ... and the current one."""
    y = y or ACS_YEAR
    return [w for w in range(2009, y - 4, 5)] + [y]


def window_label(y: int) -> str:
    return f"{y - 4}-{y}"


def latest_acs_year(today_year: int | None = None) -> int:
    """The newest ACS 5-year release on the Census API (it lands each December for the year before last)."""
    import datetime as _dt
    y0 = today_year or _dt.date.today().year
    for y in range(y0, y0 - 4, -1):
        try:
            r = requests.get(f"https://api.census.gov/data/{y}/acs/acs5/variables/B01003_001E.json", timeout=30)
            if r.ok:
                return y
        except requests.RequestException:
            continue
    return ACS_YEAR

# The 12 states where county subdivisions (townships, towns) are working governments: their towns are MCDs.
STRONG_MCD = {"09", "23", "25", "26", "27", "33", "34", "36", "42", "44", "50", "55"}

STATES: dict[str, tuple[str, str, str | None]] = {
    # fips: (abbr, name, region)
    "01": ("al", "Alabama", "south"), "02": ("ak", "Alaska", "west"), "04": ("az", "Arizona", "west"), "05": ("ar", "Arkansas", "south"),
    "06": ("ca", "California", "west"), "08": ("co", "Colorado", "west"), "09": ("ct", "Connecticut", "northeast"), "10": ("de", "Delaware", "south"),
    "11": ("dc", "District of Columbia", "south"), "12": ("fl", "Florida", "south"), "13": ("ga", "Georgia", "south"), "15": ("hi", "Hawaii", "west"),
    "16": ("id", "Idaho", "west"), "17": ("il", "Illinois", "midwest"), "18": ("in", "Indiana", "midwest"), "19": ("ia", "Iowa", "midwest"),
    "20": ("ks", "Kansas", "midwest"), "21": ("ky", "Kentucky", "south"), "22": ("la", "Louisiana", "south"), "23": ("me", "Maine", "northeast"),
    "24": ("md", "Maryland", "south"), "25": ("ma", "Massachusetts", "northeast"), "26": ("mi", "Michigan", "midwest"), "27": ("mn", "Minnesota", "midwest"),
    "28": ("ms", "Mississippi", "south"), "29": ("mo", "Missouri", "midwest"), "30": ("mt", "Montana", "west"), "31": ("ne", "Nebraska", "midwest"),
    "32": ("nv", "Nevada", "west"), "33": ("nh", "New Hampshire", "northeast"), "34": ("nj", "New Jersey", "northeast"), "35": ("nm", "New Mexico", "west"),
    "36": ("ny", "New York", "northeast"), "37": ("nc", "North Carolina", "south"), "38": ("nd", "North Dakota", "midwest"), "39": ("oh", "Ohio", "midwest"),
    "40": ("ok", "Oklahoma", "south"), "41": ("or", "Oregon", "west"), "42": ("pa", "Pennsylvania", "northeast"), "44": ("ri", "Rhode Island", "northeast"),
    "45": ("sc", "South Carolina", "south"), "46": ("sd", "South Dakota", "midwest"), "47": ("tn", "Tennessee", "south"), "48": ("tx", "Texas", "south"),
    "49": ("ut", "Utah", "west"), "50": ("vt", "Vermont", "northeast"), "51": ("va", "Virginia", "south"), "53": ("wa", "Washington", "west"),
    "54": ("wv", "West Virginia", "south"), "55": ("wi", "Wisconsin", "midwest"), "56": ("wy", "Wyoming", "west"), "72": ("pr", "Puerto Rico", None),
}
REGION_CODES = {"1": "northeast", "2": "midwest", "3": "south", "4": "west"}
REGION_NAMES = {"northeast": "Northeast region", "midwest": "Midwest region", "south": "South region", "west": "West region"}


def log(msg: str) -> None:
    print(time.strftime("%H:%M:%S"), msg, flush=True)


def download(url: str, dest: Path, *, refresh: bool = False, tries: int = 4) -> Path:
    """Fetch `url` into `dest` once; later runs reuse the file. Raises after `tries` failures."""
    if dest.exists() and dest.stat().st_size > 0 and not refresh:
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    for attempt in range(tries):
        try:
            with requests.get(url, headers=UA, timeout=300, stream=True) as r:
                if r.status_code == 404:
                    raise FileNotFoundError(url)
                r.raise_for_status()
                # www2.census.gov answers a file that doesn't exist (yet) with a 200 "Request Rejected" HTML page, not
                # a 404; caching that page would pass for next year's population or permit file. No download here is HTML.
                if "text/html" in r.headers.get("content-type", ""):
                    raise FileNotFoundError(url)
                tmp = dest.with_suffix(dest.suffix + ".part")
                with open(tmp, "wb") as f:
                    for chunk in r.iter_content(1 << 20):
                        f.write(chunk)
                tmp.replace(dest)
                return dest
        except FileNotFoundError:
            raise
        except Exception as e:  # network hiccups: back off and retry
            if attempt == tries - 1:
                raise
            log(f"  retry {attempt + 1} for {url}: {e}")
            time.sleep(2 + 3 * attempt)
    return dest


def load_fields() -> list[dict[str, Any]]:
    return yaml.safe_load(FIELDS_YAML.read_text())["fields"]


SUFFIXES = [
    "city and borough", "consolidated government", "metropolitan government", "unified government",
    "metro government", "urban county", "municipality", "borough", "township", "village", "city", "town", "CDP",
    "plantation", "charter township", "gore", "grant", "location", "purchase", "comunidad", "zona urbana", "barrio", "unorganized territory",
]


def split_kind(name: str) -> tuple[str, str]:
    """('Philadelphia', 'city') from 'Philadelphia city'; townships keep their word: ('Cheltenham Township', 'township')."""
    n = re.sub(r"\s*\(balance\)$", "", name.strip())
    for s in sorted(SUFFIXES, key=len, reverse=True):
        if n.endswith(" " + s):
            base = n[: -len(s) - 1].strip()
            kind = "cdp" if s == "CDP" else s
            if s in ("township", "charter township", "town") and kind != "city":
                # In MCD states a "town"/"township" is the government; keep the word so the name reads naturally.
                return (f"{base} {s.title()}" if s != "town" else base, kind)
            return base, kind
    return n, "place"


def slug(s: str) -> str:
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    s = re.sub(r"['’.]", "", s.lower())
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def write_gz(path: Path, obj: Any) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    raw = json.dumps(obj, separators=(",", ":"), ensure_ascii=False).encode()
    with gzip.open(path, "wb", compresslevel=9) as f:
        f.write(raw)
    return path.stat().st_size


def clean_num(v: Any) -> float | None:
    """Census API values arrive as strings; null codes (−666666666 …) and blanks become None."""
    if v is None:
        return None
    try:
        x = float(v)
    except (TypeError, ValueError):
        return None
    if x <= -100000000 or x != x:
        return None
    return x
