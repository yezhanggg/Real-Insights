"""Shared bits of the mobility (transport) build: paths, the polite HTTP client, the box with its margin.

All mobility scripts run with the same interpreter as the rest of model3d:

    SITE=center-city /opt/anaconda3/envs/geospatial/bin/python model3d/mobility/<step>.py

Local frame: as model3d/common.py (metres, origin at the box centre, east/north while working; the web
files use x = east, z = -north, y = up from ground_min, as model.json `axes`).
"""

from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path

os.environ.setdefault("SITE", "center-city")
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE.parent.parent))

import config  # noqa: E402
from common import BOX_LOCAL, CX, CY, RAW, SIZE, WEB, WORK, X0, X1, Y0, Y1, lonlat_to_local  # noqa: E402,F401

MRAW = RAW / "mobility"  # raw downloads (git-ignored)
MWORK = WORK / "mobility"  # intermediate files (git-ignored)
MARGIN = 300.0  # m around the box: the graph reaches this far so traffic enters from upstream
HALF = SIZE / 2
EXT = HALF + MARGIN  # the graph extent, |e| and |n| <= EXT

# A generic client name: no personal details in requests.
UA = {"User-Agent": "pixel-axon-mobility/1.0 (open-data transport model build)"}
PAUSE = 0.35  # s between requests to one host


def box_xy(margin: float = MARGIN) -> tuple[float, float, float, float]:
    """The box (+margin) in the site CRS (UTM)."""
    return X0 - margin, Y0 - margin, X1 + margin, Y1 + margin


def box_lonlat(margin: float = MARGIN) -> tuple[float, float, float, float]:
    from pyproj import Transformer

    x0, y0, x1, y1 = box_xy(margin)
    t = Transformer.from_crs(config.CRS, 4326, always_xy=True)
    xs, ys = t.transform([x0, x1, x0, x1], [y0, y0, y1, y1])
    return min(xs), min(ys), max(xs), max(ys)


def http_get(url: str, params: dict | None = None, tries: int = 6, timeout: int = 180, raw: bool = False):
    import requests

    last = None
    for i in range(tries):
        try:
            r = requests.get(url, params=params, headers=UA, timeout=timeout)
            if r.status_code == 404:
                return None
            r.raise_for_status()
            time.sleep(PAUSE)
            return r.content if raw else r.json()
        except Exception as e:  # noqa: BLE001
            last = e
            print(f"  retry {i + 1} {url}: {str(e)[:160]}", file=sys.stderr)
            time.sleep(min(60, 3 * 2 ** i))
    raise RuntimeError(f"{url}: {last}")


def http_post(url: str, data: dict, tries: int = 6, timeout: int = 300):
    import requests

    last = None
    for i in range(tries):
        try:
            r = requests.post(url, data=data, headers=UA, timeout=timeout)
            r.raise_for_status()
            time.sleep(PAUSE)
            return r.json()
        except Exception as e:  # noqa: BLE001
            last = e
            print(f"  retry {i + 1} {url}: {str(e)[:160]}", file=sys.stderr)
            time.sleep(min(120, 10 * 2 ** i))
    raise RuntimeError(f"{url}: {last}")


def today() -> str:
    return time.strftime("%Y-%m-%d")


def load_json(p: Path):
    return json.loads(Path(p).read_text())


def save_json(p: Path, obj, indent: int | None = None) -> None:
    p = Path(p)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(obj, indent=indent, ensure_ascii=False, separators=None if indent else (",", ":")))


def sources() -> dict:
    p = MRAW / "sources.json"
    return load_json(p) if p.exists() else {}


def record_source(key: str, info: dict) -> None:
    s = sources()
    s[key] = info
    save_json(MRAW / "sources.json", s, indent=1)


def norm_street(s: str | None) -> str:
    """'N 15th Street ' -> '15th st'; 'JFK BLVD' -> 'jfk blvd'. For matching names across sources."""
    if not s:
        return ""
    s = " " + s.lower().replace(".", " ").replace(",", " ") + " "
    for a, b in ((" street ", " st "), (" avenue ", " ave "), (" boulevard ", " blvd "), (" road ", " rd "),
                 (" drive ", " dr "), (" place ", " pl "), (" parkway ", " pkwy "), (" lane ", " ln "),
                 (" square ", " sq "), (" expressway ", " expy "), (" highway ", " hwy "),
                 (" north ", " n "), (" south ", " s "), (" east ", " e "), (" west ", " w "),
                 (" john f kennedy ", " jfk "), (" benjamin franklin ", " ben franklin "), (" pkwy ", " pkwy ")):
        s = s.replace(a, b)
    toks = [t for t in s.split() if t not in ("n", "s", "e", "w")]
    return " ".join(toks)
