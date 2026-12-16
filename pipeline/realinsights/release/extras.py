"""The place data added in December 2026, written into the release by build_release.py.

National (every tract, and rolled up where that makes sense):
    risk.py     CDC SVI 2022; FEMA National Risk Index
    hud.py      HUD vouchers, QCT, DDA, Opportunity Zones, LIHTC, CHAS (HUD User files), FMR (HUD User API)
    access.py   EPA Smart Location Database v3; NCES public schools
Seven metros in depth (metros.py): transit from the agencies' GTFS, FEMA flood zones, tree canopy, OpenStreetMap
everyday services, Eviction Lab filings.

`Extras(...)` loads them all (each source on its own: one that fails is reported and its fields read as not
loaded); `augment(key, obj)` writes their values into a release file just before build_release.py saves it. The
fields are those of the sections below in content/data/fields.yaml.
"""
from __future__ import annotations

import traceback
from typing import Any, Callable

import pandas as pd

from .common import log
from .rollup import Places, Store, scrub

SECTIONS = {"need", "risk", "access", "transit", "environment", "services", "evictions"}
SOURCE_NAMES = {"hud_hcv": "HUD vouchers by tract", "derived": "HUD vouchers and ACS renters", "hud_qct": "HUD QCT list",
                "hud_dda": "HUD DDA list", "oz": "Opportunity Zone designations", "hud_lihtc": "HUD LIHTC database",
                "chas": "HUD CHAS", "epa_sld": "EPA Smart Location Database", "nces_ccd": "NCES school directory"}


class Extras:
    def __init__(self, towns: pd.DataFrame, zips: pd.DataFrame, tracts: pd.DataFrame, only: set[str] | None,
                 fields: list[dict[str, Any]], metros: Any = None, skip: set[str] | None = None):
        from . import access, hud, risk  # noqa: PLC0415
        from . import metros as depth  # noqa: PLC0415

        self.fields = {f["id"]: f for f in fields if f.get("section") in SECTIONS}
        self.places = Places(towns, zips, tracts, only)
        self.metros = metros
        self.places.metro_of_county = {f"county/{c}": m for c, m in metros.of_county.items()} if metros is not None else metro_counties()
        self.store = Store()
        skip = skip or set()
        p, t = self.places, towns
        steps: list[tuple[str, Callable[[], Store]]] = [
            ("svi", risk.svi),
            ("nri", risk.nri),
            ("hcv", lambda: hud.hcv(p)),
            ("designations", lambda: hud.designations(p, hud.zips_all())),
            ("lihtc", lambda: hud.lihtc(p, t)),
            ("chas", lambda: hud.chas(p, t)),
            ("fmr", hud.fmr),
            ("sld", lambda: access.sld(p)),
            ("schools", lambda: access.schools(p, t)),
            ("metros", lambda: depth.run(p, t, only)),
        ]
        log("more place data (need, risk, access; seven metros in depth)")
        for name, fn in steps:
            if name in skip:
                continue
            try:
                self.store.merge(fn())
            except Exception as e:  # noqa: BLE001 - one source failing must not stop the release
                self.store.report.append(scrub(f"{name}: FAILED ({type(e).__name__}: {str(e)[:200]})"))
                log(scrub(f"  {name}: FAILED ({type(e).__name__}: {e})"))
                log(scrub(traceback.format_exc(limit=3)))
        # A field no source filled (its source failed or was skipped) is not in this release.
        for fid in self.fields:
            if fid not in self.store.prov:
                self.store.unloaded.add(fid)

    # ------------------------------------------------------------------ writing into release files
    def augment(self, key: str, obj: Any) -> None:
        if not isinstance(obj, dict):
            return
        if key.startswith("table/") and "rows" in obj:
            self._table(obj)
        elif key.startswith("screen/"):
            for c in obj.get("fields", []):
                if c in self.fields and c in self.store.prov:
                    obj.setdefault("prov", {})[c] = self.store.prov[c]
        elif key == "release":
            obj.setdefault("vintages", {}).update(self.store.vintages)

    def _table(self, obj: dict) -> None:
        level = obj.get("level")
        mine = [f for f, d in self.fields.items() if level in d["levels"]]
        if not mine:
            return
        st = self.store
        fields = obj.setdefault("fields", {})
        used: dict[str, list[tuple[dict, dict | None]]] = {f: [] for f in mine}
        for r in obj["rows"]:
            tok = r["t"]
            v = r.setdefault("v", {})
            got_v, got_m, got_x, got_s = st.v.get(tok, {}), st.m.get(tok, {}), st.x.get(tok, {}), st.rowprov.get(tok, {})
            for f in mine:
                v.pop(f, None)
                for k in ("m", "x", "s"):
                    r.get(k, {}).pop(f, None)
                if f in st.unloaded:
                    continue
                if f in got_v:
                    val = got_v[f]
                    if isinstance(val, float) and val != val:  # a NaN is no figure, never written as a number
                        val = None
                    v[f] = val
                    if val is None:
                        r.setdefault("m", {})[f] = got_m.get(f, "no_figure")
                    note = got_x.get(f) or (self._metro_note(tok, f) if level == "metro" and val is not None else None)
                    if note:
                        r.setdefault("x", {})[f] = note
                elif f in st.partial:
                    continue  # not loaded for this place: the field stays out
                else:
                    v[f] = None
                    r.setdefault("m", {})[f] = "no_figure"
                used[f].append((r, got_s.get(f)))
        for f in mine:
            fields.pop(f, None)
            if not used[f]:
                continue
            base = next((p for _, p in used[f] if p), None) or st.prov.get(f)
            if base:
                fields[f] = base
            for r, p in used[f]:
                if p and p != base:
                    r.setdefault("s", {})[f] = p
        for r in obj["rows"]:
            for k in ("m", "x", "s"):
                if k in r and not r[k]:
                    del r[k]

    def _metro_note(self, tok: str, f: str) -> str | None:
        """How a metro's figure was made: from its member counties (geo.metro_note's wording)."""
        if self.metros is None:
            return None
        from .geo import metro_note  # noqa: PLC0415

        src = SOURCE_NAMES.get((self.store.prov.get(f) or {}).get("source", ""), "")
        n = len(self.metros.members.get(tok, []))
        unit = self.fields[f]["unit"]
        if unit == "count":
            return metro_note(self.metros, tok, src)  # "Summed from the metro's 11 counties (...)."
        what = "Averaged, weighted by households, over" if unit == "ratio" else "Computed from the summed counts of"
        return f"{what} the metro's {n} {'county' if n == 1 else 'counties'} ({src})."

    def report(self) -> list[str]:
        return list(self.store.report)


def metro_counties() -> dict[str, str]:
    """county token -> metro token, from the metro level's helper when the pipeline has one; else no metro roll-ups."""
    try:
        from . import geo  # noqa: PLC0415
    except ImportError:
        return {}
    for name in ("metro_of_county", "county_metro", "metro_counties"):
        fn = getattr(geo, name, None)
        if callable(fn):
            try:
                got = fn()
            except Exception as e:  # noqa: BLE001
                log(f"  metros: {name}() failed ({e}); no metro roll-ups")
                return {}
            return _as_tokens(got)
    return {}


def _as_tokens(got: Any) -> dict[str, str]:
    """Accepts {county: metro} or {metro: [counties]}, with or without the 'county/' and 'metro/' prefixes."""
    out: dict[str, str] = {}
    if isinstance(got, pd.DataFrame):
        cols = {c.lower(): c for c in got.columns}
        c = cols.get("county") or cols.get("county_token") or cols.get("geoid")
        m = cols.get("metro") or cols.get("token") or cols.get("metro_token")
        got = dict(zip(got[c], got[m])) if c and m else {}
    for a, b in dict(got).items():
        pairs = [(a, x) for x in b] if isinstance(b, (list, tuple, set)) else [(b, a)] if str(a).startswith("metro") else [(a, b)]
        for county, metro in pairs:
            county, metro = str(county), str(metro)
            if county.startswith("metro"):
                county, metro = metro, county
            out[county if county.startswith("county/") else f"county/{county.zfill(5)}"] = metro if metro.startswith("metro/") else f"metro/{metro}"
    return out
