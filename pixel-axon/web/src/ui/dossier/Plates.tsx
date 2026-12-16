// Schematic floor plates (model3d/floors.py -> floors.json): the model's own levels stacked, one plate per run of
// storeys with the same outline, a floor ruler to pick one, and the estimated core (6+ storeys) drawn dashed.
// Modelled and labelled so (methods floor-plates and floor-core-estimate); never a real plan.
import { useMemo, useState } from "react";
import { MethodBadge } from "../MethodBadge";
import { num } from "./sections/common";
import type { FloorsRec, Ring } from "./research";

const ordinal = (k: number) => (k === 0 ? "Ground" : `${k + 1}`);
const range = (a: number, b: number) => (a === b ? `Storey ${ordinal(a)}` : `Storeys ${ordinal(a)}–${b + 1}`);

/** A ring as [x, z] pairs: floors.py writes flat [x0, z0, x1, z1, ...] (decimetres); pairs are read too. */
function pts(ring: Ring | number[]): [number, number][] {
  if (!Array.isArray(ring) || !ring.length) return [];
  if (typeof ring[0] === "number") {
    const f = ring as number[];
    const out: [number, number][] = [];
    for (let i = 0; i + 1 < f.length; i += 2) out.push([f[i], f[i + 1]]);
    return out;
  }
  return (ring as unknown[]).filter((p): p is [number, number] => Array.isArray(p) && p.length >= 2);
}

function pathOf(polys: Ring[][]): string {
  return (polys ?? [])
    .flatMap((p) => p.map((ring) => pts(ring).map(([x, z], i) => `${i ? "L" : "M"}${(x / 10).toFixed(1)} ${(z / 10).toFixed(1)}`).join(" ") + "Z"))
    .join(" ");
}

function bounds(polys: Ring[][]) {
  let x0 = Infinity,
    z0 = Infinity,
    x1 = -Infinity,
    z1 = -Infinity;
  for (const p of polys ?? [])
    for (const ring of p)
      for (const [x, z] of pts(ring)) {
        x0 = Math.min(x0, x / 10);
        x1 = Math.max(x1, x / 10);
        z0 = Math.min(z0, z / 10);
        z1 = Math.max(z1, z / 10);
      }
  return { x0, z0, x1, z1 };
}

const nice = (m: number) => [1, 2, 5, 10, 20, 25, 50, 100].find((s) => s >= m) ?? 100;

export function Plates({ f }: { f: FloorsRec }) {
  const plates = f.plates ?? [];
  const typical = useMemo(() => plates.reduce((best, p, i) => (p.to - p.from > plates[best].to - plates[best].from ? i : best), 0), [plates]);
  const [sel, setSel] = useState(typical);
  const all = useMemo(() => bounds(plates.flatMap((p) => p.poly)), [plates]);
  if (!plates.length) return <p className="bc-miss">{f.note ?? f.flags?.[0] ?? "No plate in the model for this building."}</p>;
  const p = plates[Math.min(sel, plates.length - 1)];
  const coreOn = !!f.core && sel >= 0 && p.from <= f.core.storeys[1] && p.to >= f.core.storeys[0];
  const w = all.x1 - all.x0 || 1;
  const h = all.z1 - all.z0 || 1;
  const pad = Math.max(w, h) * 0.06;
  const bar = nice(Math.max(w, h) / 4);
  const storeys = f.storeys ?? plates[plates.length - 1].to + 1;
  return (
    <div className="plates">
      <div className="plates-head">
        <span className="plates-tag">Schematic plates</span>
        <MethodBadge id="floor-plates" />
      </div>
      <div className="plates-view">
        <ol className="ruler" aria-label="Floor ruler: pick a run of storeys">
          {[...plates]
            .map((q, i) => [q, i] as const)
            .reverse()
            .map(([q, i]) => (
              <li key={i} style={{ flexGrow: q.to - q.from + 1 }}>
                <button type="button" aria-pressed={i === sel} onClick={() => setSel(i)} title={`${range(q.from, q.to)} · ${num(q.area_m2)} m² each`}>
                  <span className="sr-only">{range(q.from, q.to)}</span>
                </button>
              </li>
            ))}
        </ol>
        <figure className="plan">
          <svg viewBox={`${all.x0 - pad} ${all.z0 - pad} ${w + 2 * pad} ${h + 2 * pad}`} role="img" aria-label={`${range(p.from, p.to)}: plate of ${num(p.area_m2)} m², schematic`}>
            <path d={pathOf(plates[typical].poly)} className="plan-ghost" fillRule="evenodd" />
            <path d={pathOf(p.poly)} className="plan-plate" fillRule="evenodd" vectorEffect="non-scaling-stroke" />
            {coreOn && f.core && <path d={pathOf(f.core.poly)} className="plan-core" vectorEffect="non-scaling-stroke" />}
            <line x1={all.x0} x2={all.x0 + bar} y1={all.z1 + pad * 0.55} y2={all.z1 + pad * 0.55} className="plan-scale" vectorEffect="non-scaling-stroke" />
          </svg>
          <figcaption>
            <b>{range(p.from, p.to)}</b> · {num(p.area_m2)} m² ({num(p.area_m2 / 0.09290304)} ft²) each · north up · bar {bar} m
          </figcaption>
        </figure>
      </div>
      <dl className="bc-rows">
        <div className="bc-row">
          <dt>Storeys</dt>
          <dd>
            {storeys}
            {f.storeys_source ? ` (${f.storeys_source})` : ""}
            {f.ftf_m ? ` · ${num(f.ftf_m, 1)} m floor to floor` : ""}
          </dd>
          <span className="bc-chip estimate" title="Floor to floor = height ÷ storeys">calc</span>
        </div>
        {f.gfa_est_m2 != null && (
          <div className="bc-row">
            <dt>Floor area, est.</dt>
            <dd>
              {num(f.gfa_est_m2)} m² · {num(f.gfa_est_sqft ?? f.gfa_est_m2 / 0.09290304)} ft²
            </dd>
            <span className="bc-chip estimate" title="Sum of the plates over the storeys (floor-plates method, not yet approved)">
              est
            </span>
          </div>
        )}
        {f.reported?.map((r) => (
          <div className="bc-row" key={r.what}>
            <dt>Estimate vs</dt>
            <dd>
              {r.what}: {num(r.m2)} m²{r.diff_pct != null ? ` · estimate ${r.diff_pct > 0 ? "+" : ""}${num(r.diff_pct, 1)}%` : ""}
              {r.shared_parcels ? ` (shares ${r.shared_parcels} parcels)` : r.shared_property ? " (shared property)" : ""}
            </dd>
            <span className="bc-chip derived">calc</span>
          </div>
        ))}
      </dl>
      {f.core && (
        <p className="bc-note">
          Dashed: estimated core, {num(f.core.area_m2)} m² ({Math.round(f.core.share * 100)}% of the plate for {f.core.use}), {f.core.label}. <MethodBadge id="floor-core-estimate" />
        </p>
      )}
      {f.flags?.map((x) => (
        <p key={x} className="bc-note bc-hot">
          {x}
        </p>
      ))}
    </div>
  );
}
