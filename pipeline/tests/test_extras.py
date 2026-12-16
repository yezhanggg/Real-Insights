"""Checks for the sources added in December 2026 (pipeline/realinsights/release/extras.py and its modules).

    /opt/anaconda3/envs/geospatial/bin/python -m pytest pipeline/tests -q      (from the repo root)

The SVI and NRI checks read the publishers' own files (downloaded once into pipeline/raw/, git-ignored) and compare
one real tract and one county with the figures CDC and FEMA publish for them. The CHAS check needs HUD's 2018-2022
files, which HUD User only serves to a browser; without them it checks that CHAS reads as not loaded.
"""
from __future__ import annotations

import sys
from pathlib import Path

import pytest
import yaml

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "pipeline"))

from realinsights.release import extras, hud, risk  # noqa: E402
from realinsights.release.rollup import Store  # noqa: E402

FIELDS = yaml.safe_load((ROOT / "content" / "data" / "fields.yaml").read_text())["fields"]


@pytest.fixture(scope="module")
def svi() -> Store:
    return risk.svi()


def test_svi_tract_and_county_as_published(svi: Store) -> None:
    # CDC/ATSDR SVI 2022, Census Tract 201, Allegheny County (downtown Pittsburgh): RPL_THEMES 0.3945,
    # RPL_THEME1 0.3454, RPL_THEME2 0.0115, RPL_THEME3 0.4948, RPL_THEME4 0.9749.
    t = svi.v["tract/42003020100"]
    assert t == {"svi_overall": 39.45, "svi_socioeconomic": 34.54, "svi_household": 1.15, "svi_minority_status": 49.48, "svi_housing_transport": 97.49}
    # County file: Allegheny County 0.3140 overall; Philadelphia 0.9465 (national ranks among counties).
    assert svi.v["county/42003"]["svi_overall"] == 31.4
    assert svi.v["county/42101"]["svi_overall"] == 94.65
    assert svi.prov["svi_overall"] == {"source": "svi", "vintage": "2022"}


def test_svi_missing_is_never_zero(svi: Store) -> None:
    # CDC writes -999 where it gives no ranking (no residents): a missing value with a reason, not 0.
    missing = [tok for tok, m in svi.m.items() if m.get("svi_overall") == "no_figure"]
    assert len(missing) > 500
    assert all(svi.v[tok]["svi_overall"] is None for tok in missing)
    assert "CDC gives no ranking" in svi.x[missing[0]]["svi_overall"]


def test_nri_tract_and_county_as_published() -> None:
    s = risk.nri()
    t = s.v["tract/42003020100"]
    assert t["nri_risk"] == 99.09 and s.x["tract/42003020100"]["nri_risk"] == "FEMA rating: Very High."
    assert t["nri_inland_flood"] == 99.94
    # Coastal flooding is not modelled inland: missing with FEMA's reason, never a zero.
    assert t["nri_coastal_flood"] is None and s.m["tract/42003020100"]["nri_coastal_flood"] == "no_figure"
    assert "not applicable" in s.x["tract/42003020100"]["nri_coastal_flood"]
    assert 0 <= s.v["county/42003"]["nri_risk"] <= 100
    assert s.prov["nri_risk"]["source"] == "nri" and "December 2025" in s.prov["nri_risk"]["vintage"]


def test_chas_tract_and_county(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    folder = hud.RAW_X / "hud_user"
    if (folder / "2018thru2022-140-csv.zip").exists() and (folder / "CHAS-data-dictionary-18-22.xlsx").exists():
        s = hud.chas(_places(), _towns())
        for tok in ("tract/42003020100", "county/42003"):
            v = s.v[tok]
            r = v["chas_renters"][0] if isinstance(v["chas_renters"], list) else v["chas_renters"]
            le30 = v["chas_renters_le30"][0] if isinstance(v["chas_renters_le30"], list) else v["chas_renters_le30"]
            assert r > 0 and 0 <= le30 <= r
            share = v["chas_le30_burden_share"]
            assert share is None or 0 <= (share[0] if isinstance(share, list) else share) <= 100
        assert s.prov["chas_renters"] == {"source": "chas", "vintage": "2018-2022"}
    else:
        # HUD User refuses scripts: without the files placed by hand, CHAS is not loaded (never zeros).
        monkeypatch.setattr(hud, "RAW_X", tmp_path)
        s = hud.chas(None, None)  # type: ignore[arg-type]
        assert set(hud.CHAS_FIELDS) <= s.unloaded and not s.v


def test_fmr_waits_for_a_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(hud, "hud_api_key", lambda: None)
    s = hud.fmr()
    assert set(hud.FMR_FIELDS) <= s.unloaded and not s.v
    assert "HUD_API_KEY" in s.report[0]


def test_augment_writes_values_reasons_and_leaves_partial_fields_out() -> None:
    x = extras.Extras.__new__(extras.Extras)
    x.fields = {f["id"]: f for f in FIELDS if f["section"] in extras.SECTIONS}
    x.metros = None
    st = Store()
    st.prov = {"hcv_vouchers": {"source": "hud_hcv", "vintage": "September 2026"},
               "tree_canopy": {"source": "nlcd_tcc", "vintage": "2021"},
               "transit_departures": {"source": "gtfs", "vintage": "2026-12-16 (PRT)"}}
    st.partial = {"tree_canopy", "transit_departures"}
    st.unloaded = {"chas_renters"}
    st.miss("tract/1", "hcv_vouchers", "suppressed", "HUD withholds tracts with 10 or fewer voucher holders.")
    st.put("tract/1", "tree_canopy", 41.2)
    st.put("tract/1", "transit_departures", 900, prov={"source": "gtfs", "vintage": "2026-12-16 (PRT)"})
    st.put("tract/2", "hcv_vouchers", 25)
    x.store = st
    obj = {"level": "tract", "fields": {"hcv_vouchers": {"source": "x", "vintage": "y"}, "chas_renters": {"source": "x", "vintage": "y"}},
           "rows": [{"t": "tract/1", "v": {"hcv_vouchers": None, "chas_renters": None}, "m": {"chas_renters": "no_figure"}},
                    {"t": "tract/2", "v": {}}, {"t": "tract/3", "v": {}}]}
    x.augment("table/tract/42003", obj)
    r1, r2, r3 = obj["rows"]
    assert r1["v"]["hcv_vouchers"] is None and r1["m"]["hcv_vouchers"] == "suppressed"
    assert r1["v"]["tree_canopy"] == 41.2 and r1["v"]["transit_departures"] == 900
    assert "chas_renters" not in r1["v"] and "chas_renters" not in obj["fields"]  # not loaded: left out everywhere
    assert r2["v"]["hcv_vouchers"] == 25 and "tree_canopy" not in r2["v"]  # partial: only where loaded
    assert r3["v"]["hcv_vouchers"] is None and r3["m"]["hcv_vouchers"] == "no_figure"  # national: missing, with a reason
    assert obj["fields"]["hcv_vouchers"] == {"source": "hud_hcv", "vintage": "September 2026"}
    assert obj["fields"]["transit_departures"]["source"] == "gtfs"


def test_protected_indexes_are_never_screened() -> None:
    by = {f["id"]: f for f in FIELDS}
    for fid in ("svi_overall", "svi_socioeconomic", "svi_household", "svi_minority_status", "svi_housing_transport",
                "nri_risk", "nri_inland_flood", "hcv_vouchers", "hcv_per_100_renters"):
        assert not by[fid].get("screen"), fid
    for f in FIELDS:
        if f["section"] in ("transit", "environment", "services", "evictions"):
            assert "metro" not in f["levels"], f["id"]  # the seven metros' core counties are not whole metros


def _places():
    from realinsights.release.geo import Geo  # noqa: PLC0415
    from realinsights.release.rollup import Places  # noqa: PLC0415

    g = Geo({"42"})
    towns = g.towns(g.counties())
    return Places(towns, g.zips(), g.tracts(towns), {"42"})


def _towns():
    from realinsights.release.geo import Geo  # noqa: PLC0415

    g = Geo({"42"})
    return g.towns(g.counties())
