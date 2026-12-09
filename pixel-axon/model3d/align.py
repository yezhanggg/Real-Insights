"""Line the open vector data up with the lidar, once, and fix the vertical frame.

    SITE=center-city .venv/bin/python model3d/align.py

The City and OSM layers come as lon/lat (WGS84) and are projected with a null datum shift, while the
lidar (NAD83(2011) UTM 18N) and NAIP sit on the site grid; the two differ by about a metre. This step
finds the shift (0.25 m steps, within 3 m) that best lines the City footprints up with the lidar's
raised surface, and writes it with ground_min to data/<site>/model3d/frame.json. common.lonlat_to_local
applies the shift to every vector layer.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import shapely
from rasterio import features
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent))
import common  # noqa: E402
from common import BOX_LOCAL, RAW, WORK  # noqa: E402
from frame import LIDAR_SOURCE, ground_min, lidar  # noqa: E402


def main() -> None:
    common.SHIFT = (0.0, 0.0)  # raw positions while we measure
    L = lidar()
    g = L["fine"]
    fps = [gm.intersection(BOX_LOCAL) for gm, _ in common.read_geojson_local(RAW / "city_buildings.geojson")]
    fps = [f for f in fps if not f.is_empty]
    dtm_f = ndimage.zoom(L["dtm"], L["coarse"].res / g.res, order=1)[: g.n, : g.n]
    raised = (L["dsm"] - dtm_f) > 3.0

    def iou(dx: float, dy: float) -> float:
        m = features.rasterize([(shapely.affinity.translate(f, dx, dy), 1) for f in fps], out_shape=(g.n, g.n),
                               transform=g.transform(), dtype="uint8") > 0
        return float((m & raised).sum() / max(1, (m | raised).sum()))

    best = (iou(0, 0), 0.0, 0.0)
    base = best[0]
    for step, span in ((0.5, 3.0), (0.25, 0.5)):
        cx, cy = best[1], best[2]
        for dx in np.arange(cx - span, cx + span + 1e-6, step):
            for dy in np.arange(cy - span, cy + span + 1e-6, step):
                v = iou(dx, dy)
                if v > best[0]:
                    best = (v, float(dx), float(dy))
    out = {"vector_shift_m": [best[1], best[2]], "iou_before": round(base, 4), "iou_after": round(best[0], 4),
           "ground_min_m": ground_min(), "lidar": LIDAR_SOURCE}
    WORK.mkdir(parents=True, exist_ok=True)
    (WORK / "frame.json").write_text(json.dumps(out, indent=1))
    print(f"vector shift {best[1]:+.2f} m east, {best[2]:+.2f} m north: footprint/lidar IoU {base:.3f} -> {best[0]:.3f}; "
          f"ground_min {out['ground_min_m']:.2f} m")


if __name__ == "__main__":
    main()
