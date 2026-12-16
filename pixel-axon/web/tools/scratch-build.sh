#!/usr/bin/env bash
# Typecheck and build the viewer from a scratch copy, so iCloud's "name 2.ext" duplicates never reach tsc or vite.
#   web/tools/scratch-build.sh [scratch dir]      (default: /private/tmp/claude-501/clm-scratch/web)
# rsync, not git archive: uncommitted and new files are included. node_modules is symlinked, not copied.
# Extra env: SCRATCH_ONLY_SYNC=1 copies and stops (for a dev server or a shot run from the copy); SCRATCH_FILL, below.
set -euo pipefail

WEB="$(cd "$(dirname "$0")/.." && pwd)"
DEST="${1:-/private/tmp/claude-501/clm-scratch/web}"

mkdir -p "$DEST"
# Files iCloud has evicted ("dataless") hang any read until iCloud brings them back, which can stall for good. They are
# left out of the copy and listed; SCRATCH_FILL=<dir> (another scratch copy of web/) fills them from there when the
# size matches. A file that stays missing fails the build below, loudly, rather than hanging it.
EVICTED="$(mktemp)"
(cd "$WEB" && find . -path ./node_modules -prune -o -path ./dist -prune -o -flags +dataless -print | sed 's|^\./||') >"$EVICTED"
rsync -a --delete \
  --exclude node_modules --exclude dist \
  --exclude '* 2.*' --exclude '* 2' \
  --exclude-from "$EVICTED" \
  "$WEB/" "$DEST/"
while IFS= read -r f; do
  case "$f" in *" 2."* | *" 2") continue ;; esac
  src="${SCRATCH_FILL:-}/$f"
  if [ -n "${SCRATCH_FILL:-}" ] && [ -f "$src" ] && [ "$(stat -f %z "$src")" = "$(stat -f %z "$WEB/$f")" ]; then
    mkdir -p "$DEST/$(dirname "$f")" && cp -p "$src" "$DEST/$f" && echo "evicted by iCloud, filled from SCRATCH_FILL: $f"
  else
    echo "evicted by iCloud, NOT copied: $f" >&2
  fi
done <"$EVICTED"
rm -f "$EVICTED"
ln -sfn "$WEB/node_modules" "$DEST/node_modules"
echo "scratch copy: $DEST"
[ "${SCRATCH_ONLY_SYNC:-}" = "1" ] && exit 0

cd "$DEST"
node tools/methods.mjs "$WEB/../../content/methods"
echo "== tsc --noEmit"
node node_modules/typescript/bin/tsc --noEmit
echo "== vite build"
node node_modules/vite/bin/vite.js build
echo "scratch build ok: $DEST/dist"
