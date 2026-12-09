"""Step 5: the land cover model on the box -> class and probability.

  python prep/05_model.py               the site's model (config.SITES[site]["model"]): checkpoints of the
        MUSA lot model, 8 flips and turns each, mean of their softmax. 4-class members have their "other"
        split into water and hard surface by the 5-class splitter. The site's tree offset (picked on that
        city's validation boxes) is applied last. Same arithmetic as pipeline.vision.ensemble.predict_members,
        with the checkpoints loaded by pipeline.vision.model from the MUSA repo (MUSA_REPO), so the
        normalisation and class order come with the checkpoints. Needs torch: run it with .venv-model.
  python prep/05_model.py --standin     no weights here: rules.py on NAIP 2022 + the lidar.

Writes data/<site>/grid/model_class.tif (uint8, CLASSES order) and model_prob.tif (uint8, max prob x 255).
"""

import argparse
import math
import sys
import time
from pathlib import Path

import numpy as np

import rules
from common import GRID, read_grid, update_json, write_grid
from config import ADU_MODELS, CLASSES, MODEL, MODEL_TO_MINE, MUSA_REPO, S

ap = argparse.ArgumentParser()
ap.add_argument("--standin", action="store_true")
ap.add_argument("--models", type=Path, default=ADU_MODELS, help="folder holding <run>/best.pt")
ap.add_argument("--members", nargs="+", default=MODEL["members"])
ap.add_argument("--splitter", default=MODEL["splitter"], help="5-class model that splits other into water / hard")
ap.add_argument("--tree-offset", type=float, default=MODEL["tree_offset"])
ap.add_argument("--device")
a = ap.parse_args()
naip = read_grid("naip")

if a.standin:
    cls = rules.classify(naip, read_grid("hag"), read_grid("lidar_class"))
    prob = np.full(cls.shape, 255, "uint8")
    note = {"kind": "standin", "label": "Rules 2022", "date": "2022",
            "what": f"Stand-in for the land cover model: prep/rules.py on NAIP 2022 and 3DEP lidar {S['lidar_year']}"}
else:
    sys.path.insert(0, str(MUSA_REPO))
    import torch

    from pipeline.vision.model import load_model, predict_array

    dev = a.device or ("mps" if torch.backends.mps.is_available() else "cuda" if torch.cuda.is_available() else "cpu")

    def proba(name: str) -> np.ndarray:
        t = time.time()
        m, meta = load_model(a.models / name / "best.pt", dev)
        p = predict_array(m, naip, meta["mean"], meta["std"], dev, n_classes=meta["n_classes"],
                          ndvi=meta["ndvi"], tta=True, proba=True).astype("float32")
        print(f"{name}: {meta['kind']} {meta.get('arch') or 'unet'} {meta.get('encoder', '')}, {meta['n_classes']} classes, "
              f"8 views on {dev}, {time.time() - t:.0f} s", flush=True)
        return p

    probs = [proba(n) for n in a.members]
    if all(p.shape[0] == 5 for p in probs):
        p5 = sum(probs) / len(probs)
    else:
        if not a.splitter:
            ap.error("4-class members need a 5-class --splitter")
        p4 = sum(np.concatenate([p[0:1] + p[4:5], p[1:4]]) if p.shape[0] == 5 else p for p in probs) / len(probs)
        q = proba(a.splitter)
        r = q[0] / (q[0] + q[4] + 1e-6)
        p5 = np.stack([p4[0] * r, p4[1], p4[2], p4[3], p4[0] * (1 - r)])  # other, building, tree, open, hard
    p5[2] *= math.exp(a.tree_offset)
    p5 /= p5.sum(0, keepdims=True)
    cls = np.asarray(MODEL_TO_MINE, "uint8")[p5.argmax(0)]
    prob = np.clip(np.rint(p5.max(0) * 255), 0, 255).astype("uint8")
    note = {"kind": "model", "label": MODEL["label"], "date": "2022", "members": a.members,
            "splitter": a.splitter if any(p.shape[0] == 4 for p in probs) else None,
            "tree_offset": a.tree_offset, "tta": 8, "what": MODEL["what"]}

write_grid("model_class", cls)
write_grid("model_prob", prob)
update_json(GRID / "sources.json", model=note)
print({c: round(float((cls == i).mean()), 3) for i, c in enumerate(CLASSES)})
