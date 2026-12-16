"""Checks of the sun tool against independent references (results go into the method docs).

    SITE=center-city .venv/bin/python model3d/sun_validate.py prep      # sample points -> sun_validate/samples.json
    node web/tools/validate-sun.mjs                                     # the GPU engine at those points (dev server)
    SITE=center-city .venv/bin/python model3d/sun_validate.py check     # compare; writes sun_validate/report.json

(a) Hours of sun: the GPU engine (web/src/model/tools/shadowEngine.ts) against a CPU ray-cast written here from
    scratch, over the 2024 lidar surface (0.5 m: the lidar's surface inside the City footprints, the lidar ground
    outside; with the canopy grid's crown columns for "in leaf"), with sun positions from pvlib's NREL SPA (not the
    viewer's NOAA code). Three days (equinox, solstices), no trees and trees in leaf.
(b) Canopy heights at the City's inventory trees: the canopy grid's top against the lidar's highest return minus
    ground (lidar.py's 0.5 m dsmax, its own rasterisation), the City's 2015 tree canopy outlines (heights from the
    2015 lidar) and the Meta / WRI 2019 canopy height map.
(c) Solar: the engine's year on open roofs (no shade on any of the three days) against the weather data's global
    horizontal (PVGIS-NSRDB TMY), PVGIS's own horizontal-plane irradiation (PVcalc, angle 0) and pvlib.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pvlib
import requests
from pyproj import Transformer
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import CX, CY, RAW, SIZE, WORK, Grid, rasterize, read_geojson_local  # noqa: E402
from frame import ground_min, lidar  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402

OUT = WORK / "sun_validate"
DAYS = ["2026-03-20", "2026-06-21", "2026-12-21"]
STEP_MIN = 15
LIFT = 1.0  # m: the point is lifted off its surface (the engine lifts about 0.75-1 m along the normal)
N_GROUND, N_ROOF = 300, 200
OPEN_SVF = 0.95  # an "open" roof for the solar check: the engine's sky view factor at least this
INNER = 400.0  # samples within this many metres of the centre (shade from outside the box is not modelled)


def surfaces():
    L = lidar()
    g: Grid = L["fine"]
    dtm_f = ndimage.zoom(L["dtm"], L["coarse"].res / g.res, order=1)[: g.n, : g.n]
    fps = read_geojson_local(RAW / "city_buildings.geojson", buffer=30)
    foot = rasterize([gm for gm, _ in fps], g, values=[1] * len(fps), dtype="uint8") > 0
    dsm = np.where(np.isfinite(L["dsm"]), L["dsm"], dtm_f)
    surf = np.where(foot, np.maximum(dsm, dtm_f), dtm_f).astype(np.float32)
    return g, surf, foot, dtm_f


def prep() -> None:
    g, surf, foot, _ = surfaces()
    rng = np.random.default_rng(13)
    inner_roof = ndimage.binary_erosion(foot, iterations=4)  # 2 m inside a footprint
    far_ground = ~ndimage.binary_dilation(foot, iterations=4)  # 2 m from any footprint
    c, r = g.centers()
    E, N = np.meshgrid(c, r)
    inside = (np.abs(E) < INNER) & (np.abs(N) < INNER)
    pts = []
    for kind, mask, k in (("ground", far_ground & inside, N_GROUND), ("roof", inner_roof & inside, N_ROOF)):
        rr, cc = np.nonzero(mask)
        pick = rng.choice(len(rr), k, replace=False)
        for i in pick:
            pts.append({"kind": kind, "e": float(E[rr[i], cc[i]]), "n": float(N[rr[i], cc[i]])})
    OUT.mkdir(parents=True, exist_ok=True)
    gmin = ground_min()
    for p in pts:
        p["x"], p["z"] = p["e"], -p["n"]
        p["y"] = float(g.sample(surf, p["e"], p["n"], order=0)[0] - gmin)
    (OUT / "samples.json").write_text(json.dumps({"days": DAYS, "points": pts}, indent=0))
    print(f"wrote {len(pts)} samples to {OUT / 'samples.json'}")


def sun_steps(day: str, lat: float, lon: float):
    """Mid-step sun positions from sunrise to sunset (centre 0.833° below the horizon), pvlib SPA."""
    t = pd.date_range(f"{day} 00:00", f"{day} 23:59", freq="1min", tz="America/New_York")
    sp = pvlib.solarposition.get_solarposition(t, lat, lon)
    up = (sp["apparent_elevation"] > -0.833).to_numpy()
    i0, i1 = np.argmax(up), len(up) - np.argmax(up[::-1])
    rise, sset = t[i0], t[i1 - 1] + pd.Timedelta(minutes=1)
    n = max(1, round((sset - rise).total_seconds() / 60 / STEP_MIN))
    dt = (sset - rise) / n
    mids = pd.DatetimeIndex([rise + dt * (k + 0.5) for k in range(n)])
    s = pvlib.solarposition.get_solarposition(mids, lat, lon)
    return s["apparent_elevation"].to_numpy(), s["azimuth"].to_numpy(), dt.total_seconds() / 3600


def lit(e0, n0, z0, el, az, g: Grid, surf, can=None) -> bool:
    """March from (e0, n0, z0) toward the sun in 0.5 m steps to the box edge; blocked when the surface (or a crown
    column) is at the ray."""
    if el <= 0:
        return False
    te = np.tan(np.radians(el))
    de, dn = np.sin(np.radians(az)), np.cos(np.radians(az))
    zmax = float(surf.max()) + 1
    dmax = min(1500.0, (zmax - z0) / te)
    d = np.arange(1.0, dmax, 0.5)
    e, n = e0 + d * de, n0 + d * dn
    ok = (np.abs(e) < SIZE / 2) & (np.abs(n) < SIZE / 2)
    d, e, n = d[ok], e[ok], n[ok]
    z = z0 + d * te
    r = np.clip(((g.n0 - n) / g.res).astype(int), 0, g.n - 1)
    c = np.clip(((e - g.e0) / g.res).astype(int), 0, g.n - 1)
    if np.any(surf[r, c] > z):
        return False
    if can is not None:
        top, base, gr = can
        rc = np.clip(((SIZE / 2 - n)).astype(int), 0, top.shape[0] - 1)
        cc = np.clip(((e + SIZE / 2)).astype(int), 0, top.shape[1] - 1)
        t = top[rc, cc]
        if np.any((t > 0) & (z >= gr[rc, cc] + base[rc, cc]) & (z <= gr[rc, cc] + t)):
            return False
    return True


def canopy_grid():
    from PIL import Image

    info = json.loads((WORK / "canopy.json").read_text())
    a = np.asarray(Image.open(WORK / "canopy.png").convert("RGB")).astype(np.float32)
    tu, gu = info["encoding"]["top_unit"], info["encoding"]["ground_unit"]
    return a[..., 0] * tu, a[..., 1] * tu, a[..., 2] * gu + info["ground_min_m"], info


def check_hours(lat, lon):
    g, surf, _, _ = surfaces()
    s = json.loads((OUT / "samples.json").read_text())
    gpu = json.loads((OUT / "gpu.json").read_text())
    top, base, gr, _ = canopy_grid()
    can = (top, base, gr)
    out = {}
    cpu_all = {}
    cache = OUT / "cpu.json"  # the ray-cast is slow: kept while the samples are the same
    stamp = (OUT / "samples.json").stat().st_mtime
    old = json.loads(cache.read_text()) if cache.exists() else {}
    if old.get("stamp") != stamp:
        old = {"stamp": stamp}
    for day in DAYS:
        el, az, step_h = sun_steps(day, lat, lon)
        for mode in ("off", "leaf"):
            if f"{day}|{mode}" in old:
                cpu = np.array(old[f"{day}|{mode}"])
            else:
                cpu = []
                for p in s["points"]:
                    z0 = float(g.sample(surf, p["e"], p["n"], order=0)[0]) + LIFT
                    cpu.append(sum(lit(p["e"], p["n"], z0, a, b, g, surf, can if mode == "leaf" else None) for a, b in zip(el, az)) * step_h)
                cpu = np.array(cpu)
                old[f"{day}|{mode}"] = cpu.tolist()
                cache.write_text(json.dumps(old))
            cpu_all[(day, mode)] = cpu
            gv = np.array([gpu["hours"][f"{day}|{mode}"][i] for i in range(len(cpu))], float)
            kinds = np.array([p["kind"] for p in s["points"]])
            res = {}
            for k in ("ground", "roof", "all"):
                m = (kinds == k) if k != "all" else np.ones(len(cpu), bool)
                m &= np.isfinite(gv)
                dif = gv[m] - cpu[m]
                res[k] = {"n": int(m.sum()), "mae_h": round(float(np.mean(np.abs(dif))), 2), "bias_h": round(float(np.mean(dif)), 2),
                          "within_0_5h": round(float(np.mean(np.abs(dif) <= 0.5)), 3), "within_1h": round(float(np.mean(np.abs(dif) <= 1.0)), 3),
                          "mean_cpu_h": round(float(np.mean(cpu[m])), 2)}
            out[f"{day}|{mode}"] = res
            print(day, mode, res["all"])
    return out, cpu_all


def inventory() -> Path:
    """The PPR tree inventory over the box (fetch.py's copy, or our own when that one is not on disk)."""
    p = RAW / "canopy_src" / "ppr_tree_inventory_2026.geojson"
    if not p.exists():
        url = "https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services/ppr_tree_inventory_2026/FeatureServer/0/query"
        d = requests.get(url, params={"where": "1=1", "geometry": f"{CX - SIZE / 2},{CY - SIZE / 2},{CX + SIZE / 2},{CY + SIZE / 2}",
                                      "geometryType": "esriGeometryEnvelope", "inSR": 26918, "spatialRel": "esriSpatialRelIntersects",
                                      "outFields": "objectid", "outSR": 4326, "f": "geojson", "resultRecordCount": 5000}, timeout=120).json()
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(d))
    return p


def check_engine_surface(lat, lon):
    """The same ray-cast over the engine's own top surface (engine_top.f32, dumped by validate-sun.mjs), trees off:
    what is left is the GPU shadow test's own error (depth-map resolution, lift, bias), not the model's geometry."""
    from types import SimpleNamespace

    p = OUT / "engine_top.f32"
    if not p.exists():
        return {"error": "engine_top.f32 missing: run web/tools/validate-sun.mjs"}
    a = np.fromfile(p, np.float32)
    n = int(round(np.sqrt(a.size)))
    h = np.nan_to_num(a.reshape(n, n)[::-1], nan=0.0)  # row 0 north
    res = SIZE / n
    g = SimpleNamespace(n=n, res=res, e0=-SIZE / 2, n0=SIZE / 2)
    s = json.loads((OUT / "samples.json").read_text())
    gpu = json.loads((OUT / "gpu.json").read_text())
    kinds = np.array([q["kind"] for q in s["points"]])
    out = {}
    for day in DAYS:
        el, az, step_h = sun_steps(day, lat, lon)
        cpu = []
        for q in s["points"]:
            r = min(n - 1, int((SIZE / 2 - q["n"]) / res))
            c = min(n - 1, int((q["e"] + SIZE / 2) / res))
            z0 = float(h[r, c]) + LIFT
            cpu.append(sum(lit(q["e"], q["n"], z0, x, y, g, h) for x, y in zip(el, az)) * step_h)
        cpu = np.array(cpu)
        gv = np.array(gpu["hours"][f"{day}|off"], float)
        res_d = {}
        for k in ("ground", "roof", "all"):
            m = ((kinds == k) if k != "all" else np.ones(len(cpu), bool)) & np.isfinite(gv)
            d = gv[m] - cpu[m]
            res_d[k] = {"n": int(m.sum()), "mae_h": round(float(np.mean(np.abs(d))), 2), "bias_h": round(float(np.mean(d)), 2),
                        "within_0_5h": round(float(np.mean(np.abs(d) <= 0.5)), 3)}
        out[day] = res_d
        print("engine surface", day, res_d["all"], "roof", res_d["roof"])
    return out


def check_canopy():
    L = lidar()
    g: Grid = L["fine"]
    dtm_f = ndimage.zoom(L["dtm"], L["coarse"].res / g.res, order=1)[: g.n, : g.n]
    fps = read_geojson_local(RAW / "city_buildings.geojson", buffer=30)
    near_bld = ndimage.binary_dilation(rasterize([gm for gm, _ in fps], g, values=[1] * len(fps), dtype="uint8") > 0, iterations=4)
    chm = np.where(near_bld, 0, np.nan_to_num(L["dsmax"], nan=0) - dtm_f)  # facade returns out, as canopy.py
    top, base, gr, info = canopy_grid()
    trees = [(gm, p) for gm, p in read_geojson_local(inventory()) if abs(gm.x) < SIZE / 2 - 3 and abs(gm.y) < SIZE / 2 - 3]

    def win_max(a, res, e0, n0, e, n, r=2.0):
        rr, cc = int((n0 - n) / res), int((e - e0) / res)
        k = int(np.ceil(r / res))
        w = a[max(0, rr - k): rr + k + 1, max(0, cc - k): cc + k + 1]
        return float(w.max()) if w.size else 0.0

    ours, lid, meta = [], [], []
    mchm = None
    try:
        import rasterio
        from rasterio.transform import Affine
        from rasterio.warp import Resampling, reproject

        from canopy import META, quadkey

        lon, lat = Transformer.from_crs(config.CRS, 4326, always_xy=True).transform(CX, CY)
        mchm = np.zeros(top.shape, np.float32)
        with rasterio.open(f"/vsicurl/{META}/chm/{quadkey(lon, lat)}.tif") as src:
            reproject(rasterio.band(src, 1), mchm, dst_transform=Affine(1, 0, CX - SIZE / 2, 0, -1, CY + SIZE / 2), dst_crs=config.CRS, resampling=Resampling.bilinear)
    except Exception as e:  # noqa: BLE001
        print("meta:", e)
    for gm, _ in trees:
        ours.append(win_max(top, 1.0, -SIZE / 2, SIZE / 2, gm.x, gm.y))
        lid.append(win_max(chm, g.res, g.e0, g.n0, gm.x, gm.y))
        meta.append(win_max(mchm, 1.0, -SIZE / 2, SIZE / 2, gm.x, gm.y) if mchm is not None else np.nan)
    ours, lid, meta = map(np.array, (ours, lid, meta))
    found = ours > 0
    both = found & (lid >= 2.5)

    def stat(a, b, m):
        d = a[m] - b[m]
        return {"n": int(m.sum()), "mae_m": round(float(np.mean(np.abs(d))), 2), "bias_m": round(float(np.mean(d)), 2),
                "median_abs_m": round(float(np.median(np.abs(d))), 2), "r": round(float(np.corrcoef(a[m], b[m])[0, 1]), 3)}

    res = {
        "inventory_trees": len(trees),
        "in_canopy_within_2m": round(float(found.mean()), 3),
        "vs_lidar_highest_return": stat(ours, lid, both),
    }
    if mchm is not None:
        mm = found & (meta >= 2.5)
        res["vs_meta_2019"] = stat(ours, meta, mm)
    # the City's 2015 canopy outlines (heights from the 2015 lidar): mean top inside each outline
    try:
        url = "https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services/PPR_Tree_Canopy_Outlines_2015/FeatureServer/0/query"
        x0, y0, x1, y1 = CX - SIZE / 2, CY - SIZE / 2, CX + SIZE / 2, CY + SIZE / 2
        p = RAW / "canopy_src" / "ppr_canopy_outlines_2015.geojson"
        if not p.exists():
            feats, off = [], 0
            while True:
                d = requests.get(url, params={"where": "1=1", "geometry": f"{x0},{y0},{x1},{y1}", "geometryType": "esriGeometryEnvelope",
                                              "inSR": 26918, "spatialRel": "esriSpatialRelIntersects", "outFields": "avg_height",
                                              "outSR": 4326, "f": "geojson", "resultOffset": off, "resultRecordCount": 2000}, timeout=120).json()
                b = d.get("features", [])
                feats += b
                if len(b) < 2000:
                    break
                off += len(b)
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(json.dumps({"type": "FeatureCollection", "features": feats}))
        outl = read_geojson_local(p)
        cg = Grid(1.0, 0.0)
        ids = rasterize([gm for gm, _ in outl], cg, dtype="int32")
        a15, a24 = [], []
        for i, (_, props) in enumerate(outl, start=1):
            h = props.get("avg_height")
            m = (ids == i) & (top > 0)
            if h is None or m.sum() < 4:
                continue
            a15.append(float(h) * 0.3048)  # feet
            a24.append(float(np.mean(top[m])))
        a15, a24 = np.array(a15), np.array(a24)
        res["vs_city_2015_outlines"] = {"n": len(a15), "mae_m": round(float(np.mean(np.abs(a24 - a15))), 2), "bias_m": round(float(np.mean(a24 - a15)), 2),
                                        "r": round(float(np.corrcoef(a24, a15)[0, 1]), 3), "note": "2015 avg_height (feet, converted) vs mean 2024 top inside the outline; trees grow in 9 years"}
    except Exception as e:  # noqa: BLE001
        res["vs_city_2015_outlines"] = {"error": f"{type(e).__name__}: {e}"}
    print("canopy:", json.dumps(res))
    return res


def tregenza():
    """The 145 Tregenza patches (centre azimuth, elevation, weight = solid angle / π, scaled so a flat open surface
    gets 1), as solarData.ts."""
    out = []
    for b, count in enumerate([30, 30, 24, 24, 18, 12, 6]):
        om = 2 * np.pi / count * (np.sin(np.radians((b + 1) * 12)) - np.sin(np.radians(b * 12)))
        out += [(i * 360 / count, b * 12 + 6, om / np.pi) for i in range(count)]
    out.append((0.0, 90.0, 2 * np.pi * (1 - np.sin(np.radians(84))) / np.pi))
    s = sum(w * np.sin(np.radians(el)) for _, el, w in out)
    return [(a, el, w / s) for a, el, w in out]


def cpu_solar(pts, flat):
    """The year's sunlight (kWh/m², horizontal surfaces) at the flat samples by the CPU ray-cast, trees in leaf:
    solar.json's bins for the direct sun, the Tregenza sky for the sky view factor x the year's DHI."""
    g, surf, _, _ = surfaces()
    top, base, gr, _ = canopy_grid()
    can = (top, base, gr)
    solar = json.loads((WORK / "solar.json").read_text())
    bins = solar["bins"]
    sky = tregenza()
    dhi = solar["annual_kwh"]["dhi"]
    out = np.full(len(pts), np.nan)
    svf = np.full(len(pts), np.nan)
    for i, p in enumerate(pts):
        if not flat[i]:
            continue
        z0 = float(g.sample(surf, p["e"], p["n"], order=0)[0]) + LIFT
        d = sum(kwh * np.sin(np.radians(el)) for _, az, el, kwh in bins if lit(p["e"], p["n"], z0, el, az, g, surf, can))
        v = sum(w * np.sin(np.radians(el)) for az, el, w in sky if lit(p["e"], p["n"], z0, el, az, g, surf, can))
        out[i], svf[i] = d + v * dhi, v
    return out, svf


def check_solar(lat, lon, cpu_all):
    gpu = json.loads((OUT / "gpu.json").read_text())
    s = json.loads((OUT / "samples.json").read_text())
    solar = json.loads((WORK / "solar.json").read_text())
    kinds = np.array([p["kind"] for p in s["points"]])
    # open roofs: flat (engine normal within about 6° of vertical) and seeing at least OPEN_SVF of the sky. (A CPU
    # test on the lidar surface finds almost no roof in full sun on all three days: rooftop plant and parapets in the
    # lidar shade every roof at some low sun.)
    year = np.array(gpu["solar_year"], float)
    svf = np.array(gpu["solar_svf"], float)
    tops0 = np.array(gpu["tops"], float)
    m = (kinds == "roof") & (svf >= OPEN_SVF) & (np.hypot(tops0[:, 1], tops0[:, 2]) < 0.1)
    ghi = solar["annual_kwh"]["ghi"]
    res = {"open_roofs": int(m.sum()), "open_svf": OPEN_SVF, "ghi_nsrdb_kwh": ghi}
    if m.any():
        res["engine_open_roof_kwh"] = {"mean": round(float(np.mean(year[m])), 1), "min": round(float(np.min(year[m])), 1), "max": round(float(np.max(year[m])), 1),
                                       "mean_svf": round(float(np.mean(svf[m])), 3)}
        res["engine_vs_ghi"] = round(float(np.mean(year[m]) / ghi - 1), 4)
    # every flat sample (engine normal within about 6° of vertical): the engine against the CPU ray-cast
    tops = np.array(gpu["tops"], float)
    flat = np.hypot(tops[:, 1], tops[:, 2]) < 0.1
    cache = OUT / "cpu_solar.json"
    stamp = (OUT / "samples.json").stat().st_mtime
    old = json.loads(cache.read_text()) if cache.exists() else {}
    if old.get("stamp") == stamp:
        cy, cs = np.array(old["year"], float), np.array(old["svf"], float)
    else:
        cy, cs = cpu_solar(s["points"], flat)
        cache.write_text(json.dumps({"stamp": stamp, "year": np.nan_to_num(cy, nan=-1).tolist(), "svf": np.nan_to_num(cs, nan=-1).tolist()}))
    cy[cy < 0] = np.nan
    cs[cs < 0] = np.nan
    for k in ("ground", "roof"):
        mm = (kinds == k) & np.isfinite(cy) & np.isfinite(year)
        d = year[mm] - cy[mm]
        res[f"engine_vs_cpu_{k}"] = {"n": int(mm.sum()), "mae_kwh": round(float(np.mean(np.abs(d))), 1), "bias_kwh": round(float(np.mean(d)), 1),
                                     "mae_pct_of_ghi": round(float(np.mean(np.abs(d)) / ghi * 100), 2),
                                     "svf_mae": round(float(np.mean(np.abs(svf[mm] - cs[mm]))), 3), "mean_cpu_kwh": round(float(np.mean(cy[mm])), 1)}
    # PVGIS's own horizontal-plane irradiation (PVcalc, angle 0, NSRDB)
    try:
        r = requests.get("https://re.jrc.ec.europa.eu/api/v5_2/PVcalc", params={"lat": lat, "lon": lon, "peakpower": 1, "loss": 14, "angle": 0, "aspect": 0,
                         "raddatabase": "PVGIS-NSRDB", "usehorizon": 0, "outputformat": "json"}, timeout=120).json()
        h = r["outputs"]["totals"]["fixed"]["H(i)_y"]
        res["pvgis_pvcalc_horizontal_kwh"] = h
        if m.any():
            res["engine_vs_pvcalc"] = round(float(np.mean(year[m]) / h - 1), 4)
    except Exception as e:  # noqa: BLE001
        res["pvgis_pvcalc_horizontal_kwh"] = f"{type(e).__name__}: {e}"
    # pvlib: the TMY transposed to a horizontal plane (isotropic) = beam on the horizontal + diffuse
    res["pvlib_horizontal_kwh"] = round(solar["annual_kwh"]["beam_horizontal"] + solar["annual_kwh"]["dhi"], 1)
    print("solar:", json.dumps(res))
    return res


def main() -> None:
    cmd = sys.argv[1] if len(sys.argv) > 1 else "check"
    if cmd == "prep":
        return prep()
    lon, lat = Transformer.from_crs(config.CRS, 4326, always_xy=True).transform(CX, CY)
    hours, cpu_all = check_hours(lat, lon)
    rep = {"hours": hours, "hours_engine_surface": check_engine_surface(lat, lon), "canopy": check_canopy(), "solar": check_solar(lat, lon, cpu_all),
           "setup": {"days": DAYS, "step_min": STEP_MIN, "lift_m": LIFT, "samples": {"ground": N_GROUND, "roof": N_ROOF}, "inner_m": INNER}}
    (OUT / "report.json").write_text(json.dumps(rep, indent=1))
    print(f"wrote {OUT / 'report.json'}")


if __name__ == "__main__":
    main()
