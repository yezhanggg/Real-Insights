"""Has a source published something newer than the data release the site reads?

    python pipeline/check_sources.py            # prints what is newer; exit 0 either way
    python pipeline/check_sources.py --github   # also writes changed=true|false and a summary for GitHub Actions

Compares the newest vintage each source has published (the Census API and file servers answer in a second) with the
vintages in the published release (content/data-release.yaml), or the newest local one under data/out/:
    acs5   ACS 5-year, each December
    pep    Census population estimates (counties and cities), each spring
    bps    Census Building Permits Survey yearly files, each spring
    lodes  Census LEHD LODES jobs by workplace, usually each fall
    bea    BEA county GDP (the newest year in its bulk file), each December
CPI-U is not checked: it changes monthly, and every rebuild picks up the latest yearly averages.
"""
from __future__ import annotations

import argparse
import datetime as dt
import gzip
import io
import json
import re
import zipfile
import os
import sys
from pathlib import Path

import requests
import yaml

sys.path.insert(0, str(Path(__file__).resolve().parent))

from realinsights.paths import ROOT  # noqa: E402
from realinsights.release.common import OUT, latest_acs_year  # noqa: E402
from realinsights.release.other import BPS, LODES_WAC, PEP_CO  # noqa: E402


def exists(url: str) -> bool:
    try:
        r = requests.head(url, timeout=30, allow_redirects=True)
        return r.ok
    except requests.RequestException:
        return False


def newest(template, start: int) -> int | None:
    for y in range(start, start - 4, -1):
        if exists(template(y)):
            return y
    return None


def bea_year() -> int | None:
    """The last year in BEA's county GDP bulk file (CAGDP1__ALL_AREAS_2001_<year>.csv), about 2 MB."""
    try:
        r = requests.get("https://apps.bea.gov/regional/zip/CAGDP1.zip", timeout=120)
        names = zipfile.ZipFile(io.BytesIO(r.content)).namelist() if r.ok else []
    except (requests.RequestException, zipfile.BadZipFile):
        return None
    years = [int(m.group(1)) for n in names if (m := re.search(r"ALL_AREAS_\d{4}_(\d{4})\.csv$", n))]
    return max(years) if years else None


def current() -> tuple[str | None, dict[str, str]]:
    f = ROOT / "content" / "data-release.yaml"
    if f.exists():
        meta = yaml.safe_load(f.read_text()) or {}
        if meta.get("id") and meta.get("base"):
            r = requests.get(f"{meta['base'].rstrip('/')}/{meta['id']}/release.json.gz", timeout=60)
            if r.ok:
                return str(meta["id"]), json.loads(gzip.decompress(r.content))["vintages"]
    local = sorted(d.name for d in OUT.iterdir() if (d / "release.json.gz").exists()) if OUT.exists() else []
    if local:
        return local[-1], json.load(gzip.open(OUT / local[-1] / "release.json.gz"))["vintages"]
    return None, {}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--github", action="store_true")
    a = ap.parse_args()
    year = dt.date.today().year
    rel, have = current()
    acs = latest_acs_year(year)
    found = {
        "acs5": f"{acs - 4}-{acs}",
        "pep": str(newest(lambda y: PEP_CO.format(y=y), year) or ""),
        "bps": str(newest(lambda y: BPS.format(kind="County", name=f"co{y}a.txt"), year) or ""),
        "lodes": str(newest(lambda y: LODES_WAC.format(st="pa", y=y), year) or ""),
        "bea": str(bea_year() or ""),
    }
    newer = {k: v for k, v in found.items() if v and v != have.get(k) and v > have.get(k, "")}
    lines = [f"Release in use: {rel or 'none'}"]
    for k, v in found.items():
        lines.append(f"- {k}: published {v or '?'}, release has {have.get(k, '—')}{'  ← newer' if k in newer else ''}")
    lines.append("Rebuild: yes" if newer or not rel else "Rebuild: no, nothing newer")
    print("\n".join(lines))
    if a.github:
        with open(os.environ["GITHUB_OUTPUT"], "a") as fh:
            fh.write(f"changed={'true' if newer or not rel else 'false'}\n")
            fh.write(f"acs_year={acs}\n")
        if os.environ.get("GITHUB_STEP_SUMMARY"):
            with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as fh:
                fh.write("\n".join(lines) + "\n")


if __name__ == "__main__":
    main()
