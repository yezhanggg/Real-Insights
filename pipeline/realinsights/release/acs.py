"""ACS 5-year values for every level, built the way content/data/fields.yaml says, with margins of error.

Margins: root-sum-square for sums; the ACS proportion formula for shares (falling back to the ratio formula when the
proportion formula's radicand is negative). A `complement` share (100 − num/den) keeps the margin of num/den, which
is tighter than summing many small categories. Census null codes become missing values; nothing is imputed.
"""
from __future__ import annotations

import hashlib
import json
import math
import os
import time
from typing import Any

import requests

from ..paths import ROOT
from .common import RAW, STATES, STRONG_MCD, clean_num, load_fields, log

API = "https://api.census.gov/data/{year}/acs/acs5"
PER_CALL = 48

# Estimate codes: −666666666 no sample, −999999999 too few observations, −888888888 not applicable,
# −222222222 / −333333333 / −555555555 are margin codes (not computed / open-ended median / controlled).
SUPPRESSED = {-999999999.0}


def _key() -> str | None:
    if os.environ.get("CENSUS_API_KEY"):
        return os.environ["CENSUS_API_KEY"]
    env = ROOT / ".env"
    if env.exists():
        for line in env.read_text().splitlines():
            if line.startswith("CENSUS_API_KEY="):
                return line.split("=", 1)[1].strip() or None
    return None


def stems(fields: list[dict[str, Any]], only_series: bool = False) -> list[str]:
    out: list[str] = []
    for f in fields:
        a = f.get("acs")
        if not a or (only_series and f.get("series") != "acs_windows"):
            continue
        for k in ("est",):
            if a.get(k):
                out.append(a[k])
        for k in ("sum", "num", "den", "den_minus"):
            out.extend(a.get(k) or [])
    return sorted(set(out))


def _geo(level: str, st: str | None) -> dict[str, str]:
    if level == "us":
        return {"for": "us:1"}
    if level == "region":
        return {"for": "region:*"}
    if level == "state":
        return {"for": "state:*"}
    if level == "county":
        return {"for": "county:*"}
    if level == "metro":
        return {"for": "metropolitan statistical area/micropolitan statistical area:*"}
    if level == "place":
        return {"for": "place:*", "in": "state:*"}
    if level == "zcta":
        return {"for": "zip code tabulation area:*"}
    if level == "county subdivision":
        return {"for": "county subdivision:*", "in": f"state:{st} county:*"}
    if level == "tract":
        return {"for": "tract:*", "in": f"state:{st} county:*"}
    raise ValueError(level)


GEO_COLS = {
    "us": ["us"],
    "region": ["region"],
    "state": ["state"],
    "county": ["state", "county"],
    "metro": ["metropolitan statistical area/micropolitan statistical area"],
    "place": ["state", "place"],
    "zcta": ["zip code tabulation area"],
    "county subdivision": ["state", "county", "county subdivision"],
    "tract": ["state", "county", "tract"],
}


def _merge(out: dict[str, dict[str, float | None]], rows: list[list], level: str, keep: set[str] | None = None) -> None:
    """Add one API answer (header row first) to {geoid: {name: value}}; `keep` limits the columns taken."""
    head = rows[0]
    gi = [head.index(c) for c in GEO_COLS[level]]
    cols = [(j, h) for j, h in enumerate(head) if j not in gi and (keep is None or h in keep)]
    for row in rows[1:]:
        geoid = "".join(row[j] for j in gi)
        d = out.setdefault(geoid, {})
        for j, h in cols:
            v = None if row[j] is None else str(row[j]).strip()
            if h.endswith("M") and v == "-555555555":
                d[h] = 0.0  # a controlled estimate: exact, no margin
            else:
                d[h] = clean_num(v) if v not in (None, "") else None
            if v == "-999999999":
                d[h + "_suppressed"] = 1.0


def fetch(level: str, variables: list[str], year: int, st: str | None = None, moe: bool = True) -> dict[str, dict[str, float | None]]:
    """{geoid: {stem_E: value, stem_M: margin}} for one level (and state, for tracts and townships).

    Every API call is cached. A variable an earlier build already downloaded for this year, level and state is read
    from that cache file, so adding fields to fields.yaml downloads only the new variables."""
    names = [f"{v}E" for v in variables] + ([f"{v}M" for v in variables] if moe else [])
    out: dict[str, dict[str, float | None]] = {}
    key = _key()
    folder = RAW / "acs" / str(year) / level.replace(" ", "_")
    want, have = set(names), set()
    for path in sorted(folder.glob(f"{st or 'all'}_*.json")) if folder.exists() else []:
        rows = json.loads(path.read_text())
        take = {h for h in rows[0] if h in want and h not in have} if rows else set()
        if take:
            _merge(out, rows, level, take)
            have |= take
    rest = [n for n in names if n not in have]
    for i in range(0, len(rest), PER_CALL):
        chunk = rest[i : i + PER_CALL]
        cache = folder / f"{st or 'all'}_{hashlib.md5(','.join(chunk).encode()).hexdigest()[:10]}.json"
        if cache.exists():
            rows = json.loads(cache.read_text())
        else:
            params = {"get": ",".join(chunk), **_geo(level, st)}
            if key:
                params["key"] = key
            rows = None
            for attempt in range(5):
                try:
                    r = requests.get(API.format(year=year), params=params, timeout=180)
                    if r.status_code == 204:
                        rows = []
                        break
                    if r.status_code == 400 and "unknown variable" in r.text.lower():
                        raise ValueError(f"ACS {year}: {r.text[:200]}")
                    r.raise_for_status()
                    rows = r.json()
                    break
                except ValueError:
                    raise
                except Exception as e:
                    if attempt == 4:
                        raise
                    log(f"  ACS retry {attempt + 1} ({level} {st or ''} {year}): {str(e)[:120]}")
                    time.sleep(3 + 5 * attempt)
            cache.parent.mkdir(parents=True, exist_ok=True)
            cache.write_text(json.dumps(rows))
        if rows:
            _merge(out, rows, level)
    return out


def _moe(m: float | None) -> float | None:
    # Margin codes: controlled (−555555555) means exact; the others mean "not available".
    if m is None:
        return None
    return m if m >= 0 else None


def derive(raw: dict[str, float | None], fields: list[dict[str, Any]], moe: bool = True) -> tuple[dict[str, Any], dict[str, str]]:
    """Field values for one place: {field: value or [value, margin]}, and {field: missing reason}."""
    vals: dict[str, Any] = {}
    missing: dict[str, str] = {}
    for f in fields:
        a = f.get("acs")
        if not a:
            continue
        fid = f["id"]
        if a.get("est"):
            e = raw.get(f"{a['est']}E")
            if e is None:
                vals[fid] = None
                missing[fid] = "suppressed" if raw.get(f"{a['est']}E_suppressed") else "no_figure"
                continue
            m = _moe(raw.get(f"{a['est']}M")) if moe else None
            vals[fid] = _pack(e, m, f["unit"])
        elif a.get("sum"):
            es = [raw.get(f"{s}E") for s in a["sum"]]
            if any(e is None for e in es):
                vals[fid] = None
                missing[fid] = "no_figure"
                continue
            ms = [_moe(raw.get(f"{s}M")) for s in a["sum"]] if moe else []
            m = math.sqrt(sum(x * x for x in ms)) if moe and all(x is not None for x in ms) else None
            vals[fid] = _pack(sum(es), m, f["unit"])  # type: ignore[arg-type]
        else:
            num = [raw.get(f"{s}E") for s in a["num"]]
            den = [raw.get(f"{s}E") for s in a["den"]]
            dmin = [raw.get(f"{s}E") for s in a.get("den_minus") or []]
            if any(x is None for x in num + den + dmin):
                vals[fid] = None
                missing[fid] = "no_figure"
                continue
            n, d = sum(num), sum(den) - sum(dmin)  # type: ignore[arg-type]
            if d <= 0:
                vals[fid] = None
                missing[fid] = "no_figure"
                continue
            p = n / d
            m = None
            if moe:
                mn = [_moe(raw.get(f"{s}M")) for s in a["num"]]
                md = [_moe(raw.get(f"{s}M")) for s in a["den"] + (a.get("den_minus") or [])]
                if all(x is not None for x in mn + md):
                    mnum = math.sqrt(sum(x * x for x in mn))  # type: ignore[operator]
                    mden = math.sqrt(sum(x * x for x in md))  # type: ignore[operator]
                    rad = mnum**2 - p**2 * mden**2
                    m = math.sqrt(rad if rad >= 0 else mnum**2 + p**2 * mden**2) / d * 100
            # complement: the share is what num leaves of den (moved = 100 − same house a year ago); same margin.
            vals[fid] = _pack((1 - p if a.get("complement") else p) * 100, m, "pct")
    return vals, missing


def _pack(v: float, m: float | None, unit: str) -> Any:
    r = {"pct": 1, "years": 1, "ratio": 2}.get(unit, 0)
    v = round(v, r) if r else int(round(v))
    if m is None:
        return v
    m = round(m, r) if r else int(round(m))
    return [v, m]


def fetch_level(level: str, year: int, states: list[str] | None = None, series_only: bool = False) -> dict[str, tuple[dict, dict]]:
    """{geoid: (values, missing)} for a level. Tracts and townships go state by state."""
    fields = [f for f in load_fields() if f.get("acs") and (not series_only or f.get("series") == "acs_windows")]
    vs = stems(fields, only_series=series_only)
    moe = not series_only
    raw: dict[str, dict] = {}
    if level in ("tract", "county subdivision"):
        sts = states or sorted(STATES)
        if level == "county subdivision":
            sts = [s for s in sts if s in STRONG_MCD]
        for st in sts:
            raw.update(fetch(level, vs, year, st, moe=moe))
    else:
        raw = fetch(level, vs, year, moe=moe)
    return {g: derive(r, fields, moe=moe) for g, r in raw.items()}
