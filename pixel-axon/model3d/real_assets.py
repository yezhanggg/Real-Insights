"""Assets for the live viewer's real look (web/src/model/realLook.ts). manifest.py runs this; it can run alone too:

    SITE=center-city .venv/bin/python model3d/real_assets.py [--out web/public/data/<site>/model]

- photo: the City's 2025 aerial photo (model3d/ortho.py) for roofs and ground.
  - photo_<year>.webp: the whole box at 4096 px (24 cm), loaded with the real look;
  - photo_<year>/c<col>r<row>.webp: the full 8000 px (12.5 cm) as a 4 x 4 grid of 2000 px tiles (col from the west,
    row from the north), loaded only for the part of the box in view when the viewer is zoomed in.
  Both are the photo as flown (its own shadows, for the default "as flown" look).
  - photo_<year>_lift.png: the shadow-lift mask m (2048 px, 16 levels), loaded only for a sun you can move: the viewer
    makes the shadow-lifted photo from the same pixels, in linear light lifted = (raw - h) * (1 + (r - 1) m) + h, with
    r and h from ortho.json (lift) and m remade from ortho_<year>_shadow.png the way ortho.py lift() made it.
- sky: no file. The viewer makes a physical sky for the sun of the moment (web/src/model/real/sky.ts: Preetham, as
  three.js's Sky shader, with Blender's city haze); SKY below goes into model.json so the record says so. (Until
  2026-12-13 this wrote textures/env.webp, a Poly Haven HDRI of Canary Wharf, London: the wrong city's sky.)
- textures: CC0 tiling textures from Poly Haven for close-ups, one 512 px RGB JPEG each (4:4:4): R = albedo detail
  (luminance over its mean, 0.5 = the mean; the building's own colour comes from facades.json), G, B = the OpenGL
  normal's x and y. The viewer blends them in by facade style.

Downloads are cached in data/assets/polyhaven/. Every file and its source and licence is listed in textures/README.md.
"""

from __future__ import annotations

import argparse
import json
import sys
import urllib.request
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import config  # noqa: E402

CACHE = config.ROOT / "data" / "assets" / "polyhaven"
UA = {"User-Agent": "pixel-axon-pipeline/1.0"}
TILE_GRID = 4  # 4 x 4 tiles of the full photo
OVERVIEW_PX = 4096
LIFT_PX = 2048  # the lift mask: 0.5 m (ortho.py made it with a 1.5 m guided filter)

SKY = {"model": "Preetham et al. 1999, A Practical Analytic Model for Daylight (three.js Sky shader, MIT), no sun disc",
       "city": "half saturation, horizon haze #e9e6df (as blender/real_look.py sky_and_sun), procedural clouds and skyline",
       "scale": "sky light on level ground under the photo's sun = sun / (lift ratio - 1)",
       "made": "in the browser (web/src/model/real/sky.ts), per sun; prefiltered (PMREM) for reflections and sky light"}
TEXTURES = {  # role: (Poly Haven id, what it stands for)
    "brick": ("brick_wall_09", "brick walls"),
    "stone": ("plaster_grey_04", "the grain of limestone, granite and other dressed stone (the joints are drawn)"),
    "concrete": ("concrete_wall_008", "cast concrete (form panels, tie holes)"),
}
TEX_PX = 512


def fetch(url: str, dst: Path) -> Path:
    if dst.exists() and dst.stat().st_size > 0:
        return dst
    dst.parent.mkdir(parents=True, exist_ok=True)
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r:  # noqa: S310
        data = r.read()
    dst.write_bytes(data)
    return dst


def api(path: str) -> dict:
    with urllib.request.urlopen(urllib.request.Request(f"https://api.polyhaven.com/{path}", headers=UA), timeout=60) as r:  # noqa: S310
        return json.loads(r.read())


def srgb_to_lin(a: np.ndarray) -> np.ndarray:
    a = a.astype(np.float32) / 255.0
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def lin_to_srgb8(a: np.ndarray) -> np.ndarray:
    a = np.clip(a, 0, 1)
    s = np.where(a <= 0.0031308, a * 12.92, 1.055 * np.power(a, 1 / 2.4) - 0.055)
    return np.round(s * 255).astype(np.uint8)


LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)


# ---------------------------------------------------------------- photo
def lift_mask(raw_path: Path, shadow_path: Path, lift: dict) -> np.ndarray:
    """The shadow-lift mask m (0 = as flown, 1 = fully lifted) at half the photo's size, made the way ortho.py lift()
    made it: the lidar shadow mask (ortho_<year>_shadow.png, 0.5 m) where the photo is darker than the lit ground
    around it, snapped to the photo's own edges with a guided filter. Quantised to 1/16 so it packs small."""
    from PIL import Image  # noqa: PLC0415
    from scipy import ndimage  # noqa: PLC0415

    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from ortho import block_mean, guided, luma, to_grid  # noqa: PLC0415

    Image.MAX_IMAGE_PIXELS = None
    photo = np.asarray(Image.open(raw_path).convert("RGB"))
    px = photo.shape[0]
    lut = srgb_to_lin(np.arange(256)).astype(np.float32)
    lin = lut[photo]
    del photo
    mask05 = np.asarray(Image.open(shadow_path).convert("L")) > 127
    n = mask05.shape[0]
    small = np.stack([to_grid(lin[..., k], n) for k in range(3)], -1)
    r = np.asarray(lift["ratio"], np.float32)
    h = np.asarray(lift["haze"], np.float32)
    lum = luma(small)
    lit = (~mask05).astype(np.float32)
    w = 21  # 10 m
    ref = ndimage.uniform_filter(lum * lit, w) / np.maximum(ndimage.uniform_filter(lit, w), 1e-3)
    rl, hl = float(np.dot(r, LUMA)), float(np.dot(h, LUMA))
    expect = (ref - hl) / rl + hl
    evidence = np.clip((ref - lum) / np.maximum(ref - expect, 1e-4) * 1.4, 0, 1)
    m = to_grid((mask05 * evidence).astype(np.float32), px)
    g = luma(lin)
    del lin
    g = g / max(float(g.max()), 1e-6)
    ms = np.clip(guided(block_mean(g, 2), block_mean(m, 2), r=6, eps=2e-4), 0, 1)
    ms = np.where(ms < 0.05, 0.0, np.where(ms > 0.95, 1.0, np.round(ms * 16) / 16))
    return ms.astype(np.float32)


def photo(out: Path, work: Path, ortho: dict) -> dict | None:
    """The overview, the tiles and the lift mask. Returns the manifest's photo keys."""
    from PIL import Image  # noqa: PLC0415

    Image.MAX_IMAGE_PIXELS = None
    raw_path = work / ortho.get("file_raw", ortho["file"])
    if not raw_path.exists():
        return None
    year = ortho["year"]
    name = f"photo_{year}.webp"
    lift_name = f"photo_{year}_lift.png"
    tdir = out / f"photo_{year}"
    tiles = [tdir / f"c{c}r{r}.webp" for r in range(TILE_GRID) for c in range(TILE_GRID)]
    shadow_path = work / f"ortho_{year}_shadow.png"
    has_lift = "file_raw" in ortho and shadow_path.exists() and "lift" in ortho
    stamp = raw_path.stat().st_mtime

    def stale(p: Path) -> bool:
        return not p.exists() or p.stat().st_mtime < stamp

    if stale(out / name) or any(stale(t) for t in tiles):
        img = Image.open(raw_path).convert("RGB")
        n = img.size[0]
        save = {"quality": 80, "method": 4}
        img.resize((OVERVIEW_PX, OVERVIEW_PX), Image.LANCZOS).save(out / name, "WEBP", quality=82, method=6)
        tdir.mkdir(parents=True, exist_ok=True)
        t = n // TILE_GRID
        for r in range(TILE_GRID):
            for c in range(TILE_GRID):
                img.crop((c * t, r * t, (c + 1) * t, (r + 1) * t)).save(tdir / f"c{c}r{r}.webp", "WEBP", **save)
        print(f"  photo: {name} ({OVERVIEW_PX} px) and {TILE_GRID}x{TILE_GRID} tiles of {t} px in {tdir.name}/")
    if has_lift and stale(out / lift_name):
        m = lift_mask(raw_path, shadow_path, ortho["lift"])
        L = Image.fromarray(np.round(m * 255).astype(np.uint8)).resize((LIFT_PX, LIFT_PX), Image.BOX)
        x = np.asarray(L).astype(np.float32) / 255
        x = np.where(x < 0.05, 0.0, np.where(x > 0.95, 1.0, np.round(x * 16) / 16))
        Image.fromarray(np.round(x * 255).astype(np.uint8)).save(out / lift_name, "PNG", optimize=True)
        print(f"  photo: {lift_name} ({LIFT_PX} px), the shadow-lift mask")
    t_px = int(ortho.get("px", 8000)) // TILE_GRID
    return {"photo": name, "px": OVERVIEW_PX,
            "tiles": {"dir": f"photo_{year}", "grid": TILE_GRID, "px": t_px, "pattern": "c{col}r{row}.webp",
                      "order": "col from the west, row from the north"},
            "lift": {"mask": lift_name, "ratio": ortho["lift"]["ratio"], "haze": ortho["lift"]["haze"],
                     "rule": "linear light: lifted = (photo - haze) * (1 + (ratio - 1) * mask) + haze"} if has_lift else None}


# ---------------------------------------------------------------- textures
def textures(out: Path) -> dict:
    from PIL import Image  # noqa: PLC0415
    from scipy import ndimage  # noqa: PLC0415

    info = {}
    for role, (tid, what) in TEXTURES.items():
        dst = out / "textures" / f"{role}.jpg"
        meta = api(f"info/{tid}") if not (CACHE / f"{tid}.json").exists() else json.loads((CACHE / f"{tid}.json").read_text())
        (CACHE / f"{tid}.json").write_text(json.dumps(meta))
        files = api(f"files/{tid}") if not (CACHE / f"{tid}_files.json").exists() else json.loads((CACHE / f"{tid}_files.json").read_text())
        (CACHE / f"{tid}_files.json").write_text(json.dumps(files))
        diff = fetch(files["Diffuse"]["1k"]["jpg"]["url"], CACHE / f"{tid}_diff_1k.jpg")
        nor = fetch(files["nor_gl"]["1k"]["jpg"]["url"], CACHE / f"{tid}_nor_gl_1k.jpg")
        size_m = float(meta.get("dimensions", [2000, 2000])[0]) / 1000.0
        if not dst.exists() or dst.stat().st_mtime < max(diff.stat().st_mtime, nor.stat().st_mtime):
            alb = srgb_to_lin(np.asarray(Image.open(diff).convert("RGB").resize((TEX_PX, TEX_PX), Image.LANCZOS)))
            lum = alb @ LUMA
            # high-pass: keep courses, joints, grain and stains up to a quarter of the tile; drop what would repeat
            # as a blotch every tile
            low = ndimage.gaussian_filter(lum, TEX_PX / 6, mode="wrap")
            det = lum / np.maximum(low, 1e-4)
            det = np.clip(0.5 * det / det.mean(), 0, 1)
            nrm = np.asarray(Image.open(nor).convert("RGB").resize((TEX_PX, TEX_PX), Image.LANCZOS)).astype(np.float32) / 255
            px = np.stack([det, nrm[..., 0], nrm[..., 1]], -1)
            dst.parent.mkdir(parents=True, exist_ok=True)
            Image.fromarray(np.round(px * 255).astype(np.uint8)).save(dst, "JPEG", quality=90, subsampling=0, optimize=True)
        authors = ", ".join(meta.get("authors", {}).keys())
        info[role] = {"file": f"textures/{role}.jpg", "size_m": round(size_m, 3), "for": what, "name": meta.get("name", tid),
                      "author": authors, "source": f"https://polyhaven.com/a/{tid}", "licence": "CC0 1.0"}
    return info


def readme(out: Path, tex: dict) -> None:
    lines = ["# Real-look assets (model3d/real_assets.py)", "",
             "Every file here is CC0 1.0 (public domain dedication), from Poly Haven (https://polyhaven.com/license).", "",
             "| file | what | source | author | licence |", "|---|---|---|---|---|"]
    for role, t in tex.items():
        lines.append(f"| {Path(t['file']).name} | {t['for']}: albedo detail and normal, {TEX_PX} px for {t['size_m']} m "
                     f"({t['name']}) | {t['source']} | {t['author']} | {t['licence']} |")
    lines += ["", "The aerial photo (../photo_*.webp, ../photo_*/) is the City of Philadelphia's 2025 imagery: see model.json "
              "real.source and real.licence (City of Philadelphia open data terms), not CC0.", "",
              "Made in the browser, no file (code in web/src/model/real/):", "",
              "| what | how | source | licence |", "|---|---|---|---|",
              "| sky (sky.ts): sky light and what the glass reflects, for the sun of the moment | Preetham et al. 1999 analytic "
              "daylight, as three.js's Sky shader (examples/jsm/objects/Sky.js), no sun disc; city haze as Blender's; "
              "procedural fair-weather clouds and a procedural skyline below 15 degrees | https://github.com/mrdoob/three.js | MIT |",
              "| trees (trees.ts, treegen.ts): branches and leaf cards, 4 forms by species, sized from the tree layer and the "
              "measured canopy (canopy.png) | EZ-Tree's generator, ported (no textures, no wind) | "
              "https://github.com/dgreenheck/ez-tree (Daniel Greenheck) | MIT |",
              "| leaf image (trees.ts) | drawn on a canvas at load (procedural, no image file, no AI) | this repo | as the repo |"]
    (out / "textures" / "README.md").write_text("\n".join(lines) + "\n")


def build(out: Path, work: Path, ortho: dict) -> dict:
    """Everything above; returns the keys manifest.py adds to model.json's real block. Network or source trouble
    leaves the parts it could not make out (the viewer falls back: no detail textures, overview only)."""
    keys: dict = {}
    p = photo(out, work, ortho)
    if p:
        keys.update(p)
    keys["sky"] = SKY
    try:
        t = textures(out)
        readme(out, t)
        keys["textures"] = t
    except Exception as err:  # noqa: BLE001
        print(f"  real look assets: {err} (textures skipped)")
    return keys


def main() -> None:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from common import WEB, WORK  # noqa: PLC0415

    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, default=WEB)
    a = ap.parse_args()
    ortho = json.loads((WORK / "ortho.json").read_text())
    print(json.dumps({k: v for k, v in build(a.out, WORK, ortho).items() if k not in ("textures",)}, indent=1)[:2000])


if __name__ == "__main__":
    main()
