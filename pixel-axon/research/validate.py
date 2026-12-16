"""Validate a dossier against schema.json: python validate.py <file.json> ... Prints OK or the first errors."""
import json, sys
from pathlib import Path
from jsonschema import Draft202012Validator
V = Draft202012Validator(json.loads((Path(__file__).parent / "schema.json").read_text()))
bad = 0
for f in sys.argv[1:]:
    errs = sorted(V.iter_errors(json.loads(Path(f).read_text())), key=lambda e: list(e.path))
    if errs:
        bad += 1
        print(f"FAIL {f}"); [print("  ", "/".join(map(str, e.path)), e.message[:200]) for e in errs[:8]]
    else:
        print(f"OK {f}")
sys.exit(1 if bad else 0)
