"""Step 6: one class per pixel, the disagreement layer, sanity checks and stats.json.

The class shown in the voxel city comes from one source (--show, default model: it matches
the 2022 photo). Disagreement = both sources have data and their classes differ. It is split
by the 1-pixel edge band of the city map: edge disagreements are mostly alignment, core ones
are real differences (change between dates, or one source being wrong).

Writes data/<site>/grid/class.tif, disagree.tif (0 agree, 1 core, 2 edge, 255 no city data),
and data/<site>/grid/stats.json.
"""

import argparse
import json

import numpy as np

from common import GRID, read_grid, update_json, write_grid
from config import CLASSES, NODATA

ap = argparse.ArgumentParser()
ap.add_argument("--show", choices=["model", "city"], default="model")
a = ap.parse_args()

model_cls = read_grid("model_class")
uvm_cls = read_grid("uvm_class")
hag = read_grid("hag")
sources = json.loads((GRID / "sources.json").read_text())

# 1. the class shown
cls = model_cls.copy() if a.show == "model" else np.where(uvm_cls == NODATA, model_cls, uvm_cls)

# 2. disagreement where both have data
valid = uvm_cls != NODATA
disagree = valid & (model_cls != uvm_cls)

# 3. the 1-pixel edge band of the city map
edge = np.zeros(cls.shape, bool)
edge[:-1] |= uvm_cls[:-1] != uvm_cls[1:]
edge[1:] |= uvm_cls[1:] != uvm_cls[:-1]
edge[:, :-1] |= uvm_cls[:, :-1] != uvm_cls[:, 1:]
edge[:, 1:] |= uvm_cls[:, 1:] != uvm_cls[:, :-1]
core = disagree & ~edge
band = disagree & edge

dis = np.zeros(cls.shape, "uint8")
dis[core], dis[band], dis[~valid] = 1, 2, NODATA
write_grid("class", cls)
write_grid("disagree", dis, nodata=NODATA)


# ---------------------------------------------------------------- sanity checks
def share(mask: np.ndarray, within: np.ndarray) -> float:
    return round(float(mask[within].mean()), 4) if within.any() else float("nan")


B, T, W = (CLASSES.index(c) for c in ("building", "tree", "water"))
checks = {
    "building_px_hag_over_2_5m": share(hag > 2.5, cls == B),
    "tree_px_hag_over_2m": share(hag > 2.0, cls == T),
    "water_px_hag_under_0_5m": share(hag < 0.5, cls == W),
}
n_valid = int(valid.sum())
dshare = {
    "all": round(float(disagree.sum()) / max(n_valid, 1), 4),
    "core": round(float(core.sum()) / max(n_valid, 1), 4),
    "edge": round(float(band.sum()) / max(n_valid, 1), 4),
    "edge_band_px_share": round(float(edge[valid].mean()), 4),
}
conf = np.zeros((5, 5), np.int64)  # rows: city map, cols: model
np.add.at(conf, (uvm_cls[valid], model_cls[valid]), 1)
pairs = [(CLASSES[i], CLASSES[j], int(conf[i, j])) for i in range(5) for j in range(5) if i != j]
pairs.sort(key=lambda p: -p[2])

stats = update_json(
    GRID / "stats.json",
    shown=a.show,
    class_share={c: round(float((cls == i).mean()), 4) for i, c in enumerate(CLASSES)},
    class_share_model={c: round(float((model_cls == i).mean()), 4) for i, c in enumerate(CLASSES)},
    class_share_city={c: round(float((uvm_cls[valid] == i).mean()), 4) for i, c in enumerate(CLASSES)},
    disagreement=dshare,
    top_confusions=[{"city": p[0], "model": p[1], "px": p[2]} for p in pairs[:6]],
    confusion_city_rows_model_cols=conf.tolist(),
    sanity=checks,
    city_gap_share=round(1 - n_valid / cls.size, 4),
    dates={
        "naip": sources.get("naip", {}).get("dates", ["?"])[0],
        "lidar": sources.get("lidar", {}).get("year"),
        "model": sources.get("model", {}).get("date"),
        "city": sources.get("city", {}).get("date"),
    },
)

print(f"{'check':34s} value   expect")
for k, v, want in [
    ("building px with HAG > 2.5 m", checks["building_px_hag_over_2_5m"], "most"),
    ("tree px with HAG > 2 m", checks["tree_px_hag_over_2m"], "most"),
    ("water px with HAG < 0.5 m", checks["water_px_hag_under_0_5m"], "almost all"),
    ("disagreement, all", dshare["all"], "a real share"),
    ("disagreement, core", dshare["core"], ""),
    ("disagreement, edge band", dshare["edge"], "much of it"),
]:
    print(f"{k:34s} {v:6.1%}  {want}")
print("class shares:", stats["class_share"])
print("class shares, city map:", stats["class_share_city"])
print("top confusions (city -> model):", [f"{p[0]}->{p[1]} {p[2]:,}" for p in pairs[:4]])
for slot in ("model", "city"):
    if sources.get(slot, {}).get("kind") == "standin":
        print(f"NOTE: the {slot} slot holds a stand-in ({sources[slot]['label']}). "
              "Building and tree height checks are circular for the rules (they use HAG).")
