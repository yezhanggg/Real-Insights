"""Snow melt: calibrate and validate the Snow tool's melt model against observed snow depth (method: snow-melt.md).

    SITE=center-city .venv/bin/python model3d/snow_calibrate.py        # writes model3d/snow_calibration.json

What it does (real data only; every event, station and number is in the output file):
  1. Gathers GHCN-Daily for Philadelphia stations that report snow depth (SNWD): the airport (USW00013739), the
     co-op stations in Center City (Franklin Institute USC00366886, about 1 km from the box centre; Center City
     USC00366878) and CoCoRaHS observers in Philadelphia County, winters 2011-12 on. Temperatures come from the
     airport for every station, as in the viewer (TEMPS_FROM_FRANKLIN=1 uses the Franklin Institute's own for the
     Center City stations instead: on 2026-12-13 that fitted the Center City snow worse, 1.34 -> 1.59 days mean
     absolute error at the Franklin Institute). The sky (shortwave, diffuse, longwave) from NASA POWER at the box
     centre.
  2. Finds melt events at each station: a storm (consecutive days of snowfall, 2.5 cm or more in all, 2.5 cm or more
     on the ground after it), its water (the station's own gauge if it has one, else the airport's; the 10:1 rule
     when the gauge's water is under 5 cm of snow per cm, as in snow_climate.py), and the first morning the station
     reports no snow on the ground. Events where 1 cm or more of new snow fell before that morning, or where the
     depth reports have gaps of more than two days, are left out.
  3. Runs the melt model (a line-for-line port of web/src/model/tools/snowModel.ts; check_port() compares the two on
     the airport storms) for open ground (f = 1: an observer's snow board is in the open) with one melt scale k,
     and compares the day the model's snow is gone with the observed one.
  4. Fits k on the events of odd-numbered winters (2011-12, 2013-14, ...) and tests it on the even ones; then
     leave-one-winter-out. Reports the days-to-clear error (bias, mean absolute error) and, morning by morning, the
     share of the snow left (model water share vs observed depth share: depth also falls by settling, so this one
     is only a rough check).
"""

from __future__ import annotations

import datetime as dt
import json
import math
import os
import sys
import time
from pathlib import Path

import requests

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402

WORK = config.DATA / "model3d"
CACHE = WORK / "snow_cal"
NCEI = "https://www.ncei.noaa.gov/access/services/data/v1"
POWER_DAILY = "https://power.larc.nasa.gov/api/temporal/daily/point"
UA = {"User-Agent": "clm-snow-calibrate/1.0"}
START = "2011-07-01"

AIRPORT = "USW00013739"
FRANKLIN = "USC00366886"
# station id: (name, km from the box centre, temperature source)
STATIONS = {
    AIRPORT: ("Philadelphia International Airport", 10.2, AIRPORT),
    FRANKLIN: ("Phila Franklin Institute (co-op)", 1.0, FRANKLIN),
    "USC00366878": ("Phila Center City (co-op)", 2.1, FRANKLIN),
    "US1PAPH0034": ("Philadelphia 3.6 SSW (CoCoRaHS)", 1.2, FRANKLIN),
}
if os.environ.get("TEMPS_FROM_FRANKLIN") != "1":
    STATIONS = {k: (v[0], v[1], AIRPORT) for k, v in STATIONS.items()}
STATIONS = {
    **STATIONS,
    "US1PAPH0008": ("Philadelphia 2.7 WNW (CoCoRaHS)", 8.2, AIRPORT),
    "US1PAPH0012": ("Philadelphia 2.1 NE (CoCoRaHS)", 10.0, AIRPORT),
    "US1PAPH0006": ("Wyndmoor 3.0 SSW (CoCoRaHS)", 11.5, AIRPORT),
    "US1PAPH0004": ("Philadelphia 4.7 NE (CoCoRaHS)", 14.0, AIRPORT),
    "US1PAPH0002": ("Rockledge 1.3 SE (CoCoRaHS)", 15.0, AIRPORT),
}
FOLLOW = 30
LAT, LON = 39.952, -75.165  # box centre (config.CENTER_LONLAT, rounded)

# the model's settings: must match MELT2 in web/src/model/tools/snowModel.ts
TF, SRF, TT = 0.05, 0.0094, 1.0
P1, P2 = 0.713, 0.112
LW_SNOW = 0.99 * 5.670374e-8 * 273.15**4
PEAK = 15


def get_json(url: str, params: dict, tries: int = 4):
    for i in range(tries):
        try:
            r = requests.get(url, params=params, headers=UA, timeout=300)
            if r.ok:
                return r.json()
            print(f"  {url} -> HTTP {r.status_code}: {r.text[:200]}")
        except requests.RequestException as e:
            print(f"  {url} -> {e}")
        time.sleep(3 * (i + 1))
    raise SystemExit(f"no answer from {url}")


def num(v):
    try:
        x = float(str(v).strip())
    except (TypeError, ValueError):
        return None
    return None if x <= -9999 else x


def ghcn(sid: str, end: str) -> dict[str, dict]:
    p = CACHE / f"{sid}.json"
    if p.exists() and json.loads(p.read_text()).get("end") == end:
        return json.loads(p.read_text())["days"]
    rows = get_json(NCEI, {"dataset": "daily-summaries", "stations": sid, "startDate": START, "endDate": end, "dataTypes": "SNOW,SNWD,PRCP,TMAX,TMIN", "units": "metric", "format": "json"})
    days = {r["DATE"][:10]: {k: num(r.get(k)) for k in ("SNOW", "SNWD", "PRCP", "TMAX", "TMIN")} for r in rows}
    p.write_text(json.dumps({"end": end, "days": days}))
    return days


def power(end: str) -> dict[str, tuple]:
    p = CACHE / "power.json"
    if p.exists() and json.loads(p.read_text()).get("end") == end:
        d = json.loads(p.read_text())["days"]
        return {k: tuple(v) for k, v in d.items()}
    out: dict[str, list] = {}
    y0 = int(START[:4])
    for y in range(y0, int(end[:4]) + 1):
        js = get_json(
            POWER_DAILY,
            {"parameters": "ALLSKY_SFC_SW_DWN,ALLSKY_SFC_SW_DIFF,ALLSKY_SFC_LW_DWN", "community": "RE", "longitude": LON, "latitude": LAT, "start": f"{y}0101", "end": f"{y}1231" if y < int(end[:4]) else end.replace("-", ""), "format": "JSON"},
        )
        pp = js["properties"]["parameter"]
        for ymd in pp["ALLSKY_SFC_SW_DWN"]:
            vals = [pp[k][ymd] for k in ("ALLSKY_SFC_SW_DWN", "ALLSKY_SFC_SW_DIFF", "ALLSKY_SFC_LW_DWN")]
            out[f"{ymd[:4]}-{ymd[4:6]}-{ymd[6:]}"] = [None if v is None or v <= -999 else v for v in vals]
    p.write_text(json.dumps({"end": end, "days": out}))
    return {k: tuple(v) for k, v in out.items()}


# ------------------------------------------------------------------ the model (port of snowModel.ts)

def _eastern_offset_h(d: dt.date) -> int:
    """US Eastern: -4 h from the second Sunday of March to the first Sunday of November, else -5 h."""
    mar = dt.date(d.year, 3, 8)
    dst0 = mar + dt.timedelta(days=(6 - mar.weekday()) % 7)
    nov = dt.date(d.year, 11, 1)
    dst1 = nov + dt.timedelta(days=(6 - nov.weekday()) % 7)
    return -4 if dst0 <= d < dst1 else -5


def _sun_el(utc: dt.datetime) -> float:
    """NOAA solar position (the spreadsheet's equations, as sunMath.ts), elevation in degrees, no refraction."""
    jd = utc.timestamp() / 86400 + 2440587.5
    t = (jd - 2451545) / 36525
    l0 = (280.46646 + t * (36000.76983 + 0.0003032 * t)) % 360
    m = 357.52911 + t * (35999.05029 - 0.0001537 * t)
    e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t)
    mr = math.radians(m)
    c = math.sin(mr) * (1.914602 - t * (0.004817 + 0.000014 * t)) + math.sin(2 * mr) * (0.019993 - 0.000101 * t) + math.sin(3 * mr) * 0.000289
    lam = l0 + c - 0.00569 - 0.00478 * math.sin(math.radians(125.04 - 1934.136 * t))
    eps0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60
    eps = eps0 + 0.00256 * math.cos(math.radians(125.04 - 1934.136 * t))
    decl = math.degrees(math.asin(math.sin(math.radians(eps)) * math.sin(math.radians(lam))))
    y = math.tan(math.radians(eps / 2)) ** 2
    l0r = math.radians(l0)
    eqt = 4 * math.degrees(y * math.sin(2 * l0r) - 2 * e * math.sin(mr) + 4 * e * y * math.sin(mr) * math.cos(2 * l0r) - 0.5 * y * y * math.sin(4 * l0r) - 1.25 * e * e * math.sin(2 * mr))
    mins = utc.hour * 60 + utc.minute + utc.second / 60
    tst = (mins + eqt + 4 * LON) % 1440
    ha = tst / 4 - 180
    cz = math.sin(math.radians(LAT)) * math.sin(math.radians(decl)) + math.cos(math.radians(LAT)) * math.cos(math.radians(decl)) * math.cos(math.radians(ha))
    return 90 - math.degrees(math.acos(max(-1, min(1, cz))))


_wcache: dict[str, list[float]] = {}


def sun_weights(date: str) -> list[float]:
    if date in _wcache:
        return _wcache[date]
    d = dt.date.fromisoformat(date)
    off = _eastern_offset_h(d)
    w = []
    for h in range(24):
        s = 0.0
        for m in (10, 30, 50):
            local = dt.datetime(d.year, d.month, d.day, h, m, tzinfo=dt.timezone.utc)
            s += max(0.0, math.sin(math.radians(_sun_el(local - dt.timedelta(hours=off)))))
        w.append(s)
    tot = sum(w)
    _wcache[date] = [x / tot if tot else 0 for x in w]
    return _wcache[date]


def day_hours(date: str, tmax: float, tmin: float, acc: float, ghi: float, dhi: float, lw: float) -> list[tuple[float, float]]:
    albedo = min(P1, P1 - P2 * math.log10(max(1.0, acc)))
    w = sun_weights(date)
    lw_net = lw * 1000 / 24 - LW_SNOW
    out = []
    for h in range(24):
        t = (tmax + tmin) / 2 + (tmax - tmin) / 2 * math.cos(2 * math.pi * (h + 0.5 - PEAK) / 24)
        if t <= TT:
            continue
        out.append((TF * t + SRF * ((1 - albedo) * dhi * 1000 * w[h] + lw_net), SRF * (1 - albedo) * (ghi - dhi) * 1000 * w[h]))
    return out


def melt_series(rows: list[dict], f: float) -> list[float]:
    """mm melted on each day after the storm (rows: those days, with tmax, tmin, ghi, dhi, lw)."""
    acc = 0.0
    out = []
    for r in rows:
        acc += max(0.0, r["tmax"])
        hrs = day_hours(r["date"], r["tmax"], r["tmin"], acc, r["ghi"], min(r["dhi"], r["ghi"]), r["lw"])
        out.append(sum(max(0.0, c + k * f) for c, k in hrs))
    return out


def clear_day(water: float, melt: list[float], k: float = 1.0) -> float | None:
    prev = 0.0
    for i, m in enumerate(melt, start=1):
        cur = prev + k * m
        if cur >= water:
            return i - 1 + ((water - prev) / (cur - prev) if cur > prev else 1)
        prev = cur
    return None


# ------------------------------------------------------------------ events

def events_at(sid: str, days: dict, temps: dict, airport: dict, sky: dict) -> list[dict]:
    out = []
    dates = sorted(days)
    i = 0
    while i < len(dates):
        s = days[dates[i]].get("SNOW")
        if not s or s <= 0:
            i += 1
            continue
        run = [dates[i]]
        while i + 1 < len(dates) and (dt.date.fromisoformat(dates[i + 1]) - dt.date.fromisoformat(run[-1])).days == 1 and (days[dates[i + 1]].get("SNOW") or 0) > 0:
            i += 1
            run.append(dates[i])
        i += 1
        snow = sum(days[x]["SNOW"] for x in run)
        end = dt.date.fromisoformat(run[-1])
        nxt = lambda n: (end + dt.timedelta(days=n)).isoformat()  # noqa: E731
        peak = max((days.get(x, {}).get("SNWD") or 0) for x in [*run, nxt(1)])
        if snow < 25 or peak < 25:
            continue
        # water: the station's gauge, else the airport's
        own = [days[x].get("PRCP") for x in run]
        prcp = sum(own) if all(v is not None for v in own) else sum((airport.get(x, {}).get("PRCP") or 0) for x in run)
        water, src = (prcp, "gauge") if prcp > 0 and snow / prcp >= 5 else (snow / 10, "ratio10")
        # observed: the first morning with no snow on the ground; reasons to leave the event out
        cleared = None
        reason = None
        last_seen = 0
        depths = []
        for n in range(1, FOLLOW + 1):
            d = days.get(nxt(n), {})
            sn = d.get("SNOW")
            if sn is not None and sn >= 10:
                reason = f"new snow on day {n}"
                break
            v = d.get("SNWD")
            if v is None:
                if n - last_seen > 2:
                    reason = "depth reports missing"
                    break
                continue
            last_seen = n
            depths.append((n, v))
            if v == 0:
                cleared = n
                break
        if cleared is None and reason is None:
            reason = f"still snow after {FOLLOW} days"
        # weather for the days after: temperatures (station's source, else the airport), sky (POWER)
        rows = []
        for n in range(1, FOLLOW + 1):
            day = nxt(n)
            t = temps.get(day, {})
            a = airport.get(day, {})
            tmax = t.get("TMAX") if t.get("TMAX") is not None else a.get("TMAX")
            tmin = t.get("TMIN") if t.get("TMIN") is not None else a.get("TMIN")
            k = sky.get(day)
            if tmax is None or tmin is None or not k or None in k:
                break
            rows.append({"date": day, "tmax": tmax, "tmin": tmin, "ghi": k[0], "dhi": k[1], "lw": k[2]})
        out.append(
            {
                "station": sid,
                "start": run[0],
                "end": run[-1],
                "winter": (lambda d: d.year if d.month >= 7 else d.year - 1)(dt.date.fromisoformat(run[0])),
                "snow_cm": round(snow / 10, 1),
                "peak_depth_cm": round(peak / 10, 1),
                "water_mm": round(water, 1),
                "water_src": src,
                "observed_clear_morning": cleared,
                "depths": depths,
                "excluded": reason,
                "rows": rows,
            }
        )
    return out


def check_port() -> None:
    """The port against the viewer's own numbers: snow_climate.json's airport storms, open ground (TS: snowModel.ts)."""
    web = config.WEB_DATA / config.SITE / "model" / "snow_climate.json"
    if not web.exists():
        return
    c = json.loads(web.read_text())
    for s in c["storms"]:
        rows = [{"date": r[0], "tmax": r[1], "tmin": r[2], "ghi": r[6], "dhi": r[7], "lw": r[9]} for r in s["days"][s["storm_days"]:]]
        rows = [r for r in rows if None not in r.values()]
        d = clear_day(s["water_mm"], melt_series(rows, 1.0))
        print(f"  port check {s['id']}: open ground {d if d is None else round(d, 2)} days")


def main() -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    end = (dt.date.today() - dt.timedelta(days=5)).isoformat()
    print("POWER sky", START, end)
    sky = power(end)
    data = {}
    for sid in STATIONS:
        print("GHCN", sid)
        data[sid] = ghcn(sid, end)
    airport = data[AIRPORT]
    events = []
    for sid, (_, _, tsrc) in STATIONS.items():
        events += events_at(sid, data[sid], data[tsrc], airport, sky)
    usable = [e for e in events if e["excluded"] is None and len(e["rows"]) >= (e["observed_clear_morning"] or 0)]
    print(f"{len(events)} events, {len(usable)} usable")
    for e in usable:
        e["melt_open"] = melt_series(e["rows"], 1.0)

    # observed: snow gone between the morning before (day N-1, about 7 AM, i.e. N - 1.7) and that morning (N - 0.7)
    def err(e, k):
        d = clear_day(e["water_mm"], e["melt_open"], k)
        n = e["observed_clear_morning"]
        lo, hi = n - 1.7, n - 0.7
        if d is None:
            return FOLLOW - hi
        return 0.0 if lo <= d <= hi else (d - hi if d > hi else d - lo)

    def stats(evs, k):
        es = [err(e, k) for e in evs]
        return {"n": len(es), "bias_days": round(sum(es) / len(es), 2), "mae_days": round(sum(abs(x) for x in es) / len(es), 2), "within_obs_window": sum(1 for x in es if x == 0)}

    grid = [round(0.3 + 0.01 * i, 2) for i in range(171)]  # k from 0.30 to 2.00

    def fit(evs):
        return min(grid, key=lambda k: (sum(abs(err(e, k)) for e in evs), abs(k - 1)))

    def protocol(evs):
        """fit on odd winters, test on even; leave one winter out; fit on all."""
        train = [e for e in evs if e["winter"] % 2 == 1]
        test = [e for e in evs if e["winter"] % 2 == 0]
        k_fit = fit(train)
        loo = []
        for w in sorted({e["winter"] for e in evs}):
            kw = fit([e for e in evs if e["winter"] != w])
            loo += [(err(e, kw), kw) for e in evs if e["winter"] == w]
        return {
            "uncalibrated_k1": {"all": stats(evs, 1.0), "train_odd_winters": stats(train, 1.0), "test_even_winters": stats(test, 1.0)},
            "fit_on_odd_winters": {"k": k_fit, "train": stats(train, k_fit), "test_even_winters": stats(test, k_fit)},
            "leave_one_winter_out": {
                "n": len(loo),
                "bias_days": round(sum(x for x, _ in loo) / len(loo), 2),
                "mae_days": round(sum(abs(x) for x, _ in loo) / len(loo), 2),
                "within_obs_window": sum(1 for x, _ in loo if x == 0),
                "k_range": [min(k for _, k in loo), max(k for _, k in loo)],
            },
            "fit_on_all": {"k": fit(evs), "all": stats(evs, fit(evs))},
        }

    k_all = fit(usable)
    classes = {"under_10cm": [e for e in usable if e["snow_cm"] < 10], "10_to_20cm": [e for e in usable if 10 <= e["snow_cm"] < 20], "20cm_plus": [e for e in usable if e["snow_cm"] >= 20]}
    big = [e for e in usable if e["snow_cm"] >= 10]
    result = {
        "retrieved": dt.date.today().isoformat(),
        "stations": {k: {"name": v[0], "km_from_box": v[1], "temperatures": v[2]} for k, v in STATIONS.items()},
        "sources": [
            "NOAA NCEI GHCN-Daily (SNOW, SNWD, PRCP, TMAX, TMIN), stations above, " + START + " on",
            "NASA POWER daily (CERES SYN1deg) ALLSKY_SFC_SW_DWN, ALLSKY_SFC_SW_DIFF, ALLSKY_SFC_LW_DWN at the box centre",
        ],
        "events": len(events),
        "usable": len(usable),
        "excluded": {r: sum(1 for e in events if e["excluded"] == r) for r in sorted({str(e["excluded"]) for e in events if e["excluded"]})},
        "all_storms": protocol(usable),
        "storms_10cm_plus": protocol(big),
        "by_size_k1": {c: stats(ev, 1.0) for c, ev in classes.items() if ev},
        "by_size_k_all": {c: stats(ev, k_all) for c, ev in classes.items() if ev},
        "by_station": {sid: {"n": len(ev), "k1": stats(ev, 1.0), "k_all": stats(ev, k_all)} for sid in STATIONS if (ev := [e for e in usable if e["station"] == sid])},
        "rows": [
            {
                "station": e["station"],
                "storm": f"{e['start']}..{e['end']}",
                "snow_cm": e["snow_cm"],
                "water_mm": e["water_mm"],
                "water_src": e["water_src"],
                "observed_clear_morning": e["observed_clear_morning"],
                "model_k1": (lambda d: None if d is None else round(d, 2))(clear_day(e["water_mm"], e["melt_open"], 1.0)),
                "model_k_all": (lambda d: None if d is None else round(d, 2))(clear_day(e["water_mm"], e["melt_open"], k_all)),
            }
            for e in usable
        ],
    }
    # depth share check: model water share left vs observed depth share left, each morning before the snow cleared
    def share_rmse(k):
        sq = []
        for e in usable:
            peak = max(v for _, v in e["depths"]) if e["depths"] else 0
            if peak <= 0:
                continue
            cum = 0.0
            melts = e["melt_open"]
            for n, v in e["depths"]:
                cum = sum(melts[: n - 1]) * k + 0.3 * melts[n - 1] * k if n - 1 < len(melts) else cum  # ~7 AM on day n
                sq.append((max(0.0, 1 - cum / e["water_mm"]) - v / peak) ** 2)
        return round(math.sqrt(sum(sq) / len(sq)), 3) if sq else None

    result["depth_share_rmse"] = {"k1": share_rmse(1.0), "k_all": share_rmse(k_all)}
    (WORK / "snow_calibration.json").write_text(json.dumps(result, indent=1))
    print(json.dumps({k: v for k, v in result.items() if k not in ("rows", "stations", "sources")}, indent=1))
    check_port()


if __name__ == "__main__":
    main()
