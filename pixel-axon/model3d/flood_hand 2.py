"""Flood models beyond the bathtub for the Flood tool: river water by HAND, and rain ponding (plan.md, Spec D).

    SITE=center-city .venv/bin/python model3d/flood_hand.py     # after flood.py: writes flood_hand.json + flood_grid.bin

Method: content/methods/flood-hand.md (approved: false until the author approves it). Both models are modelled values;
the viewer labels them so. Nothing here is made up: every input is downloaded and kept in flood_src/ with its source.

1. River. The 2024 USGS 3DEP bare-earth DEM at 3 m over a catchment that holds the Schuylkill and the Delaware beside
   the box and South Philadelphia down past the confluence. The channels are NHD's river polygons, the Schuylkill
   split at Fairmount Dam (NHD's dam line). The viewer's model is the connected one: for each reach, the lowest level
   at which a cell joins the river through cells all under water (morphological reconstruction seeded at the river's
   own flat water cells). The pool above the dam follows a fit to ten floods measured at both Schuylkill gauges.
   The course lab's HAND (MUSA 6950 lab 4, pysheds: fill pits, fill depressions, resolve flats, D8 flow direction,
   accumulation, HAND against the NHD channels) is computed too and scored beside it: its flow paths say where rain
   runs, not where a rising river goes, and it scores far worse (validation below), so the viewer does not draw it.
2. Rain ponding: the 1 m lidar ground of the box (bare earth) with the building footprints raised as walls. Every
   depression is found (filled DEM - ground), rain on the open ground (roofs drain to the sewers) is routed down the
   D8 flow paths to the first depression on its way, a full depression spills to the next one downstream, and the
   water level in each depression is solved from its own depth-volume curve. No storm drains, no infiltration: an
   upper bound for a storm whose drains are full or blocked. Levels are written for rain depths 0 to 300 mm.

3. Validation, every run: USGS STN high-water marks (tried; the service refuses requests as of 2026-12-13), the NWS
   impact statements at 30th St that name a street spot (spots from the City's street centerlines), FEMA's 1%
   floodplain extent and BFE profile, and the pool fit's leave-one-out errors. Connected, bathtub and HAND side by side.

Out: flood_hand.json (the models' sources, gauges, presets, per-building lines, validation) and flood_grid.bin (on
the terrain mesh's 2 m lattice: per river the level at its gauge at which a spot is reached and by which reach, the
ground, the depression id; then each depression's level at each rain depth).
"""

from __future__ import annotations

import datetime as dt
import json
import math
import sys
from pathlib import Path

import numpy as np
import shapely

if not hasattr(np, "in1d"):  # pysheds 0.5 still calls np.in1d, which numpy 2.4 removed
    np.in1d = np.isin  # type: ignore[attr-defined]
from shapely.geometry import LineString, shape
from shapely.ops import unary_union

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import CX, CY, SIZE, WEB, WORK, geom_to_local, polygons_of, rasterize  # noqa: E402
from flood import FT, SRC, cached, get, local_to_lonlat, ncat_m, rdb  # noqa: E402
from frame import dtm_at, ground_min, lidar  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402

DIRMAP = (64, 128, 1, 2, 4, 8, 16, 32)  # N, NE, E, SE, S, SW, W, NW (pysheds' default, as in the lab)
OFFS = {64: (-1, 0), 128: (-1, 1), 1: (0, 1), 2: (1, 1), 4: (1, 0), 8: (1, -1), 16: (0, -1), 32: (-1, -1)}

# The catchment DEM: UTM 18N metres (x0, y0, x1, y1). Holds the Schuylkill from above Fairmount Dam to its mouth and
# the Delaware from Northern Liberties down past the confluence, both banks: South Philadelphia is a peninsula between
# the two, so every flow path from the box ends in one of them (a DEM cut off at 4417500 N let 92% of the box's flow
# paths leave through its south edge before they met a river).
CATCH = {"center-city": (481500.0, 4413000.0, 490500.0, 4427100.0)}
DEM_RES = 3.0
IMG = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer"
NHD = "https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer"
RIVERS = {"center-city": [("schuylkill", "Schuylkill River"), ("delaware", "Delaware River")]}
# Each river's reference gauge (the slider's level is the water there) and, for the Schuylkill, the pool gauge above
# Fairmount Dam (events measured there are converted through the pool's own surface).
GAUGES = {
    "center-city": {
        "schuylkill": {"id": "usgs_01474501", "name": "USGS 01474501 Schuylkill River near 30th St", "usgs": "01474501",
                       "url": "https://waterdata.usgs.gov/monitoring-location/01474501/"},
        "schuylkill_dam": {"id": "usgs_01474500", "name": "USGS 01474500 Schuylkill River at Philadelphia (Fairmount Dam pool)",
                           "usgs": "01474500", "river": "schuylkill",
                           "url": "https://waterdata.usgs.gov/monitoring-location/01474500/"},
        "delaware": {"id": "noaa_8545240", "name": "NOAA 8545240 Philadelphia, Delaware River at Pier 12 North",
                     "noaa": "8545240", "url": "https://tidesandcurrents.noaa.gov/stationhome.html?id=8545240"},
    }
}
NWS_DELAWARE = "PHBP1"  # NWS gauge for NOAA 8545240, stages in feet above MLLW
FEMA_DELAWARE_Q = (-75.150, 39.935, -75.128, 39.972)  # lon/lat box on the Delaware beside Center City (PA side)
NFHL_LIVE = "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer"
ATLAS14 = "https://hdsc.nws.noaa.gov/cgi-bin/new/cgi_readH5.py?lat={lat:.4f}&lon={lon:.4f}&type=pf&data=depth&units=metric&series=pds"
GHCN = ("https://www.ncei.noaa.gov/access/services/data/v1?dataset=daily-summaries&stations={st}&startDate={a}"
        "&endDate={b}&dataTypes=PRCP&units=metric&format=json")
RAIN_STEPS = np.arange(0, 305, 5)  # mm
POND_MIN_DEPTH = 0.05  # m: shallower depressions are kept for routing but not drawn
POND_MIN_AREA = 4  # cells (m2)
NEVER = 65535


def utm_to_lonlat(x, y):
    from pyproj import Transformer

    return Transformer.from_crs(config.CRS, 4326, always_xy=True).transform(x, y)


def local_to_utm(e, n):
    """Local e/n -> UTM on the lidar's own grid (the lidar is in UTM; the vector shift is for lon/lat layers only)."""
    return np.asarray(e) + CX, np.asarray(n) + CY


# ---------------------------------------------------------------- inputs
def fetch_dem(site: str) -> tuple[Path, dict]:
    x0, y0, x1, y1 = CATCH[site]
    w, h = int(round((x1 - x0) / DEM_RES)), int(round((y1 - y0) / DEM_RES))
    epsg = config.CRS.split(":")[1]
    q = (f"{IMG}/exportImage?bbox={x0:.0f},{y0:.0f},{x1:.0f},{y1:.0f}&bboxSR={epsg}&imageSR={epsg}&size={w},{h}"
         "&format=tiff&pixelType=F32&noDataInterpretation=esriNoDataMatchAny&interpolation=RSP_BilinearInterpolation&f=json")
    path = SRC / f"dem_{DEM_RES:g}m_{y0:.0f}.tif"
    meta_p = SRC / f"dem_{DEM_RES:g}m_{y0:.0f}.json"
    if not path.exists():
        t = None
        for _ in range(4):  # the export's file is sometimes not ready (502): ask for a new one
            r = get(q, timeout=300)
            if r is None:
                continue
            t = get(r.json()["href"], timeout=600, tries=3)
            if t is not None:
                break
        if t is None:
            raise SystemExit("3DEP export did not download")
        path.write_bytes(t.content)
        info = get(f"{IMG}?f=json", timeout=60)
        info = info.json() if info is not None else {}
        meta_p.write_text(json.dumps({"request": q, "read": dt.date.today().isoformat(),
                                      "service_note": info.get("copyrightText"),
                                      "description": (info.get("description") or "")[-200:]}))
    return path, json.loads(meta_p.read_text()) if meta_p.exists() else {}


def nhd_rivers(site: str) -> list[tuple[str, object]]:
    """The two rivers' NHD area polygons (StreamRiver, FType 460), named from NHD's named flowlines, in local e/n."""
    x0, y0, x1, y1 = CATCH[site]
    lo0, la0 = utm_to_lonlat(x0, y0)
    lo1, la1 = utm_to_lonlat(x1, y1)
    env = f"{lo0 - 0.01:.4f},{la0 - 0.01:.4f},{lo1 + 0.01:.4f},{la1 + 0.01:.4f}"
    q = (f"/query?where=1%3D1&geometry={env}&geometryType=esriGeometryEnvelope&inSR=4326&spatialRel=esriSpatialRelIntersects"
         "&outFields=*&returnGeometry=true&outSR=4326&f=geojson")
    areas = json.loads(cached("nhd_area_large.geojson", f"{NHD}/9{q}", timeout=120) or "{}").get("features", [])
    lines = json.loads(cached("nhd_flowline_large.geojson", f"{NHD}/6{q}", timeout=120) or "{}").get("features", [])
    named = {}
    for f in lines:
        p = {k.lower(): v for k, v in (f.get("properties") or {}).items()}
        if p.get("gnis_name") and f.get("geometry"):
            named.setdefault(p["gnis_name"], []).append(geom_to_local(shape(f["geometry"])))
    out = []
    for key, gnis in RIVERS[site]:
        ln = unary_union(named.get(gnis, []))
        best, blen = None, 0.0
        for f in areas:
            p = {k.upper(): v for k, v in (f.get("properties") or {}).items()}
            if p.get("FTYPE") != 460 or not f.get("geometry"):
                continue
            g = geom_to_local(shape(f["geometry"]))
            g = g if g.is_valid else g.buffer(0)
            L = g.intersection(ln).length if not ln.is_empty else 0.0
            if L > blen:
                best, blen = g, L
        if best is None:
            raise SystemExit(f"no NHD river polygon for {gnis}")
        out.append((key, best))
    return out


def gauge_lonlat(g: dict) -> tuple[float, float]:
    if "usgs" in g:
        from flood import USGS_SITE

        r = rdb(cached(f"usgs_{g['usgs']}_site.rdb", USGS_SITE.format(site=g["usgs"])) or "")
        return float(r[0]["dec_long_va"]), float(r[0]["dec_lat_va"])
    t = cached(f"noaa_{g['noaa']}_station.json",
               f"https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations/{g['noaa']}.json")
    s = json.loads(t)["stations"][0]
    return float(s["lng"]), float(s["lat"])


# ---------------------------------------------------------------- HAND
def hand(site: str, dem_path: Path, rivers: list[tuple[str, object]]):
    import rasterio
    from pysheds.grid import Grid
    from pysheds.sview import Raster

    grid = Grid.from_raster(str(dem_path), nodata=np.float32(-9999.0))
    dem = grid.read_raster(str(dem_path), nodata=np.float32(-9999.0))
    with rasterio.open(dem_path) as src:
        T = src.transform
        shp = (src.height, src.width)
    # the channel mask: each river's polygon (local e/n -> UTM), burnt on the DEM grid
    from rasterio import features

    chan = np.zeros(shp, np.uint8)
    for k, (_, g) in enumerate(rivers, start=1):
        gu = shapely.transform(g, lambda c: np.c_[c[:, 0] + CX, c[:, 1] + CY])
        m = features.rasterize([(gu, 1)], out_shape=shp, transform=T, fill=0, dtype="uint8")
        chan[(m > 0) & (chan == 0)] = k
    print(f"  channels: {[(r[0], int((chan == k + 1).sum())) for k, r in enumerate(rivers)]} cells")

    # the lab's conditioning, step by step
    pit = grid.fill_pits(dem)
    flooded = grid.fill_depressions(pit)
    inflated = grid.resolve_flats(flooded)
    fdir = grid.flowdir(inflated, dirmap=DIRMAP)
    acc = grid.accumulation(fdir, dirmap=DIRMAP)
    from pysheds.sview import ViewFinder

    mvf = ViewFinder(affine=dem.affine, shape=dem.shape, crs=dem.crs, nodata=False)
    mask = Raster(chan > 0, viewfinder=mvf)
    idx = grid.compute_hand(fdir, flooded, mask, dirmap=DIRMAP, return_index=True)
    idx = np.asarray(idx).astype(np.int64)
    raw = np.asarray(dem, dtype=np.float64)
    fl = np.asarray(flooded, dtype=np.float64)
    ok = idx >= 0
    zd = np.full(shp, np.nan)
    zd[ok] = raw.ravel()[idx[ok]]
    riv = np.zeros(shp, np.uint8)
    riv[ok] = chan.ravel()[idx[ok]]
    need = np.where(ok, fl - zd, np.nan)
    need[chan > 0] = 0.0
    print(f"  HAND: {ok.mean() * 100:.1f}% of the catchment drains to a river channel; "
          f"depressions filled on {(fl - raw > 0.01).mean() * 100:.1f}% of cells")
    return {"T": T, "shape": shp, "raw": raw, "filled": fl, "acc": np.asarray(acc), "need": need, "zd": zd,
            "river": riv, "chan": chan}


def at_utm(H: dict, arr: np.ndarray, x, y):
    """Nearest-cell sample of a catchment raster at UTM points."""
    T = H["T"]
    c = np.clip(((np.asarray(x) - T.c) / T.a).astype(int), 0, H["shape"][1] - 1)
    r = np.clip(((np.asarray(y) - T.f) / T.e).astype(int), 0, H["shape"][0] - 1)
    return arr[r, c]


def river_surface_at(H: dict, river_k: int, lon: float, lat: float, radius: float = 150.0) -> dict:
    """The DEM's water surface (lidar day) in a river's channel cells near a gauge: their median, m NAVD88."""
    from pyproj import Transformer

    x, y = Transformer.from_crs(4326, config.CRS, always_xy=True).transform(lon, lat)
    T = H["T"]
    rr, cc = np.nonzero(H["chan"] == river_k)
    xs = T.c + (cc + 0.5) * T.a
    ys = T.f + (rr + 0.5) * T.e
    d = np.hypot(xs - x, ys - y)
    sel = d < radius
    if sel.sum() < 5:
        sel = d < np.sort(d)[min(25, len(d) - 1)]
    v = H["raw"][rr[sel], cc[sel]]
    return {"m": round(float(np.median(v)), 3), "spread_m": round(float(np.percentile(v, 90) - np.percentile(v, 10)), 3),
            "cells": int(sel.sum()), "nearest_m": round(float(d.min()), 1)}


# ---------------------------------------------------------------- rain ponding
def ponding(footprints: list) -> dict:
    """Depressions of the 1 m lidar ground (buildings as walls), rain routed into them, spilling downstream."""
    from pyproj import Proj
    from pysheds.grid import Grid
    from pysheds.sview import Raster, ViewFinder
    from scipy import ndimage

    L = lidar()
    g = L["coarse"]
    z = L["dtm"].astype(np.float64)
    bld = rasterize(footprints, g, values=[1] * len(footprints), all_touched=False, dtype="uint8") > 0
    zb = z.copy()
    wall = float(z.max() + 50.0)
    zb[bld] = wall
    vf = ViewFinder(affine=g.transform(), shape=zb.shape, crs=Proj(config.CRS), nodata=np.float64(-9999.0))
    grid = Grid(viewfinder=vf)
    r = Raster(zb, viewfinder=vf)
    F = np.asarray(grid.fill_depressions(grid.fill_pits(r)), dtype=np.float64)
    I = grid.resolve_flats(Raster(F, viewfinder=vf))
    fd = np.asarray(grid.flowdir(I, dirmap=DIRMAP))
    acc = np.asarray(grid.accumulation(Raster(fd, viewfinder=vf), dirmap=DIRMAP), dtype=np.float64)
    depth = F - zb
    lab, ncomp = ndimage.label(depth > 0.005, structure=np.ones((3, 3)))
    H, W = zb.shape
    N = H * W
    # D8 next cell
    nxt = np.full(N, -1, np.int64)
    rr, cc = np.divmod(np.arange(N), W)
    fdf = fd.ravel()
    for code, (dr, dc) in OFFS.items():
        s = fdf == code
        tr, tc = rr[s] + dr, cc[s] + dc
        inb = (tr >= 0) & (tr < H) & (tc >= 0) & (tc < W)
        nn = np.full(s.sum(), -1, np.int64)
        nn[inb] = tr[inb] * W + tc[inb]
        nxt[s] = nn
    labf = lab.ravel().astype(np.int64)
    # the first depression on each cell's flow path (pointer jumping)
    tgt = np.where(labf > 0, labf, -1)
    tgt[(labf == 0) & (nxt == -1)] = 0
    ptr = nxt.copy()
    for _ in range(80):
        un = np.nonzero(tgt < 0)[0]
        if not len(un):
            break
        p = ptr[un]
        t = tgt[p]
        done = t >= 0
        tgt[un[done]] = t[done]
        ptr[un[~done]] = ptr[p[~done]]
    tgt[tgt < 0] = 0
    open_ground = ~bld.ravel()
    direct = np.bincount(tgt[open_ground], minlength=ncomp + 1).astype(np.float64) * g.res ** 2  # m2 of open ground
    # each depression's outlet (the cell with the largest accumulation) and the depression its spill flows into
    comp_ids = np.arange(1, ncomp + 1)
    outlet = np.array(ndimage.maximum_position(acc, lab, comp_ids), dtype=np.int64).reshape(-1, 2)
    out_acc = acc[outlet[:, 0], outlet[:, 1]]
    down = np.zeros(ncomp + 1, np.int64)
    for c in comp_ids:
        o = outlet[c - 1, 0] * W + outlet[c - 1, 1]
        k = nxt[o]
        hops = 0
        while k >= 0 and labf[k] == c and hops < 10000:
            k = nxt[k]
            hops += 1
        down[c] = tgt[k] if k >= 0 else 0
        if down[c] == c:
            down[c] = 0
    # depth-volume per depression
    order_cells = np.argsort(labf, kind="stable")
    starts = np.searchsorted(labf[order_cells], np.arange(ncomp + 2))
    zflat = zb.ravel()
    Fflat = F.ravel()
    R = RAIN_STEPS / 1000.0
    recv = np.zeros((ncomp + 1, len(R)))
    level = np.zeros((ncomp + 1, len(R)))
    cap = np.zeros(ncomp + 1)
    bottom = np.zeros(ncomp + 1)
    spill = np.zeros(ncomp + 1)
    maxdep = np.zeros(ncomp + 1)
    area = np.zeros(ncomp + 1, np.int64)
    filled_at = np.full(ncomp + 1, np.nan)  # rain (mm) at which the depression is full
    for c in comp_ids[np.argsort(out_acc, kind="stable")]:
        cells = order_cells[starts[c]:starts[c + 1]]
        zs = np.sort(zflat[cells])
        sp = float(Fflat[cells].max())
        n = len(zs)
        csum = np.concatenate([[0.0], np.cumsum(zs)])
        k = np.arange(n)
        vb = k * zs - csum[:-1]  # volume (m3 per m2 cell) when the level reaches zs[k]
        vcap = n * sp - csum[-1]
        inflow = direct[c] * R + recv[c]
        stored = np.minimum(inflow, vcap)
        over = inflow - stored
        if down[c] > 0:
            recv[down[c]] += over
        m = np.clip(np.searchsorted(vb, stored / g.res ** 2, side="right"), 1, n)
        lv = (stored / g.res ** 2 + csum[m]) / m
        lv = np.where(stored > 0, np.minimum(lv, sp), zs[0])
        level[c] = lv
        cap[c], bottom[c], spill[c], maxdep[c], area[c] = vcap * g.res ** 2, zs[0], sp, sp - zs[0], n
        full = np.nonzero(stored >= vcap * g.res ** 2 - 1e-6)[0]
        if len(full) and vcap > 0:
            filled_at[c] = RAIN_STEPS[full[0]]
    keep = (maxdep >= POND_MIN_DEPTH) & (area >= POND_MIN_AREA)
    keep[0] = False
    enclosed = spill >= wall - 1.0  # courtyards walled in by buildings: no way out but the drains
    print(f"  ponding: {ncomp} depressions on the 1 m ground, {int(keep.sum())} at least {POND_MIN_DEPTH * 100:.0f} cm deep "
          f"and {POND_MIN_AREA} m2 ({int((keep & (spill >= wall - 1.0)).sum())} walled-in courtyards); "
          f"{cap[keep & (spill < wall - 1.0)].sum():.0f} m3 of storage in the rest")
    return {"lab": lab, "grid": g, "keep": keep, "enclosed": enclosed, "level": level, "cap": cap, "bottom": bottom, "spill": spill,
            "maxdep": maxdep, "area": area, "filled_at": filled_at, "direct": direct, "bld": bld}


# ---------------------------------------------------------------- reference levels
# ---------------------------------------------------------------- the Schuylkill's two reaches
USGS_DV = ("https://waterservices.usgs.gov/nwis/dv/?sites={site}&parameterCd=00065&statCd=00001&startDT={a}&endDT={b}"
           "&format=rdb")
POOL_EVENT_FT = 7.0  # a day whose highest level at 30th St reaches this (ft NAVD88) starts a high-water event


def pool_relation(refs: dict) -> dict | None:
    """The pool above Fairmount Dam against the level at 30th St, fitted from paired USGS records. Below the dam the
    river is tidal and its lidar-day surface is flat (one level everywhere); above it the pool stands on the dam, and
    a level at 30th St says little about it by a constant rise. So the pool's level is read from this fit instead:
    for every high-water event since the 30th St gauge opened, the highest 15-minute level at each gauge."""
    s30 = refs["schuylkill"]
    dam = refs.get("schuylkill_dam")
    if not dam:
        return None
    from flood import USGS_IV, USGS_SITE

    datum = float(rdb(cached("usgs_01474500_site.rdb", USGS_SITE.format(site="01474500")) or "")[0]["alt_va"])
    dv = rdb(cached("usgs_01474501_dvmax.rdb", USGS_DV.format(site="01474501", a="2015-11-18", b="2026-12-01"), timeout=120) or "")
    col = next((k for k in (dv[0] if dv else {}) if k.endswith("_00065_00001")), None)
    days = sorted(dt.date.fromisoformat(x["datetime"]) for x in dv if col and x.get(col) and float(x[col]) >= POOL_EVENT_FT)
    events = []
    for d in days:
        if events and (d - events[-1][-1]).days <= 2:
            events[-1].append(d)
        else:
            events.append([d])
    pairs = []
    for ev in events:
        a = (ev[0] - dt.timedelta(days=1)).isoformat()
        b = (ev[-1] + dt.timedelta(days=1)).isoformat()
        got = {}
        for site in ("01474501", "01474500"):
            t = cached(f"usgs_{site}_iv_{a}_{b}.rdb", USGS_IV.format(site=site, a=a, b=b), keep=True)
            rows = [x for x in rdb(t or "") if x.get("site_no") == site]
            c = next((k for k in (rows[0] if rows else {}) if k.endswith("_00065")), None)
            vals = [float(x[c]) for x in rows if c and x.get(c) not in (None, "", "Eqp", "Ice")]
            if vals:
                got[site] = max(vals)
        if len(got) == 2:
            pairs.append({"event": ev[0].isoformat(), "l30_m": round(got["01474501"] * FT, 3),
                          "pool_m": round((got["01474500"] + datum) * FT, 3)})
    if len(pairs) < 3:
        return None
    x = np.array([q["l30_m"] for q in pairs])
    y = np.array([q["pool_m"] for q in pairs])
    b, a = np.polyfit(x, y, 1)
    loo = []
    for i in range(len(pairs)):
        m = np.ones(len(pairs), bool)
        m[i] = False
        bi, ai = np.polyfit(x[m], y[m], 1)
        loo.append(float(ai + bi * x[i] - y[i]))
    const = [float(dam["surface"]["m"] + (xi - s30["surface"]["m"]) - yi) for xi, yi in zip(x, y)]
    for q, e1, e2 in zip(pairs, loo, const):
        q["fit_loo_err_m"] = round(e1, 3)
        q["constant_rise_err_m"] = round(e2, 3)
    out = {"a": round(float(a), 4), "b": round(float(b), 4), "n": len(pairs), "pairs": pairs,
           # below the lowest flood fitted, the pool is joined linearly to the lidar day's two water surfaces (one
           # simultaneous observation of both reaches), not extrapolated
           "low": {"l30_m": round(float(x.min()), 3), "anchor_l30_m": s30["surface"]["m"], "anchor_pool_m": dam["surface"]["m"]},
           "surface_m": dam["surface"]["m"], "split_m": round((dam["surface"]["m"] + s30["surface"]["m"]) / 2, 3),
           "loo_rmse_m": round(float(np.sqrt(np.mean(np.square(loo)))), 3),
           "constant_rise_rmse_m": round(float(np.sqrt(np.mean(np.square(const)))), 3),
           "source": "USGS NWIS: daily maximum gage height at 01474501 (events: days at or above "
                     f"{POOL_EVENT_FT:g} ft) and the highest 15-minute gage height at 01474501 and 01474500 in each event "
                     f"(01474500's datum {datum:g} ft NAVD88)",
           "what": "pool level above Fairmount Dam = a + b x level at 30th St (m NAVD88), least squares"}
    print(f"  pool fit: pool = {a:.3f} + {b:.3f} x L30 over {len(pairs)} events; leave-one-out RMSE {out['loo_rmse_m']} m "
          f"(a constant rise: {out['constant_rise_rmse_m']} m)")
    return out


def pool_at(pool: dict, level):
    """The pool's level (m NAVD88) for a level at 30th St: the fit from the lowest fitted flood up, joined below it to
    the lidar day's pair of surfaces, never below the pool's lidar-day surface."""
    level = np.asarray(level, dtype=np.float64)
    lo = pool["low"]
    l1, p1 = lo["l30_m"], pool["a"] + pool["b"] * lo["l30_m"]
    l0, p0 = lo["anchor_l30_m"], lo["anchor_pool_m"]
    below = p0 + (p1 - p0) * (level - l0) / (l1 - l0)
    return np.maximum(pool["surface_m"], np.where(level >= l1, pool["a"] + pool["b"] * level, below))


def pool_inv(pool: dict, P):
    """The level at 30th St at which the pool reaches P (inverse of pool_at); -inf at or below the lidar-day pool."""
    P = np.asarray(P, dtype=np.float64)
    lo = pool["low"]
    l1, p1 = lo["l30_m"], pool["a"] + pool["b"] * lo["l30_m"]
    l0, p0 = lo["anchor_l30_m"], lo["anchor_pool_m"]
    out = np.where(P >= p1, (P - pool["a"]) / pool["b"], l0 + (P - p0) * (l1 - l0) / (p1 - p0))
    return np.where(P <= pool["surface_m"], -np.inf, out)


def reach_surface(rv: dict, level: float, zd):
    """The river's water surface (m NAVD88) beside cells draining to drain surface zd, for a level at its gauge: the
    level itself on the tidal reach (whose lidar-day surface is the gauge's), the fitted pool above the dam."""
    zd = np.asarray(zd, dtype=np.float64)
    tidal = zd - rv["surface_m"] + level
    pool = rv.get("pool")
    if not pool:
        return tidal
    pl = float(pool_at(pool, level))
    return np.where(zd > pool["split_m"], zd - pool["surface_m"] + pl, tidal)


def onset_level(rv: dict, need, zd):
    """The level at the gauge at which cells with this need and drain surface are first reached (inverse of
    reach_surface: wet when surface - zd > need)."""
    need = np.asarray(need, dtype=np.float64)
    zd = np.asarray(zd, dtype=np.float64)
    tidal = need + rv["surface_m"]
    pool = rv.get("pool")
    if not pool:
        return tidal
    return np.where(zd > pool["split_m"], pool_inv(pool, pool["surface_m"] + need), tidal)


NEVER_I16 = 32767


def dam_lines(site: str):
    """NHD's dam and weir lines (FType 343) in the catchment, in local e/n: where a river's reaches meet."""
    x0, y0, x1, y1 = CATCH[site]
    lo0, la0 = utm_to_lonlat(x0, y0)
    lo1, la1 = utm_to_lonlat(x1, y1)
    q = (f"{NHD}/2/query?where=FTYPE%3D343&geometry={lo0:.4f},{la0:.4f},{lo1:.4f},{la1:.4f}&geometryType=esriGeometryEnvelope"
         "&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=ftype,fcode&returnGeometry=true&outSR=4326&f=geojson")
    t = cached("nhd_dams.geojson", q, timeout=120)
    gs = [geom_to_local(shape(f["geometry"])) for f in (json.loads(t).get("features", []) if t else []) if f.get("geometry")]
    return unary_union(gs) if gs else None


def reach_seeds(H: dict, rv: dict, refs: dict, dams) -> tuple[np.ndarray, np.ndarray | None]:
    """A river's water cells, split at its dam: the gauge's reach and (if the river has a pool) the pool's reach, each
    only where the lidar-day water lies flat (the polygon's edge cells take the banks' and bridges' heights)."""
    from rasterio import features
    from scipy import ndimage

    chan = H["chan"] == rv["index"]
    z = H["raw"]
    pool = rv.get("pool")
    if not pool or dams is None:
        return chan & (z < rv["surface_m"] + 0.5), None
    du = shapely.transform(dams.buffer(6.0), lambda c: np.c_[c[:, 0] + CX, c[:, 1] + CY])
    cut = features.rasterize([(du, 1)], out_shape=H["shape"], transform=H["T"], fill=0, dtype="uint8") > 0
    lab, _ = ndimage.label(chan & ~cut, structure=np.ones((3, 3)))

    def comp_at(key: str) -> int:
        from pyproj import Transformer

        lon, lat = refs[key]["lonlat"]
        x, y = Transformer.from_crs(4326, config.CRS, always_xy=True).transform(lon, lat)
        T = H["T"]
        rr, cc = np.nonzero(lab > 0)
        k = int(np.argmin(np.hypot(T.c + (cc + 0.5) * T.a - x, T.f + (rr + 0.5) * T.e - y)))
        return int(lab[rr[k], cc[k]])

    tidal = (lab == comp_at(rv["key"])) & (z < rv["surface_m"] + 0.5)
    pl = (lab == comp_at(f"{rv['key']}_dam")) & (np.abs(z - pool["surface_m"]) < 0.25)
    print(f"  {rv['key']}: split at the dam: {int(tidal.sum())} water cells below it, {int(pl.sum())} on the pool")
    return tidal, pl


def connected(H: dict, rvs: dict, refs: dict, dams) -> None:
    """The connected model: for each river (and the Schuylkill's two reaches) the lowest water level at which a cell
    joins the river through cells all under water: the minimax path elevation from the river, by morphological
    reconstruction (a priority flood seeded at the river's own cells, 8 neighbours). Converted to the level at the
    river's gauge at which the cell is first reached (H['onset'][key], m NAVD88) and the reach that reaches it first
    (H['reach'][key]: 1 the gauge's own reach, 2 the pool above the dam)."""
    from skimage.morphology import reconstruction

    z = H["raw"].astype(np.float64)
    big = float(z.max() + 100.0)
    fp = np.ones((3, 3), bool)
    H["onset"], H["reach"] = {}, {}
    for key, rv in rvs.items():
        chan = H["chan"] == rv["index"]
        pool = rv.get("pool")
        tidal_seed, pool_seed = reach_seeds(H, rv, refs, dams)
        groups = [(1, tidal_seed)]
        if pool and pool_seed is not None:
            groups.append((2, pool_seed))
        onset = np.full(z.shape, np.inf)
        reach = np.zeros(z.shape, np.uint8)
        pool_land = None
        if pool:
            # the pool spreads only over land whose nearest river water is the pool: water spilling from it further
            # down would run into the lower, tidal river, not stand at the pool's level
            from scipy import ndimage

            seeds = groups[0][1] | groups[-1][1]
            _, (ri, ci) = ndimage.distance_transform_edt(~seeds, return_indices=True)
            pool_land = groups[-1][1][ri, ci] if len(groups) > 1 else np.zeros(z.shape, bool)
            del ri, ci
        for code, seed in groups:
            if not seed.any():
                continue
            zz = z if code == 1 else np.where(pool_land, z, big)
            F = reconstruction(np.where(seed, zz, big), zz, method="erosion", footprint=fp)
            F[F >= big - 1] = np.inf
            if code == 1:
                L = F - rv["surface_m"] + rv["surface_m"]  # the gauge's reach: its level is the water surface
            else:  # the pool: reached when pool_at(L) > F
                L = pool_inv(pool, F)
            better = L < onset
            onset[better] = L[better]
            reach[better] = code
        onset[chan] = -np.inf  # the river itself
        H["onset"][key] = onset
        H["reach"][key] = reach
        fin = np.isfinite(onset)
        print(f"  connected: {key}: {fin.mean() * 100:.1f}% of the catchment joins it below its highest ground")


def presets(site: str, H: dict, refs: dict, flood: dict, shift_ft: float | None, rvs: dict) -> list[dict]:
    out = []
    marks = {m["id"]: m for m in flood.get("marks", [])}

    def river_mark(mid: str, river: str, ref: str, kind: str, **kw):
        m = marks.get(mid)
        if not m:
            return
        out.append({"id": mid, "model": "river", "river": river, "ref": ref, "label": m["label"], "short": m["short"],
                    "elev_m": m["elev_m"], "elev_ft": m["elev_ft"], "date": m.get("date"), "kind": kind,
                    "where": m["where"], "source": m["source"], "url": m.get("url"), "note": m.get("note")} | kw)

    # Schuylkill, at 30th St (stage = feet NAVD88 there): NWS categories, Ida, FEMA's 1% BFE nearest the box
    nws = (flood.get("notes") or {}).get("nws_30th") or {}
    for cat, ft in sorted((nws.get("categories_ft_navd88") or {}).items(), key=lambda kv: kv[1]):
        out.append({"id": f"nws_{cat}_30th", "model": "river", "river": "schuylkill", "ref": "schuylkill",
                    "label": f"NWS {cat} flood stage, Schuylkill at 30th St", "short": f"NWS {cat}",
                    "elev_m": round(ft * FT, 3), "elev_ft": round(ft, 2), "kind": "stage",
                    "where": "NWS PHDP1 / USGS 01474501 (gauge datum 0 ft NAVD88)",
                    "source": "NOAA National Water Prediction Service flood categories, gauge PHDP1",
                    "url": "https://water.noaa.gov/gauges/PHDP1"})
    river_mark("ida_30th", "schuylkill", "schuylkill", "event")
    river_mark("bfe_near", "schuylkill", "schuylkill", "fema",
               note="FEMA's 1% water surface at its nearest BFE line, used here as the level at the 30th St gauge, "
               "about 600 m upstream of that line")
    river_mark("floyd_dam", "schuylkill", "schuylkill_dam", "event",
               note="Measured on the pool above Fairmount Dam")
    river_mark("ida_dam", "schuylkill", "schuylkill_dam", "event", note="Measured on the pool above Fairmount Dam")

    # Delaware at NOAA 8545240: tide marks, NWS categories (feet above MLLW, PHBP1), FEMA's 1% static BFE
    river_mark("mhhw", "delaware", "delaware", "tide")
    river_mark("tide_max", "delaware", "delaware", "tide")
    noaa = json.loads((SRC / "noaa_8545240_datums.json").read_text())
    v = {x["name"]: x["value"] for x in noaa.get("datums", [])}
    mllw_navd = v["MLLW"] - v["NAVD88"]  # m NAVD88 of MLLW
    t = cached(f"nwps_{NWS_DELAWARE}.json", f"https://api.water.noaa.gov/nwps/v1/gauges/{NWS_DELAWARE}")
    if t:
        d = json.loads(t)
        for cat, c in sorted(((d.get("flood") or {}).get("categories") or {}).items(), key=lambda kv: kv[1].get("stage", -1)):
            if c.get("stage", -9999) <= -9000:
                continue
            m = c["stage"] * FT + mllw_navd
            out.append({"id": f"nws_{cat}_del", "model": "river", "river": "delaware", "ref": "delaware",
                        "label": f"NWS {cat} flood stage, Delaware River at Philadelphia", "short": f"NWS {cat}",
                        "elev_m": round(m, 3), "elev_ft": round(m / FT, 2), "kind": "stage",
                        "where": f"NWS {NWS_DELAWARE} / NOAA 8545240 ({c['stage']:g} ft above MLLW; MLLW = {mllw_navd:+.3f} m NAVD88, "
                        f"NOAA tidal datums epoch {noaa.get('epoch')})",
                        "source": f"NOAA National Water Prediction Service flood categories, gauge {NWS_DELAWARE}",
                        "url": f"https://water.noaa.gov/gauges/{NWS_DELAWARE}"})
    # FEMA's 1% static BFE on the Delaware beside Center City (Philadelphia's own FIRM, the zone nearest the box)
    lo0, la0, lo1, la1 = FEMA_DELAWARE_Q
    q = (f"{NFHL_LIVE}/28/query?where=SFHA_TF%3D%27T%27&geometry={lo0},{la0},{lo1},{la1}&geometryType=esriGeometryEnvelope"
         "&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=FLD_ZONE,STATIC_BFE,V_DATUM,LEN_UNIT,DFIRM_ID"
         "&returnGeometry=true&outSR=4326&f=geojson")
    t = cached("nfhl_delaware_sfha.geojson", q, timeout=120)
    try:
        feats = json.loads(t).get("features", []) if t else []
    except ValueError:
        feats = []
    best = None
    for f in feats:
        p = f.get("properties") or {}
        if p.get("DFIRM_ID") != "420757" or not p.get("STATIC_BFE") or p["STATIC_BFE"] <= -9000 or not f.get("geometry"):
            continue
        g = geom_to_local(shape(f["geometry"]))
        dist = g.distance(shapely.box(-SIZE / 2, -SIZE / 2, SIZE / 2, SIZE / 2))
        if best is None or dist < best[0]:
            best = (dist, p, g)
    if best:
        dist, p, g = best
        c = g.representative_point()
        lon, lat = local_to_lonlat(c.x, c.y)
        sh = ncat_m(lon, lat)
        ft = p["STATIC_BFE"] + (sh[0] / FT if (sh and str(p.get("V_DATUM", "")).upper().startswith("NGVD")) else 0.0)
        out.append({"id": "bfe_del", "model": "river", "river": "delaware", "ref": "delaware",
                    "label": "1% annual chance base flood elevation, Delaware River beside Center City", "short": "1% BFE",
                    "elev_m": round(ft * FT, 3), "elev_ft": round(ft, 2), "kind": "fema",
                    "where": f"FEMA Zone {p.get('FLD_ZONE')} on the Delaware's Philadelphia bank, {dist:.0f} m east of the box",
                    "source": f"FEMA NFHL static BFE {p['STATIC_BFE']:g} ft {p.get('V_DATUM')}"
                    + (f"; NAVD88 = NGVD29 {sh[0] / FT:+.2f} ft there (NGS NCAT, VERTCON 3.0)" if sh else ""),
                    "url": NFHL_LIVE})

    # rain: NOAA Atlas 14 at the box (partial-duration series, depth), and Ida's day at Philadelphia airport
    lon, lat = local_to_lonlat(0.0, 0.0)
    t = cached("atlas14_box.txt", ATLAS14.format(lat=lat, lon=lon), keep=True)
    if t and "quantiles" in t:
        import ast

        qs = ast.literal_eval(t.split("quantiles = ", 1)[1].split(";", 1)[0])
        vol = t.split("volume = '", 1)[1].split("'", 1)[0] if "volume = '" in t else "?"
        ver = t.split("version = '", 1)[1].split("'", 1)[0] if "version = '" in t else "?"
        durs = ["5-min", "10-min", "15-min", "30-min", "1-hr", "2-hr", "3-hr", "6-hr", "12-hr", "24-hr"]
        aris = [1, 2, 5, 10, 25, 50, 100, 200, 500, 1000]
        for dur, ari in (("1-hr", 10), ("1-hr", 100), ("24-hr", 10), ("24-hr", 100)):
            mm = float(qs[durs.index(dur)][aris.index(ari)])
            out.append({"id": f"a14_{dur}_{ari}", "model": "rain", "label": f"{ari}-year {dur.replace('-', ' ')} rain (NOAA Atlas 14)",
                        "short": f"{ari}-yr {dur}", "mm": mm, "kind": "design",
                        "where": f"NOAA Atlas 14 volume {vol} version {ver}, at the box centre ({lat:.4f}, {lon:.4f})",
                        "source": f"NOAA Atlas 14 precipitation frequency, partial-duration series: {mm:g} mm in {dur.replace('-', ' ')}, "
                        f"1 in {ari} annual exceedance",
                        "url": f"https://hdsc.nws.noaa.gov/pfds/pfds_map_cont.html?lat={lat:.4f}&lon={lon:.4f}"})
    t = cached("ghcn_phl_ida.json", GHCN.format(st="USW00013739", a="2021-09-01", b="2021-09-01"), keep=True)
    try:
        rows = json.loads(t) if t else []
    except ValueError:
        rows = []
    if rows and rows[0].get("PRCP") not in (None, ""):
        mm = float(rows[0]["PRCP"])
        out.append({"id": "ida_rain_phl", "model": "rain", "label": "Hurricane Ida's rain, 2021-09-01, Philadelphia airport",
                    "short": "Ida, a day", "mm": mm, "date": "2021-09-01", "kind": "event",
                    "where": "GHCN-Daily USW00013739, Philadelphia International Airport (about 10 km south-west of the box)",
                    "source": f"NOAA NCEI GHCN-Daily, precipitation {mm:g} mm on 2021-09-01",
                    "url": "https://www.ncei.noaa.gov/access/services/data/v1"})

    # each river preset as a level at the river's own gauge (the slider's): as measured there, or, for a level on the
    # pool above the dam, through the pool fit
    for p in out:
        if p["model"] != "river":
            continue
        rv = rvs[p["river"]]
        if p["ref"] == p["river"]:
            p["at_main_m"] = p["elev_m"]
        elif rv.get("pool"):
            p["at_main_m"] = round(float(pool_inv(rv["pool"], p["elev_m"])), 3)
            p["note"] = (p.get("note") or "") + f"; shown as the level at 30th St that the gauge pair's fit gives for it"
        else:
            p["at_main_m"] = round(rv["surface_m"] + p["elev_m"] - refs[p["ref"]]["surface"]["m"], 3)
        p["rise_m"] = round(p["at_main_m"] - rv["surface_m"], 3)
    return out


# ---------------------------------------------------------------- validation against measured evidence
STN = "https://stn.wim.usgs.gov/STNServices/HWMs/FilteredHWMs.json?States=PA&County=Philadelphia"
STREETS = ("https://services.arcgis.com/fLeGjb7u4uXqeF9q/arcgis/rest/services/Street_Centerline/FeatureServer/0/query"
           "?where={where}&geometry=-75.195,39.940,-75.155,39.965&geometryType=esriGeometryEnvelope&inSR=4326"
           "&spatialRel=esriSpatialRelIntersects&outFields=stname,class,seg_id&outSR=4326&f=geojson")
# NWS PHDP1 impact statements that name a street spot, the stage (ft at 30th St, gauge datum 0 ft NAVD88) and how
# the water gets there. Spots are built from the City's street centerlines; "drains" ones are listed but not scored:
# the statement says the water comes up through the drains, which HAND does not model.
NWS_SPOTS = [
    ("i676", "Vine Street Expressway (I-676), 22nd St to Broad St", ("VINE STREET EXPY", "N 22ND ST", "N BROAD ST"), "between", "overland"),
    ("25th_locust", "25th St and Locust St", ("S 25TH ST", "LOCUST ST"), "corner", "overland"),
    ("24th_ludlow_armory", "S 24th St, Ludlow St to Armory St", ("S 24TH ST", "LUDLOW ST", "ARMORY ST"), "between", "overland"),
]


def street_lines(names: list[str]) -> dict:
    from urllib.parse import quote

    where = quote("stname IN (" + ",".join(f"'{n}'" for n in names) + ")")
    t = cached("streets_validation.geojson", STREETS.format(where=where), timeout=120)
    out = {}
    for f in (json.loads(t).get("features", []) if t else []):
        if f.get("geometry"):
            out.setdefault(f["properties"]["stname"], []).append(geom_to_local(shape(f["geometry"])))
    return {k: unary_union(v) for k, v in out.items()}


def spot_geom(kind: str, names: tuple, lines: dict):
    if any(n not in lines for n in names):
        return None
    if kind == "corner":
        return lines[names[0]].intersection(lines[names[1]]).buffer(12.0)
    a = lines[names[0]].intersection(lines[names[1]])
    b = lines[names[0]].intersection(lines[names[2]])
    if a.is_empty or b.is_empty:
        return None
    pa, pb = a.centroid, b.centroid
    # the street between its two cross streets: clip to the band between them along the line joining them
    seg = LineString([pa, pb])
    band = seg.buffer(max(15.0, 0.02 * seg.length), cap_style="flat")
    return lines[names[0]].intersection(band).buffer(6.0)


def validate(H: dict, refs: dict, flood: dict, pr: list[dict], rvs: dict) -> dict:
    """Score the river model (and the bathtub beside it) against measured or mapped evidence."""
    out = {}
    T = H["T"]
    h_, w_ = H["shape"]
    xs = T.c + (np.arange(w_) + 0.5) * T.a - CX
    ys = T.f + (np.arange(h_) + 0.5) * T.e - CY
    rv = rvs["schuylkill"]

    def cells_in(g):
        x0, y0, x1, y1 = g.bounds
        c0, c1 = np.searchsorted(xs, [x0, x1])
        r0, r1 = np.searchsorted(-ys, [-y1, -y0])
        sub = []
        for r in range(r0, min(r1 + 1, h_)):
            for c in range(c0, min(c1 + 1, w_)):
                if g.contains(shapely.Point(xs[c], ys[r])):
                    sub.append((r, c))
        return np.array(sub, dtype=int).reshape(-1, 2)

    # 1. USGS high-water marks (STN): tried every run
    r = get(STN, timeout=60, tries=1)
    try:
        hwm = r.json() if r is not None else None
    except ValueError:
        hwm = None
    out["stn_hwm"] = {"url": STN, "result": (f"{len(hwm)} marks" if isinstance(hwm, list) else
                      f"did not answer on {dt.date.today().isoformat()} (STN Services redirect to apps.usgs.gov/stnweb, "
                      "which refuses the request); no high-water marks could be scored")}

    # 2. NWS impact statements at 30th St: the stage HAND needs to reach each named spot, against the NWS's stage
    nws = json.loads((SRC / "nwps_PHDP1.json").read_text())
    imp = {x["stage"]: x["statement"] for x in (nws.get("flood") or {}).get("impacts") or []}
    lines = street_lines(sorted({n for s in NWS_SPOTS for n in s[2]}))
    spots = []
    stage_of = {"i676": 16.0, "25th_locust": 9.5, "24th_ludlow_armory": 10.0}
    for sid, label, names, kind, how in NWS_SPOTS:
        g = spot_geom(kind, names, lines)
        st = stage_of[sid]
        if g is None or st not in imp:
            spots.append({"id": sid, "label": label, "result": "spot not built from the street centerlines"})
            continue
        rc = cells_in(g)
        if not len(rc):
            continue
        need = H["need"][rc[:, 0], rc[:, 1]]
        riv = H["river"][rc[:, 0], rc[:, 1]]
        raw = H["raw"][rc[:, 0], rc[:, 1]]
        sel = (riv == 1) & np.isfinite(need)
        zdc = H["zd"][rc[:, 0], rc[:, 1]]
        hand_ft = float(onset_level(rv, need[sel], zdc[sel]).min() / FT) if sel.any() else None
        tub_ft = float(raw.min() / FT)
        con = H["onset"]["schuylkill"][rc[:, 0], rc[:, 1]]
        con_ft = float(con.min() / FT) if np.isfinite(con).any() else None
        spots.append({"id": sid, "label": label, "nws_stage_ft": st, "statement": imp[st][:220], "cells": int(len(rc)),
                      "drains_to_schuylkill": round(float(sel.mean()), 3),
                      "connected_onset_ft": None if con_ft is None else round(con_ft, 2),
                      "connected_error_ft": None if con_ft is None else round(con_ft - st, 2),
                      "hand_onset_ft": None if hand_ft is None else round(hand_ft, 2),
                      "hand_error_ft": None if hand_ft is None else round(hand_ft - st, 2),
                      "bathtub_onset_ft": round(tub_ft, 2), "bathtub_error_ft": round(tub_ft - st, 2)})
    he = [s["hand_error_ft"] for s in spots if s.get("hand_error_ft") is not None]
    ce = [s["connected_error_ft"] for s in spots if s.get("connected_error_ft") is not None]
    be = [s["bathtub_error_ft"] for s in spots if s.get("bathtub_error_ft") is not None]
    out["nws_impacts"] = {
        "what": "For each spot an NWS PHDP1 impact statement names, the level at 30th St at which the model first wets it, "
                "against the stage the NWS gives (ft NAVD88; positive = the model needs more water)",
        "spots": spots,
        "hand_mae_ft": round(float(np.mean(np.abs(he))), 2) if he else None,
        "hand_scored": len(he),
        "connected_mae_ft": round(float(np.mean(np.abs(ce))), 2) if ce else None,
        "connected_bias_ft": round(float(np.mean(ce)), 2) if ce else None,
        "bathtub_mae_ft": round(float(np.mean(np.abs(be))), 2) if be else None,
        "not_scored": "13 ft, the road under 30th St (Ludlow to Lower Walnut): the NWS says the water comes through drains "
                      "and underground piping, which neither model has",
        "source": "NOAA NWPS gauge PHDP1 impact statements; City of Philadelphia Street_Centerline", "url": "https://water.noaa.gov/gauges/PHDP1"}

    # 3. The pool above the dam from the level at 30th St: the gauge-pair fit's leave-one-out errors, against plain
    #    HAND's constant rise above the lidar-day surface
    pm = {p["id"]: p for p in pr}
    if rv.get("pool"):
        pl = rv["pool"]
        out["pool_fit"] = {k: pl[k] for k in ("n", "a", "b", "loo_rmse_m", "constant_rise_rmse_m", "pairs")} | {
            "what": "Highest pool level above Fairmount Dam (USGS 01474500) in each high-water event since 2015, "
                    "predicted from the highest level at 30th St (01474501): leave-one-out fit error, and the error of "
                    "a constant rise above the lidar-day surface (plain HAND)"}

    # 4. FEMA's 1% profile: with the 30th St level set to the 1% BFE nearest the box, the model's water surface at each
    #    BFE line on the Schuylkill (drain surface + rise) against FEMA's elevation there
    bfe_near = pm.get("bfe_near")
    if bfe_near:
        res = []
        for b in flood.get("bfe", []):
            ln = np.asarray(b["line"]).reshape(-1, 2)
            e, n = ln[:, 0], -ln[:, 1]
            rr = np.clip(((n - ys[0]) / (ys[1] - ys[0])).astype(int), 0, h_ - 1)
            cc = np.clip(((e - xs[0]) / (xs[1] - xs[0])).astype(int), 0, w_ - 1)
            ch = H["chan"][rr, cc]
            v = H["raw"][rr, cc][ch == 1]
            if not len(v):
                continue
            model = float(reach_surface(rv, bfe_near["at_main_m"], float(np.median(v))))
            res.append({"fema_m": b["elev_m"], "model_m": round(model, 3), "err_m": round(model - b["elev_m"], 3),
                        "dist_to_box_m": b["dist_to_box_m"]})
        if res:
            err = np.array([x["err_m"] for x in res])
            near = [x for x in res if x["dist_to_box_m"] < 1500]
            out["fema_bfe_profile"] = {
                "lines": res, "n": len(res), "rmse_m": round(float(np.sqrt((err ** 2).mean())), 3),
                "bias_m": round(float(err.mean()), 3), "max_abs_m": round(float(np.abs(err).max()), 3),
                "rmse_within_1500m_m": round(float(np.sqrt(np.mean([x["err_m"] ** 2 for x in near]))), 3) if near else None,
                "n_within_1500m": len(near),
                "what": "Model water surface at each FEMA BFE line on the Schuylkill (with the 30th St level at the BFE "
                        "nearest the box) against FEMA's 1% elevation there"}

    # 5. FEMA's 1% floodplain extent around the box (NFHL zones, box + margin) against the wet cells of each model at
    #    the same level, on the 3 m grid, river channel cells left out
    if bfe_near:
        M = SIZE / 2 + flood["frame"]["margin_m"]
        area = shapely.box(-M, -M, M, M)
        polys = []
        for z in flood.get("zones", []):
            if z["cls"] in ("sfha", "floodway"):
                for rings in z["polys"]:
                    ext = np.asarray(rings[0]).reshape(-1, 2)
                    holes = [np.asarray(r).reshape(-1, 2) for r in rings[1:]]
                    polys.append(shapely.Polygon(np.c_[ext[:, 0], -ext[:, 1]], [np.c_[h[:, 0], -h[:, 1]] for h in holes]))
        sf = unary_union([p if p.is_valid else p.buffer(0) for p in polys])
        c0, c1 = np.searchsorted(xs, [-M, M])
        r0, r1 = np.searchsorted(-ys, [-M, M])
        sx, sy = np.meshgrid(xs[c0:c1], ys[r0:r1])
        fema = shapely.contains_xy(sf, sx, sy)
        chan = H["chan"][r0:r1, c0:c1] > 0
        L = bfe_near["elev_m"]
        need = H["need"][r0:r1, c0:c1]
        riv = H["river"][r0:r1, c0:c1]
        zds = H["zd"][r0:r1, c0:c1]
        with np.errstate(invalid="ignore"):
            hand_wet = (riv == 1) & np.isfinite(need) & (reach_surface(rv, L, np.nan_to_num(zds)) - zds > need)
        tub_wet = H["raw"][r0:r1, c0:c1] < L
        con_wet = H["onset"]["schuylkill"][r0:r1, c0:c1] < L
        land = ~chan

        def score(wet):
            a = (wet & fema & land).sum()
            b = (wet & ~fema & land).sum()
            c = (~wet & fema & land).sum()
            return {"hit_rate": round(float(a / max(a + c, 1)), 3), "false_alarm_ratio": round(float(b / max(a + b, 1)), 3),
                    "csi": round(float(a / max(a + b + c, 1)), 3), "model_km2": round(float((wet & land).sum() * DEM_RES ** 2 / 1e6), 3)}

        out["fema_extent"] = {"fema_km2": round(float((fema & land).sum() * DEM_RES ** 2 / 1e6), 3), "level_m": L,
                              "hand": score(hand_wet), "connected": score(con_wet), "bathtub": score(tub_wet),
                              "what": "FEMA's 1% floodplain (zones A/AE and floodway, NFHL) in the box + margin against "
                                      "each model's wet land at the 1% level; CSI = hits / (hits + misses + false alarms)"}
    print("  validation: " + json.dumps({k: v for k, v in out.items() if k != "fema_bfe_profile"} |
                                         {"fema_bfe_profile": {k: v for k, v in out.get("fema_bfe_profile", {}).items() if k != "lines"}})[:3000])
    return out


# ---------------------------------------------------------------- main
def main() -> None:
    site = config.SITE
    gmin = ground_min()
    made = dt.date.today().isoformat()
    flood = json.loads((WORK / "flood.json").read_text())

    print("DEM: 3DEP")
    dem_path, dem_meta = fetch_dem(site)
    rivers = nhd_rivers(site)
    print(f"  rivers: {[(k, round(g.area / 1e6, 2)) for k, g in rivers]} km2 in NHD")
    H = hand(site, dem_path, rivers)

    # the DEM against the model's own lidar ground in the box
    L = lidar()
    gc = L["coarse"]
    c, r = gc.centers()
    k = int(round(gc.pad / gc.res))
    E, N = np.meshgrid(c[k:-k:5], r[k:-k:5])
    ux, uy = local_to_utm(E, N)
    diff = at_utm(H, H["raw"], ux, uy) - L["dtm"][k:-k:5, k:-k:5]
    dem_check = {"median_m": round(float(np.median(diff)), 3), "p05_m": round(float(np.percentile(diff, 5)), 3),
                 "p95_m": round(float(np.percentile(diff, 95)), 3)}
    print(f"  DEM - box lidar: {dem_check}")

    # reference gauges: the DEM's water surface in the channel there
    gs = GAUGES[site]
    refs = {}
    for key, gg in gs.items():
        river = gg.get("river", key)
        rk = [x[0] for x in rivers].index(river) + 1
        lon, lat = gauge_lonlat(gg)
        refs[key] = gg | {"river": river, "lonlat": [lon, lat], "surface": river_surface_at(H, rk, lon, lat)}
        print(f"  {key}: water surface in the DEM {refs[key]['surface']}")

    # the box on the terrain mesh's lattice (ground.py: linspace(-SIZE/2, SIZE/2, n), rows north to south)
    n = int(round(SIZE / 2.0)) + 1
    e = np.linspace(-SIZE / 2, SIZE / 2, n)
    nn = np.linspace(SIZE / 2, -SIZE / 2, n)
    Eg, Ng = np.meshgrid(e, nn)
    ux, uy = local_to_utm(Eg, Ng)
    need = at_utm(H, H["need"], ux, uy)
    zd = at_utm(H, H["zd"], ux, uy)
    riv = at_utm(H, H["river"], ux, uy).astype(np.uint8)
    ground = dtm_at(Eg.ravel(), Ng.ravel()).reshape(Eg.shape)
    riv[~np.isfinite(need)] = 0
    ground_cm = np.round(ground * 100).astype("<i2")

    # the rivers as the viewer sees them: index, lidar-day surface at the gauge, and the Schuylkill's pool fit
    rvs = {}
    for kk, (key, _) in enumerate(rivers, start=1):
        rvs[key] = {"key": key, "index": kk, "surface_m": refs[key]["surface"]["m"]}
    pool = pool_relation(refs)
    if pool and "schuylkill" in rvs:
        rvs["schuylkill"]["pool"] = pool

    connected(H, rvs, refs, dam_lines(site))

    # per river, on the lattice: the level at its gauge at which each spot is first reached (the connected model) and
    # by which reach; and the level at which water first reaches the box, and where
    on_cm, reach_l, first = {}, {}, {}
    for key, rv in rvs.items():
        Lc = at_utm(H, H["onset"][key], ux, uy)
        on_cm[key] = np.where(np.isfinite(Lc), np.clip(np.round(Lc * 100), -32000, NEVER_I16 - 1), NEVER_I16).astype("<i2")
        reach_l[key] = at_utm(H, H["reach"][key], ux, uy).astype(np.uint8)
        if not np.isfinite(Lc).any():
            first[key] = None
            continue
        i = np.unravel_index(int(np.argmin(np.where(np.isfinite(Lc), Lc, np.inf))), Lc.shape)
        first[key] = {"gauge_level_m": round(float(Lc[i]), 3), "at_xz": [round(float(e[i[1]]), 1), round(float(-nn[i[0]]), 1)],
                      "ground_m": round(float(ground[i]), 2),
                      "hand_drains_here_share": round(float((riv == rv["index"]).mean()), 4)}
    print(f"  first water in the box: {first}")

    # rain ponding
    idx = json.loads((WORK / "enrich" / "_index.geojson").read_text())
    feats = sorted(idx["features"], key=lambda f: f["properties"]["index"])
    fps = []
    for f in feats:
        g = geom_to_local(shape(f["geometry"]))
        fps.append(g if g.is_valid else g.buffer(0))
    P = ponding(fps)
    keep = P["keep"]
    newid = np.zeros(len(keep), np.int64)
    newid[keep] = np.arange(1, int(keep.sum()) + 1)
    lab = P["lab"]
    pg = P["grid"]
    rr, cc = pg.rc(Eg.ravel(), Ng.ravel())
    lab_at = lab[np.clip(np.round(rr).astype(int), 0, lab.shape[0] - 1), np.clip(np.round(cc).astype(int), 0, lab.shape[1] - 1)]
    dep = newid[lab_at].reshape(Eg.shape).astype("<u2")
    lev = np.round(P["level"][keep] * 100).astype("<i2")  # cm NAVD88, depressions x rain steps

    # per building: along the footprint grown by 1 m (the ground outside its walls), every metre
    blds = []
    for f, fp in zip(feats, fps):
        ring = shapely.segmentize(fp.buffer(1.0, join_style="mitre").boundary, 1.0)
        pts = shapely.get_coordinates(ring)
        if not len(pts):
            continue
        gz = dtm_at(pts[:, 0], pts[:, 1])
        px, py = local_to_utm(pts[:, 0], pts[:, 1])
        hr = []
        for key, rvv in rvs.items():
            on = at_utm(H, H["onset"][key], px, py)
            if not np.isfinite(on).any():
                continue
            j = int(np.argmin(np.where(np.isfinite(on), on, np.inf)))
            reach_b = int(at_utm(H, H["reach"][key], px[j:j + 1], py[j:j + 1])[0])
            # the lowest ground among the edge points reached at the same reach, for the depth
            hr.append([rvv["index"], round(float(on[j]), 2), reach_b, round(float(gz[j]), 2)])
        r2, c2 = pg.rc(pts[:, 0], pts[:, 1])
        la = newid[lab[np.clip(np.round(r2).astype(int), 0, lab.shape[0] - 1), np.clip(np.round(c2).astype(int), 0, lab.shape[1] - 1)]]
        pd = []
        for d in np.unique(la[la > 0]):
            s = la == d
            pd.append([int(d), round(float(gz[s].min()), 2)])
        if hr or pd:
            blds.append({"i": f["properties"]["index"], "r": hr, "p": pd})

    # the binary: per river onset (i16 cm NAVD88 at its gauge; 32767 never) and reach (u8); ground (i16 cm); dep (u16);
    # then the depressions' levels (i16 cm) depressions x rain steps. 2-byte layers first, the u8 ones at the end of
    # the grid part, padded to even.
    layers = []
    for key, rv in rvs.items():
        layers.append((f"on{rv['index']}_cm", "i16", on_cm[key]))
    layers += [("ground_cm", "i16", ground_cm), ("dep", "u16", dep), ("levels_cm", "i16", lev)]
    for key, rv in rvs.items():
        layers.append((f"reach{rv['index']}", "u8", reach_l[key]))
    parts, layout, off = [], [], 0
    for name, dtype, arr in layers:
        b = np.ascontiguousarray(arr).ravel().tobytes()
        layout.append({"name": name, "type": dtype, "offset": off, "count": int(np.asarray(arr).size)})
        parts.append(b)
        off += len(b)
    blob = b"".join(parts)

    shift = flood.get("nfhl", {}).get("datum_shift") or {}
    pr = presets(site, H, refs, flood, shift.get("ft"), rvs)
    val = validate(H, refs, flood, pr, rvs)
    river_meta = []
    for kk, (key, g) in enumerate(rivers, start=1):
        ref = refs[key]
        river_meta.append({"key": key, "index": kk, "name": dict(RIVERS[site])[key], "gauge": ref["name"], "gauge_url": ref["url"],
                           "surface_m": ref["surface"]["m"], "surface": ref["surface"], "first_in_box": first[key],
                           "pool": rvs[key].get("pool")})
    kept = np.nonzero(keep)[0]
    pond = {
        "steps_mm": RAIN_STEPS.tolist(),
        "count": int(keep.sum()),
        "storage_m3": round(float(P["cap"][keep & ~P["enclosed"]].sum()), 1),
        "deepest_m": round(float(P["maxdep"][keep & ~P["enclosed"]].max()), 2) if (keep & ~P["enclosed"]).any() else 0,
        "enclosed": int((keep & P["enclosed"]).sum()),
        "about": "storage and deepest leave out the enclosed courtyards (walled in by buildings, no outlet but drains), "
                 "which only fill with the rain that falls in them",
        "spill_m": np.round(P["spill"][keep], 2).tolist(),
        "bottom_m": np.round(P["bottom"][keep], 2).tolist(),
        "full_at_mm": [None if not np.isfinite(x) else float(x) for x in P["filled_at"][kept]],
        "min_depth_m": POND_MIN_DEPTH, "min_area_m2": POND_MIN_AREA,
        "source": "USGS 3DEP lidar 2024 ground (1 m DTM) of the box with City building footprints as walls",
    }
    out = {
        "site": site,
        "made": made,
        "method": "content/methods/flood-hand.md",
        "approved": False,
        "frame": {"ground_min_m": round(gmin, 2), "size_m": SIZE, "datum": "NAVD88"},
        "grid": {"file": "flood_grid.bin", "n": n, "e0": -SIZE / 2, "n0": SIZE / 2, "step": SIZE / (n - 1),
                 "layout": layout, "bytes": len(blob),
                 "about": "the terrain mesh's lattice, rows north to south: on<k>_cm = the level at river k's gauge (cm "
                          "NAVD88) at which the spot is first reached (connected model), reach<k> = 1 its gauge's reach, "
                          "2 the pool above the dam; dep = 1-based depression; levels_cm = depression x rain step, cm NAVD88"},
        "dem": {"source": "USGS 3DEP bare-earth DEM, 3DEPElevation ImageServer (the 2024 PA_17County_D24 lidar over "
                          "Philadelphia), resampled to 3 m",
                "url": IMG, "read": dem_meta.get("read"), "service_note": dem_meta.get("service_note"),
                "extent_utm": CATCH[site], "crs": config.CRS, "res_m": DEM_RES, "check_vs_box_lidar": dem_check},
        "channels": {"source": "USGS National Hydrography Dataset (NHD), large-scale area features (StreamRiver), "
                               "named from NHD flowlines", "url": NHD},
        "rivers": river_meta,
        "gauges": {k: {kk: v[kk] for kk in ("name", "url", "river", "lonlat", "surface")} for k, v in refs.items()},
        "pond": pond,
        "presets": pr,
        "validation": val,
        "buildings": blds,
    }
    text = json.dumps(out, separators=(",", ":"))
    (WORK / "flood_hand.json").write_text(text)
    (WORK / "flood_grid.bin").write_bytes(blob)
    WEB.mkdir(parents=True, exist_ok=True)
    (WEB / "flood_hand.json").write_text(text)
    (WEB / "flood_grid.bin").write_bytes(blob)
    print(f"wrote flood_hand.json ({len(text) / 1e3:.0f} kB) and flood_grid.bin ({len(blob) / 1e6:.2f} MB)")
    stats = {k: out[k] for k in ("dem", "rivers", "gauges")} | {"pond": {k: v for k, v in pond.items() if not isinstance(v, list) or k == "steps_mm"},
                                                              "presets": [{k: p.get(k) for k in ("id", "river", "short", "elev_m", "rise_m", "at_main_m", "mm")} for p in pr],
                                                              "buildings_with_lines": len(blds), "validation": val}
    (WORK / "flood_hand_stats.json").write_text(json.dumps(stats, indent=1))
    print(json.dumps(stats, indent=1)[:5000])


if __name__ == "__main__":
    main()
