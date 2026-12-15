"""Flood: FEMA flood zones, base flood elevations and named water levels for the model's box (plan.md, Spec D).

    SITE=center-city .venv/bin/python model3d/flood.py            # writes model3d/flood.json and the web copy

What it gathers (every value keeps its source and date; nothing is made up):
  - FEMA National Flood Hazard Layer (NFHL) for the box + MARGIN: flood hazard zones (S_FLD_HAZ_AR), base flood
    elevation lines (S_BFE), cross-sections with their 1% and 0.2% annual chance water surface elevations
    (S_XS + L_XS_ELEV), FIRM panels with their effective dates (S_FIRM_PAN) and the study (STUDY_INFO).
    First FEMA's live service (hazards.fema.gov, NFHL MapServer); when it does not answer, FEMA's county NFHL
    download for the community, as mirrored by PASDA. The live service is tried first every run.
  - Named water levels: NOAA CO-OPS tidal datums and the highest observed water at the Philadelphia tide station
    (8545240), and USGS gauge records on the Schuylkill (01474501 near 30th St, gauge datum NAVD88; 01474500 at
    Fairmount Dam) for Hurricane Floyd (1999) and Ida (2021); NWS flood categories at 30th St.
  - Per building (buildings.json order, from enrich/_index.geojson footprints): the FEMA zone(s) its footprint
    touches, its lowest and highest adjacent ground (lidar DTM along the footprint edge, NAVD88), and the
    building's ring for the viewer's highlight.
  - The share of the box's ground below each water level (the 1 m lidar DTM): the bathtub curve.

Geometry is written in the model frame (the web contract): x east of the box centre, y metres above ground_min_m
(NAVD88), z = -north. Zone fills inside the box are draped on the lidar ground; outside the box (the margin) they
lie flat at y = 0 as a map. Vertical datum: NAVD88 throughout; FEMA's Philadelphia study is in NGVD29 feet,
converted with NGS NCAT (VERTCON 3.0) at each feature (datum_shift_ft), checked against a gauge pair and VDatum.

The bathtub water itself is drawn by the viewer (model/tools/FloodTool.tsx); its method is in
content/methods/flood-depth.md: modelled and illustrative, no hydrodynamics, no drainage. The river and rain ponding
models come after this, from model3d/flood_hand.py (content/methods/flood-hand.md).
"""

from __future__ import annotations

import datetime as dt
import io
import json
import math
import os
import struct
import sys
import time
import zipfile
from pathlib import Path

import numpy as np
import requests
import shapely
import shapely.ops
from shapely.geometry import LineString, MultiLineString, Polygon, box as sbox, shape
from shapely.ops import unary_union

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import BOX_LOCAL, CX, CY, SIZE, WEB, WORK, geom_to_local, polygons_of, triangulate  # noqa: E402
from frame import dtm_at, ground_min  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402

UA = {"User-Agent": "clm-flood/1.0"}
MARGIN = 800.0  # m around the box (enough for the Schuylkill west of Center City): zones there lie flat, as a map
BFE_REACH = 2500.0  # m: base flood elevations and cross-sections this close to the box are kept
DRAPE = 2.0  # m: the grid a zone inside the box is cut on so it follows the lidar ground (the terrain mesh's step)
LIFT = 0.35  # m above the lidar ground (over the roadway +0.03 and the sidewalk +0.15 of ground.py)
RING_OUT = 1.2  # m: the highlight ring around a footprint
FT = 0.3048
SRC = WORK / "flood_src"  # downloads, kept so a rerun works offline

NFHL_LIVE = "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer"
# FEMA's county NFHL download for the City of Philadelphia (community 420757), mirrored by PASDA (Penn State)
NFHL_ZIP = {"center-city": ("https://www.pasda.psu.edu/download/fema/FEMA_NFHL_420757_Philadelphia_20230930.zip",
                            "FEMA NFHL county download for the City of Philadelphia (420757), dated 2023-09-30, "
                            "via PASDA (Pennsylvania Spatial Data Access)")}
NOAA_STATION = {"center-city": ("8545240", "Philadelphia, Delaware River at Pier 12 North")}
NOAA_DATUMS = "https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations/{sid}/datums.json?units=metric"
USGS_IV = "https://nwis.waterservices.usgs.gov/nwis/iv/?sites={site}&parameterCd=00065&startDT={a}&endDT={b}&format=rdb"
USGS_PEAK = "https://nwis.waterdata.usgs.gov/nwis/peak?site_no={site}&agency_cd=USGS&format=rdb"
USGS_SITE = "https://waterservices.usgs.gov/nwis/site/?sites={site}&siteOutput=expanded&format=rdb"
NWPS = "https://api.water.noaa.gov/nwps/v1/gauges/{lid}"

# The vertical datum: FEMA's 2007 Philadelphia study is in NGVD29 feet. NAVD88 - NGVD29 comes from NGS's NCAT service
# (VERTCON 3.0), read on a 3 x 3 lattice over the box + BFE_REACH and interpolated at each feature. Two checks are
# kept with it: one gauge whose zero both agencies publish (USGS gives it in NAVD88, the NWS in NGVD29), and NOAA's
# VDatum service (tried every run; it has not answered a conversion yet).
DATUM_GAUGE = {"center-city": ("01474500", "PADP1")}
NCAT = ("https://geodesy.noaa.gov/api/ncat/llh?lat={lat:.6f}&lon={lon:.6f}&inDatum=NAD83(2011)&outDatum=NAD83(2011)"
        "&inVertDatum=NGVD29&outVertDatum=NAVD88&orthoHt=0")
VDATUM = ("https://vdatum.noaa.gov/vdatumweb/api/convert?s_x={lon:.6f}&s_y={lat:.6f}&s_z=0&region=contiguous"
          "&s_h_frame=NAD27&s_coor=geo&s_v_frame=NGVD29&s_v_unit=m&t_h_frame=NAD27&t_v_frame=NAVD88&t_v_unit=m")
# A newer copy of the NFHL to check the county download against (zones only)
NFHL_CHECK = {"center-city": ("https://mapservices.pasda.psu.edu/server/rest/services/pasda/FEMA_NationalFloodHazardLayer_PA/MapServer/0",
                              "FEMA NFHL for Pennsylvania, version 202610, via PASDA")}

# The zone classes the viewer draws (worst first): colour and label live in the viewer.
CLASSES = ["floodway", "sfha", "x02", "xlevee", "x", "water", "other"]
UNDRAWN = {"x"}


def zone_class(zone: str | None, sub: str | None, sfha: str | None) -> str:
    z = (zone or "").upper().strip()
    s = (sub or "").upper()
    if "FLOODWAY" in s:
        return "floodway"
    if sfha == "T" or z.startswith("A") or z.startswith("V"):
        return "sfha"
    if z == "X" and "0.2" in s:
        return "x02"
    if z == "X" and "LEVEE" in s:
        return "xlevee"
    if z == "X":
        return "x"
    if z == "OPEN WATER":
        return "water"
    return "other"


def local_to_lonlat(e: float, n: float) -> tuple[float, float]:
    from pyproj import Transformer

    from common import vector_shift

    dx, dy = vector_shift()
    return Transformer.from_crs(config.CRS, 4326, always_xy=True).transform(e + CX - dx, n + CY - dy)


def ncat_m(lon: float, lat: float) -> tuple[float, float] | None:
    """NAVD88 - NGVD29 (m) and its sigma at a point, from NGS NCAT (VERTCON 3.0)."""
    t = cached(f"ncat_{lat:.5f}_{lon:.5f}.json", NCAT.format(lat=lat, lon=lon), timeout=60, keep=True)
    try:
        d = json.loads(t) if t else {}
        return float(d["destOrthoht"]), float(d["sigOrthoht"])
    except (ValueError, KeyError, TypeError):
        return None


def gauge_pair_ft(site: str) -> dict | None:
    """NGVD29 -> NAVD88 in feet from one gauge's zero published in both datums (the check on NCAT)."""
    usgs, lid = DATUM_GAUGE[site]
    s = cached(f"usgs_{usgs}_site.rdb", USGS_SITE.format(site=usgs))
    t = cached(f"nwps_{lid}.json", NWPS.format(lid=lid))
    if not s or not t:
        return None
    r = rdb(s)
    navd = float(r[0]["alt_va"]) if r and r[0].get("alt_datum_cd") == "NAVD88" else None
    acy = float(r[0]["alt_acy_va"]) if r and r[0].get("alt_acy_va", "").strip() else None
    lon, lat = float(r[0]["dec_long_va"]), float(r[0]["dec_lat_va"])
    ngvd = next((x.get("value") for x in ((json.loads(t).get("datums") or {}).get("vertical") or {}).get("value") or []
                 if x.get("abbrev", "").startswith("NGVD29")), None)
    if navd is None or ngvd is None:
        return None
    return {"ft": round(navd - ngvd, 3), "lonlat": [lon, lat], "accuracy_ft": acy,
            "how": f"USGS {usgs} gauge zero: {navd:g} ft NAVD88 (USGS site record, accuracy {acy:g} ft) and {ngvd:g} ft "
            f"NGVD29 (NWS NWPS gauge {lid}): NAVD88 = NGVD29 {navd - ngvd:+.2f} ft"}


def datum_shift_ft(site: str) -> dict | None:
    """NGVD29 -> NAVD88 over the box and the BFE reach: NCAT on a 3 x 3 lattice (m), with the gauge pair and VDatum as
    checks. 'ft' is the value at the box centre; to_navd88_m interpolates the lattice at each feature."""
    h = SIZE / 2 + BFE_REACH
    lattice = []
    for n in (-h, 0.0, h):
        for e in (-h, 0.0, h):
            lon, lat = local_to_lonlat(e, n)
            v = ncat_m(lon, lat)
            if v is None:
                lattice = []
                break
            lattice.append([round(e, 1), round(n, 1), round(lon, 5), round(lat, 5), v[0], v[1]])
        if not lattice:
            break
    pair = gauge_pair_ft(site)
    clon, clat = local_to_lonlat(0.0, 0.0)
    vd = get(VDATUM.format(lon=clon, lat=clat), timeout=60, tries=1)
    try:
        vdj = vd.json() if vd is not None else None
    except ValueError:
        vdj = None
    if vdj and vdj.get("t_z") not in (None, "") and "errorCode" not in vdj:
        vdatum = {"result": f"{float(vdj['t_z']):+.3f} m at the box centre", "m": float(vdj["t_z"])}
    else:
        vdatum = {"result": f"did not convert on {dt.date.today().isoformat()}: "
                  + (f"errorCode {vdj.get('errorCode')}, {vdj.get('message')}" if vdj else (LAST_FAIL["why"] or "no reply"))}
    vdatum["url"] = "https://vdatum.noaa.gov/vdatumweb/api/convert"
    if not lattice:
        if pair is None:
            return None
        return {"ft": pair["ft"], "source": "gauge pair (NCAT did not answer)", "how": pair["how"], "gauge_pair": pair,
                "vdatum": vdatum}
    m = np.array([x[4] for x in lattice])
    centre = lattice[4][4] / FT
    out = {"ft": round(centre, 3), "m": lattice[4][4], "sigma_m": max(x[5] for x in lattice),
           "range_ft": [round(m.min() / FT, 3), round(m.max() / FT, 3)],
           "source": "NGS NCAT, VERTCON 3.0 (geodesy.noaa.gov/api/ncat)", "url": "https://geodesy.noaa.gov/NCAT/",
           "read": dt.date.today().isoformat(),
           "how": f"NGS NCAT (VERTCON 3.0), read on a 3 x 3 lattice over the box and {BFE_REACH:.0f} m around it, "
           f"interpolated at each feature: NAVD88 = NGVD29 {centre:+.2f} ft at the box centre "
           f"({m.min() / FT:+.2f} to {m.max() / FT:+.2f} ft over the lattice, sigma up to {max(x[5] for x in lattice) * 100:.1f} cm)",
           "lattice": lattice, "vdatum": vdatum}
    if pair:
        lon, lat = pair["lonlat"]
        at = ncat_m(lon, lat)
        if at:
            d = pair["ft"] - at[0] / FT
            out["gauge_pair"] = pair | {"ncat_ft_there": round(at[0] / FT, 3), "diff_ft": round(d, 3),
                                        "result": f"the gauge pair gives {pair['ft']:+.2f} ft, NCAT {at[0] / FT:+.2f} ft at "
                                        f"the gauge: {abs(d):.2f} ft apart (the gauge zero's stated accuracy is "
                                        f"{pair['accuracy_ft']:g} ft)"}
    return out


def shift_ft_at(shift: dict, at: tuple[float, float] | None) -> float:
    """NAVD88 - NGVD29 in feet at a local e/n point: the NCAT lattice, bilinear (clamped), else the one value."""
    lat_ = shift.get("lattice")
    if not lat_ or at is None:
        return shift["ft"]
    es = sorted({x[0] for x in lat_})
    ns = sorted({x[1] for x in lat_})
    val = {(x[0], x[1]): x[4] for x in lat_}
    e = min(max(at[0], es[0]), es[-1])
    n = min(max(at[1], ns[0]), ns[-1])
    i = 0 if e <= es[1] else 1
    j = 0 if n <= ns[1] else 1
    te = (e - es[i]) / (es[i + 1] - es[i])
    tn = (n - ns[j]) / (ns[j + 1] - ns[j])
    v = ((1 - te) * (1 - tn) * val[(es[i], ns[j])] + te * (1 - tn) * val[(es[i + 1], ns[j])]
         + (1 - te) * tn * val[(es[i], ns[j + 1])] + te * tn * val[(es[i + 1], ns[j + 1])])
    return v / FT


def to_navd88_m(v: float | None, unit: str | None, datum: str | None, shift: dict | None,
                at: tuple[float, float] | None = None) -> float | None:
    if v is None or v <= -9000:
        return None
    ft = "feet" in (unit or "feet").lower()
    d = (datum or "NAVD88").upper()
    if d.startswith("NGVD"):
        if shift is None or not ft:
            return None
        v = v + shift_ft_at(shift, at)
    return round(v * FT if ft else v, 3)


# ---------------------------------------------------------------- small readers (no OGR in this venv)
def read_dbf(data: bytes) -> list[dict]:
    n, hlen, rlen = struct.unpack("<IHH", data[4:12])
    fields, off = [], 32
    while data[off] != 0x0D:
        name = data[off:off + 11].split(b"\0")[0].decode("latin-1")
        ftype = chr(data[off + 11])
        flen, fdec = data[off + 16], data[off + 17]
        fields.append((name, ftype, flen, fdec))
        off += 32
    rows = []
    for i in range(n):
        r = data[hlen + i * rlen: hlen + (i + 1) * rlen]
        if not r or r[0:1] == b"*":
            continue
        p, row = 1, {}
        for name, ftype, flen, _ in fields:
            raw = r[p:p + flen].decode("latin-1").strip()
            p += flen
            if ftype in "NF":
                try:
                    v = float(raw) if raw else None
                except ValueError:
                    v = None
                row[name] = v
            elif ftype == "D":
                row[name] = f"{raw[:4]}-{raw[4:6]}-{raw[6:8]}" if len(raw) == 8 and raw.strip("0") else None
            else:
                row[name] = raw or None
        rows.append(row)
    return rows


def read_shp(data: bytes) -> list:
    """Polygons, polylines and points of an ESRI shapefile (types 1, 3, 5 and their Z/M forms), in file order."""
    out, off = [], 100
    while off + 8 <= len(data):
        _, clen = struct.unpack(">II", data[off:off + 8])
        rec = data[off + 8: off + 8 + clen * 2]
        off += 8 + clen * 2
        st = struct.unpack("<i", rec[:4])[0]
        if st == 0:
            out.append(None)
            continue
        base = st % 10 if st < 30 else {31: 5}.get(st, st)
        if base == 1:
            x, y = struct.unpack("<dd", rec[4:20])
            out.append(shapely.Point(x, y))
            continue
        nparts, npts = struct.unpack("<ii", rec[36:44])
        parts = list(struct.unpack(f"<{nparts}i", rec[44:44 + 4 * nparts])) + [npts]
        pts = np.frombuffer(rec[44 + 4 * nparts: 44 + 4 * nparts + 16 * npts], "<f8").reshape(-1, 2)
        rings = [pts[parts[k]:parts[k + 1]] for k in range(nparts)]
        if base == 3:
            out.append(MultiLineString([r for r in rings if len(r) > 1]))
        else:
            # shapefile rings: outer clockwise, holes counter-clockwise
            polys, cur = [], None
            for r in rings:
                if len(r) < 4:
                    continue
                ring = shapely.LinearRing(r)
                if not ring.is_ccw:  # outer
                    if cur:
                        polys.append(cur)
                    cur = [r, []]
                elif cur:
                    cur[1].append(r)
            if cur:
                polys.append(cur)
            g = shapely.MultiPolygon([Polygon(a, h) for a, h in polys]) if polys else Polygon()
            out.append(g if g.is_valid else g.buffer(0))
    return out


def read_layer(z: zipfile.ZipFile, name: str, geom: bool = True) -> list[tuple[object, dict]]:
    names = {Path(n).name.upper(): n for n in z.namelist()}
    dbf = names.get(f"{name}.DBF")
    if not dbf:
        return []
    rows = read_dbf(z.read(dbf))
    if not geom:
        return [(None, r) for r in rows]
    shp = read_shp(z.read(names[f"{name}.SHP"]))
    return list(zip(shp, rows))


# ---------------------------------------------------------------- fetching
LAST_FAIL = {"why": ""}  # the last failed request's status or error, for the record


def get(url: str, timeout: float = 60, tries: int = 2, **kw) -> requests.Response | None:
    for k in range(tries):
        try:
            r = requests.get(url, headers=UA, timeout=timeout, **kw)
            if r.ok:
                return r
            LAST_FAIL["why"] = f"HTTP {r.status_code}"
            print(f"  {r.status_code} from {url[:90]}")
        except requests.RequestException as e:
            LAST_FAIL["why"] = type(e).__name__
            print(f"  {type(e).__name__} from {url[:90]}")
        time.sleep(2 + 3 * k)
    return None


def cached(name: str, url: str, timeout: float = 60, binary: bool = False, keep: bool = False):
    """A download kept in flood_src/ (a rerun without the network uses the copy; keep: a dated file, never fetched
    again once here)."""
    SRC.mkdir(parents=True, exist_ok=True)
    p = SRC / name
    r = None if keep and p.exists() else get(url, timeout)
    if r is not None:
        p.write_bytes(r.content)
    if not p.exists():
        return None
    return p.read_bytes() if binary else p.read_text()


def bbox_ll(pad: float):
    from pyproj import Transformer

    t = Transformer.from_crs(config.CRS, 4326, always_xy=True)
    xs, ys = t.transform([CX - SIZE / 2 - pad, CX + SIZE / 2 + pad], [CY - SIZE / 2 - pad, CY + SIZE / 2 + pad])
    return min(xs), min(ys), max(xs), max(ys)


def nfhl_live() -> dict | None:
    """The NFHL from FEMA's live service (zones and panels over the box + MARGIN, BFE lines and cross-sections
    within BFE_REACH), or None when it does not answer. Pages through results over the service's record limit."""
    out = {}
    for key, lid, pad in (("zones", 28, MARGIN), ("bfe", 16, BFE_REACH), ("panels", 3, MARGIN), ("xs", 14, BFE_REACH)):
        x0, y0, x1, y1 = bbox_ll(pad)
        feats, offset = [], 0
        while True:
            q = {"where": "1=1", "geometry": f"{x0},{y0},{x1},{y1}", "geometryType": "esriGeometryEnvelope", "inSR": 4326,
                 "spatialRel": "esriSpatialRelIntersects", "outFields": "*", "returnGeometry": "true",
                 "outSR": 4269,  # the service's own NAD83 lon/lat, as in the county download: no datum shift on the way
                 "resultOffset": offset, "f": "geojson"}
            r = get(f"{NFHL_LIVE}/{lid}/query", timeout=120, tries=2, params=q)
            if r is None:
                return None
            try:
                d = r.json()
            except ValueError:
                LAST_FAIL["why"] = "not JSON"
                return None
            if "error" in d:
                LAST_FAIL["why"] = str(d["error"].get("message", "error"))[:80]
                return None
            got = d.get("features", [])
            feats += got
            if not (d.get("exceededTransferLimit") or (d.get("properties") or {}).get("exceededTransferLimit")) or not got:
                break
            offset += len(got)
        out[key] = [(shape(f["geometry"]) if f.get("geometry") else None, f.get("properties") or {}) for f in feats]
        (SRC / f"live_{key}.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": feats}))
        print(f"  live layer {lid}: {len(feats)} features")
    return out


def nfhl_zip(site: str) -> dict | None:
    url, what = NFHL_ZIP[site]
    data = cached(Path(url).name, url, timeout=300, binary=True, keep=True)
    if data is None:
        return None
    z = zipfile.ZipFile(io.BytesIO(data))
    return {"zones": read_layer(z, "S_FLD_HAZ_AR"), "bfe": read_layer(z, "S_BFE"), "panels": read_layer(z, "S_FIRM_PAN"),
            "xs": read_layer(z, "S_XS"), "xs_elev": read_layer(z, "L_XS_ELEV", geom=False),
            "study": read_layer(z, "STUDY_INFO", geom=False), "lomr": read_layer(z, "S_LOMR"),
            "url": url, "what": what}


def check_newer(site: str, classes: dict) -> dict | None:
    """The zone areas in the box and the margin from a newer NFHL copy, to see whether the download is out of date."""
    if site not in NFHL_CHECK:
        return None
    url, what = NFHL_CHECK[site]
    x0, y0, x1, y1 = bbox_ll(MARGIN)
    q = {"where": "1=1", "geometry": f"{x0},{y0},{x1},{y1}", "geometryType": "esriGeometryEnvelope", "inSR": 4326,
         "spatialRel": "esriSpatialRelIntersects", "outFields": "FLD_ZONE,ZONE_SUBTY,SFHA_TF", "returnGeometry": "true",
         "outSR": 4326, "f": "geojson"}
    r = get(f"{url}/query", timeout=120, params=q)
    if r is None:
        return {"what": what, "url": url, "result": "did not answer"}
    margin_box = BOX_LOCAL.buffer(MARGIN, join_style="mitre")
    area = {}
    for f in r.json().get("features", []):
        if not f.get("geometry"):
            continue
        p = f["properties"]
        g = geom_to_local(shape(f["geometry"]))
        g = g if g.is_valid else g.buffer(0)
        c = zone_class(p.get("FLD_ZONE"), p.get("ZONE_SUBTY"), p.get("SFHA_TF"))
        a = area.setdefault(c, [0.0, 0.0])
        a[0] += g.intersection(BOX_LOCAL).area
        a[1] += g.intersection(margin_box).difference(BOX_LOCAL).area
    diff = {c: [round(area.get(c, [0, 0])[0] - classes.get(c, {}).get("area_in_box_m2", 0)),
                round(area.get(c, [0, 0])[1] - classes.get(c, {}).get("area_in_margin_m2", 0))]
            for c in set(area) | set(classes)}
    same = all(abs(v[0]) < 25 and abs(v[1]) < 500 for v in diff.values())
    print(f"  check against {what}: {'the same zones' if same else diff}")
    return {"what": what, "url": url, "result": "the same zones in the box and the margin" if same else "differs",
            "diff_m2_box_margin": diff}


# ---------------------------------------------------------------- geometry
def to_model_xz(coords: np.ndarray) -> list[float]:
    """local e/n -> flat [x, z, x, z, ...] in the model frame (z = -north), 2 decimals."""
    c = np.asarray(coords)[:, :2]
    return np.round(np.c_[c[:, 0], -c[:, 1]], 2).ravel().tolist()


def drape_mesh(poly, step: float = DRAPE, lift: float = LIFT, gmin: float = 0.0, flat: bool = False):
    """A polygon cut on a step grid, each vertex at the lidar ground + lift (or flat at y = 0): model-frame
    positions [x, y, z, ...] and triangle indices."""
    pos, idx, base = [], [], 0
    x0, y0, x1, y1 = poly.bounds
    if flat:
        pieces = [poly]
    else:
        cells = [sbox(gx, gy, gx + step, gy + step)
                 for gx in np.arange(math.floor(x0 / step) * step, x1, step)
                 for gy in np.arange(math.floor(y0 / step) * step, y1, step)]
        tree = shapely.STRtree(cells)
        pieces = [poly.intersection(cells[ci]) for ci in tree.query(poly, predicate="intersects")]
    for piece in pieces:
        for q in polygons_of(piece):
            if q.area < 1e-3:
                continue
            xy, tri = triangulate(q)
            if not len(tri):
                continue
            y = np.zeros(len(xy)) if flat else dtm_at(xy[:, 0], xy[:, 1]) - gmin + lift
            pos.append(np.round(np.c_[xy[:, 0], y, -xy[:, 1]], 1 if flat else 2))
            idx.append(tri.ravel() + base)
            base += len(xy)
    if not pos:
        return [], []
    return np.round(np.concatenate(pos), 2).ravel().tolist(), np.concatenate(idx).astype(int).tolist()


def outline_lines(g, gmin: float, flat: bool, step: float = 2.0) -> list[list[float]]:
    """The rings of a polygon as polylines [x, y, z, ...]: on the ground (+lift) inside the box, flat outside."""
    out = []
    for p in polygons_of(g):
        for ring in [p.exterior, *p.interiors]:
            c = np.asarray((ring if flat else shapely.segmentize(ring, step)).coords)
            if len(c) < 2:
                continue
            y = np.zeros(len(c)) if flat else dtm_at(c[:, 0], c[:, 1]) - gmin + LIFT + 0.05
            out.append(np.round(np.c_[c[:, 0], y, -c[:, 1]], 1 if flat else 2).ravel().tolist())
    return out


def lines_in(g, clip) -> list:
    g = g.intersection(clip)
    if g.is_empty:
        return []
    if isinstance(g, LineString):
        return [g]
    return [x for x in getattr(g, "geoms", []) if isinstance(x, LineString)]


# ---------------------------------------------------------------- named water levels
def rdb(text: str) -> list[dict]:
    lines = [ln for ln in text.splitlines() if ln and not ln.startswith("#")]
    if len(lines) < 2:
        return []
    head = lines[0].split("\t")
    return [dict(zip(head, ln.split("\t"))) for ln in lines[2:]]


def marks(site: str) -> tuple[list[dict], dict]:
    out, notes = [], {}
    sid, sname = NOAA_STATION[site]
    t = cached(f"noaa_{sid}_datums.json", NOAA_DATUMS.format(sid=sid))
    if t:
        d = json.loads(t)
        v = {x["name"]: x["value"] for x in d.get("datums", [])}
        navd = v.get("NAVD88")
        src = f"NOAA CO-OPS tidal datums, station {sid} ({sname}), epoch {d.get('epoch')}"
        url = f"https://tidesandcurrents.noaa.gov/datums.html?id={sid}"
        if navd is not None:
            for k, label in (("MHHW", "Mean higher high water"),):
                if k in v:
                    out.append({"id": k.lower(), "label": label, "short": k, "elev_m": round(v[k] - navd, 3),
                                "where": f"Delaware River at Philadelphia (NOAA {sid})", "kind": "tide",
                                "source": src, "url": url})
            if d.get("max") is not None and d.get("maxdate"):
                day = f"{d['maxdate'][:4]}-{d['maxdate'][4:6]}-{d['maxdate'][6:8]}"
                out.append({"id": "tide_max", "label": "Highest water observed at the tide station", "short": "Record tide",
                            "elev_m": round(d["max"] - navd, 3), "date": day,
                            "where": f"Delaware River at Philadelphia (NOAA {sid})", "kind": "tide",
                            "source": f"NOAA CO-OPS station {sid}, highest observed water level", "url": url})
    # Ida at the 30th Street gauge (gauge datum 0 ft NAVD88): the approved 15-minute record
    site30 = "01474501"
    s = cached(f"usgs_{site30}_site.rdb", USGS_SITE.format(site=site30))
    datum30 = None
    if s:
        r = rdb(s)
        if r and r[0].get("alt_datum_cd") == "NAVD88":
            datum30 = float(r[0]["alt_va"])
    iv = cached(f"usgs_{site30}_ida.rdb", USGS_IV.format(site=site30, a="2021-09-01", b="2021-09-03"), keep=True)
    if iv and datum30 is not None:
        rows = [x for x in rdb(iv) if x.get("site_no") == site30]
        col = next((k for k in rows[0] if k.endswith("_00065")), None) if rows else None
        vals = [(float(x[col]), x["datetime"], x.get(col + "_cd")) for x in rows if col and x.get(col)]
        if vals:
            h, when, cd = max(vals)
            out.append({"id": "ida_30th", "label": "Hurricane Ida crest, Schuylkill at 30th St", "short": "Ida, 30th St",
                        "elev_m": round((h + datum30) * FT, 3), "elev_ft": round(h + datum30, 2), "date": when[:10],
                        "where": f"USGS {site30} Schuylkill River near 30th St (gauge datum {datum30:g} ft NAVD88)",
                        "kind": "event", "source": f"USGS NWIS instantaneous gage height, highest 15-minute value "
                        f"{h:.2f} ft at {when} ({'approved' if cd == 'A' else 'provisional'})",
                        "url": f"https://waterdata.usgs.gov/monitoring-location/{site30}/"})
    # Floyd and Ida at Fairmount Dam: annual peaks (gauge on the pool above the dam, upstream of the box)
    site_d = "01474500"
    s = cached(f"usgs_{site_d}_site.rdb", USGS_SITE.format(site=site_d))
    datum_d = None
    if s:
        r = rdb(s)
        if r and r[0].get("alt_datum_cd") == "NAVD88":
            datum_d = float(r[0]["alt_va"])
    pk = cached(f"usgs_{site_d}_peaks.rdb", USGS_PEAK.format(site=site_d))
    if pk and datum_d is not None:
        for day, mid, label in (("1999-09-17", "floyd_dam", "Hurricane Floyd crest, Schuylkill at Fairmount Dam"),
                                ("2021-09-02", "ida_dam", "Hurricane Ida crest, Schuylkill at Fairmount Dam")):
            row = next((x for x in rdb(pk) if x.get("peak_dt") == day and x.get("gage_ht")), None)
            if row:
                h = float(row["gage_ht"])
                out.append({"id": mid, "label": label, "short": ("Floyd" if "floyd" in mid else "Ida") + ", dam",
                            "elev_m": round((h + datum_d) * FT, 3), "elev_ft": round(h + datum_d, 2), "date": day,
                            "where": f"USGS {site_d} Schuylkill River at Philadelphia, on the pool above Fairmount Dam, "
                            f"about 1.7 km upstream of the box (gauge datum {datum_d:g} ft NAVD88)",
                            "kind": "event", "note": "Above the dam: higher than the river beside the box in the same flood",
                            "source": f"USGS annual peak streamflow file, gage height {h:.2f} ft",
                            "url": f"https://nwis.waterdata.usgs.gov/nwis/peak?site_no={site_d}&agency_cd=USGS&format=html"})
    # NWS flood categories at 30th St (stage = ft NAVD88 there)
    t = cached("nwps_PHDP1.json", NWPS.format(lid="PHDP1"))
    if t and datum30 is not None:
        d = json.loads(t)
        cats = (d.get("flood") or {}).get("categories") or {}
        notes["nws_30th"] = {
            "gauge": "NWS PHDP1 / USGS 01474501 Schuylkill River near 30th St",
            "categories_ft_navd88": {k: v["stage"] + datum30 for k, v in cats.items() if v.get("stage", -9999) > -9000},
            "impacts": [{"stage_ft": x.get("stage"), "stage_ft_navd88": round(x["stage"] + datum30, 2), "text": x.get("statement")} for x in ((d.get("flood") or {}).get("impacts") or [])],
            "source": "NOAA National Water Prediction Service, gauge PHDP1", "url": "https://water.noaa.gov/gauges/PHDP1"}
        if "major" in cats and cats["major"].get("stage", -9999) > -9000:
            h = cats["major"]["stage"] + datum30
            out.append({"id": "nws_major_30th", "label": "NWS major flood stage, Schuylkill at 30th St", "short": "NWS major",
                        "elev_m": round(h * FT, 3), "elev_ft": round(h, 2), "where": "NWS PHDP1 / USGS 01474501",
                        "kind": "stage", "source": "NOAA National Water Prediction Service flood categories, gauge PHDP1",
                        "url": "https://water.noaa.gov/gauges/PHDP1"})
    out.sort(key=lambda m: m["elev_m"])
    for m in out:
        m.setdefault("elev_ft", round(m["elev_m"] / FT, 2))
    return out, notes


# ---------------------------------------------------------------- main
def main() -> None:
    site = config.SITE
    gmin = ground_min()
    fetched = dt.date.today().isoformat()
    margin_box = BOX_LOCAL.buffer(MARGIN, join_style="mitre")
    reach_box = BOX_LOCAL.buffer(BFE_REACH, join_style="mitre")

    shift = datum_shift_ft(site)
    print(f"NGVD29 -> NAVD88: {shift}")
    live = None
    tried = os.environ.get("FLOOD_LIVE", "1") != "0"
    if tried:
        print("FEMA NFHL: trying the live service")
        live = nfhl_live()
    if live is not None:
        nf = live
        via = {"kind": "live", "what": "FEMA NFHL MapServer (hazards.fema.gov), queried live", "url": NFHL_LIVE}
    else:
        print("  " + ("the live service did not answer" if tried else "live service skipped (FLOOD_LIVE=0)") + ": using FEMA's county download")
        nf = nfhl_zip(site)
        if nf is None:
            raise SystemExit("no NFHL: the live service and the county download both failed")
        via = {"kind": "download", "what": nf["what"], "url": nf["url"],
               "live_tried": (f"{fetched}: FEMA's live NFHL service (hazards.fema.gov) did not answer ({LAST_FAIL['why'] or 'no reply'})"
                              if tried else None)}

    # zones -> local frame, clipped to the margin square
    zones = []
    for g, p in nf["zones"]:
        if g is None:
            continue
        loc = geom_to_local(g)
        if not loc.is_valid:
            loc = loc.buffer(0)
        part = loc.intersection(margin_box)
        if part.is_empty or part.area < 1:
            continue
        cls = zone_class(p.get("FLD_ZONE"), p.get("ZONE_SUBTY"), p.get("SFHA_TF"))
        c0 = part.representative_point()
        bfe = to_navd88_m(p.get("STATIC_BFE"), p.get("LEN_UNIT"), p.get("V_DATUM"), shift, (c0.x, c0.y))
        zones.append({"geom": part, "cls": cls, "zone": p.get("FLD_ZONE"), "subtype": p.get("ZONE_SUBTY"),
                      "sfha": p.get("SFHA_TF") == "T", "bfe_m": bfe, "datum": p.get("V_DATUM"),
                      "id": p.get("FLD_AR_ID"), "source_cit": p.get("SOURCE_CIT"), "dfirm": p.get("DFIRM_ID")})
    print(f"  {len(zones)} zone polygons within {MARGIN:.0f} m of the box")

    # per class: union, inside (draped) and outside (flat) parts
    classes = {}
    for c in CLASSES:
        gs = [z["geom"] for z in zones if z["cls"] == c]
        if not gs:
            continue
        u = unary_union(gs)
        inside = u.intersection(BOX_LOCAL)
        outside = u.difference(BOX_LOCAL)
        classes[c] = {"area_in_box_m2": round(inside.area, 1), "area_in_margin_m2": round(outside.area, 1)}
        if c in UNDRAWN:  # Zone X, minimal flood hazard: the rest of the map, not drawn
            continue
        # drawing detail: half a metre in the box, a metre and a half on the map around it
        inside = shapely.simplify(inside, 0.5, preserve_topology=True)
        outside = shapely.simplify(outside, 1.5, preserve_topology=True)
        pos_i, idx_i = drape_mesh(inside, gmin=gmin) if not inside.is_empty else ([], [])
        pos_o, idx_o = drape_mesh(outside, flat=True) if not outside.is_empty else ([], [])
        classes[c] |= {"inside": {"pos": pos_i, "idx": idx_i}, "outside": {"pos": pos_o, "idx": idx_o},
                       "lines": outline_lines(inside, gmin, False) + outline_lines(outside, gmin, True)}
        print(f"  {c}: {inside.area:.0f} m2 in the box, {outside.area:.0f} m2 in the margin")

    # the zone polygons for the probe (2D, model frame), simplified a little
    probe_zones = []
    for z in zones:
        polys = []
        for p in polygons_of(z["geom"].simplify(0.3)):
            polys.append([to_model_xz(np.asarray(p.exterior.coords))] + [to_model_xz(np.asarray(r.coords)) for r in p.interiors])
        probe_zones.append({"cls": z["cls"], "zone": z["zone"], "subtype": z["subtype"], "sfha": z["sfha"],
                            "static_bfe_m": z["bfe_m"], "id": z["id"], "polys": polys})
    # worst first, so the first polygon that holds a point is the one to report
    probe_zones.sort(key=lambda z: CLASSES.index(z["cls"]))

    # base flood elevation lines and cross-sections near the box
    bfes = []
    for g, p in nf["bfe"]:
        if g is None or p.get("ELEV") is None:
            continue
        loc = geom_to_local(g)
        if loc.distance(BOX_LOCAL) > BFE_REACH:
            continue
        c0 = loc.centroid
        e_m = to_navd88_m(p["ELEV"], p.get("LEN_UNIT"), p.get("V_DATUM"), shift, (c0.x, c0.y))
        if e_m is None:
            continue
        c = shapely.get_coordinates(loc)
        bfes.append({"elev_m": e_m, "elev_ft": round(e_m / FT, 2), "as_mapped": f"{p['ELEV']:g} {(p.get('LEN_UNIT') or 'Feet').lower()} {p.get('V_DATUM') or ''}".strip(),
                     "dist_to_box_m": round(loc.distance(BOX_LOCAL), 1), "id": p.get("BFE_LN_ID"),
                     "shift_ft": round(shift_ft_at(shift, (c0.x, c0.y)), 3) if shift and "NGVD" in (p.get("V_DATUM") or "").upper() else None,
                     "line": to_model_xz(c)})
    bfes.sort(key=lambda b: b["dist_to_box_m"])
    print(f"  {len(bfes)} BFE lines within {BFE_REACH:.0f} m" + (f"; nearest {bfes[0]['elev_m']} m at {bfes[0]['dist_to_box_m']} m" if bfes else ""))

    xs_elev = {}
    for _, r in nf.get("xs_elev", []):
        xs_elev.setdefault(r.get("XS_LN_ID"), []).append(r)
    xss = []
    for g, p in nf["xs"]:
        if g is None:
            continue
        loc = geom_to_local(g)
        d = loc.distance(BOX_LOCAL)
        if d > BFE_REACH:
            continue
        ev = {}
        c0 = (loc.centroid.x, loc.centroid.y)
        for r in xs_elev.get(p.get("XS_LN_ID"), []):
            v = to_navd88_m(r.get("WSEL"), r.get("LEN_UNIT"), r.get("V_DATUM"), shift, c0)
            if v is not None:
                ev[r.get("EVENT_TYP") or "?"] = v
        xss.append({"id": p.get("XS_LN_ID"), "letter": p.get("XS_LTR"), "stream": p.get("WTR_NM"), "station_ft": p.get("STREAM_STN"),
                    "dist_to_box_m": round(d, 1), "wsel_reg_m": to_navd88_m(p.get("WSEL_REG"), p.get("LEN_UNIT"), p.get("V_DATUM"), shift, c0),
                    "events_m": ev, "as_mapped_datum": p.get("V_DATUM"), "line": to_model_xz(shapely.get_coordinates(loc))})
    xss.sort(key=lambda x: x["dist_to_box_m"])
    print(f"  {len(xss)} cross-sections within {BFE_REACH:.0f} m")

    # panels and the study: effective dates
    # the FIRM panels of the study the box's zones come from (the service also lists other counties' unprinted panels)
    dfirm = {z["dfirm"] for z in zones if z.get("dfirm") and z["geom"].intersects(BOX_LOCAL)}
    panels = []
    for g, p in nf["panels"]:
        if g is None or (dfirm and p.get("DFIRM_ID") not in dfirm):
            continue
        loc = geom_to_local(g)
        if not loc.intersects(margin_box):
            continue
        eff = p.get("EFF_DATE")
        if isinstance(eff, (int, float)):  # the live service: epoch ms
            eff = dt.datetime.fromtimestamp(eff / 1000, dt.timezone.utc).date().isoformat()
        panels.append({"panel": p.get("FIRM_PAN"), "effective": eff, "in_box": bool(loc.intersects(BOX_LOCAL)),
                       "type": p.get("PANEL_TYP"), "suffix": p.get("SUFFIX")})
    panels.sort(key=lambda x: (not x["in_box"], x["panel"] or ""))
    study = {}
    for _, r in nf.get("study", []):
        study = {k: r.get(k) for k in ("STUDY_PRE", "STUDY_NM", "STATE_NM", "CNTY_NM", "JURIS_TYP", "LG_FIRM_DT",
                                        "OPP_TF", "H_DATUM", "V_DATUM", "PROJ_ZONE", "PROJ_UNIT", "LANDWD_VAL", "CW_TF")
                 if r.get(k) is not None}
    box_eff = sorted({p["effective"] for p in panels if p["in_box"] and p["effective"]})
    print(f"  panels over the box: {[(p['panel'], p['effective']) for p in panels if p['in_box']]}")

    check = check_newer(site, classes)

    # where things are, in words: the 1% floodplain's nearest edge and its stream, the 0.2% zone inside the box
    def compass(e: float, n: float) -> str:
        names = ["east", "north-east", "north", "north-west", "west", "south-west", "south", "south-east"]
        return names[int(((math.degrees(math.atan2(n, e)) + 22.5) % 360) // 45)]

    sf = [z["geom"] for z in zones if z["cls"] in ("sfha", "floodway")]
    near_sfha = None
    if sf:
        u = unary_union(sf)
        if not u.intersects(BOX_LOCAL):
            a, b = shapely.ops.nearest_points(BOX_LOCAL, u)
            stream = next((x["stream"] for x in xss if x.get("stream")), None)
            near_sfha = {"dist_m": round(a.distance(b), 1), "toward": compass(b.x, b.y), "stream": stream}
    x02_in = unary_union([z["geom"] for z in zones if z["cls"] == "x02"]).intersection(BOX_LOCAL) if any(z["cls"] == "x02" for z in zones) else None
    x02_where = compass(x02_in.centroid.x, x02_in.centroid.y) if x02_in is not None and not x02_in.is_empty else None

    # per building: zones touched, lowest and highest adjacent ground, the highlight ring
    idx = json.loads((WORK / "enrich" / "_index.geojson").read_text())
    feats = sorted(idx["features"], key=lambda f: f["properties"]["index"])
    zone_tree = shapely.STRtree([z["geom"] for z in zones]) if zones else None
    blds = []
    counts = {}
    for f in feats:
        fp = geom_to_local(shape(f["geometry"]))
        if not fp.is_valid:
            fp = fp.buffer(0)
        ring = shapely.segmentize(fp.boundary, 1.0)
        rc = shapely.get_coordinates(ring)
        gz = dtm_at(rc[:, 0], rc[:, 1]) if len(rc) else np.array([np.nan])
        touched = []
        if zone_tree is not None:
            for zi in zone_tree.query(fp, predicate="intersects"):
                z = zones[zi]
                share = fp.intersection(z["geom"]).area / max(fp.area, 1e-6)
                if share > 0:
                    touched.append((CLASSES.index(z["cls"]), z, share))
        touched.sort(key=lambda t: t[0])
        worst = touched[0][1] if touched else None
        cls = worst["cls"] if worst else None
        counts[cls or "none"] = counts.get(cls or "none", 0) + 1
        bfe_m = worst["bfe_m"] if worst and worst["sfha"] else None
        # the ring: the footprint grown by RING_OUT, on the ground
        halo = fp.buffer(RING_OUT, join_style="mitre").simplify(0.4)
        rings = []
        for p in polygons_of(halo)[:4]:
            c = np.asarray(p.exterior.coords)
            y = dtm_at(c[:, 0], c[:, 1]) - gmin + LIFT + 0.1
            rings.append(np.round(np.c_[c[:, 0], y, -c[:, 1]], 1).ravel().tolist())
        blds.append({"i": f["properties"]["index"], "lag": round(float(np.nanmin(gz)), 2), "hag": round(float(np.nanmax(gz)), 2),
                     "zone": cls, "zone_label": (worst["zone"] + (f" ({worst['subtype']})" if worst["subtype"] else "")) if worst else None,
                     "share": round(touched[0][2], 3) if touched else 0.0, "bfe_m": bfe_m, "ring": rings})
    print(f"  buildings by worst zone touched: {counts}")

    # the bathtub curve: share of the box's ground (1 m DTM) below each level
    from frame import lidar

    L = lidar()
    g = L["coarse"]
    k = int(round(g.pad / g.res))
    n = int(round(SIZE / g.res))
    inner = L["dtm"][k:k + n, k:k + n].astype(np.float64)
    lo = math.floor(gmin * 10) / 10
    hi = math.ceil((gmin + 10.5) * 10) / 10
    levels = np.round(np.arange(lo, hi + 1e-6, 0.1), 2)
    srt = np.sort(inner.ravel())
    below = np.searchsorted(srt, levels) / srt.size
    lowest = np.unravel_index(int(inner.argmin()), inner.shape)

    mk, notes = marks(site)
    # the nearest 1% annual chance elevation: the nearest BFE line, and the nearest cross-section's 1% and 0.2% WSEL
    if bfes:
        b = bfes[0]
        mk.append({"id": "bfe_near", "label": "1% annual chance base flood elevation, nearest FEMA BFE line", "short": "1% BFE",
                   "elev_m": b["elev_m"], "elev_ft": b["elev_ft"], "where": f"Schuylkill River, {b['dist_to_box_m']:.0f} m from the box",
                   "kind": "fema", "source": f"FEMA NFHL base flood elevation line, {b['as_mapped']} on the FIRM"
                   + (f"; NAVD88 = NGVD29 {b['shift_ft']:+.2f} ft there ({shift['source']})"
                      if shift and b.get("shift_ft") is not None else ""), "url": via["url"]})
    mk.sort(key=lambda m: m["elev_m"])

    out = {
        "site": site,
        "made": fetched,
        "frame": {"ground_min_m": round(gmin, 2), "datum": "NAVD88", "units": "metres", "size_m": SIZE,
                  "axes": "x east of the box centre, y above ground_min_m, z = -north (the model frame)",
                  "margin_m": MARGIN},
        "nfhl": {"source": "FEMA National Flood Hazard Layer (NFHL)", "via": via, "fetched": fetched,
                 "effective": box_eff, "panels": panels, "study": study,
                 "community": "City of Philadelphia (420757)" if site == "center-city" else None,
                 "datum": "NAVD88 metres here; the FIRM's elevations are in " + (", ".join(sorted({str(b.get("as_mapped", "").split(" ")[-1]) for b in bfes})) or "NAVD88") + " feet",
                 "datum_shift": shift, "check": check,
                 "licence": "Public domain (US federal government)",
                 "note": "Geometry from NAD83 lon/lat, moved onto the lidar with the model's vector shift."},
        "summary": {"zones_in_box_m2": {c: v["area_in_box_m2"] for c, v in classes.items()},
                    "nearest_sfha": near_sfha, "x02_in_box_toward": x02_where,
                    "zones_in_margin_m2": {c: v["area_in_margin_m2"] for c, v in classes.items()},
                    "buildings_by_zone": counts, "lowest_ground_m": round(float(inner.min()), 2),
                    "lowest_at_xz": [round(-SIZE / 2 + (lowest[1] + 0.5) * g.res, 1), -round(SIZE / 2 - (lowest[0] + 0.5) * g.res, 1)],
                    "highest_ground_m": round(float(inner.max()), 2)},
        "classes": classes,
        "zones": probe_zones,
        "bfe": bfes[:40],
        "xs": [{k2: v for k2, v in x.items() if k2 != "line"} | {"line": x["line"]} for x in xss[:20]],
        "marks": mk,
        "notes": notes,
        "bathtub": {"from_m": float(levels[0]), "step_m": 0.1, "share_below": np.round(below, 5).tolist(),
                    "source": "USGS 3DEP lidar 2024 ground (DTM, 1 m) inside the box"},
        "buildings": blds,
        "method": "content/methods/flood-depth.md",
    }
    WORK.mkdir(parents=True, exist_ok=True)
    text = json.dumps(out, separators=(",", ":"))
    (WORK / "flood.json").write_text(text)
    WEB.mkdir(parents=True, exist_ok=True)
    (WEB / "flood.json").write_text(text)
    stats = {k: out[k] for k in ("site", "made", "summary")} | {"nfhl": {k: v for k, v in out["nfhl"].items() if k != "panels"},
                                                               "panels_over_box": [p for p in panels if p["in_box"]],
                                                               "marks": [{k: m.get(k) for k in ("id", "short", "elev_m", "elev_ft", "date", "where")} for m in mk],
                                                               "nearest_bfe": bfes[:3] and [{k: b[k] for k in ("elev_m", "elev_ft", "dist_to_box_m")} for b in bfes[:3]],
                                                               "bytes": len(text)}
    (WORK / "flood_stats.json").write_text(json.dumps(stats, indent=1))
    print(f"wrote {WORK / 'flood.json'} and {WEB / 'flood.json'} ({len(text) / 1e3:.0f} kB)")
    print(json.dumps(stats, indent=1)[:4000])


if __name__ == "__main__":
    main()
