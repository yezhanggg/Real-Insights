"""The model's vertical frame and the lidar surfaces, loaded once per layer script.

ground_min is the lowest lidar ground (DTM) inside the box: y = 0 in the glTF files.
"""

from __future__ import annotations

import json
import os
import sys
from functools import lru_cache
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import SIZE, WORK, Grid  # noqa: E402

LIDAR_SOURCE = os.environ.get("MODEL3D_LIDAR", "2024")  # 2015 only to test without the 2024 tiles


@lru_cache(1)
def lidar(source: str = LIDAR_SOURCE) -> dict:
    p = WORK / f"lidar_{source}.npz"
    if not p.exists():
        raise SystemExit(f"{p} missing: run model3d/lidar.py --source {source}")
    z = np.load(p)
    d = {k: z[k] for k in z.files}
    d["fine"] = Grid(float(z["fine_res"]), float(z["pad"]))
    d["coarse"] = Grid(float(z["coarse_res"]), float(z["pad"]))
    d["meta"] = json.loads((WORK / f"lidar_{source}.json").read_text())
    return d


@lru_cache(1)
def ground_min(source: str = LIDAR_SOURCE) -> float:
    L = lidar(source)
    g: Grid = L["coarse"]
    k = int(round(g.pad / g.res))
    inner = L["dtm"][k:k + int(round(SIZE / g.res)), k:k + int(round(SIZE / g.res))]
    return float(np.floor(inner.min() * 100) / 100)


def dtm_at(e, n, source: str = LIDAR_SOURCE) -> np.ndarray:
    L = lidar(source)
    return L["coarse"].sample(L["dtm"], e, n)
