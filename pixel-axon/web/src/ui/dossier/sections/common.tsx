// Shared by the sections (moved unchanged from ui/BuildingCard.tsx): the card's tab keys, the source chip and rows, formatting, the sparkline.
import { type ReactNode } from "react";
import { type Detail, type DetailRec, has, type SectionKey, type SourceMeta } from "../../../model/detail";

export type TabId = "overview" | "value" | "sales" | "permits" | "zoning" | "history" | "energy" | "inside" | "area" | "sources";
export const TABS: { id: TabId; label: string; keys: SectionKey[] }[] = [
  { id: "overview", label: "Overview", keys: ["overture_buildings", "structures"] },
  { id: "value", label: "Value", keys: ["opa", "assessments", "city", "pwd"] },
  { id: "sales", label: "Sales", keys: ["sales"] },
  { id: "permits", label: "Permits & safety", keys: ["permits", "certificates", "violations"] },
  { id: "zoning", label: "Zoning", keys: ["zoning"] },
  { id: "history", label: "History", keys: ["historic", "wikidata"] },
  { id: "energy", label: "Energy", keys: ["energy"] },
  { id: "inside", label: "Inside", keys: ["overture_places", "licences", "osm"] },
  { id: "area", label: "Area", keys: ["census"] },
  { id: "sources", label: "Sources", keys: [] },
];

/** Short names on the source chips. */
export const TAG: Record<string, string> = {
  model: "Lidar",
  name: "Name",
  opa: "OPA",
  assessments: "OPA",
  sales: "Records",
  permits: "L&I",
  violations: "L&I",
  zoning: "Zoning",
  historic: "Register",
  energy: "Benchmark",
  osm: "OSM",
  wikidata: "Wikidata",
  licences: "L&I",
  certificates: "L&I",
  city: "City",
  pwd: "PWD",
  census: "ACS",
  overture_places: "Overture",
  overture_buildings: "Overture",
  structures: "FEMA",
  checks: "Checked",
};

export const NAME_HOW: Record<string, string> = {
  "wd-osm": "Wikidata label; the item is tagged on the OpenStreetMap building",
  "wd-point": "Wikidata label; the item's point is inside the footprint",
  osm: "OpenStreetMap name of the building outline",
  model: "The model's name (City footprint name, else OSM)",
};
export const SRC_NAME: Record<string, string> = { wikidata: "Wikidata", osm: "OpenStreetMap", model: "City (model)" };

// ---- formatting ----
export const num = (n: number, d = 0) => n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 });
export const usd = (n: number) => "$" + num(Math.round(n));
export const usdShort = (n: number) =>
  n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : usd(n);
export const ftOf = (m: number) => num(m * 3.28084);
export const m2 = (sqft: number) => num(sqft * 0.09290304);
export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function day(s?: string | null): string {
  if (!s) return "";
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(s);
  if (!m) return s;
  const [, y, mo, d] = m;
  if (!mo) return y;
  const mon = MONTHS[Number(mo) - 1] ?? mo;
  return d ? `${mon} ${Number(d)}, ${y}` : `${mon} ${y}`;
}
export const pct = (x: number) => `${x > 0 ? "+" : ""}${num(x, 1)}%`;

// ---- the source chip and rows ----
export type Ctx = { d: Detail | null; go: (k: string) => void };

export function srcTitle(s: SourceMeta | undefined, field?: string, extra?: string): string {
  if (!s) return extra ?? "";
  const f = field ? (s.fields?.[field] ?? s.tract_fields?.[field]) : undefined;
  const lines = [
    f?.label ? `${f.label}${f.unit ? ` (${f.unit})` : ""}` : null,
    f?.note ?? null,
    extra ?? null,
    `Source: ${s.name}`,
    s.vintage ? `Vintage: ${s.vintage}` : null,
    s.licence ? `Licence: ${s.licence}` : null,
  ];
  return lines.filter(Boolean).join("\n");
}

export function Chip({ c, k, f, extra, kind, tag }: { c: Ctx; k: string; f?: string; extra?: string; kind?: "derived" | "reported" | "estimate"; tag?: string }) {
  const s = c.d?.sources[k];
  const label = tag ?? TAG[k] ?? k;
  return (
    <button
      type="button"
      className={"bc-chip" + (kind ? ` ${kind}` : "")}
      title={(kind === "derived" ? "Derived (computed from the source values).\n" : kind === "estimate" ? "Estimated.\n" : "") + srcTitle(s, f, extra) + "\n(Click: all sources)"}
      aria-label={`How we know: ${s?.title ?? label}`}
      onClick={() => c.go(k)}
    >
      {kind === "derived" ? "calc · " : kind === "estimate" ? "est · " : ""}
      {label}
    </button>
  );
}

export type RowProps = { label: string; children?: ReactNode; c: Ctx; k: string; f?: string; extra?: string; kind?: "derived" | "reported" | "estimate"; miss?: string | false; tag?: string };
export function Row({ label, children, c, k, f, extra, kind, miss, tag }: RowProps) {
  const empty = children == null || children === "" || children === false;
  return (
    <div className="bc-row">
      <dt>{label}</dt>
      <dd className={empty ? "nd" : undefined}>{empty ? miss || "not recorded" : children}</dd>
      <Chip c={c} k={k} f={f} extra={extra} kind={kind} tag={tag} />
    </div>
  );
}

export function Missing({ why, k, c }: { why?: string; k: string; c: Ctx }) {
  return (
    <p className="bc-miss">
      <span>{why ?? `Nothing on record in ${c.d?.sources[k]?.title ?? k}.`}</span> <Chip c={c} k={k} />
    </p>
  );
}

export function H({ children }: { children: ReactNode }) {
  return <h3 className="bc-h">{children}</h3>;
}

// ---- sparkline (SVG, no chart library) ----
export function Spark({ years, values, fmt, label, domain }: { years: number[]; values: (number | null)[]; fmt: (n: number) => string; label: string; domain?: [number, number] }) {
  const W = 300;
  const Hh = 52;
  const pad = 4;
  const vs = values.filter((v): v is number => v != null);
  if (vs.length < 2) return null;
  const lo = domain ? domain[0] : Math.min(...vs);
  const hi = domain ? domain[1] : Math.max(...vs);
  const span = hi - lo || 1;
  const x = (i: number) => pad + (i * (W - 2 * pad)) / Math.max(1, years.length - 1);
  const y = (v: number) => Hh - pad - ((v - lo) / span) * (Hh - 2 * pad);
  const segs: string[] = [];
  let cur: string[] = [];
  values.forEach((v, i) => {
    if (v == null) {
      if (cur.length) segs.push(cur.join(" "));
      cur = [];
    } else cur.push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  });
  if (cur.length) segs.push(cur.join(" "));
  let li = values.length - 1;
  while (li > 0 && values[li] == null) li--;
  let fi = 0;
  while (fi < values.length - 1 && values[fi] == null) fi++;
  const first = values[fi] as number;
  const last = values[li] as number;
  return (
    <figure className="bc-spark">
      <svg viewBox={`0 0 ${W} ${Hh}`} preserveAspectRatio="none" role="img" aria-label={`${label}: ${years[fi]} ${fmt(first)}, ${years[li]} ${fmt(last)}`}>
        {segs.map((p, i) => (
          <polyline key={i} points={p} vectorEffect="non-scaling-stroke" />
        ))}
        {values.map((v, i) =>
          v == null ? null : (
            <circle key={i} cx={x(i)} cy={y(v)} r={i === li ? 3 : 1.6} className={i === li ? "end" : undefined} vectorEffect="non-scaling-stroke">
              <title>{`${years[i]}: ${fmt(v)}`}</title>
            </circle>
          ),
        )}
      </svg>
      <figcaption>
        <span>
          {years[fi]} · <b>{fmt(first)}</b>
        </span>
        <span>
          {years[li]} · <b>{fmt(last)}</b>
        </span>
      </figcaption>
    </figure>
  );
}

export function seriesOf(obj?: Record<string, number>): { years: number[]; values: (number | null)[] } | null {
  if (!obj) return null;
  const ys = Object.keys(obj).map(Number).sort((a, b) => a - b);
  if (ys.length < 2) return null;
  const years: number[] = [];
  const values: (number | null)[] = [];
  for (let y = ys[0]; y <= ys[ys.length - 1]; y++) {
    years.push(y);
    values.push(obj[String(y)] ?? null);
  }
  return { years, values };
}

/** Wikidata's built (else opened) year, when the item is matched on the building itself (OSM tag or point). */
export function wdBuilt(r?: DetailRec): number | undefined {
  const w = has(r, "wikidata");
  if (!w || (w.match !== "osm" && w.match !== "point")) return undefined;
  return w.built_year ?? w.opened_year;
}
