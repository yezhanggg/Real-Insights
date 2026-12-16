"""Merge verified dossiers into the viewer's lazy shards (update plan B7).

    /opt/anaconda3/envs/geospatial/bin/python research/merge.py [--require-gate2]

Reads   data/<site>/research/verified/<id>.json, packets/<id>.json, subjects.json, index.json
Writes  web/public/data/<site>/model/dossier/<file>.json for every building id in the model, and dossier/index.json
        (<file> is the id with anything but letters, digits, '.', '_' and '-' turned into '_'; dossier.ts does the same)

- A web claim equal to a dataset fact (same year; area within 2%; same storey count; same name ignoring case and
  punctuation; an architect the dataset already names) becomes a corroboration mark on the dataset row, not a second row.
- A web value that differs from every dataset value of the same fact becomes a conflict (origin "merge"), unless the
  research agent already wrote one for that field. The agent's own conflicts are kept as written.
- Units: every area carries m2 and sqft, every length m and ft, beside the value as published.
- Sources are listed once per shard and claims point at them ({"s": index, "q": quote}).
- Members of a subject (fragments of one real building) get a small shard that points at the subject's dossier;
  buildings not researched yet get {"status": "pending"}.
- Until gate 2 has judged a dossier its shard says review "pending"; --require-gate2 ships only judged claims.
- No shard may pass 60 KB: the longest lists are cut (history last first) and the cut is recorded in the shard.
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import os
import re
import sys
from pathlib import Path

SITE = os.environ.get("SITE", "center-city")
HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
RES = ROOT / "data" / SITE / "research"
OUT = ROOT / "web" / "public" / "data" / SITE / "model" / "dossier"
MAX_SHARD = 60_000
SQFT_M2 = 0.09290304
FT_M = 0.3048

sys.path.insert(0, str(HERE))
from verify import claims_of  # noqa: E402


def file_key(bid: str) -> str:
    return re.sub(r"[^A-Za-z0-9._-]", "_", bid)


def nname(s: str) -> str:
    return " ".join(re.findall(r"[a-z0-9]+", (s or "").lower().replace("’", "'").replace("'s ", "s ")))


def conv(value: float, unit: str) -> dict:
    """The published value in the other unit system too."""
    if unit == "sqft":
        return {"m2": round(value * SQFT_M2, 1), "sqft": value}
    if unit == "m2":
        return {"m2": value, "sqft": round(value / SQFT_M2)}
    if unit == "ft":
        return {"m": round(value * FT_M, 2), "ft": value}
    if unit == "m":
        return {"m": value, "ft": round(value / FT_M, 1)}
    if unit == "usd_per_sqft_year":
        return {"usd_per_m2_year": round(value / SQFT_M2, 2)}
    return {}


class Shard:
    def __init__(self):
        self.sources: list[dict] = []
        self.idx: dict[tuple, int] = {}

    def src(self, s: dict) -> dict:
        k = (s["url"], s["publisher"], s["accessed"], s["confidence"])
        if k not in self.idx:
            self.idx[k] = len(self.sources)
            self.sources.append({"url": s["url"], "publisher": s["publisher"], "accessed": s["accessed"],
                                 "confidence": s["confidence"]})
        return {"s": self.idx[k], "q": s["quote"]}

    def num(self, n: dict | None) -> dict | None:
        if not n:
            return None
        out = {"value": n["value"], "unit": n["unit"], "as_of": n.get("as_of"), **({"conv": c} if (c := conv(n["value"], n["unit"])) else {}),
               "src": self.src(n["src"])}
        return out


def dataset_facts(p: dict | None) -> dict:
    """The dataset rows a web claim can corroborate or contradict, each as [(value, source label)]."""
    if not p:
        return {}
    f, idn, mod = p.get("facts", {}), p.get("identity", {}), p.get("model", {})
    wd, opa, en, hi, osm = (f.get(k) or {} for k in ("wikidata", "opa", "energy", "historic", "osm"))
    rows = {
        "year_built": [(opa.get("year_built"), "OPA"), (wd.get("built_year"), "Wikidata"),
                       (en.get("year_built"), "building benchmarking")],
        "opened": [(wd.get("opened_year"), "Wikidata")],
        "stories": [(mod.get("stories"), "model storeys"), (wd.get("floors"), "Wikidata")],
        "area_sqft": [(opa.get("livable_area_sqft"), "OPA livable area"),
                      (en.get("floor_area_ft2"), "building benchmarking floor area")],
        "name": [(idn.get("name"), idn.get("name_source") or "model"), (wd.get("label"), "Wikidata"),
                 (osm.get("osm_name"), "OpenStreetMap"), (hi.get("nrhp_name"), "National Register"),
                 (en.get("property_name"), "building benchmarking")] + [(n, "model other names") for n in idn.get("other_names") or []],
        "architect": [(a, "Wikidata") for a in (wd.get("architects") or [])],
        "designated": [(int(str(hi["nrhp_listed_date"])[:4]), "National Register") if hi.get("nrhp_listed_date") else (None, ""),
                       (int(str(hi["phila_register_designated"])[:4]), "Philadelphia Register") if hi.get("phila_register_designated") else (None, "")],
    }
    out = {}
    for k, vs in rows.items():
        vs = [(v, s) for v, s in vs if v not in (None, "", 0)]
        if vs:
            out[k] = vs
    return out


def merge_one(v: dict, packet: dict | None, subj: dict, require_gate2: bool) -> dict:
    d = v["dossier"]
    bid = v["id"]
    sh = Shard()
    facts = dataset_facts(packet)
    judged = {c["path"]: c for c in v["claims"]}

    def ok(path: str) -> bool:
        c = judged.get(path)
        if c is None:
            return True
        return c["status"] == "kept" and (not require_gate2 or c.get("gate2") == "supported")

    corro: list[dict] = []
    conflicts: list[dict] = []
    agent_conflict_fields = {nname(c["field"]) for c in d.get("conflicts") or []}

    def check_year(fact: str, label: str, n: dict | None) -> bool:
        """True when the web value equals a dataset value (then it is a corroboration, not a row)."""
        if not n or fact not in facts:
            return False
        y = int(n["value"])
        hit = [(val, s) for val, s in facts[fact] if int(val) == y]
        if hit:
            corro.append({"fact": fact, "ours": hit[0][0], "ours_source": hit[0][1], "web": n["value"],
                          "src": sh.src(n["src"])})
            return True
        if not any(fact.split("_")[0] in f for f in agent_conflict_fields):
            conflicts.append({"field": fact, "ours": "; ".join(f"{a} ({b})" for a, b in facts[fact]),
                              "ours_source": ", ".join(b for _, b in facts[fact]), "web": f"{label} {n['value']}",
                              "src": sh.src(n["src"]), "origin": "merge"})
        return False

    # ---- names
    names = []
    ds_names = {nname(val): s for val, s in facts.get("name", [])}
    for i, n in enumerate(d.get("names") or []):
        if not ok(f"names/{i}"):
            continue
        k = nname(n["name"])
        if k in ds_names:
            corro.append({"fact": "name", "ours": n["name"], "ours_source": ds_names[k], "web": n["name"],
                          "kind": n["kind"], "src": sh.src(n["src"])})
        else:
            names.append({"name": n["name"], "kind": n["kind"], "from": n.get("from_year"), "to": n.get("to_year"),
                          "src": sh.src(n["src"])})

    # ---- space
    sp = d.get("space") or {}
    space = {}
    for f in ("gfa", "rentable_area", "floors_above", "floors_below", "units", "hotel_keys", "parking_spaces",
              "typical_plate", "floor_to_floor"):
        n = sp.get(f)
        if not n or not ok(f"space/{f}"):
            continue
        if f == "floors_above" and "stories" in facts:
            hit = [(val, s) for val, s in facts["stories"] if int(val) == int(n["value"])]
            if hit:
                corro.append({"fact": "stories", "ours": hit[0][0], "ours_source": hit[0][1], "web": n["value"],
                              "src": sh.src(n["src"])})
                continue
            if "stor" not in " ".join(agent_conflict_fields) and "floor" not in " ".join(agent_conflict_fields):
                conflicts.append({"field": "stories", "ours": "; ".join(f"{a} ({b})" for a, b in facts["stories"]),
                                  "ours_source": ", ".join(b for _, b in facts["stories"]),
                                  "web": f"{n['value']} floors above ground", "src": sh.src(n["src"]), "origin": "merge"})
        if f in ("gfa", "rentable_area") and n["unit"] in ("sqft", "m2") and "area_sqft" in facts:
            sq = n["value"] if n["unit"] == "sqft" else n["value"] / SQFT_M2
            hit = [(val, s) for val, s in facts["area_sqft"] if abs(val - sq) <= 0.02 * val]
            if hit:
                corro.append({"fact": "floor_area", "ours": hit[0][0], "ours_unit": "sqft", "ours_source": hit[0][1],
                              "web": n["value"], "web_unit": n["unit"], "web_field": f, "src": sh.src(n["src"])})
                continue
            # areas measured differently (livable vs gross vs rentable) are not conflicts; both show
        space[f] = sh.num(n)
    use_mix = []
    for i, u in enumerate(sp.get("use_mix") or []):
        if ok(f"space/use_mix/{i}"):
            use_mix.append({"use": u["use"], "floors": u["floors"], "area": sh.num(u.get("area")), "src": sh.src(u["src"])})
    if use_mix:
        space["use_mix"] = use_mix

    # ---- floor plan links
    plans = [{"url": fp["url"], "publisher": fp["publisher"], "floors": fp["floors_shown"], "kind": fp["kind"],
              "rights": fp["rights"], "accessed": fp["accessed"], "note": fp.get("note", "")}
             for i, fp in enumerate(d.get("floor_plans") or []) if ok(f"floor_plans/{i}")]

    # ---- price
    pr = d.get("price") or {}
    price = {}
    if pr.get("construction_cost") and ok("price/construction_cost"):
        price["construction_cost"] = sh.num(pr["construction_cost"])
    sales = [{"date": s["date"], "price": sh.num(s["price"]), "scope": s["scope"], "src": sh.src(s["src"])}
             for i, s in enumerate(pr.get("sales") or []) if ok(f"price/sales/{i}")]
    rents = [{"what": a["what"], "rent": sh.num(a["rent"]), "src": sh.src(a["src"])}
             for i, a in enumerate(pr.get("asking_rent") or []) if ok(f"price/asking_rent/{i}")]
    if sales:
        price["sales"] = sales
    if rents:
        price["asking_rent"] = rents

    # ---- dates
    ds = d.get("dates") or {}
    dates = {}
    for f, fact in (("construction_start", None), ("completed", "year_built"), ("opened", "opened")):
        n = ds.get(f)
        if not n or not ok(f"dates/{f}"):
            continue
        if fact and n["unit"] in ("year", "count") and check_year(fact, f, n):
            continue
        dates[f] = sh.num(n)
    renos = [{"year": r["year"], "what": r["what"], "src": sh.src(r["src"])}
             for i, r in enumerate(ds.get("renovations") or []) if ok(f"dates/renovations/{i}")]
    if renos:
        dates["renovations"] = renos

    # ---- history (designation years that equal the registers' corroborate them; the event stays: it has text)
    history = []
    for i, h in enumerate(d.get("history") or []):
        if not ok(f"history/{i}"):
            continue
        row = {"year": h.get("year"), "year_end": h.get("year_end"), "kind": h["kind"], "text": h["text"],
               "src": [sh.src(s) for s in h["src"]]}
        if h["kind"] == "designation" and h.get("year") and "designated" in facts:
            hit = [s for val, s in facts["designated"] if val == h["year"]]
            if hit:
                row["corroborates"] = hit[0]
        history.append(row)
    history.sort(key=lambda r: (r["year"] is None, r["year"] or 0))

    # ---- agent conflicts
    for i, c in enumerate(d.get("conflicts") or []):
        if ok(f"conflicts/{i}"):
            conflicts.insert(0, {"field": c["field"], "ours": c["ours"], "ours_source": c["ours_source"], "web": c["web"],
                                 "src": sh.src(c["src"]), "origin": "agent"})

    # ---- people: architects the dataset already names corroborate it
    people = []
    ds_arch = {nname(a): s for a, s in facts.get("architect", [])}
    for p in d.get("people_named") or []:
        people.append({"name": p["name"], "role": p["role"]})
        if p["role"] == "architect" and nname(p["name"]) in ds_arch:
            corro.append({"fact": "architect", "ours": p["name"], "ours_source": ds_arch[nname(p["name"])],
                          "web": p["name"], "src": None})

    ident = d.get("identity") or {}
    n_claims = (len(names) + len([k for k in space if k != "use_mix"]) + len(use_mix) + len(plans)
                + (1 if price.get("construction_cost") else 0) + len(sales) + len(rents)
                + len([k for k in dates if k != "renovations"]) + len(renos) + len(history) + len(conflicts) + len(corro))
    pending = v.get("gate2", {}).get("pending", 0) > 0
    shard = {
        "schema": "clm.dossier.web.v1", "id": bid, "subject": subj.get("subject", bid), "members": subj.get("members", [bid]),
        "tier": v.get("tier") or subj.get("tier"), "name": subj.get("name"), "address": subj.get("address"),
        "review": "pending" if pending and not require_gate2 else "verified",
        "researched": (d.get("identity", {}).get("src") or [{}])[0].get("accessed") if d.get("identity", {}).get("src") else None,
        "verified_at": v.get("verified_at"),
        "summary": d.get("summary") or "",
        "identity": {"matched_by": ident.get("matched_by"), "note": ident.get("note", ""),
                     "src": [sh.src(s) for s in ident.get("src") or []]},
        "names": names, "space": space, "floor_plans": plans, "price": price, "dates": dates, "history": history,
        "corroborations": corro, "conflicts": conflicts,
        "not_found": d.get("not_found") or [], "people": people,
        "sources": sh.sources, "claims": n_claims,
    }
    if not shard["researched"]:
        accessed = [s["accessed"] for s in sh.sources]
        shard["researched"] = max(accessed) if accessed else None
    return fit(shard)


def fit(shard: dict) -> dict:
    """Keep a shard under MAX_SHARD bytes: drop history from the end, then renovations, and say so."""
    cut = 0
    while len(json.dumps(shard, ensure_ascii=False, separators=(",", ":")).encode()) > MAX_SHARD:
        if shard["history"]:
            shard["history"].pop()
        elif shard["dates"].get("renovations"):
            shard["dates"]["renovations"].pop()
        else:
            break
        cut += 1
    if cut:
        shard["cut"] = f"{cut} items left out to keep the file small"
    return shard


def write(path: Path, obj) -> int:
    b = json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode()
    if not path.exists() or path.read_bytes() != b:
        path.write_bytes(b)
    return len(b)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--require-gate2", action="store_true", help="ship only claims gate 2 judged supported")
    a = ap.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    index = json.loads((RES / "index.json").read_text())
    subjects = json.loads((RES / "subjects.json").read_text())
    by_member = {m: s for s in subjects for m in s["members"]}
    tiers = {r["id"]: r.get("tier") for r in index}
    out_index: dict[str, dict] = {}
    sizes: dict[str, int] = {}
    stats = {"researched": 0, "members": 0, "pending": 0, "failed": 0}
    for r in index:
        bid = r["id"]
        subj = by_member.get(bid, {"subject": bid, "members": [bid], "tier": r.get("tier"), "name": r.get("name"),
                                   "address": r.get("address")})
        sid = subj["subject"]
        if sid != bid:
            sizes[bid] = write(OUT / f"{file_key(bid)}.json", {"schema": "clm.dossier.web.v1", "id": bid, "see": sid})
            out_index[bid] = {"see": sid}
            stats["members"] += 1
            continue
        vf = RES / "verified" / f"{bid}.json"
        v = json.loads(vf.read_text()) if vf.exists() else None
        if not v or v.get("status") == "failed" or not v.get("dossier"):
            st = "failed" if v and v.get("status") == "failed" else "pending"
            sizes[bid] = write(OUT / f"{file_key(bid)}.json", {"schema": "clm.dossier.web.v1", "id": bid, "status": st})
            out_index[bid] = {"t": tiers.get(bid), "st": st}
            stats[st] += 1
            continue
        pf = RES / "packets" / f"{bid}.json"
        packet = json.loads(pf.read_text()) if pf.exists() else None
        shard = merge_one(v, packet, subj, a.require_gate2)
        sizes[bid] = write(OUT / f"{file_key(bid)}.json", shard)
        body = json.dumps(shard, sort_keys=True, ensure_ascii=False).encode()
        first = re.split(r"(?<=[.!?])\s", shard["summary"].strip(), maxsplit=1)[0] if shard["summary"] else ""
        out_index[bid] = {"t": shard["tier"], "h": hashlib.sha1(body).hexdigest()[:8], "n": shard["claims"],
                          "p": bool(shard["floor_plans"]), "r": shard["review"][0],
                          "s": first if len(first) <= 90 else first[:87].rsplit(" ", 1)[0] + "…"}
        stats["researched"] += 1
    idx = {"schema": "clm.dossier.index.v1", "generated": dt.date.today().isoformat(),
           "file": "id with anything but [A-Za-z0-9._-] replaced by _, plus .json",
           "keys": {"t": "tier", "h": "content hash", "n": "claim count", "p": "has floor-plan links",
                    "r": "review: v verified, p pending", "s": "one-line summary", "st": "status when not researched",
                    "see": "the subject whose dossier this building shares"},
           "buildings": out_index}
    isz = write(OUT / "index.json", idx)
    big = {k: s for k, s in sizes.items() if s > MAX_SHARD}
    researched = sorted((s, k) for k, s in sizes.items() if out_index[k].get("h"))
    print(f"{len(index)} buildings: {stats}")
    print(f"index.json {isz / 1024:.1f} KB")
    if researched:
        ss = [s for s, _ in researched]
        print(f"researched shards: min {ss[0] / 1024:.1f} KB, median {ss[len(ss) // 2] / 1024:.1f} KB, "
              f"max {ss[-1] / 1024:.1f} KB ({researched[-1][1]}); over 60 KB: {len(big)}")
    if big:
        sys.exit(f"shards over {MAX_SHARD} bytes: {big}")


if __name__ == "__main__":
    main()
