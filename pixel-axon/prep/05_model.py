"""Step 5: my land cover model on the box -> class and probability.

  python prep/05_model.py --tree-offset <x>   the Pittsburgh lot model: mean softmax of three 4-class
        checkpoints (DeepLabV3+, U-Net EfficientNet-B2, U-Net ResNet-34 512 px), 8 flips and turns
        each, "other" split into water and hard surface by the 5-class r34_c5_s0, the tree offset
        applied as in the lot run. Same arithmetic as pipeline.vision.ensemble.predict_members,
        imported from the MUSA repo (MUSA_REPO), so normalisation and class order come with the
        checkpoints. Use the tree offset of the 2026-11-18 ensemble run.
  python prep/05_model.py --standin           no weights here: rules.py on NAIP 2022 + lidar 2019.

Writes data/grid/model_class.tif (uint8, CLASSES order) and model_prob.tif (uint8, max prob x 255).
"""

import argparse
import math
import sys
from pathlib import Path

import numpy as np

import rules
from common import GRID, read_grid, update_json, write_grid
from config import ADU_MODELS, CLASSES, MODEL_TO_MINE, MUSA_REPO

ap = argparse.ArgumentParser()
ap.add_argument("--standin", action="store_true")
ap.add_argument("--models", type=Path, default=ADU_MODELS, help="folder holding <run>/best.pt")
ap.add_argument("--members", nargs="+", default=["dlv3lov_c4_s1", "effb2lov_c4_s1", "r34c512lov_c4_s1"])
ap.add_argument("--splitter", default="r34_c5_s0", help="5-class model that splits other into water / hard")
ap.add_argument("--tree-offset", type=float, default=None)
ap.add_argument("--device")
a = ap.parse_args()
naip = read_grid("naip")

if a.standin:
    cls = rules.classify(naip, read_grid("hag"), read_grid("lidar_class"))
    prob = np.full(cls.shape, 255, "uint8")
    note = {"kind": "standin", "label": "Rules 2022", "date": "2022",
            "what": "Stand-in for the U-Net ensemble: prep/rules.py on NAIP 2022-05-09 and 3DEP lidar 2019"}
else:
    if a.tree_offset is None:
        ap.error("--tree-offset is needed: use the offset of the 2026-11-18 ensemble run (its test.json)")
    sys.path.insert(0, str(MUSA_REPO))
    import torch

    from pipeline.vision.model import load_model, predict_array

    dev = a.device or ("mps" if torch.backends.mps.is_available() else "cuda" if torch.cuda.is_available() else "cpu")

    def proba(name: str) -> np.ndarray:
        m, meta = load_model(a.models / name / "best.pt", dev)
        print(f"{name}: {meta['kind']} {meta.get('arch', '')} {meta.get('encoder', '')}, {meta['n_classes']} classes, "
              f"ndvi={meta['ndvi']}, {dev}", flush=True)
        return predict_array(m, naip, meta["mean"], meta["std"], dev, n_classes=meta["n_classes"],
                             ndvi=meta["ndvi"], tta=True, proba=True).astype("float32")

    probs = [proba(n) for n in a.members]
    p4 = sum(np.concatenate([p[0:1] + p[4:5], p[1:4]]) if p.shape[0] == 5 else p for p in probs) / len(probs)
    q = proba(a.splitter)
    r = q[0] / (q[0] + q[4] + 1e-6)
    p5 = np.stack([p4[0] * r, p4[1], p4[2], p4[3], p4[0] * (1 - r)])  # other, building, tree, open, hard
    p5[2] *= math.exp(a.tree_offset)
    p5 /= p5.sum(0, keepdims=True)
    cls = np.asarray(MODEL_TO_MINE, "uint8")[p5.argmax(0)]
    prob = np.clip(np.rint(p5.max(0) * 255), 0, 255).astype("uint8")
    note = {"kind": "model", "label": "Model 2022", "date": "2022", "members": a.members, "splitter": a.splitter,
            "tree_offset": a.tree_offset, "tta": 8,
            "what": "U-Net ensemble (DeepLabV3+, EfficientNet-B2, ResNet-34 512 px), 8 views each, on NAIP 2022-05-09"}

write_grid("model_class", cls)
write_grid("model_prob", prob)
update_json(GRID / "sources.json", model=note)
print({c: round(float((cls == i).mean()), 3) for i, c in enumerate(CLASSES)})
