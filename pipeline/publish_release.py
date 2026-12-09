"""Upload a data release to Supabase Storage and point the site at it.

    python pipeline/publish_release.py                  # the newest release under data/out/
    python pipeline/publish_release.py 2026-11-21       # a named one

Needs SUPABASE_URL and SUPABASE_SECRET_KEY in the repo-root .env. Creates the public bucket "data" once, uploads every
file of the release under data/<release>/ (release paths never change, so they are cached for a year), then writes
content/data-release.yaml with the release id and the public base address. Commit that file and deploy: the site and
the MCP server then read the new release. Old releases stay in the bucket until you delete them.
"""
from __future__ import annotations

import argparse
import gzip
import json
import os
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "out"
BUCKET = "data"


def env(name: str) -> str:
    if os.environ.get(name):
        return os.environ[name]
    p = ROOT / ".env"
    if p.exists():
        for line in p.read_text().splitlines():
            if line.startswith(f"{name}="):
                return line.split("=", 1)[1].strip()
    return ""


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("release", nargs="?")
    ap.add_argument("--workers", type=int, default=16)
    ap.add_argument("--tiles-from", help="reuse the map tiles already published with this release instead of uploading them again")
    a = ap.parse_args()
    url, key = env("SUPABASE_URL").rstrip("/"), env("SUPABASE_SECRET_KEY")
    if not url or not key:
        sys.exit("Set SUPABASE_URL and SUPABASE_SECRET_KEY in .env first (Supabase → Project Settings → API).")
    releases = sorted(d.name for d in OUT.iterdir() if (d / "release.json.gz").exists()) if OUT.exists() else []
    rel = a.release or (releases[-1] if releases else None)
    if not rel or not (OUT / rel / "release.json.gz").exists():
        sys.exit(f"No release to publish under {OUT} (build one with pipeline/build_release.py).")
    drafts = json.loads(gzip.decompress((OUT / rel / "release.json.gz").read_bytes())).get("drafts")
    if drafts:
        sys.exit(f"Release {rel} was built with methods not yet approved ({', '.join(drafts)}, --draft): it is for review only.")
    head = {"authorization": f"Bearer {key}", "apikey": key}
    r = requests.post(f"{url}/storage/v1/bucket", headers=head, json={"id": BUCKET, "name": BUCKET, "public": True}, timeout=30)
    if r.status_code not in (200, 201) and "already exists" not in r.text.lower() and r.status_code != 409:
        sys.exit(f"Could not create the bucket: {r.status_code} {r.text[:200]}")
    # The data files, and the map tiles (pipeline/build_tiles.py) when they were built.
    files = sorted(p for p in (OUT / rel).rglob("*") if p.is_file() and (p.name.endswith(".json.gz") or p.suffix == ".pmtiles" or p.name == "index.json"))
    if a.tiles_from:  # boundaries don't change between releases: point at the earlier upload and save the storage
        files = [p for p in files if p.relative_to(OUT / rel).parts[0] != "tiles"]
        # The site reads tiles/index.json from the release folder itself (which states and levels have shapes).
        index = OUT / rel / "tiles" / "index.json"
        if not index.exists():
            src = OUT / a.tiles_from / "tiles" / "index.json"
            if not src.exists():
                sys.exit(f"{src} is missing: the release named by --tiles-from must be built here with its tiles.")
            index.parent.mkdir(parents=True, exist_ok=True)
            index.write_bytes(src.read_bytes())
        files.append(index)
    local = threading.local()  # one session per thread: requests.Session is not thread-safe

    def put(p: Path) -> str:
        k = p.relative_to(OUT).as_posix()
        if not hasattr(local, "s"):
            local.s = requests.Session()
        last = ""
        for attempt in range(5):
            try:
                resp = local.s.post(
                    f"{url}/storage/v1/object/{BUCKET}/{k}",
                    headers={**head, "content-type": "application/json" if p.suffix == ".json" else "application/octet-stream", "cache-control": "public, max-age=31536000, immutable", "x-upsert": "true"},
                    data=p.read_bytes(),
                    timeout=120,
                )
            except requests.exceptions.RequestException as e:  # TLS resets and timeouts: wait, then a fresh connection
                local.s = requests.Session()
                time.sleep(1.5 * (attempt + 1))
                last = str(e)
                continue
            if resp.ok:
                return k
            last = f"{resp.status_code} {resp.text[:200]}"
            time.sleep(1.5 * (attempt + 1))
        raise RuntimeError(f"{k}: {last}")

    done = 0
    with ThreadPoolExecutor(a.workers) as ex:
        for f in as_completed([ex.submit(put, p) for p in files]):
            f.result()
            done += 1
            if done % 500 == 0 or done == len(files):
                print(f"  {done:,}/{len(files):,} uploaded", flush=True)
    base = f"{url}/storage/v1/object/public/{BUCKET}"
    (ROOT / "content" / "data-release.yaml").write_text(
        "# Written by pipeline/publish_release.py: the data release the site and the MCP server read.\n"
        f"id: \"{rel}\"\nbase: {base}\n" + (f"tiles: {base}/{a.tiles_from}/tiles\n" if a.tiles_from else "")
    )
    print(f"published {rel} → {base}/{rel}/ and wrote content/data-release.yaml (commit it, then deploy)")


if __name__ == "__main__":
    main()
