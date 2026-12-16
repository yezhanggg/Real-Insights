"""The owner's spot check (update plan B6, gate 3): a local HTML sheet.

    /opt/anaconda3/envs/geospatial/bin/python research/review.py [--n 30] [--seed 1215]

Writes data/<site>/research/review.html (git-ignored): 30 random verified buildings with every kept claim (quote,
link, gate 2 state) and every removed claim with its reason, plus the summaries of all tier A buildings. Each claim
has "correct / wrong / privacy" buttons; the marks stay in the browser (localStorage) and "Download marks" saves them
as review_marks.json, which can be turned into gate 2 judgments (key, verdict).
"""

from __future__ import annotations

import argparse
import html
import json
import os
import random
from pathlib import Path

SITE = os.environ.get("SITE", "center-city")
ROOT = Path(__file__).resolve().parents[1]
RES = ROOT / "data" / SITE / "research"

import sys  # noqa: E402

sys.path.insert(0, str(Path(__file__).resolve().parent))
from verify import claims_of  # noqa: E402

CSS = """
body{font:14px/1.45 'DM Sans',system-ui,sans-serif;margin:0;color:#1f2937;background:#fff}
header{position:sticky;top:0;background:#fff;border-bottom:1px solid #e5e7eb;padding:12px 24px;display:flex;gap:16px;
align-items:center;z-index:2}
h1{font:600 18px 'Space Grotesk',system-ui,sans-serif;margin:0}
main{max-width:1100px;margin:0 auto;padding:12px 24px 80px}
h2{font:600 16px 'Space Grotesk',system-ui,sans-serif;margin:28px 0 4px}
.meta{color:#6b7280;font-size:12px}
.summary{background:#f5f3ff;border-left:3px solid #7c3aed;padding:8px 12px;margin:8px 0}
table{border-collapse:collapse;width:100%;margin-top:8px}
td,th{border-top:1px solid #f3f4f6;padding:6px 8px;vertical-align:top;text-align:left}
th{font-weight:600;font-size:12px;color:#6b7280}
.q{font-style:italic;color:#374151}
.rej{color:#9ca3af}.rej .why{color:#b91c1c;font-style:normal}
.flags{color:#b45309;font-size:12px}
button{border:1px solid #d1d5db;background:#fff;border-radius:6px;padding:2px 8px;margin:1px;cursor:pointer;font:inherit;font-size:12px}
button.on[data-v=correct]{background:#dcfce7;border-color:#16a34a}
button.on[data-v=wrong]{background:#fee2e2;border-color:#dc2626}
button.on[data-v=privacy]{background:#fef3c7;border-color:#d97706}
a{color:#6d28d9}
.count{margin-left:auto;color:#6b7280}
"""

JS = """
const KEY='clm-review-marks';
const marks=JSON.parse(localStorage.getItem(KEY)||'{}');
function paint(){document.querySelectorAll('[data-k]').forEach(r=>{r.querySelectorAll('button').forEach(b=>
 b.classList.toggle('on',marks[r.dataset.k]===b.dataset.v))});
 document.getElementById('count').textContent=Object.keys(marks).length+' marked';}
document.addEventListener('click',e=>{const b=e.target.closest('button[data-v]');if(!b)return;
 const k=b.closest('[data-k]').dataset.k;marks[k]=marks[k]===b.dataset.v?undefined:b.dataset.v;
 if(!marks[k])delete marks[k];localStorage.setItem(KEY,JSON.stringify(marks));paint();});
document.getElementById('dl').onclick=()=>{const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([JSON.stringify(marks,null,1)],{type:'application/json'}));
 a.download='review_marks.json';a.click();};
paint();
"""

e = html.escape


def buttons() -> str:
    return "".join(f'<button data-v="{v}">{v}</button>' for v in ("correct", "wrong", "privacy"))


def building(v: dict, packet: dict | None) -> str:
    d = v["dossier"] or {}
    idn = (packet or {}).get("identity", {})
    title = idn.get("name") or idn.get("address") or v["id"]
    out = [f'<h2>{e(title)} <span class="meta">{e(v["id"])} &middot; tier {e(str(v.get("tier")))} &middot; '
           f'{e(idn.get("address") or "")} &middot; {e(v["status"])}</span></h2>']
    if d.get("summary"):
        out.append(f'<div class="summary" data-k="{e(v["id"])}:summary">{e(d["summary"])}<br>{buttons()}</div>')
    queue = {q["key"]: q for q in v.get("queue", [])}
    rows = []
    for path, kind, statement, srcs, _ in claims_of(d):
        c = next((c for c in v["claims"] if c["path"] == path and c["status"] == "kept"), None)
        if not c:
            continue
        q = queue.get(c["key"], {})
        src = "<br>".join(f'<span class="q">&ldquo;{e(s["quote"])}&rdquo;</span> &mdash; '
                          f'<a href="{e(s["url"])}" target="_blank" rel="noopener">{e(s["publisher"])}</a> '
                          f'({e(s["confidence"])})' for s in srcs)
        flags = "".join(f'<div class="flags">{e(f)}</div>' for f in q.get("flags", []))
        g2 = c.get("gate2") or "pending"
        rows.append(f'<tr data-k="{e(c["key"])}"><td>{e(kind)}</td><td>{e(statement)}{flags}</td><td>{src}</td>'
                    f'<td>{e(g2)}</td><td>{buttons()}</td></tr>')
    for r in v.get("rejected", []):
        why = "; ".join(f'{x["reason"]}: {x.get("detail") or ""}' for x in r["reasons"])
        rows.append(f'<tr class="rej"><td>{e(r["kind"])}</td><td>{e(r["statement"])}<div class="why">removed: '
                    f'{e(why)}</div></td><td>{"<br>".join(e(u) for u in r["urls"])}</td><td>removed</td><td></td></tr>')
    if rows:
        out.append("<table><tr><th>kind</th><th>claim</th><th>source</th><th>gate 2</th><th>owner</th></tr>"
                   + "".join(rows) + "</table>")
    else:
        out.append('<p class="meta">No claims: the agent found nothing it could tie to this building.</p>')
    return "\n".join(out)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=30)
    ap.add_argument("--seed", type=int, default=1215)
    a = ap.parse_args()
    vs = []
    for f in sorted((RES / "verified").glob("*.json")):
        if " " in f.stem:
            continue
        v = json.loads(f.read_text())
        if v.get("dossier"):
            vs.append(v)
    packets = {}
    for v in vs:
        pf = RES / "packets" / f"{v['id']}.json"
        packets[v["id"]] = json.loads(pf.read_text()) if pf.exists() else None
    rnd = random.Random(a.seed)
    sample = rnd.sample(vs, min(a.n, len(vs)))
    tier_a = [v for v in vs if v.get("tier") == "A"]
    parts = [f"<!DOCTYPE html><html lang=en><head><meta charset=utf-8><title>CLM dossier spot check</title>"
             f"<style>{CSS}</style></head><body><header><h1>CLM dossier spot check</h1>"
             f'<span class="meta">{len(sample)} random of {len(vs)} verified &middot; seed {a.seed} &middot; '
             f'{len(tier_a)} tier A summaries below</span><span class="count" id="count"></span>'
             f'<button id="dl">Download marks</button></header><main>',
             "<p class=meta>Check each kept claim against its source: is it correct, about this building, and free "
             "of private people? Removed claims are listed grey with the reason, for a look at what gate 1 threw away.</p>"]
    parts += [building(v, packets[v["id"]]) for v in sample]
    parts.append('<h2 style="margin-top:48px">All tier A summaries</h2><table>')
    for v in sorted(tier_a, key=lambda v: (packets[v["id"]] or {}).get("identity", {}).get("name") or v["id"]):
        idn = (packets[v["id"]] or {}).get("identity", {})
        parts.append(f'<tr data-k="{e(v["id"])}:summary"><td><b>{e(idn.get("name") or idn.get("address") or v["id"])}</b>'
                     f'<div class=meta>{e(v["id"])}</div></td><td>{e(v["dossier"].get("summary") or "")}</td>'
                     f'<td>{buttons()}</td></tr>')
    parts.append(f"</table></main><script>{JS}</script></body></html>")
    out = RES / "review.html"
    out.write_text("\n".join(parts))
    print(f"wrote {out} ({len(sample)} buildings, {len(tier_a)} tier A summaries)")


if __name__ == "__main__":
    main()
