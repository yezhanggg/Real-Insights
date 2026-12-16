"""Real weather for the sun tool's solar energy (method: content/methods/solar-irradiance.md).

    SITE=center-city .venv/bin/python model3d/solar.py

A typical meteorological year (TMY) of hourly sunlight for the box centre from the EU JRC's PVGIS, built on the
NREL National Solar Radiation Database (PVGIS-NSRDB, 2005-2015; PVGIS 5.2 API, no key). PVGIS 5.3 offers only
ERA5 over North America (a reanalysis, not satellite-based); its yearly totals are written beside for comparison.

The viewer shades the direct beam with its own GPU shadow test (shadowEngine.ts) and the diffuse sky with a sky
view factor, so it needs the sunlight, not the PV output:
- direct: every TMY hour with the sun up is put in a bin by (month, first or second half of the month, UTC hour);
  a bin keeps its beam (sum of DNI x 1 h, kWh/m² normal to the sun) and the DNI-weighted mean sun direction
  (pvlib's NREL SPA, apparent elevation). About 340 bins, so about 340 shadow maps for a whole year.
- diffuse: the diffuse horizontal (DHI) totals per month (isotropic sky, kWh/m²).
- checks: closure (GHI = DNI cos Z + DHI) hour by hour, the error from binning, and the time stamps' offset (the
  offset whose sun positions close the hourly balance best is used).

Writes data/<site>/model3d/solar.json and the web copy (web/public/data/<site>/model/solar.json).
"""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path

import numpy as np
import pandas as pd
import pvlib
import requests
from pyproj import Transformer

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import CX, CY, RAW, WEB, WORK  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402

SRC = RAW / "solar_src"
API = "https://re.jrc.ec.europa.eu/api"


def tmy(version: str, db: str | None, lat: float, lon: float) -> dict:
    """A PVGIS TMY (kept in solar_src/: a rerun without the network uses the copy)."""
    SRC.mkdir(parents=True, exist_ok=True)
    p = SRC / f"pvgis_{version}_{db or 'default'}.json"
    if not p.exists():
        q = {"lat": round(lat, 5), "lon": round(lon, 5), "outputformat": "json", "usehorizon": 0}
        if db:
            q["raddatabase"] = db
        r = requests.get(f"{API}/{version}/tmy", params=q, timeout=120)
        r.raise_for_status()
        p.write_text(r.text)
    return json.loads(p.read_text())


def frame(d: dict) -> pd.DataFrame:
    df = pd.DataFrame(d["outputs"]["tmy_hourly"])
    df.index = pd.to_datetime(df["time(UTC)"], format="%Y%m%d:%H%M", utc=True)
    return df


def main() -> None:
    lon, lat = Transformer.from_crs(config.CRS, 4326, always_xy=True).transform(CX, CY)
    d = tmy("v5_2", "PVGIS-NSRDB", lat, lon)
    df = frame(d)
    ghi, dni, dhi = df["G(h)"].to_numpy(float), df["Gb(n)"].to_numpy(float), df["Gd(h)"].to_numpy(float)
    # TMY months come from different years: put every hour on one (non-leap) year for the sun's position
    t = pd.to_datetime({"year": 2023, "month": df.index.month, "day": df.index.day, "hour": df.index.hour}, utc=True)
    t = pd.DatetimeIndex(t)

    # the time stamps' offset: the one whose sun closes GHI = DNI cos Z + DHI best
    best = None
    for off in (-0.5, 0.0, 0.5):
        sp = pvlib.solarposition.get_solarposition(t + pd.Timedelta(hours=off), lat, lon)
        cz = np.cos(np.radians(sp["apparent_zenith"].to_numpy()))
        m = ghi > 20
        err = float(np.mean(np.abs(dni[m] * np.clip(cz[m], 0, None) + dhi[m] - ghi[m])))
        print(f"  offset {off:+.1f} h: mean |closure| {err:.1f} W/m²")
        if best is None or err < best[1]:
            best = (off, err, sp)
    off, closure, sp = best
    el = sp["apparent_elevation"].to_numpy()
    az = sp["azimuth"].to_numpy()
    up = el > 0

    # bins: (month, half, UTC hour) of the beam, with the DNI-weighted sun direction
    e_, n_, u_ = np.cos(np.radians(el)) * np.sin(np.radians(az)), np.cos(np.radians(el)) * np.cos(np.radians(az)), np.sin(np.radians(el))
    month = t.month.to_numpy()
    half = (t.day.to_numpy() > 15).astype(int)
    hour = t.hour.to_numpy()
    bins = []
    beam_h_exact = np.zeros(12)
    beam_h_binned = np.zeros(12)
    use = up & (dni > 0)
    for (mo, hf, hr), idx in pd.Series(np.arange(len(t))[use]).groupby([month[use], half[use], hour[use]]):
        i = idx.to_numpy()
        w = dni[i]
        v = np.array([np.sum(w * e_[i]), np.sum(w * n_[i]), np.sum(w * u_[i])])
        v /= np.linalg.norm(v)
        b_el = float(np.degrees(np.arcsin(v[2])))
        b_az = float(np.degrees(np.arctan2(v[0], v[1])) % 360)
        kwh = float(w.sum() / 1000)
        if b_el <= 0:
            continue
        bins.append([int(mo), round(b_az, 2), round(b_el, 2), round(kwh, 4)])
        beam_h_exact[mo - 1] += float(np.sum(w * u_[i]) / 1000)
        beam_h_binned[mo - 1] += kwh * v[2]

    def monthly(a: np.ndarray, mask=None) -> list[float]:
        a = np.where(mask, a, 0) if mask is not None else a
        return [round(float(a[month == m].sum() / 1000), 2) for m in range(1, 13)]

    ghi_m, dni_m, dhi_m = monthly(ghi), monthly(dni, up), monthly(dhi)
    try:
        era = frame(tmy("v5_3", "PVGIS-ERA5", lat, lon))
        era_cmp = {"what": "PVGIS 5.3 TMY on ERA5 (2005-2023), for comparison only",
                   "ghi_kwh": round(float(era["G(h)"].sum() / 1000), 1), "dni_kwh": round(float(era["Gb(n)"].sum() / 1000), 1),
                   "dhi_kwh": round(float(era["Gd(h)"].sum() / 1000), 1)}
    except Exception as e:  # noqa: BLE001
        era_cmp = {"error": f"{type(e).__name__}: {e}"}

    out = {
        "source": {
            "what": "Typical meteorological year, hourly: global and diffuse horizontal, direct normal irradiance",
            "dataset": f"PVGIS-NSRDB ({d['inputs']['meteo_data']['year_min']}-{d['inputs']['meteo_data']['year_max']}): "
                       "NREL National Solar Radiation Database via the EU JRC PVGIS 5.2 API",
            "url": f"{API}/v5_2/tmy?lat={lat:.5f}&lon={lon:.5f}&raddatabase=PVGIS-NSRDB&usehorizon=0",
            "months_selected": d["outputs"]["months_selected"],
            "credit": "European Commission JRC, PVGIS; NREL NSRDB",
            "fetched": time.strftime("%Y-%m-%d", time.localtime((SRC / "pvgis_v5_2_PVGIS-NSRDB.json").stat().st_mtime)),
            "sun_position": f"pvlib {pvlib.__version__} NREL SPA, apparent elevation",
        },
        "lat": round(lat, 5),
        "lon": round(lon, 5),
        "time_offset_h": off,
        "bins_format": "[month 1-12, azimuth deg from true north, elevation deg, beam kWh/m² normal to the sun]",
        "bins": bins,
        "monthly_kwh": {"ghi": ghi_m, "dni": dni_m, "dhi": dhi_m, "beam_horizontal": [round(x, 2) for x in beam_h_exact]},
        "annual_kwh": {"ghi": round(sum(ghi_m), 1), "dni": round(sum(dni_m), 1), "dhi": round(sum(dhi_m), 1),
                       "beam_horizontal": round(float(beam_h_exact.sum()), 1)},
        "checks": {
            "closure_mean_abs_w_m2": round(closure, 1),
            "beam_plus_diffuse_vs_ghi": round(float((beam_h_exact.sum() + sum(dhi_m)) / max(1e-9, sum(ghi_m))), 4),
            "binning_error_horizontal_beam": round(float(beam_h_binned.sum() / max(1e-9, beam_h_exact.sum()) - 1), 5),
            "bins": len(bins),
        },
        "comparison_era5": era_cmp,
    }
    text = json.dumps(out, separators=(",", ":"))
    for p in (WORK / "solar.json", WEB / "solar.json"):
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)
    print(json.dumps({k: out[k] for k in ("annual_kwh", "checks", "comparison_era5", "time_offset_h")}, indent=1))
    print(f"wrote solar.json ({len(text) / 1e3:.0f} kB)")


if __name__ == "__main__":
    main()
