"""Snow climate: real weather for the Snow tool (method content/methods/snow-melt.md).

    SITE=center-city .venv/bin/python model3d/snow_climate.py    # writes model3d/snow_climate.json and the web copy

What it gathers (every value keeps its source and vintage; nothing is made up, gaps stay null):
  - NOAA GHCN-Daily, Philadelphia International Airport (USW00013739), through NCEI's Access Data Service:
    daily snowfall (SNOW), snow depth (SNWD), water equivalent of snow on the ground (WESD, when reported),
    precipitation (PRCP), highest and lowest temperature (TMAX, TMIN), metric units.
  - NOAA 1991-2020 U.S. Climate Normals for the same station: monthly (normal high and low, normal snowfall, days
    with 1 in or more of snow on the ground) and daily (normal high and low, for the "typical January" scenario).
  - NASA POWER (CERES SYN1deg) at the box centre: daily all-sky and clear-sky shortwave on a flat surface and the
    all-sky diffuse part, and the longwave from the sky, for the days after each storm; and POWER's 2001-2025 monthly climatology for the typical
    scenario. GHCN has no sunshine or cloud records at PHL since the 1990s, so the sky comes from POWER.

Storms: runs of consecutive days with snowfall at PHL. For each of the last ~15 winters (July to June) the largest
storm of 1 in (25 mm) or more is kept, plus the latest winter's largest storm so far. Each storm carries its days
from the first snow to FOLLOW days after it ended: temperatures, snowfall, observed snow depth, sky.

The melt itself is computed in the viewer (web/src/model/tools/snowModel.ts), from these numbers.
"""

from __future__ import annotations

import datetime as dt
import json
import sys
import time
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402

WORK = config.DATA / "model3d"
WEB = config.WEB_DATA / config.SITE / "model"

STATION = "USW00013739"
STATION_NAME = "Philadelphia International Airport (PHL)"
NCEI = "https://www.ncei.noaa.gov/access/services/data/v1"
POWER_DAILY = "https://power.larc.nasa.gov/api/temporal/daily/point"
POWER_CLIM = "https://power.larc.nasa.gov/api/temporal/climatology/point"
UA = {"User-Agent": "clm-snow-climate/1.0"}

WINTERS = 15  # winters back from the latest one
MIN_STORM_MM = 25.0  # 1 in of snowfall
FOLLOW = 45  # days kept after each storm
TYPICAL_START = "01-25"  # the typical scenario's storm ends on this day (as the approved persistence method)


def get_json(url: str, params: dict, tries: int = 4):
    for i in range(tries):
        try:
            r = requests.get(url, params=params, headers=UA, timeout=120)
            if r.ok:
                return r.json()
            print(f"  {url} -> HTTP {r.status_code}: {r.text[:200]}")
        except requests.RequestException as e:
            print(f"  {url} -> {e}")
        time.sleep(3 * (i + 1))
    raise SystemExit(f"no answer from {url}")


def num(v) -> float | None:
    if v is None:
        return None
    try:
        x = float(str(v).strip())
    except ValueError:
        return None
    return None if x <= -9999 else x


def f2c(f: float | None) -> float | None:
    return None if f is None else round((f - 32) * 5 / 9, 2)


def ghcn(start: str, end: str) -> dict[str, dict]:
    rows = get_json(
        NCEI,
        {
            "dataset": "daily-summaries",
            "stations": STATION,
            "startDate": start,
            "endDate": end,
            "dataTypes": "SNOW,SNWD,WESD,PRCP,TMAX,TMIN",
            "units": "metric",
            "format": "json",
            "includeAttributes": "true",
        },
    )
    out = {}
    for r in rows:
        d = {k: num(r.get(k)) for k in ("SNOW", "SNWD", "WESD", "PRCP", "TMAX", "TMIN")}
        # a trace of snow or rain is stored as 0 with measurement flag T
        for k in ("SNOW", "PRCP"):
            a = (r.get(f"{k}_ATTRIBUTES") or "").split(",")
            d[f"{k}_trace"] = bool(a and a[0] == "T")
        out[r["DATE"][:10]] = d
    return out


def power_daily(lon: float, lat: float, start: str, end: str) -> dict[str, dict]:
    js = get_json(
        POWER_DAILY,
        {
            "parameters": "ALLSKY_SFC_SW_DWN,CLRSKY_SFC_SW_DWN,ALLSKY_SFC_SW_DIFF,ALLSKY_SFC_LW_DWN",
            "community": "RE",
            "longitude": lon,
            "latitude": lat,
            "start": start.replace("-", ""),
            "end": end.replace("-", ""),
            "format": "JSON",
        },
    )
    p = js["properties"]["parameter"]
    out: dict[str, dict] = {}
    for key, name in (("ALLSKY_SFC_SW_DWN", "ghi"), ("CLRSKY_SFC_SW_DWN", "clear"), ("ALLSKY_SFC_SW_DIFF", "dhi"), ("ALLSKY_SFC_LW_DWN", "lw")):
        for ymd, v in p[key].items():
            day = f"{ymd[:4]}-{ymd[4:6]}-{ymd[6:]}"
            out.setdefault(day, {})[name] = None if v is None or v <= -999 else round(v, 3)
    return out


def storms_of(days: dict[str, dict]) -> list[dict]:
    """Runs of consecutive days with measurable snowfall of MIN_STORM_MM or more in all, that lay on the ground
    (observed depth of 1 in or more on a storm day or the morning after)."""
    runs: list[list[str]] = []
    prev = None
    for day in sorted(days):
        s = days[day]["SNOW"]
        if s is not None and s > 0:
            d = dt.date.fromisoformat(day)
            if prev is not None and (d - prev).days == 1:
                runs[-1].append(day)
            else:
                runs.append([day])
            prev = d
    out = []
    for r in runs:
        total = sum(days[x]["SNOW"] or 0 for x in r)
        after = (dt.date.fromisoformat(r[-1]) + dt.timedelta(days=1)).isoformat()
        depth = max((days.get(x, {}).get("SNWD") or 0 for x in [*r, after]), default=0)
        if total >= MIN_STORM_MM and depth >= 25:
            out.append({"days": r, "snow_mm": total})
    return out


def winter_of(day: str) -> str:
    d = dt.date.fromisoformat(day)
    y = d.year if d.month >= 7 else d.year - 1
    return f"{y}-{str(y + 1)[2:]}"


def main() -> None:
    lon, lat = config.CENTER_LONLAT
    today = dt.date.today()
    latest_winter_start = today.year if today.month >= 7 else today.year - 1
    first = dt.date(latest_winter_start - WINTERS, 7, 1)
    print(f"GHCN-Daily {STATION} {first} .. {today}")
    days = ghcn(first.isoformat(), today.isoformat())
    last_day = max(days)
    print(f"  {len(days)} days, last {last_day}")

    by_winter: dict[str, dict] = {}
    for s in storms_of(days):
        w = winter_of(s["days"][0])
        if w not in by_winter or s["snow_mm"] > by_winter[w]["snow_mm"]:
            by_winter[w] = s
    chosen = [by_winter[w] for w in sorted(by_winter)][-(WINTERS + 1):]

    storms = []
    for s in chosen:
        start, end = s["days"][0], s["days"][-1]
        stop = min(dt.date.fromisoformat(end) + dt.timedelta(days=FOLLOW), dt.date.fromisoformat(last_day))
        span = [(dt.date.fromisoformat(start) + dt.timedelta(days=i)).isoformat() for i in range((stop - dt.date.fromisoformat(start)).days + 1)]
        sky = power_daily(lon, lat, start, stop.isoformat())
        rows = []
        for day in span:
            g = days.get(day, {})
            k = sky.get(day, {})
            rows.append(
                [
                    day,
                    g.get("TMAX"),
                    g.get("TMIN"),
                    None if g.get("SNOW") is None else round(g["SNOW"] / 10, 1),  # cm
                    None if g.get("SNWD") is None else round(g["SNWD"] / 10, 1),  # cm
                    g.get("PRCP"),  # mm
                    k.get("ghi"),
                    k.get("dhi"),
                    k.get("clear"),
                    k.get("lw"),
                ]
            )
        n_storm = len(s["days"])
        # the snow's water: the liquid equivalent measured in the gauge over the storm's days (PRCP). When that is
        # under 5 cm of snow per cm of water, sleet or rain fell with the snow and much of that water ran off: then
        # the NWS 10:1 rule of thumb (snowfall / 10) stands in, and the storm says so.
        prcp = sum(days[x]["PRCP"] or 0 for x in s["days"])
        ratio = s["snow_mm"] / prcp if prcp > 0 else None
        if ratio is not None and ratio >= 5:
            water, water_src = prcp, "gauge"
        else:
            water, water_src = s["snow_mm"] / 10, "ratio10"
        # WESD (water in all the snow on the ground) when the station reported it; shown, not used (it is sparse and
        # sometimes far off the gauge, e.g. 2.5 mm under 33 cm on 2014-01-22)
        wesd = None
        for x in (end, (dt.date.fromisoformat(end) + dt.timedelta(days=1)).isoformat()):
            v = days.get(x, {}).get("WESD")
            if v is not None:
                wesd = {"date": x, "mm": v}
                break
        # observed: the first day after the storm with no snow on the ground at PHL (SNWD 0, i.e. under 0.5 in),
        # and the first later snowfall of 1 in or more (which spoils the comparison if it comes first)
        cleared = None
        later = None
        for i, r in enumerate(rows[n_storm:], start=1):
            if later is None and r[3] is not None and r[3] >= 2.5:
                later = i
            if cleared is None and r[4] is not None and r[4] == 0:
                cleared = i
        max_depth = max((r[4] for r in rows[: n_storm + 2] if r[4] is not None), default=None)
        sky_missing = sum(1 for r in rows if r[6] is None or r[9] is None)
        storms.append(
            {
                "id": start,
                "winter": winter_of(start),
                "start": start,
                "end": end,
                "storm_days": n_storm,
                "snow_cm": round(s["snow_mm"] / 10, 1),
                "water_mm": round(water, 1),
                "water_src": water_src,
                "prcp_mm": round(prcp, 1),
                "wesd": wesd,
                "depth_max_cm": max_depth,
                "observed_clear_day": cleared,
                "later_snow_day": later,
                "sky_missing_days": sky_missing,
                "days": rows,
            }
        )
        print(f"  {winter_of(start)} {start}..{end}: {s['snow_mm'] / 10:.1f} cm, water {water:.1f} mm ({water_src}, gauge {prcp:.1f}), PHL clear on day {cleared}, later snow day {later}, sky gaps {sky_missing}")

    print("normals 1991-2020 (monthly, daily)")
    mly = get_json(NCEI, {"dataset": "normals-monthly-1991-2020", "stations": STATION, "format": "json", "units": "standard"})
    months = []
    for r in sorted(mly, key=lambda r: r["DATE"]):
        months.append(
            {
                "month": int(r["DATE"]),
                "tmax_c": f2c(num(r.get("MLY-TMAX-NORMAL"))),
                "tmin_c": f2c(num(r.get("MLY-TMIN-NORMAL"))),
                "snow_cm": None if num(r.get("MLY-SNOW-NORMAL")) is None else round(num(r.get("MLY-SNOW-NORMAL")) * 2.54, 1),
                "snow_in": num(r.get("MLY-SNOW-NORMAL")),
                "days_snwd_ge1in": num(r.get("MLY-SNWD-AVGNDS-GE001WI")),
            }
        )
    dly = get_json(
        NCEI,
        {
            "dataset": "normals-daily-1991-2020",
            "stations": STATION,
            "startDate": "2010-01-01",
            "endDate": "2010-12-31",
            "dataTypes": "DLY-TMAX-NORMAL,DLY-TMIN-NORMAL",
            "format": "json",
            "units": "standard",
        },
    )
    daily = {r["DATE"]: (f2c(num(r["DLY-TMAX-NORMAL"])), f2c(num(r["DLY-TMIN-NORMAL"]))) for r in dly}

    print("NASA POWER climatology")
    clim = get_json(
        POWER_CLIM,
        {"parameters": "ALLSKY_SFC_SW_DWN,CLRSKY_SFC_SW_DWN,ALLSKY_SFC_SW_DIFF,ALLSKY_SFC_LW_DWN", "community": "RE", "longitude": lon, "latitude": lat, "format": "JSON"},
    )
    cp = clim["properties"]["parameter"]
    mon = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"]
    for m in months:
        k = mon[m["month"] - 1]
        m["ghi"] = round(cp["ALLSKY_SFC_SW_DWN"][k], 3)
        m["dhi"] = round(cp["ALLSKY_SFC_SW_DIFF"][k], 3)
        m["clear"] = round(cp["CLRSKY_SFC_SW_DWN"][k], 3)
        m["lw"] = round(cp["ALLSKY_SFC_LW_DWN"][k], 3)
    clim_range = clim["header"].get("range", "")

    # the typical scenario: the storm ends on TYPICAL_START (day 0); then FOLLOW days of normal highs and lows and
    # the month's average sky. A non-leap year's calendar.
    t0 = dt.date(2010, int(TYPICAL_START[:2]), int(TYPICAL_START[3:]))
    typical = []
    for i in range(FOLLOW + 1):
        d = t0 + dt.timedelta(days=i)
        mmdd = d.strftime("%m-%d")
        m = months[d.month - 1]
        tx, tn = daily[mmdd]
        typical.append([mmdd, tx, tn, None, None, None, m["ghi"], m["dhi"], m["clear"], m["lw"]])

    out = {
        "version": 1,
        "retrieved": today.isoformat(),
        "station": {"id": STATION, "name": STATION_NAME, "lat": 39.8733, "lon": -75.2268},
        "point": {"lon": lon, "lat": lat, "note": "the box centre, for NASA POWER"},
        "columns": ["date", "tmax_c", "tmin_c", "snow_cm", "snwd_cm", "prcp_mm", "ghi_kwh", "dhi_kwh", "clear_kwh", "lw_kwh"],
        "units": {
            "tmax_c": "°C, daily highest (GHCN TMAX)",
            "tmin_c": "°C, daily lowest (GHCN TMIN)",
            "snow_cm": "cm of new snow that day (GHCN SNOW)",
            "snwd_cm": "cm of snow on the ground, morning observation (GHCN SNWD)",
            "prcp_mm": "mm of precipitation, liquid equivalent (GHCN PRCP)",
            "ghi_kwh": "kWh/m² a day, all-sky shortwave on a flat surface (POWER ALLSKY_SFC_SW_DWN)",
            "dhi_kwh": "kWh/m² a day, its diffuse part (POWER ALLSKY_SFC_SW_DIFF)",
            "clear_kwh": "kWh/m² a day, clear-sky shortwave (POWER CLRSKY_SFC_SW_DWN)",
            "lw_kwh": "kWh/m² a day, all-sky longwave from the sky (POWER ALLSKY_SFC_LW_DWN)",
        },
        "sources": [
            {
                "id": "ghcn",
                "name": f"NOAA NCEI, Global Historical Climatology Network – Daily (GHCN-Daily), station {STATION}, {STATION_NAME}",
                "url": f"{NCEI}?dataset=daily-summaries&stations={STATION}",
                "vintage": f"{first.isoformat()} to {last_day}, retrieved {today.isoformat()}",
            },
            {
                "id": "normals",
                "name": f"NOAA NCEI, U.S. Climate Normals 1991–2020, monthly and daily, station {STATION}",
                "url": f"{NCEI}?dataset=normals-monthly-1991-2020&stations={STATION}",
                "vintage": f"1991–2020, retrieved {today.isoformat()}",
            },
            {
                "id": "power",
                "name": "NASA POWER (Prediction Of Worldwide Energy Resources), daily shortwave and longwave from the sky (CERES SYN1deg), at the box centre",
                "url": POWER_DAILY,
                "vintage": f"daily values for each storm's days, retrieved {today.isoformat()}; climatology {clim_range}",
            },
        ],
        "normals": {"period": "1991-2020", "months": months},
        "typical": {"end": TYPICAL_START, "days": typical, "note": "normal daily highs and lows (1991–2020) and the month's average sky (NASA POWER climatology)"},
        "storms": storms,
    }
    text = json.dumps(out, separators=(",", ":"), ensure_ascii=False)
    WORK.mkdir(parents=True, exist_ok=True)
    (WORK / "snow_climate.json").write_text(text)
    WEB.mkdir(parents=True, exist_ok=True)
    (WEB / "snow_climate.json").write_text(text)
    print(f"wrote {WORK / 'snow_climate.json'} and {WEB / 'snow_climate.json'} ({len(text) / 1e3:.0f} kB, {len(storms)} storms)")


if __name__ == "__main__":
    main()
