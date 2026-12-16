"""Reading DVRPC counts: the count locations (ArcGIS layers) and the hourly detail (traffic-counts API v2).

Used by counts.py (the box) and train_volume.py (the county).
"""

from __future__ import annotations

import datetime as dt
import json
from functools import lru_cache
from pathlib import Path

import numpy as np

from _lib import MRAW, config

VEHICLE_TYPES = {"Volume", "15 min Volume", "Class"}  # the traffic types with daily volumes and hourly data
CARDINAL = {"north": 90.0, "south": 270.0, "east": 0.0, "west": 180.0}  # degrees, counter-clockwise from east


def mode_of(layer: str) -> str:
    return {"traffic": "veh", "bicycle": "bike", "pedestrian": "ped"}[layer]


@lru_cache(1)
def locations() -> list[dict]:
    """Every DVRPC count location in Philadelphia with a daily volume: vehicles, bicycles, pedestrians.

    Fields: num, mode, type, year, date, road, from, to, cntdir, indir, outdir, sidewalk, fc, volume (the
    layer's daily volume: annual average daily volume for most records), lon, lat, x, y (site CRS)."""
    from pyproj import Transformer

    t = Transformer.from_crs(4326, config.CRS, always_xy=True)
    out, seen = [], set()
    for layer in ("bicycle", "pedestrian", "traffic"):
        for f in json.loads((MRAW / f"dvrpc_{layer}_counts.geojson").read_text())["features"]:
            p = f["properties"]
            typ = (p.get("type") or "").strip()
            if layer == "traffic" and typ not in VEHICLE_TYPES:
                continue
            num = int(p["recordnum"])
            if num in seen or not f.get("geometry") or not p.get("volume"):
                continue
            seen.add(num)
            lon, lat = f["geometry"]["coordinates"][:2]
            x, y = t.transform(lon, lat)
            sd = p.get("setdate")
            out.append({"num": num, "mode": mode_of(layer), "type": typ, "year": p.get("setyear"),
                        "date": dt.datetime.utcfromtimestamp(sd / 1000).strftime("%Y-%m-%d") if sd else None,
                        "road": (p.get("road") or "").strip(), "from": p.get("fromlmt"), "to": p.get("tolmt"),
                        "cntdir": (p.get("cntdir") or "both").strip().lower(), "indir": p.get("indir"),
                        "outdir": p.get("outdir"), "sidewalk": p.get("sidewalk"), "fc": p.get("fc"),
                        "volume": float(p["volume"]), "lon": lon, "lat": lat, "x": x, "y": y})
    return out


def hourly(num: int) -> dict | None:
    """Weekday mean volume by hour (0..23) over the count's complete weekdays, else over complete days.

    Returns {hours: [24], days: n, weekday: bool, dates: [first, last], aadv} or None."""
    p = MRAW / "dvrpc_hourly" / f"{num}.json"
    if not p.exists():
        return None
    d = json.loads(p.read_text())
    if d.get("missing") or not d.get("counts"):
        return None
    by_day: dict[str, dict[int, float]] = {}
    for k, v in d["counts"].items():
        if v is None:
            continue
        day, hh = k[:10], int(k[11:13])
        by_day.setdefault(day, {})[hh] = by_day.setdefault(day, {}).get(hh, 0.0) + float(v)
    supp = set(d.get("suppressed_dates") or [])
    full = {day: h for day, h in by_day.items() if len(h) == 24 and day not in supp}
    if not full:
        return None
    wk = {day: h for day, h in full.items() if dt.date.fromisoformat(day).weekday() < 5}
    use = wk or full
    arr = np.array([[use[day][h] for h in range(24)] for day in sorted(use)])
    return {"hours": arr.mean(0).tolist(), "days": len(use), "weekday": bool(wk), "dates": [min(use), max(use)],
            "aadv": (d.get("metadata") or {}).get("aadv")}


def bearing_ok(cntdir: str, heading_deg: float, tol: float = 60.0) -> bool | None:
    """Does a directed link (heading, degrees ccw from east) match a count's cardinal direction?
    None when the count is for both directions."""
    if cntdir not in CARDINAL:
        return None
    a = abs((heading_deg - CARDINAL[cntdir] + 180) % 360 - 180)
    return a <= tol


def axis_ok(cntdir: str, heading_deg: float, tol: float = 50.0) -> bool:
    """Is an undirected street roughly along a count's direction (either way)?"""
    if cntdir not in CARDINAL:
        return True
    a = abs((heading_deg - CARDINAL[cntdir] + 180) % 360 - 180)
    return min(a, 180 - a) <= tol
