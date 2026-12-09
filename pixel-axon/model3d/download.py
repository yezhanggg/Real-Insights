"""Segmented HTTP download (rockyweb serves about 120 KB/s per connection; byte ranges in parallel are faster).

    python model3d/download.py URL OUT [--parts 12]

Resumes: finished parts are kept in OUT.parts/ until the file is whole.
"""

from __future__ import annotations

import argparse
import concurrent.futures as cf
import shutil
import sys
import time
from pathlib import Path

import requests

UA = {"User-Agent": "pixel-axon-model3d/1.0 (open-data 3D model build)"}


def size_of(url: str) -> int:
    for attempt in range(12):  # rockyweb answers 429 when busy
        r = requests.get(url, headers={**UA, "Range": "bytes=0-0"}, stream=True, timeout=60)
        if r.status_code != 429:
            break
        r.close()
        time.sleep(5 + 5 * attempt)
    r.raise_for_status()
    cr = r.headers.get("Content-Range", "")
    r.close()
    if "/" in cr:
        return int(cr.rsplit("/", 1)[1])
    return int(requests.head(url, headers=UA, timeout=60, allow_redirects=True).headers["Content-Length"])


def fetch_part(url: str, path: Path, start: int, end: int) -> None:
    want = end - start + 1
    for attempt in range(30):
        have = path.stat().st_size if path.exists() else 0
        if have >= want:
            return
        try:
            with requests.get(url, headers={**UA, "Range": f"bytes={start + have}-{end}"}, stream=True, timeout=120) as r:
                r.raise_for_status()
                with open(path, "ab") as f:
                    for chunk in r.iter_content(1 << 20):
                        f.write(chunk)
        except Exception as e:  # noqa: BLE001 - retry any network error
            print(f"  retry {path.name}: {e}", file=sys.stderr)
            time.sleep(5 + attempt * 10)
    if not path.exists() or path.stat().st_size != want:
        raise RuntimeError(f"{path} incomplete")


def download(url: str, out: Path, parts: int = 12) -> Path:
    if out.exists() and out.stat().st_size == size_of(url):
        return out
    total = size_of(url)
    tmp = Path(str(out) + ".parts")
    tmp.mkdir(parents=True, exist_ok=True)
    step = -(-total // parts)
    ranges = [(i, i * step, min(total, (i + 1) * step) - 1) for i in range(parts) if i * step < total]
    with cf.ThreadPoolExecutor(len(ranges)) as ex:
        futs = [ex.submit(fetch_part, url, tmp / f"{i:03d}", a, b) for i, a, b in ranges]
        for f in futs:
            f.result()
    with open(out, "wb") as f:
        for i, _, _ in ranges:
            with open(tmp / f"{i:03d}", "rb") as p:
                shutil.copyfileobj(p, f)
    if out.stat().st_size != total:
        raise RuntimeError(f"{out}: {out.stat().st_size} != {total}")
    shutil.rmtree(tmp)
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("url")
    ap.add_argument("out", type=Path)
    ap.add_argument("--parts", type=int, default=12)
    a = ap.parse_args()
    t = time.time()
    p = download(a.url, a.out, a.parts)
    print(f"{p} {p.stat().st_size / 1e6:.1f} MB in {time.time() - t:.0f} s")
