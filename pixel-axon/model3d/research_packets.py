"""One research packet per building: what the pipeline already knows, for the per-building research agents.

    SITE=center-city /opt/anaconda3/envs/geospatial/bin/python model3d/research_packets.py

Reads the web model (buildings.json, buildings_detail.json, buildings_detail_more.json, model.json) and the mesh
(data/<site>/model3d/buildings.npz), and writes data/<site>/research/packets/<id>.json (git-ignored) plus
data/<site>/research/index.json (id, tier, name, address, height, floor area, lon/lat).

Each packet holds:
- identity: City BIN, names (with their sources), address, the main OPA parcel, lon/lat of the roof centroid;
- geometry from the model: footprint area (sum of the upward faces of the mesh, projected), height, ground level;
- the facts already joined by model3d/enrich (OPA, assessments, sales without party names, permits, historic,
  energy benchmarking, OSM, Wikidata, Overture, structures), with term indexes decoded to their text;
- the tier that decides how deep the research goes (see TIERS).

No person's name is in the inputs (enrich drops owners and sale parties); business names from Overture and OSM
places stay, since they are businesses.
"""

from __future__ import annotations

import json
import os
from pathlib import Path

import numpy as np
from pyproj import Transformer

SITE = os.environ.get("SITE", "center-city")
ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web" / "public" / "data" / SITE / "model"
DATA = ROOT / "data" / SITE
OUT = DATA / "research"

# Which positions of a packed row are indexes into `terms` (from the field notes in buildings_detail.json sources).
ROW_TERMS = {
    ("permits", "recent"): [1, 3],
    ("permits", "by_kind"): [0],
    ("overture_places", "by_group"): [0],
    ("overture_places", "names"): [1],
    ("licences", "active_by_group"): [0],
}
DROP = {("violations", "violations_top"), ("violations", "violations_recent"), ("osm", "pois")}


def tier(height_m: float | None, gfa_m2: float, named: bool, historic: bool) -> str:
    """How deep to research: A landmarks and towers, B mid-size or named or historic, C the rest."""
    h = height_m or 0
    if h >= 60 or gfa_m2 >= 20000 or (named and historic):
        return "A"
    if h >= 20 or gfa_m2 >= 3000 or named or historic:
        return "B"
    return "C"


def main() -> None:
    model = json.loads((WEB / "model.json").read_text())
    rows = json.loads((WEB / "buildings.json").read_text())
    core = json.loads((WEB / "buildings_detail.json").read_text())
    more = json.loads((WEB / "buildings_detail_more.json").read_text())
    terms = core["terms"]
    term_fields = {
        (k, f)
        for k, src in core["sources"].items()
        for f, meta in (src.get("fields") or {}).items()
        if "index" in json.dumps(meta).lower()
    }

    def dec(v):
        return terms[v] if isinstance(v, int) and 0 <= v < len(terms) else v

    def decode(sec: str, rec):
        if not isinstance(rec, dict):
            return rec
        out = {}
        for f, v in rec.items():
            if (sec, f) in DROP:
                continue
            if (sec, f) in ROW_TERMS and isinstance(v, list):
                pos = ROW_TERMS[(sec, f)]
                v = [[dec(x) if i in pos else x for i, x in enumerate(r)] if isinstance(r, list) else r for r in v]
            elif (sec, f) in term_fields:
                v = [dec(x) for x in v] if isinstance(v, list) else dec(v)
            out[f] = v
        return out

    # Footprint area and roof centroid per building from the mesh: the upward faces, projected on the ground.
    z = np.load(DATA / "model3d" / "buildings.npz")
    pos, idx, fid = z["pos0"].astype(np.float64), z["idx0"].reshape(-1, 3), z["fid0"]
    a, b, c = pos[idx[:, 0]], pos[idx[:, 1]], pos[idx[:, 2]]
    n = np.cross(b - a, c - a)
    up = n[:, 2] > 1e-9  # the npz is east, north, up (not the glTF Y-up frame)
    area = 0.5 * n[:, 2]
    cen = (a + b + c) / 3.0
    tri_b = fid[idx[:, 0]]
    nb = len(rows)
    A = np.bincount(tri_b[up], weights=area[up], minlength=nb)
    CX = np.bincount(tri_b[up], weights=(area * cen[:, 0])[up], minlength=nb)
    CY = np.bincount(tri_b[up], weights=(area * cen[:, 1])[up], minlength=nb)
    # Volume by the divergence theorem over each closed building mesh, measured from its lowest point.
    zmin = np.full(nb, np.inf)
    np.minimum.at(zmin, fid, pos[:, 2])
    V = np.bincount(tri_b, weights=area * (cen[:, 2] - zmin[tri_b]), minlength=nb)
    ox, oy = model["origin_xy"]
    to_ll = Transformer.from_crs(model["crs"], 4326, always_xy=True)

    (OUT / "packets").mkdir(parents=True, exist_ok=True)
    index = []
    for i, r in enumerate(rows):
        c_rec = core["buildings"][i] if i < len(core["buildings"]) else {}
        m_rec = more["buildings"][i] if i < len(more["buildings"]) else {}
        facts = {}
        for sec in sorted(set(c_rec) | set(m_rec)):
            if sec in ("name", "checks"):
                continue
            merged = {**(c_rec.get(sec) or {}), **(m_rec.get(sec) or {})} if isinstance(c_rec.get(sec, {}), dict) else m_rec.get(sec)
            facts[sec] = decode(sec, merged)
        cen_rec = facts.get("census")
        if isinstance(cen_rec, dict) and isinstance(m_rec.get("census", {}).get("tract", c_rec.get("census", {}).get("tract")), int):
            ti = (m_rec.get("census") or c_rec.get("census"))["tract"]
            tr = core["tracts"][ti] if ti < len(core["tracts"]) else {}
            facts["census"] = {"tract_geoid": tr.get("geoid"), "tract_name": tr.get("name")}
        name = c_rec.get("name") or {}
        foot = float(A[i])
        if foot > 0:
            e, nn = ox + CX[i] / foot, oy + CY[i] / foot
            lon, lat = to_ll.transform(e, nn)
        else:
            lon = lat = None
        stories = r.get("stories") or (facts.get("opa") or {}).get("stories")
        h = r.get("height_m") or 0
        vol = max(0.0, float(V[i]))
        # Gross floor area, rough: the volume over the floor-to-floor height (height / stories, else 3.6 m).
        ftf = (h / stories) if (stories and h and 2.4 <= h / stories <= 6.0) else 3.6
        gfa = vol / ftf if vol > 0 else foot
        historic = bool((facts.get("historic") or {}).get("on_philadelphia_register") or (facts.get("historic") or {}).get("nrhp_listed"))
        t = tier(r.get("height_m"), gfa, bool(name.get("v") or r.get("name")), historic)
        packet = {
            "id": r["id"],
            "index": i,
            "tier": t,
            "identity": {
                "name": name.get("v") or r.get("name"),
                "name_source": name.get("src"),
                "other_names": [o[0] for o in name.get("other") or []],
                "address": r.get("address"),
                "main_parcel": (facts.get("opa") or {}).get("main_parcel"),
                "lon": None if lon is None else round(lon, 6),
                "lat": None if lat is None else round(lat, 6),
                "city": "Philadelphia, PA",
            },
            "model": {
                "height_m": r.get("height_m"),
                "stories": stories,
                "year_built": r.get("year_built"),
                "use": r.get("use"),
                "footprint_m2": round(foot, 1),
                "gfa_m2_rough": round(gfa, 0),
                "volume_m3": round(vol, 0),
                "gfa_note": "model volume / floor-to-floor height (height / stories, else 3.6 m): a rough check, not a measured floor area",
                "height_source": r.get("source"),
            },
            "facts": facts,
            "checks": (c_rec.get("checks") or {}).get("c"),
        }
        (OUT / "packets" / f"{r['id']}.json").write_text(json.dumps(packet, ensure_ascii=False, separators=(",", ":")))
        index.append({
            "id": r["id"], "i": i, "tier": t, "name": packet["identity"]["name"], "address": r.get("address"),
            "height_m": r.get("height_m"), "gfa_m2_rough": packet["model"]["gfa_m2_rough"],
            "lon": packet["identity"]["lon"], "lat": packet["identity"]["lat"],
        })
    (OUT / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=0))
    counts = {k: sum(1 for x in index if x["tier"] == k) for k in "ABC"}
    print(f"{len(index)} packets -> {OUT / 'packets'}; tiers {counts}")
    subjects = group_subjects(index)
    (OUT / "subjects.json").write_text(json.dumps(subjects, ensure_ascii=False, indent=0))
    sc = {k: sum(1 for x in subjects if x["tier"] == k) for k in "ABC"}
    print(f"{len(subjects)} research subjects (fragments of one named building grouped); tiers {sc}")


def group_subjects(index: list[dict]) -> list[dict]:
    """One research subject per real building. Mesh pieces that carry the same name and lie within 150 m of each
    other are one building (The Bellevue's four pieces); unnamed pieces stay their own subject. The subject's tier is
    re-decided on the group's total floor area and tallest piece, and its lead is the largest piece."""
    import math
    groups: list[list[dict]] = []
    by_name: dict[str, list[list[dict]]] = {}
    for x in sorted(index, key=lambda x: -(x["gfa_m2_rough"] or 0)):
        nm = (x["name"] or "").strip().lower()
        if not nm:
            groups.append([x])
            continue
        placed = False
        for g in by_name.get(nm, []):
            lead = g[0]
            dx = (x["lon"] - lead["lon"]) * 111320 * math.cos(math.radians(lead["lat"]))
            dy = (x["lat"] - lead["lat"]) * 110540
            if math.hypot(dx, dy) <= 150:
                g.append(x)
                placed = True
                break
        if not placed:
            g = [x]
            groups.append(g)
            by_name.setdefault(nm, []).append(g)
    out = []
    for g in groups:
        lead = g[0]
        gfa = sum(m["gfa_m2_rough"] or 0 for m in g)
        h = max(m["height_m"] or 0 for m in g)
        rank = {"A": 0, "B": 1, "C": 2}
        t = min((m["tier"] for m in g), key=lambda k: rank[k])
        if t == "A" and h < 20 and gfa < 3000:
            t = "B"  # a named historic piece that is small on its own and in total
        out.append({"subject": lead["id"], "tier": t, "name": lead["name"], "address": lead["address"],
                    "members": [m["id"] for m in g], "height_m": h, "gfa_m2_rough": round(gfa)})
    return out


if __name__ == "__main__":
    main()
