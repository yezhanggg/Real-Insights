"""Facade parameters for each building, from its data (use, year built, stories, height, name).

One source of truth for the real look: blender/real_look.py builds its facade shader from these, and the
model pipeline writes them to facades.json for the live viewer (web/src/model/realLook.ts), so the two looks
cannot drift. Every facade is an inference from those fields, not a survey of the building (README, "Real look").

    SITE=center-city .venv/bin/python model3d/facade.py     # writes <work>/facades.json

Pure Python and numpy: Blender imports it too.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np

SEED = 11  # the order of the random draws matters: the same seed and buildings give the same facades

STYLES = {  # id: (name, bay m, window width frac, window height frac, sill frac, roughness)
    "brick": 0, "limestone": 1, "granite": 2, "concrete": 3, "ribbon": 4, "curtain": 5, "garage": 6, "cityhall": 7,
}
BRICKS = ["#84402f", "#7a3a2b", "#8e4b37", "#6f3f31", "#865444", "#6f4a3a", "#9a6a4f", "#b08d6e", "#7d5a48", "#94523c",
          "#a07a5e", "#5e3b30"]
PAINTED = ["#d9d2c5", "#c9c1b2", "#e4ddd0", "#b9b1a4", "#6b4a3a"]  # painted brick, brownstone
LIMESTONE = ["#cfc5b0", "#d8d0bd", "#c2b59b", "#bfb39c", "#e0d8c6"]
GRANITE = ["#a89a8c", "#8f8780", "#9b8b7e", "#6e5c55", "#b7aca0"]
CONCRETE = ["#b8b3aa", "#a9a59e", "#c7c2b8", "#9e9a93", "#cbc6bc"]
GLASS = ["#5a7da0", "#6f8594", "#8e9ba5", "#5f8a86", "#4a5866", "#7d93a8"]
FRAMES_OLD = ["#e8e6e1", "#efece6", "#3b342e", "#2c2a28", "#d9d4ca"]
FRAMES_NEW = ["#a7a9ab", "#3a3c3e", "#2b2c2e", "#8c8f92"]

GLASS_TOWERS = {  # all-glass towers, by the City's or OSM's name (lower case, contains): tint
    "comcast innovation": "#8e9ba5", "comcast center": "#7d93a8", "one liberty place": "#5a7da0",
    "two liberty place": "#5a7da0", "w hotel": "#4a5866", "the laurel": "#8e9ba5",
    "residences at the ritz": "#5f8a86", "pnc center": "#4a5866",
}


def style_for(b: dict, rng: np.random.Generator) -> dict:
    """A facade for one building from its data: use, year built, stories, height and name."""
    use = (b.get("use") or "").lower()
    name = (b.get("name") or "").lower()
    year = b.get("year_built") or 0
    h = b.get("height_m") or 0.0
    st = b.get("stories")
    shop = any(w in use for w in ("store", "str/", "retail", "restaurant", "bar", "mixed", "bank", "hotel", "office", "off bld"))
    row = "row" in use
    s = {"shop": float(shop and h < 120), "seed": float(rng.random() * 1000)}

    def pick(xs):
        return xs[int(rng.integers(len(xs)))]

    tower_glass = next((v for k, v in GLASS_TOWERS.items() if k in name), None)
    if "city hall" in name:
        s.update(style="cityhall", wall="#b4b0a6", frame="#3b342e", glass="#2a2c2e", fh=5.2, gfh=6.0, bay=2.6, ww=0.42, wh=0.55, sill=0.28)
    elif "parking" in use or "garage" in use:
        s.update(style="garage", wall=pick(CONCRETE), frame="#777777", glass="#111111", fh=3.1, gfh=4.0, bay=7.5, ww=0.93, wh=0.42, sill=0.38)
    elif tower_glass or (year >= 2000 and h >= 50):
        s.update(style="curtain", wall=pick(CONCRETE), frame=pick(FRAMES_NEW), glass=tower_glass or pick(GLASS), fh=4.1 if "office" in use else 3.3,
                 gfh=6.0, bay=1.5, ww=0.96, wh=0.78, sill=0.18)
    elif year >= 1980 and h >= 60:
        s.update(style="granite", wall=pick(GRANITE), frame=pick(FRAMES_NEW), glass=pick(GLASS), fh=4.0, gfh=6.5, bay=1.55, ww=0.62, wh=0.62, sill=0.24)
    elif year >= 1955 and h >= 25:
        if rng.random() < 0.5:
            s.update(style="ribbon", wall=pick(CONCRETE), frame=pick(FRAMES_NEW), glass=pick(GLASS), fh=3.7, gfh=5.0, bay=1.6, ww=0.97, wh=0.5, sill=0.3)
        else:
            s.update(style="concrete", wall=pick(CONCRETE), frame=pick(FRAMES_NEW), glass=pick(GLASS), fh=3.4, gfh=4.5, bay=1.7, ww=0.6, wh=0.55, sill=0.3)
    elif year and year < 1955 and h >= 22:
        if rng.random() < 0.55:
            s.update(style="limestone", wall=pick(LIMESTONE), frame=pick(FRAMES_OLD), glass="#2a2c2e", fh=3.9, gfh=5.5, bay=1.75, ww=0.5, wh=0.58, sill=0.27)
        else:
            s.update(style="brick", wall=pick(BRICKS), frame=pick(FRAMES_OLD), glass="#2a2c2e", fh=3.6, gfh=5.0, bay=1.7, ww=0.5, wh=0.58, sill=0.27)
    elif "religious" in use or "church" in name:
        s.update(style="limestone", wall=pick(["#7d7563", "#6b6a5a", "#8a7a66", "#5f5a4c"]), frame="#2c2a28", glass="#1d2230",
                 fh=7.0, gfh=2.5, bay=3.8, ww=0.32, wh=0.62, sill=0.22, shop=0.0)
    elif year >= 1990 and h >= 14:
        s.update(style="concrete", wall=pick(CONCRETE + LIMESTONE[:2]), frame=pick(FRAMES_NEW), glass=pick(GLASS), fh=3.2, gfh=4.5, bay=1.6, ww=0.62, wh=0.6, sill=0.25)
    else:  # rows, low-rise masonry: Philadelphia brick, some painted or brownstone
        wall = pick(PAINTED) if rng.random() < 0.18 else pick(BRICKS)
        s.update(style="brick", wall=wall, frame=pick(FRAMES_OLD), glass="#2a2c2e", fh=3.5 if row else 3.6, gfh=4.3,
                 bay=1.85 if row else 1.75, ww=0.46, wh=0.6, sill=0.26)
    if not s["shop"] and s["style"] not in ("garage", "cityhall") and s["gfh"] > 2.5:
        s["gfh"] = 0.6  # no shops: floors (and windows) from a raised first floor up
    if st and h > 8 and s["style"] not in ("garage", "cityhall"):
        fh = (h - s["gfh"]) / max(st - 1, 1) if s["shop"] else (h - s["gfh"]) / st
        if 2.8 <= fh <= 5.2:
            s["fh"] = fh
    s["fh"] *= 1 + 0.04 * float(rng.standard_normal())
    s["bay"] *= 1 + 0.05 * float(rng.standard_normal())
    s["cornice"] = float(s["style"] in ("brick", "limestone", "cityhall") and (not year or year < 1945))
    s["id"] = STYLES[s["style"]]
    return s


def styles_for(feats: list[dict], seed: int = SEED) -> list[dict]:
    """A facade for every building, in order (the random draws run through the list, as Blender does)."""
    rng = np.random.default_rng(seed)
    return [style_for(b, rng) for b in feats]


def main() -> None:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from common import WORK  # noqa: PLC0415

    feats = json.loads((WORK / "buildings.json").read_text())
    styles = styles_for(feats)
    keep = ("style", "id", "wall", "frame", "glass", "fh", "gfh", "bay", "ww", "wh", "sill", "shop", "seed", "cornice")
    out = [{k: (round(v, 4) if isinstance(v, float) else v) for k, v in s.items() if k in keep} for s in styles]
    (WORK / "facades.json").write_text(json.dumps({
        "about": "Facade parameters per building (index = buildings.json), inferred from use, year built, stories, "
                 "height and name by model3d/facade.py. Illustrative, not a survey of the facade.",
        "inferred": True,
        "styles": {k: v for k, v in STYLES.items()},
        "buildings": out,
    }, separators=(",", ":")))
    from collections import Counter  # noqa: PLC0415
    print(f"wrote {WORK / 'facades.json'}: {len(out)} buildings, {dict(Counter(s['style'] for s in styles))}")


if __name__ == "__main__":
    main()
