// The pinned building's card: the few rows from buildings.json at once, then everything model3d/enrich.py merged
// (buildings_detail.json, fetched the first time a building is pinned). Rule 1: every value carries a source chip
// ("how we know": its source, vintage, licence and what the field means; a click opens the Sources tab), missing
// values say why, derived values say so. No owner names anywhere (the file holds none). Most of each section comes
// from the second file (buildings_detail_more.json), fetched the first time a building is pinned; values the
// cross-source checks corrected show the checked value with the replaced one and the evidence.
import { footprintWords, tidyUse as tidy } from "../model/format";
import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import {
  type Detail,
  type DetailRec,
  type Est,
  fixOf,
  has,
  mainUse,
  type SectionKey,
  type SourceMeta,
  term,
  type ZoningRule,
  useDetail,
  useDetailMore,
} from "../model/detail";
import type { BuildingInfo } from "../model/info";
import "./building-card.css";

type TabId = "overview" | "value" | "sales" | "permits" | "zoning" | "history" | "energy" | "inside" | "area" | "sources";
const TABS: { id: TabId; label: string; keys: SectionKey[] }[] = [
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
const TAG: Record<string, string> = {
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

const NAME_HOW: Record<string, string> = {
  "wd-osm": "Wikidata label; the item is tagged on the OpenStreetMap building",
  "wd-point": "Wikidata label; the item's point is inside the footprint",
  osm: "OpenStreetMap name of the building outline",
  model: "The model's name (City footprint name, else OSM)",
};
const SRC_NAME: Record<string, string> = { wikidata: "Wikidata", osm: "OpenStreetMap", model: "City (model)" };

// ---- formatting ----
const num = (n: number, d = 0) => n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 });
const usd = (n: number) => "$" + num(Math.round(n));
const usdShort = (n: number) =>
  n >= 1e9 ? `$${(n / 1e9).toFixed(2)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${Math.round(n / 1e3)}K` : usd(n);
const ftOf = (m: number) => num(m * 3.28084);
const m2 = (sqft: number) => num(sqft * 0.09290304);
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function day(s?: string | null): string {
  if (!s) return "";
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(s);
  if (!m) return s;
  const [, y, mo, d] = m;
  if (!mo) return y;
  const mon = MONTHS[Number(mo) - 1] ?? mo;
  return d ? `${mon} ${Number(d)}, ${y}` : `${mon} ${y}`;
}
const pct = (x: number) => `${x > 0 ? "+" : ""}${num(x, 1)}%`;

// ---- the source chip and rows ----
type Ctx = { d: Detail | null; go: (k: string) => void };

function srcTitle(s: SourceMeta | undefined, field?: string, extra?: string): string {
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

function Chip({ c, k, f, extra, kind, tag }: { c: Ctx; k: string; f?: string; extra?: string; kind?: "derived" | "reported" | "estimate"; tag?: string }) {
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

type RowProps = { label: string; children?: ReactNode; c: Ctx; k: string; f?: string; extra?: string; kind?: "derived" | "reported" | "estimate"; miss?: string | false; tag?: string };
function Row({ label, children, c, k, f, extra, kind, miss, tag }: RowProps) {
  const empty = children == null || children === "" || children === false;
  return (
    <div className="bc-row">
      <dt>{label}</dt>
      <dd className={empty ? "nd" : undefined}>{empty ? miss || "not recorded" : children}</dd>
      <Chip c={c} k={k} f={f} extra={extra} kind={kind} tag={tag} />
    </div>
  );
}

function Missing({ why, k, c }: { why?: string; k: string; c: Ctx }) {
  return (
    <p className="bc-miss">
      <span>{why ?? `Nothing on record in ${c.d?.sources[k]?.title ?? k}.`}</span> <Chip c={c} k={k} />
    </p>
  );
}

function H({ children }: { children: ReactNode }) {
  return <h3 className="bc-h">{children}</h3>;
}

// ---- sparkline (SVG, no chart library) ----
function Spark({ years, values, fmt, label, domain }: { years: number[]; values: (number | null)[]; fmt: (n: number) => string; label: string; domain?: [number, number] }) {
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

function seriesOf(obj?: Record<string, number>): { years: number[]; values: (number | null)[] } | null {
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
function wdBuilt(r?: DetailRec): number | undefined {
  const w = has(r, "wikidata");
  if (!w || (w.match !== "osm" && w.match !== "point")) return undefined;
  return w.built_year ?? w.opened_year;
}

// ---- the tabs' contents ----
function Overview({ r, b, c, rows, more }: { r?: DetailRec; b?: BuildingInfo; c: Ctx; rows: [string, string][]; more: boolean }) {
  if (!r || !c.d) {
    // the instant rows (buildings.json) while the detail loads
    return (
      <dl className="bc-rows">
        {rows.map(([k, v]) => (
          <div className="bc-row" key={k}>
            <dt>{k}</dt>
            <dd className={v === "not recorded" ? "nd" : undefined}>{v}</dd>
          </div>
        ))}
        {b?.source && <p className="bc-foot">{b.source}</p>}
      </dl>
    );
  }
  const d = c.d;
  const opa = has(r, "opa");
  const osm = has(r, "osm");
  const z = has(r, "zoning");
  const h = b?.height_m;
  const other = r.name.other ?? [];
  const fh = fixOf(r, "height_m");
  const fs = fixOf(r, "stories");
  const fy = fixOf(r, "year_built");
  const fa = fixOf(r, "address");
  return (
    <>
    <dl className="bc-rows">
      {b?.address && (
        <Row label="Address" c={c} k="model" tag={b.footprint ? "OSM" : "City"}
          extra={b.footprint ? "Address from the OpenStreetMap building the outline comes from (addr:* tags)." : "Address from the City's footprint and OPA records, as the model holds it (buildings.json)."}>
          {b.address}
        </Row>
      )}
      <FootprintRows b={b} c={c} />
      {!b?.address && fa && <Row label="Address" c={c} k="checks" f="address" extra={fa[2]}>{String(fa[0])}</Row>}
      {fh && (
        <Row label="Height" c={c} k="checks" f="height_m" extra={`From ${fh[1]}: ${fh[2]}`}>
          {`${num(Number(fh[0]), 1)} m · ${ftOf(Number(fh[0]))} ft (checked)`}
        </Row>
      )}
      <Row label={fh ? "Lidar height" : "Height"} c={c} k="model" f="height_m">
        {h != null && h > 0 ? `${num(h, h < 100 ? 1 : 0)} m · ${ftOf(h)} ft` : null}
      </Row>
      {osm?.height != null && (
        <Row label="OSM height" c={c} k="osm" f="height" extra="Mapped in OSM; may describe a whole complex. The model's height is the lidar one above.">
          {`${num(osm.height, 1)} m · ${ftOf(osm.height)} ft`}
        </Row>
      )}
      {fs && (
        <Row label="Stories" c={c} k="checks" f="stories" extra={`From ${fs[1]}: ${fs[2]}`}>
          {`${fs[0]} (checked; OPA says ${opa?.stories ?? "?"})`}
        </Row>
      )}
      {!fs && (
        <Row label="Stories" c={c} k="opa" f="stories" miss={r.opa?._m}>
          {opa?.stories ? String(opa.stories) : null}
        </Row>
      )}
      {osm?.building_levels != null && (
        <Row label="OSM floors" c={c} k="osm" f="building_levels">
          {String(osm.building_levels)}
        </Row>
      )}
      {fy && (
        <Row label="Built" c={c} k="checks" f="year_built" extra={`From ${fy[1]}: ${fy[2]}`}>
          {`${fy[0]} (checked)`}
        </Row>
      )}
      <Row label={fy ? "Built (OPA)" : "Built"} c={c} k="opa" f="year_built" kind={opa?.year_built_estimated ? "estimate" : undefined} miss={r.opa?._m}>
        {opa?.year_built ? `${opa.year_built}${opa.year_built_estimated ? " (estimated)" : ""}` : null}
      </Row>
      {wdBuilt(r) && wdBuilt(r) !== opa?.year_built && (
        <Row label="Built (Wikidata)" c={c} k="wikidata" f="built_year">
          {String(wdBuilt(r))}
        </Row>
      )}
      <Row label="Use" c={c} k="opa" f="use" miss={r.opa?._m} extra={opa?.use_value_share != null ? `${num(opa.use_value_share * 100)}% of the market value is in this use.` : undefined}>
        {tidy(mainUse(d, opa)) ?? null}
      </Row>
      {opa?.use_conflict && (
        <Row label="Note" c={c} k="opa" f="use_conflict">
          <span className="bc-hot">{opa.use_conflict}</span>
        </Row>
      )}
      <Row label="Floor area" c={c} k="opa" f="livable_area_sqft" miss={r.opa?._m}>
        {opa?.livable_area_sqft ? `${num(opa.livable_area_sqft)} ft² · ${m2(opa.livable_area_sqft)} m²` : null}
      </Row>
      <Row label="Market value" c={c} k="opa" f="market_value" miss={r.opa?._m}>
        {opa?.market_value != null ? usd(opa.market_value) : null}
      </Row>
      <Row label="Zoning" c={c} k="zoning" f="zoning" miss={r.zoning?._m}>
        {z?.zoning ? `${z.zoning} · ${d.zoning_rules[z.zoning]?.name ?? z.zoning_name ?? ""}` : null}
      </Row>
      {other.length > 0 && (
        <Row label="Also called" c={c} k="name" f="v" extra={other.map(([n, s]) => `${n}: ${SRC_NAME[s] ?? s}`).join("\n")}>
          {other.map(([n]) => n).join(" · ")}
        </Row>
      )}
    </dl>
    {more && <CrossCheck r={r} c={c} />}
    </>
  );
}

/** Where the outline came from, for a building the City footprints miss or a City footprint edited from the lidar. */
function FootprintRows({ b, c }: { b?: BuildingInfo; c: Ctx }) {
  if (!b?.footprint && !b?.footprint_note) return null;
  return (
    <>
      {b.footprint && (
        <Row label="Footprint" c={c} k="model" f="footprint" kind={b.footprint === "lidar" ? "derived" : undefined}
          tag={b.footprint === "overture" ? "Overture" : b.footprint === "osm" ? "OSM" : "lidar"}
          extra={[b.footprint_ref, b.footprint_vintage ? `Vintage: ${b.footprint_vintage}` : null].filter(Boolean).join("\n")}>
          {footprintWords(b)}
        </Row>
      )}
      {b.part_of != null && (
        <Row label="Part of" c={c} k="model" f="footprint" extra="The City footprint this outline continues: an edge or a court of the same building that the City outline leaves out.">
          {c.d?.buildings[b.part_of]?.name?.v?.trim() || b.part_of_name || `building ${b.part_of + 1}`}
        </Row>
      )}
      {b.footprint_note && (
        <Row label="Footprint" c={c} k="model" f="footprint_note" kind="derived" tag="City + lidar">
          {b.footprint_note.charAt(0).toUpperCase() + b.footprint_note.slice(1)}
        </Row>
      )}
    </>
  );
}

const signed = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : "±"}${num(Math.abs(x), 1)} m`;

/** Other datasets' outline of the same building, against the model's lidar height. */
function CrossCheck({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const ob = has(r, "overture_buildings");
  const st = has(r, "structures");
  const cs = r.checks?.c ?? [];
  return (
    <>
      <H>Cross-check</H>
      <dl className="bc-rows">
      {cs.map(([kind, text], i) => (
        <Row key={i} label={i === 0 ? "Disagree" : ""} c={c} k="checks" f="c" extra={`Kind: ${kind}`}>
          {text}
        </Row>
      ))}
      <Row label="Overture" c={c} k="overture_buildings" f="height" miss={r.overture_buildings?._m}
        extra={ob ? `Outline from ${term(d, ob.source) ?? "?"}${ob.height_source ? `; height from ${term(d, ob.height_source)}` : ""}; ${num((ob.overlap ?? 0) * 100)}% overlap.` : undefined}>
        {ob ? [ob.height != null ? `${num(ob.height, 1)} m (${signed(ob.height_diff ?? 0)} vs lidar)` : "no height", ob.num_floors ? `${ob.num_floors} floors` : null, term(d, ob.subtype)].filter(Boolean).join(" · ") : null}
      </Row>
      <Row label="FEMA type" c={c} k="structures" f="occ_cls" miss={r.structures?._m}
        extra={st ? `USA Structures outline (${term(d, st.source) ?? "?"}, imagery ${day(st.image_date)}); ${num((st.overlap ?? 0) * 100)}% overlap.${st.height != null ? ` Height ${num(st.height, 1)} m (${signed(st.height_diff ?? 0)} vs lidar).` : ""}` : undefined}>
        {st ? [term(d, st.occ_cls), term(d, st.prim_occ)].filter(Boolean).join(" · ") : null}
      </Row>
      </dl>
    </>
  );
}

function Value({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const opa = has(r, "opa");
  const a = has(r, "assessments");
  const series = a?.market_value_by_year;
  return (
    <>
      <H>Assessment · OPA</H>
      {opa ? (
        <dl className="bc-rows">
          <Row label="Market value" c={c} k="opa" f="market_value">{opa.market_value != null ? usd(opa.market_value) : null}</Row>
          <Row label="Taxable" c={c} k="opa" f="taxable_value">{opa.taxable_value != null ? usd(opa.taxable_value) : null}</Row>
          <Row label="Exempt" c={c} k="opa" f="exempt_value">{opa.exempt_value != null ? usd(opa.exempt_value) : null}</Row>
          <Row label="Per m² floor" c={c} k="opa" f="market_value_per_m2" kind="derived">{opa.market_value_per_m2 ? `${usd(opa.market_value_per_m2)} /m²` : null}</Row>
          <Row label="Lot area" c={c} k="opa" f="land_area_sqft">{opa.land_area_sqft ? `${num(opa.land_area_sqft)} ft² · ${m2(opa.land_area_sqft)} m²` : null}</Row>
          <Row label="Category" c={c} k="opa" f="category" extra={opa.category_mix?.map(([k, n]) => `${k}: ${n}`).join("\n")}>
            {tidy(term(d, opa.category))}
            {opa.category_mix ? ` (+${opa.category_mix.length - 1} more)` : ""}
          </Row>
          <Row label="Condition" c={c} k="opa" f="exterior_condition_label">
            {term(d, opa.exterior_condition_label) ? `outside ${term(d, opa.exterior_condition_label)?.toLowerCase()}, inside ${term(d, opa.interior_condition_label)?.toLowerCase() ?? "not recorded"}` : null}
          </Row>
          <Row label="Grade" c={c} k="opa" f="quality_grade">{term(d, opa.quality_grade)}</Row>
          <Row label="Records" c={c} k="opa" f="records">{opa.records != null ? `${num(opa.records)} OPA account${opa.records === 1 ? "" : "s"}` : null}</Row>
          <Row label="Parcel" c={c} k="opa" f="main_parcel">
            {opa.main_parcel ? (
              <a href={`https://property.phila.gov/?p=${opa.main_parcel}`} target="_blank" rel="noreferrer">
                {opa.main_parcel}
              </a>
            ) : null}
          </Row>
        </dl>
      ) : (
        <Missing why={r.opa?._m} k="opa" c={c} />
      )}
      <H>Value over time</H>
      {a && series && series.length > 2 ? (
        <>
          <Spark
            years={series.slice(1).map((_, i) => (series[0] as number) + i)}
            values={series.slice(1)}
            fmt={usdShort}
            label="Assessed market value by tax year"
          />
          <dl className="bc-rows">
            {a.change_pct_total != null && (
              <Row label="Change" c={c} k="assessments" f="change_pct_total" kind="derived">
                {`${pct(a.change_pct_total)} since ${series[0]}`}
              </Row>
            )}
            {a.change_pct_5y != null && (
              <Row label="Last 5 years" c={c} k="assessments" f="change_pct_5y" kind="derived">
                {pct(a.change_pct_5y)}
              </Row>
            )}
            {a.parcels_shared ? (
              <Row label="Note" c={c} k="assessments" f="parcels_shared">
                {`${a.parcels_shared} parcel${a.parcels_shared === 1 ? " is" : "s are"} shared with another building, summed in full here; the current value above is OPA's.`}
              </Row>
            ) : null}
          </dl>
        </>
      ) : (
        <Missing why={r.assessments?._m ?? "Not enough tax years with a value to draw a history."} k="assessments" c={c} />
      )}
      <PublicStatus r={r} c={c} />
      <Stormwater r={r} c={c} />
    </>
  );
}

function PublicStatus({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const ct = has(r, "city");
  return (
    <>
      <H>Public ownership · City</H>
      {ct ? (
        <dl className="bc-rows">
          <Row label="Public owner" c={c} k="city" f="public_owner" extra={ct.public_records ? `${ct.public_records} of ${ct.records ?? "?"} OPA records` : undefined}
            miss={ct.records ? `no public body among the owners of ${num(ct.records)} OPA record${ct.records === 1 ? "" : "s"} (other owners are never named)` : undefined}>
            {ct.public_owner?.length ? `${ct.public_owner.join(", ")}${ct.public_value_share != null && ct.public_value_share < 0.995 ? ` (${num(ct.public_value_share * 100)}% of the value)` : ""}` : null}
          </Row>
          {ct.facility && (
            <Row label="City facility" c={c} k="city" f="facility" extra={ct.facilities ? `${ct.facilities} facilities here; the City-owned one shown.` : undefined}>
              {`${ct.facility}${term(d, ct.facility_type) ? ` · ${term(d, ct.facility_type)}` : ""} · ${ct.facility_city_owned ? "City-owned" : `City ${(term(d, ct.facility_use) ?? "tenant").toLowerCase()}`}`}
            </Row>
          )}
          {ct.vacant_indicator && (
            <Row label="Vacancy" c={c} k="city" f="vacant_indicator" kind="estimate">
              <span className="bc-hot">{`On the City's likely-vacant list (score ${num(ct.vacant_score ?? 0, 2)}, ${day(ct.vacant_updated)})`}</span>
            </Row>
          )}
        </dl>
      ) : (
        <Missing why={r.city?._m} k="city" c={c} />
      )}
    </>
  );
}

function Stormwater({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const w = has(r, "pwd");
  return (
    <>
      <H>Stormwater · PWD</H>
      {w ? (
        <dl className="bc-rows">
          <Row label="Lot" c={c} k="pwd" f="gross_area_sqft" extra={w.parcels && w.parcels > 1 ? `${w.parcels} billing parcels` : undefined}>
            {w.gross_area_sqft != null ? `${num(w.gross_area_sqft)} ft² · ${m2(w.gross_area_sqft)} m²` : null}
          </Row>
          <Row label="Impervious" c={c} k="pwd" f="impervious_area_sqft">
            {w.impervious_area_sqft != null ? `${num(w.impervious_area_sqft)} ft²${w.impervious_share != null ? ` · ${num(w.impervious_share * 100)}% of the lot` : ""}` : null}
          </Row>
          <Row label="Charge" c={c} k="pwd" f="charge_month">
            {w.charge_month != null ? `$${num(w.charge_month, 2)} a month${w.credits ? " (with credits)" : ""}` : null}
          </Row>
          <Row label="Billed as" c={c} k="pwd" f="billing_class">{term(d, w.billing_class)}</Row>
        </dl>
      ) : (
        <Missing why={r.pwd?._m} k="pwd" c={c} />
      )}
    </>
  );
}

function Sales({ r, c }: { r: DetailRec; c: Ctx }) {
  const s = has(r, "sales");
  if (!s) return <Missing why={r.sales?._m} k="sales" c={c} />;
  return (
    <>
      <p className="bc-note">Dates and prices from recorded deeds; never names.</p>
      <dl className="bc-rows">
        <Row label="Sold as" c={c} k="sales" f="kind">{s.kind === "condo" ? "Condo units, one by one" : "Whole building"}</Row>
        <Row label="Sales" c={c} k="sales" f="sales_count">{s.sales_count != null ? `${num(s.sales_count)} since ${day(s.first_sale_date).slice(-4)}, ${num(s.sales_count_10y ?? 0)} in the last 10 years` : null}</Row>
        <Row label="Latest" c={c} k="sales" f="latest_sale_price">
          {s.latest_sale_price != null ? `${usd(s.latest_sale_price)} · ${day(s.latest_sale_date)}${s.latest_sale_parcels ? ` (deed for ${s.latest_sale_parcels} parcels)` : ""}` : null}
        </Row>
        {s.kind === "condo" && (
          <>
            <Row label="Unit sales" c={c} k="sales" f="unit_sales_5y">{s.unit_sales_5y != null ? `${num(s.unit_sales_5y)} in 5 years (${num(s.unit_sales_prev_5y ?? 0)} the 5 before)` : null}</Row>
            <Row label="Median unit" c={c} k="sales" f="unit_median_price_5y" kind="derived">
              {s.unit_median_price_5y != null ? `${usd(s.unit_median_price_5y)}${s.unit_median_price_prev_5y != null ? ` (was ${usd(s.unit_median_price_prev_5y)})` : ""}` : null}
            </Row>
            {s.bulk_sales ? <Row label="Bulk sales" c={c} k="sales" f="bulk_sales">{num(s.bulk_sales)}</Row> : null}
          </>
        )}
      </dl>
      {s.last_sales && s.last_sales.length > 0 && (
        <>
          <H>Last sales</H>
          <ul className="bc-list">
            {s.last_sales.map((x, i) => (
              <li key={i}>
                <span className="bc-date">{day(x.date)}</span>
                <span className="bc-num">{usd(x.price)}</span>
                {x.parcels ? <span className="bc-sub">deed for {x.parcels} parcels</span> : null}
              </li>
            ))}
          </ul>
        </>
      )}
      {s.nominal_dropped ? <p className="bc-note">{`${num(s.nominal_dropped)} nominal transfers (under $1,000) not counted.`}</p> : null}
    </>
  );
}

function Permits({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const p = has(r, "permits");
  const v = has(r, "violations");
  const kinds = p?.by_kind?.slice(0, 5) ?? [];
  const maxK = Math.max(1, ...kinds.map(([, n]) => n));
  const unsafe = v?.unsafe;
  const idg = v?.imminently_dangerous;
  return (
    <>
      {(unsafe?.current || idg?.current) && (
        <p className="bc-alert" role="status">
          {idg?.current ? "On the City's imminently dangerous list" : "On the City's unsafe structures list"} (as of the fetch).{" "}
          <Chip c={c} k="violations" f={idg?.current ? "imminently_dangerous" : "unsafe"} />
        </p>
      )}
      <H>Permits · L&amp;I</H>
      {p ? (
        <>
          <dl className="bc-rows">
            <Row label="On record" c={c} k="permits" f="permits">{`${num(p.permits ?? 0)} since ${day(p.first_date).slice(-4) || "2007"} · ${num(p.last_5y ?? 0)} in 5 years`}</Row>
            <Row label="Latest" c={c} k="permits" f="latest_date">{day(p.latest_date)}</Row>
            {p.has_new_construction_permit && <Row label="New build" c={c} k="permits" f="has_new_construction_permit">{`permit ${day(p.new_construction_date)}`}</Row>}
            {p.has_demolition_permit && <Row label="Demolition" c={c} k="permits" f="has_demolition_permit">{`permit ${day(p.demolition_date)}`}</Row>}
          </dl>
          {kinds.length > 0 && (
            <ul className="bc-bars" aria-label="Permits by kind">
              {kinds.map(([k, n]) => (
                <li key={String(k)}>
                  <span className="bc-bar-l" title={term(d, k)}>
                    {term(d, k)}
                  </span>
                  <span className="bc-bar" style={{ width: `${(n / maxK) * 100}%` }} />
                  <span className="bc-num">{num(n)}</span>
                </li>
              ))}
            </ul>
          )}
          {p.recent && p.recent.length > 0 && (
            <ul className="bc-list">
              {p.recent.map(([date, type, scope, status, no]) => (
                <li key={no}>
                  <span className="bc-date">{day(date)}</span>
                  <span>
                    <b>{term(d, type)}</b> · {term(d, status)?.toLowerCase()}
                    {scope && <span className="bc-sub">{scope.charAt(0) + scope.slice(1).toLowerCase()}</span>}
                    <span className="bc-sub">{no}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <Missing why={r.permits?._m} k="permits" c={c} />
      )}
      <H>Certificates of occupancy</H>
      {has(r, "certificates") ? (
        <Certificates r={r} c={c} />
      ) : (
        <Missing why={r.certificates?._m} k="certificates" c={c} />
      )}
      <H>Violations and inspections</H>
      {v ? (
        <>
          <dl className="bc-rows">
            <Row label="Open" c={c} k="violations" f="violations_open">
              <span className={v.violations_open ? "bc-hot" : undefined}>{num(v.violations_open ?? 0)}</span>
              {` of ${num(v.violations_total ?? 0)} on record`}
            </Row>
            <Row label="Last 5 years" c={c} k="violations" f="violations_5y">{num(v.violations_5y ?? 0)}</Row>
            {v.investigations_latest && (
              <Row label="Inspected" c={c} k="violations" f="investigations_latest">
                {`${day(v.investigations_latest.date)} · ${(v.investigations_latest.outcome ?? "").toLowerCase()}`}
              </Row>
            )}
            {unsafe && !unsafe.current && <Row label="Unsafe" c={c} k="violations" f="unsafe">{`cited ${day(unsafe.latest)} (${(unsafe.status ?? "").toLowerCase()}); not on the current list`}</Row>}
            {idg && !idg.current && <Row label="Dangerous" c={c} k="violations" f="imminently_dangerous">{`cited ${day(idg.latest)} (${(idg.status ?? "").toLowerCase()}); not on the current list`}</Row>}
          </dl>
          {v.violations_recent && v.violations_recent.length > 0 && (
            <ul className="bc-list">
              {v.violations_recent.map(([date, code, title, status], i) => (
                <li key={i}>
                  <span className="bc-date">{day(date)}</span>
                  <span>
                    {tidy(term(d, title))} · <span className={term(d, status) === "OPEN" ? "bc-hot" : undefined}>{term(d, status)?.toLowerCase()}</span>
                    <span className="bc-sub">{term(d, code)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <Missing why={r.violations?._m} k="violations" c={c} />
      )}
    </>
  );
}

const DOC = "https://eclipse.phila.gov/phillylmsprod/pub/ws/DocumentDownload/download?documentId=";
function Certificates({ r, c }: { r: DetailRec; c: Ctx }) {
  const x = has(r, "certificates")!;
  return (
    <dl className="bc-rows">
      <Row label="Certificates" c={c} k="certificates" f="co">
        {x.co ? `${num(x.co)} since ${day(x.co_first).slice(-4)}${x.tco ? ` · ${num(x.tco)} temporary` : ""}` : x.tco ? `${num(x.tco)} temporary` : null}
      </Row>
      {x.co_latest && (
        <Row label="Latest" c={c} k="certificates" f="co_latest">
          {day(x.co_latest)}
          {x.co_latest_doc ? (
            <>
              {" · "}
              <a href={DOC + x.co_latest_doc} target="_blank" rel="noreferrer">
                {x.co_latest_permit ?? "PDF"}
              </a>
            </>
          ) : x.co_latest_permit ? ` · ${x.co_latest_permit}` : null}
        </Row>
      )}
      {x.variances ? <Row label="Variances" c={c} k="certificates" f="variances">{`${num(x.variances)}, latest ${day(x.latest_variance)}`}</Row> : null}
      {x.denials ? <Row label="Refusals" c={c} k="certificates" f="denials">{num(x.denials)}</Row> : null}
    </dl>
  );
}

const LIMIT_LABEL: Record<string, string> = {
  max_far_pct: "Max floor area",
  max_far_pct_far_map: "With the FAR map",
  max_height_ft: "Max height",
  max_occupied_area: "Lot coverage",
  min_side_yard: "Side yard",
  min_side_yard_ft: "Side yard",
  min_rear_yard: "Rear yard",
  min_rear_yard_ft: "Rear yard",
  min_lot_width_ft: "Min lot width",
  min_lot_area_sqft: "Min lot area",
  dwelling_unit_density: "Density",
  dimensions: "Dimensions",
};
function limitText(k: string, v: unknown): string {
  if (typeof v === "number") {
    if (k.endsWith("_pct")) return `${num(v)}% of lot area (FAR ${num(v / 100, 1)})`;
    if (k.endsWith("_ft")) return `${num(v)} ft`;
    if (k.endsWith("_sqft")) return `${num(v)} ft²`;
    return num(v);
  }
  if (v && typeof v === "object")
    return Object.entries(v as Record<string, unknown>)
      .map(([kk, vv]) => `${kk.replace(/_/g, " ")}: ${vv}`)
      .join("; ");
  return String(v);
}

function Zoning({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const z = has(r, "zoning");
  if (!z) return <Missing why={r.zoning?._m} k="zoning" c={c} />;
  const rule: ZoningRule | undefined = z.zoning ? d.zoning_rules[z.zoning] : undefined;
  const limits = Object.entries(rule?.limits ?? {}).filter(([k]) => !k.endsWith("_note") && !k.startsWith("bonus_"));
  const bonus = Object.entries(rule?.limits ?? {}).filter(([k]) => k.startsWith("bonus_"));
  const ovs = (z.overlays ?? []).map((i) => d.overlays[i]).filter(Boolean);
  const ruleSrc = rule?.source ? `District limits: ${rule.code_section ?? "Phila. Code Title 14"}, via the City Planning Commission's Zoning Quick Guide (${rule.source}).` : undefined;
  return (
    <>
      <div className="bc-zone">
        <span className="bc-zone-code">{z.zoning}</span>
        <span>
          <b>{rule?.name ?? z.zoning_name}</b>
          <span className="bc-sub">{rule?.intent ?? z.zoning_group}</span>
        </span>
        <Chip c={c} k="zoning" f="zoning" />
      </div>
      <dl className="bc-rows">
        {z.zoning_share != null && z.zoning_share < 0.995 && (
          <Row label="Coverage" c={c} k="zoning" f="zoning_share" kind="derived">
            {`${num(z.zoning_share * 100)}% of the footprint${z.zoning_2 ? `; ${z.zoning_2} on ${num((z.zoning_2_share ?? 0) * 100)}%` : ""}${z.zoning_outside_share ? `; ${num(z.zoning_outside_share * 100)}% over the street line` : ""}`}
          </Row>
        )}
        {limits.map(([k, v]) => (
          <Row key={k} label={LIMIT_LABEL[k] ?? k.replace(/_/g, " ")} c={c} k="zoning" f="zoning" extra={ruleSrc}>
            {limitText(k, v)}
          </Row>
        ))}
        {bonus.length > 0 &&
          bonus.map(([k, v]) => (
            <Row key={k} label={k === "bonus_far_pct" ? "FAR bonuses" : "Height bonuses"} c={c} k="zoning" f="zoning" extra={ruleSrc}>
              {limitText(k, v)}
            </Row>
          ))}
      </dl>
      {rule?.code_url && (
        <p className="bc-note">
          Base limits only; overlays can change them.{" "}
          <a href={rule.source ?? rule.code_url} target="_blank" rel="noreferrer">
            Zoning Quick Guide
          </a>{" "}
          ·{" "}
          <a href={rule.code_url} target="_blank" rel="noreferrer">
            {rule.code_section ?? "Code"}
          </a>
        </p>
      )}
      {ovs.length > 0 && (
        <>
          <H>Overlays · {ovs.length}</H>
          <ul className="bc-tags">
            {ovs.map((o) => (
              <li key={o} title={o}>
                {o.replace("/CTR Center City Overlay District - ", "CTR: ").replace("/CTR Center City Overlay District", "Center City Overlay (/CTR)")}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function History({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const h = has(r, "historic");
  const w = has(r, "wikidata");
  const osm = has(r, "osm");
  const nd = h?.nrhp_district != null ? d.districts[h.nrhp_district] : undefined;
  const ld = h?.local_historic_district != null ? d.districts[h.local_historic_district] : undefined;
  return (
    <>
      {w?.extract && (
        <blockquote className="bc-quote">
          <p>{w.extract}</p>
          <footer>
            {w.wikipedia && (
              <a href={w.wikipedia} target="_blank" rel="noreferrer">
                Wikipedia
              </a>
            )}{" "}
            · CC BY-SA 4.0 <Chip c={c} k="wikidata" f="extract" />
          </footer>
        </blockquote>
      )}
      <H>Designations</H>
      {h ? (
        <dl className="bc-rows">
          <Row label="Phila. Register" c={c} k="historic" f="on_philadelphia_register">
            {h.on_philadelphia_register ? (h.phila_register_individual ? `Individually designated${h.phila_register_designated ? `, ${day(h.phila_register_designated)}` : ""}` : "In a local historic district") : "Not listed"}
          </Row>
          {ld && <Row label="Local district" c={c} k="historic" f="local_historic_district">{`${ld.name}${ld.date ? `, ${day(ld.date)}` : ""}`}</Row>}
          <Row label="National Register" c={c} k="historic" f="nrhp_listed">
            {h.nrhp_listed ? `${h.nrhp_name ?? "Listed"}${h.nrhp_listed_date ? `, ${day(h.nrhp_listed_date)}` : ""}${h.nrhp_refnum ? ` (#${h.nrhp_refnum})` : ""}` : "Not individually listed"}
          </Row>
          {h.nrhp_nhl && <Row label="Landmark" c={c} k="historic" f="nrhp_nhl">National Historic Landmark</Row>}
          {nd && <Row label="NR district" c={c} k="historic" f="nrhp_district">{`${nd.name}${nd.date ? `, ${day(nd.date)}` : ""}`}</Row>}
          {h.pa_shpo_status && (
            <Row label="PA SHPO" c={c} k="historic" f="pa_shpo_status">
              {h.pa_shpo_url ? (
                <a href={`https://share.phmc.pa.gov/pashare/resources/view/${h.pa_shpo_url}`} target="_blank" rel="noreferrer">
                  {h.pa_shpo_status}
                </a>
              ) : (
                h.pa_shpo_status
              )}
            </Row>
          )}
        </dl>
      ) : (
        <Missing why={r.historic?._m} k="historic" c={c} />
      )}
      <H>The building</H>
      {w ? (
        <dl className="bc-rows">
          {w.description && <Row label="What it is" c={c} k="wikidata" f="description">{w.description}</Row>}
          {w.architects?.length ? <Row label="Architect" c={c} k="wikidata" f="architects">{w.architects.join(", ")}</Row> : null}
          {w.built_year ? <Row label="Built" c={c} k="wikidata" f="built_year">{String(w.built_year)}</Row> : null}
          {w.opened_year ? <Row label="Opened" c={c} k="wikidata" f="opened_year">{String(w.opened_year)}</Row> : null}
          {w.style?.length ? <Row label="Style" c={c} k="wikidata" f="style">{w.style.join(", ")}</Row> : null}
          {w.height_m ? <Row label="Height" c={c} k="wikidata" f="height_m">{`${num(w.height_m, 1)} m (Wikidata)`}</Row> : null}
          {w.floors ? <Row label="Floors" c={c} k="wikidata" f="floors">{String(w.floors)}</Row> : null}
          {w.heritage?.length ? <Row label="Heritage" c={c} k="wikidata" f="heritage">{w.heritage.join("; ")}</Row> : null}
          {w.website && (
            <Row label="Website" c={c} k="wikidata" f="website">
              <a href={w.website} target="_blank" rel="noreferrer">
                {w.website.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
              </a>
            </Row>
          )}
          {w.qid && (
            <Row label="Wikidata" c={c} k="wikidata" f="match" extra={`Matched by: ${w.match}`}>
              <a href={`https://www.wikidata.org/wiki/${w.qid}`} target="_blank" rel="noreferrer">
                {w.qid}
              </a>
            </Row>
          )}
        </dl>
      ) : (
        <Missing why={r.wikidata?._m} k="wikidata" c={c} />
      )}
      {(osm?.architect || osm?.start_date) && (
        <dl className="bc-rows">
          {osm.architect && <Row label="Architect" c={c} k="osm" f="architect">{osm.architect}</Row>}
          {osm.start_date && <Row label="Built (OSM)" c={c} k="osm" f="start_date">{osm.start_date}</Row>}
        </dl>
      )}
    </>
  );
}

function Energy({ r, c, index }: { r: DetailRec; c: Ctx; index: number }) {
  const d = c.d!;
  const e = has(r, "energy");
  if (!e) return <Missing why={r.energy?._m} k="energy" c={c} />;
  const star = seriesOf(e.energy_star_series);
  const eui = seriesOf(e.site_eui_series);
  const shared = e.shares_property_with?.length ? e.shares_property_with.length + 1 : 0;
  return (
    <>
      <p className="bc-note">
        Reported by the owner to the City ({e.year}), unaudited{e.property_name ? `, as “${e.property_name}”` : ""}.
        {shared ? ` One property of ${shared} model buildings; the values are the whole property's${e.property_main_building === index ? "" : ", not this footprint's"}.` : ""}
      </p>
      <dl className="bc-rows">
        <Row label="ENERGY STAR" c={c} k="energy" f="energy_star_score">{e.energy_star_score != null ? `${e.energy_star_score} of 100` : null}</Row>
        <Row label="Site EUI" c={c} k="energy" f="site_eui">{e.site_eui != null ? `${num(e.site_eui, 1)} kBtu/ft²` : null}</Row>
        <Row label="Source EUI" c={c} k="energy" f="source_eui">{e.source_eui != null ? `${num(e.source_eui, 1)} kBtu/ft²` : null}</Row>
        <Row label="Emissions" c={c} k="energy" f="ghg_tco2e">{e.ghg_tco2e != null ? `${num(e.ghg_tco2e)} t CO₂e a year` : null}</Row>
        {e.ghg_kgco2e_per_ft2 != null && (
          <Row label="Intensity" c={c} k="energy" f="ghg_kgco2e_per_ft2" kind="derived">
            {`${num(e.ghg_kgco2e_per_ft2, 2)} kg CO₂e/ft² · ${num(e.ghg_kgco2e_per_ft2 / 0.09290304, 1)} /m²`}
          </Row>
        )}
        <Row label="Floor area" c={c} k="energy" f="floor_area_ft2" kind="reported" extra={e.floor_area_flag ? `Warning: ${e.floor_area_flag}` : undefined}>
          {e.floor_area_ft2 != null ? `${num(e.floor_area_ft2)} ft² as reported${e.floor_area_year ? ` (${e.floor_area_year})` : ""}${e.floor_area_flag ? " ⚠" : ""}` : null}
        </Row>
        {e.water_kgal != null && <Row label="Water" c={c} k="energy" f="water_kgal">{`${num(e.water_kgal)} thousand gallons`}</Row>}
        <Row label="Type" c={c} k="energy" f="property_type">{term(d, e.property_type)}</Row>
      </dl>
      {star && (
        <>
          <H>ENERGY STAR score by year</H>
          <Spark years={star.years} values={star.values} fmt={(n) => String(n)} label="ENERGY STAR score by year" domain={[0, 100]} />
        </>
      )}
      {eui && (
        <>
          <H>Site EUI by year</H>
          <Spark years={eui.years} values={eui.values} fmt={(n) => num(n, 1)} label="Site energy use intensity by year, kBtu per square foot" />
        </>
      )}
    </>
  );
}

const POI_LABEL: [string, string][] = [
  ["poi_food_drink", "Food & drink"],
  ["poi_shops", "Shops"],
  ["poi_offices", "Offices"],
  ["poi_lodging", "Lodging"],
  ["poi_health", "Health"],
  ["poi_culture", "Culture"],
  ["poi_other", "Other"],
];
const GROUP_LABEL: Record<string, string> = {
  food_drink: "Food & drink",
  shops: "Shops",
  lodging: "Lodging",
  health: "Health",
  culture: "Culture",
  services: "Services",
  offices: "Offices",
  rental: "Rental",
  food: "Food",
  high_rise: "High-rise",
  parking: "Parking",
  assembly: "Assembly",
  vending: "Vending",
  other: "Other",
};
const groupLabel = (d: Detail, k: string | number) => GROUP_LABEL[term(d, k) ?? ""] ?? term(d, k) ?? "";
const catLabel = (s?: string) => (s ? s.replace(/_/g, " ") : "");

function Inside({ r, c }: { r: DetailRec; c: Ctx }) {
  return (
    <>
      <Places r={r} c={c} />
      <Licences r={r} c={c} />
      <H>OpenStreetMap</H>
      <OsmInside r={r} c={c} />
    </>
  );
}

function Places({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const p = has(r, "overture_places");
  return (
    <>
      <H>Places inside · Overture</H>
      {p ? (
        <>
          <ul className="bc-tags">
            {(p.by_group ?? []).map(([k, n]) => (
              <li key={String(k)}>
                {groupLabel(d, k)} <b>{n}</b>
              </li>
            ))}
          </ul>
          {p.names && p.names.length > 0 && (
            <ul className="bc-list">
              {p.names.map(([n, k], i) => (
                <li key={i}>
                  <span>
                    <b>{n}</b>
                    <span className="bc-sub">{catLabel(term(d, k))}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="bc-note">
            {num(p.places ?? 0)} open place{p.places === 1 ? "" : "s"} inside
            {p.names && (p.places ?? 0) > p.names.length ? `; ${p.names.length} named (services and practitioners are counted, not named)` : ""}
            {p.low_confidence ? `; ${p.low_confidence} low-confidence left out` : ""}. <Chip c={c} k="overture_places" f="places" />
          </p>
        </>
      ) : (
        <Missing why={r.overture_places?._m} k="overture_places" c={c} />
      )}
    </>
  );
}

function Licences({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const l = has(r, "licences");
  return (
    <>
      <H>Licences · L&amp;I</H>
      {l ? (
        <dl className="bc-rows">
          <Row label="Active" c={c} k="licences" f="active" extra={l.active_by_group?.map(([k, n]) => `${groupLabel(d, k)}: ${n}`).join("\n")}>
            {`${num(l.active ?? 0)} of ${num(l.ever ?? 0)} on record${l.active_by_group?.length ? ` · ${l.active_by_group.map(([k, n]) => `${groupLabel(d, k).toLowerCase()} ${n}`).join(", ")}` : ""}`}
          </Row>
          {l.rental_active ? (
            <Row label="Rental" c={c} k="licences" f="rental_units" extra={l.rental_categories?.map(([k, n]) => `${k}: ${n}`).join("\n")}>
              {`${num(l.rental_units ?? 0)} unit${l.rental_units === 1 ? "" : "s"} under ${num(l.rental_active)} licence${l.rental_active === 1 ? "" : "s"}`}
            </Row>
          ) : null}
          {l.high_rise_licence && <Row label="High-rise" c={c} k="licences" f="high_rise_licence">Holds the City's high-rise licence</Row>}
          <Row label="Latest issued" c={c} k="licences" f="latest_issue">{day(l.latest_issue)}</Row>
        </dl>
      ) : (
        <Missing why={r.licences?._m} k="licences" c={c} />
      )}
    </>
  );
}

function OsmInside({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const o = has(r, "osm");
  if (!o) return <Missing why={r.osm?._m} k="osm" c={c} />;
  const counts = POI_LABEL.map(([k, l]) => [l, (o as Record<string, unknown>)[k] as number | undefined] as const).filter(([, n]) => n);
  return (
    <>
      <p className="bc-note">From OpenStreetMap (ODbL 1.0), mapped by volunteers. A place not mapped is not proof of none.</p>
      {o.poi_total ? (
        <>
          <ul className="bc-tags">
            {counts.map(([l, n]) => (
              <li key={l}>
                {l} <b>{n}</b>
              </li>
            ))}
          </ul>
          {o.pois && o.pois.length > 0 && (
            <ul className="bc-list">
              {o.pois.map((p, i) => (
                <li key={i}>
                  <span>
                    <b>{p.name}</b>
                    <span className="bc-sub">{p.type}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="bc-note">
            {num(o.poi_total)} place{o.poi_total === 1 ? "" : "s"} mapped inside <Chip c={c} k="osm" f="poi_total" />
          </p>
        </>
      ) : (
        <Missing why="No point of interest mapped inside in OSM." k="osm" c={c} />
      )}
      <h4 className="bc-h4">The OSM building</h4>
      <dl className="bc-rows">
        <Row label="Type" c={c} k="osm" f="building">{term(d, o.building)}</Row>
        {o.building_material != null && <Row label="Facade" c={c} k="osm" f="building_material">{`${term(d, o.building_material)}${o.building_colour ? `, ${o.building_colour}` : ""}`}</Row>}
        {o.roof_shape != null && <Row label="Roof" c={c} k="osm" f="roof_shape">{`${String(term(d, o.roof_shape)).replace(/_/g, " ")}${o.roof_material ? `, ${o.roof_material}` : ""}`}</Row>}
        {o.osm_id && (
          <Row label="Element" c={c} k="osm" f="osm_id" extra={o.osm_overlap != null ? `${num(o.osm_overlap * 100)}% of the footprint inside it` : undefined}>
            <a href={`https://www.openstreetmap.org/${o.osm_id}`} target="_blank" rel="noreferrer">
              {o.osm_id}
            </a>
          </Row>
        )}
      </dl>
    </>
  );
}

const usd0 = (e?: Est) => (e && e[0] != null ? usd(e[0]) : null);
function Area({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const cs = has(r, "census");
  const t = cs?.tract != null ? d.tracts?.[cs.tract] : undefined;
  if (!t) return <Missing why={r.census?._m} k="census" c={c} />;
  const moe = (e?: Est, f: (n: number) => string = (n) => num(n)) => (e && e[1] != null ? ` ± ${f(e[1])}` : "");
  const pc = (x?: number) => (x != null ? `${num(x, 1)}%` : null);
  return (
    <>
      <p className="bc-note">
        The tract around the building, not the building: {t.name}
        {cs?.tract_share != null ? ` (${num(cs.tract_share * 100)}% of the footprint)` : ""}. Estimates ± 90% margin of error.
      </p>
      <dl className="bc-rows">
        <Row label="People" c={c} k="census" f="population">{t.population?.[0] != null ? `${num(t.population[0])}${moe(t.population)}` : null}</Row>
        <Row label="Median age" c={c} k="census" f="median_age">{t.median_age?.[0] != null ? `${num(t.median_age[0], 1)}${moe(t.median_age, (n) => num(n, 1))}` : null}</Row>
        <Row label="Household income" c={c} k="census" f="median_household_income">{t.median_household_income?.[0] != null ? `${usd0(t.median_household_income)}${moe(t.median_household_income, usd)} median` : null}</Row>
        <Row label="Gross rent" c={c} k="census" f="median_gross_rent">{t.median_gross_rent?.[0] != null ? `${usd0(t.median_gross_rent)}${moe(t.median_gross_rent, usd)} a month, median` : null}</Row>
        <Row label="Home value" c={c} k="census" f="median_home_value">{t.median_home_value?.[0] != null ? `${usd0(t.median_home_value)}${moe(t.median_home_value, usd)} median` : null}</Row>
        <Row label="Homes" c={c} k="census" f="housing_units">{t.housing_units?.[0] != null ? `${num(t.housing_units[0])}${moe(t.housing_units)}${t.vacancy_rate != null ? ` · ${num(t.vacancy_rate, 1)}% vacant` : ""}` : null}</Row>
        <Row label="Renters" c={c} k="census" f="renter_share" kind="derived">{pc(t.renter_share)}</Row>
        <Row label="Degree" c={c} k="census" f="bachelors_share" kind="derived">{t.bachelors_share != null ? `${pc(t.bachelors_share)} of adults have a bachelor's or more` : null}</Row>
        <Row label="Poverty" c={c} k="census" f="poverty_share" kind="derived">{t.poverty_share != null ? `${pc(t.poverty_share)} below the line` : null}</Row>
        <Row label="Walk or transit" c={c} k="census" f="walk_transit_share" kind="derived">{t.walk_transit_share != null ? `${pc(t.walk_transit_share)} of workers` : null}</Row>
      </dl>
      <H>Real-estate tax · the tract</H>
      <dl className="bc-rows">
        <Row label="Owing" c={c} k="census" f="tax_props_owing" tag="Revenue" miss="no tract figure published">
          {t.tax_props_owing != null ? `${num(t.tax_props_owing)} properties with an overdue balance` : null}
        </Row>
        <Row label="Owed" c={c} k="census" f="tax_balance" tag="Revenue">{t.tax_balance != null ? `${usdShort(t.tax_balance)} in all${t.tax_periods ? ` (tax years ${t.tax_periods})` : ""}` : null}</Row>
      </dl>
      <p className="bc-note">
        <a href={`https://censusreporter.org/profiles/14000US${t.geoid}`} target="_blank" rel="noreferrer">
          Tract profile
        </a>{" "}
        · GEOID {t.geoid}
      </p>
    </>
  );
}

function Sources({ r, c, focus }: { r?: DetailRec; c: Ctx; focus: string | null }) {
  const d = c.d;
  const list = useMemo(() => {
    if (!d) return [];
    const keys = ["model", "name", "checks", ...TABS.flatMap((t) => t.keys)];
    return [...new Set(keys)]
      .filter((k) => k === "model" || (k === "name" ? !!r?.name.src : k === "checks" ? !!r?.checks : r?.[k as SectionKey]))
      .map((k) => [k, d.sources[k]] as const);
  }, [d, r]);
  const ref = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (!focus) return;
    ref.current?.querySelector<HTMLElement>(`[data-k="${focus}"]`)?.scrollIntoView({ block: "nearest" });
  }, [focus]);
  if (!d) return <p className="bc-note">Loading the sources…</p>;
  const z = has(r, "zoning");
  const rule = z?.zoning ? d.zoning_rules[z.zoning] : undefined;
  return (
    <ul className="bc-sources" ref={ref}>
      {list.map(([k, s]) =>
        s ? (
          <li key={k} data-k={k} className={focus === k ? "on" : undefined}>
            <b>{s.title}</b>
            {k !== "checks" && r?.[k as SectionKey]?._m ? <span className="bc-sub nd">No record here: {r[k as SectionKey]!._m}</span> : null}
            <span className="bc-sub">{s.name}</span>
            <span className="bc-meta">
              {s.vintage && <span>Vintage: {s.vintage}</span>}
              {s.licence && <span>Licence: {s.licence}</span>}
            </span>
            {k === "name" && r?.name.src && <span className="bc-sub">This name: {NAME_HOW[r.name.how ?? ""] ?? SRC_NAME[r.name.src] ?? r.name.src}</span>}
            {k === "zoning" && rule?.source && (
              <span className="bc-sub">
                District limits:{" "}
                <a href={rule.source} target="_blank" rel="noreferrer">
                  Zoning Quick Guide (Feb 2026)
                </a>
              </span>
            )}
            {s.url && (
              <a className="bc-link" href={s.url} target="_blank" rel="noreferrer">
                {s.url.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]}
              </a>
            )}
          </li>
        ) : null,
      )}
      <li className="bc-gen">Merged {day(d.generated)} by model3d/enrich.py. Values are shown as published; calc = derived here, est = estimated.</li>
    </ul>
  );
}

// ---- the card ----
export function BuildingCard({
  index,
  b,
  count,
  title,
  rows,
  on,
  onClose,
  onGone,
}: {
  index: number;
  b: BuildingInfo | undefined;
  count: number;
  title: string;
  rows: [string, string][];
  on: boolean;
  onClose: () => void;
  onGone: () => void;
}) {
  const loaded = useDetail(on);
  const d = loaded && loaded.buildings.length === count ? loaded : null;
  const r = d?.buildings[index];
  const [tab, setTab] = useState<TabId>("overview");
  const [focus, setFocus] = useState<string | null>(null);
  const [big, setBig] = useState(false);
  const tabsRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [index, tab]);
  const go = (k: string) => {
    setFocus(k);
    setTab("sources");
  };
  const c: Ctx = { d, go };

  const opa = has(r, "opa");
  const h = has(r, "historic");
  const v = has(r, "violations");
  const e = has(r, "energy");
  const name = r?.name.v ?? title;
  const use = tidy(d ? mainUse(d, opa) : undefined) ?? b?.use ?? undefined;
  const more = useDetailMore(d, on);
  const fs = fixOf(r, "stories");
  const fy = fixOf(r, "year_built");
  const fh = fixOf(r, "height_m");
  const wdYear = wdBuilt(r);
  const year = (fy ? Number(fy[0]) : null) ?? wdYear ?? opa?.year_built ?? b?.year_built ?? null;
  const yearSrc = fy ? "checks" : wdYear ? "wikidata" : opa?.year_built ? "opa" : null;
  const height = fh ? Number(fh[0]) : b?.height_m;

  const badges: { label: string; k: string; f: string; hot?: boolean }[] = [];
  if (h?.nrhp_nhl) badges.push({ label: "National Historic Landmark", k: "historic", f: "nrhp_nhl" });
  else if (h?.nrhp_listed) badges.push({ label: "National Register", k: "historic", f: "nrhp_listed" });
  if (h?.on_philadelphia_register) badges.push({ label: h.phila_register_individual ? "Phila. Register" : "Historic district", k: "historic", f: "on_philadelphia_register" });
  if (v?.imminently_dangerous?.current) badges.push({ label: "Imminently dangerous", k: "violations", f: "imminently_dangerous", hot: true });
  else if (v?.unsafe?.current) badges.push({ label: "Unsafe list", k: "violations", f: "unsafe", hot: true });
  if (v?.violations_open) badges.push({ label: `${v.violations_open} open violation${v.violations_open === 1 ? "" : "s"}`, k: "violations", f: "violations_open", hot: true });
  if (e?.energy_star_score != null) badges.push({ label: `ENERGY STAR ${e.energy_star_score}`, k: "energy", f: "energy_star_score" });
  const ct = has(r, "city");
  if (ct?.facility_city_owned || ct?.public_owner?.includes("City of Philadelphia")) badges.push({ label: "City-owned", k: "city", f: ct.facility_city_owned ? "facility_city_owned" : "public_owner" });
  else if (ct?.public_owner?.length && (ct.public_value_share ?? 0) >= 0.5) badges.push({ label: `Public: ${ct.public_owner[0]}`, k: "city", f: "public_owner" });
  if (ct?.vacant_indicator) badges.push({ label: "Likely vacant (City)", k: "city", f: "vacant_indicator", hot: true });

  const onTabKey = (ev: KeyboardEvent<HTMLDivElement>) => {
    const i = TABS.findIndex((t) => t.id === tab);
    let j = -1;
    if (ev.key === "ArrowRight") j = (i + 1) % TABS.length;
    else if (ev.key === "ArrowLeft") j = (i - 1 + TABS.length) % TABS.length;
    else if (ev.key === "Home") j = 0;
    else if (ev.key === "End") j = TABS.length - 1;
    if (j < 0) return;
    ev.preventDefault();
    setTab(TABS[j].id);
    tabsRef.current?.querySelectorAll<HTMLButtonElement>("button")[j]?.focus();
  };

  const empty = (t: (typeof TABS)[number]) => more && !!d && t.id !== "overview" && t.keys.length > 0 && t.keys.every((k) => !has(r, k));
  const body = () => {
    if (tab === "overview") return <Overview r={r} b={b} c={c} rows={rows} more={more} />;
    if (tab === "sources") return <Sources r={r} c={c} focus={focus} />;
    if (!d || !r) return <p className="bc-note bc-loading">{loaded === null ? "No merged sources for this model." : "Loading the sources…"}</p>;
    if (!more) return <p className="bc-note bc-loading">Loading the lists…</p>;
    if (tab === "value") return <Value r={r} c={c} />;
    if (tab === "sales") return <Sales r={r} c={c} />;
    if (tab === "permits") return <Permits r={r} c={c} />;
    if (tab === "zoning") return <Zoning r={r} c={c} />;
    if (tab === "history") return <History r={r} c={c} />;
    if (tab === "energy") return <Energy r={r} c={c} index={index} />;
    if (tab === "area") return <Area r={r} c={c} />;
    return <Inside r={r} c={c} />;
  };

  return (
    <div
      className={"pin-card bcard" + (on ? " on" : "") + (big ? " big" : "")}
      role="region"
      aria-label={`Pinned building: ${name}`}
      aria-hidden={!on}
      inert={!on}
      onTransitionEnd={(ev) => ev.target === ev.currentTarget && !on && onGone()}
    >
      <button type="button" className="bc-grip" onClick={() => setBig((x) => !x)} aria-label={big ? "Show less of the card" : "Show more of the card"} aria-expanded={big}>
        <span />
      </button>
      <div className="bc-head">
        <div className="bc-title">
          <p className="bc-kicker">Pinned building</p>
          <h2>
            {name}
            {r?.name.src && <Chip c={c} k="name" f="v" tag={r.name.src === "model" ? "City" : r.name.src === "osm" ? "OSM" : "Wikidata"} extra={`This name: ${NAME_HOW[r.name.how ?? ""] ?? SRC_NAME[r.name.src]}`} />}
          </h2>
          <p className="bc-sub1">
            {use}
            {use && year ? " · " : ""}
            {year ? (
              <span title={yearSrc ? srcTitle(d?.sources[yearSrc], yearSrc === "wikidata" ? "built_year" : "year_built") : undefined}>
                built {year}
                {yearSrc === "opa" && opa?.year_built_estimated ? " (est.)" : ""}
              </span>
            ) : null}
          </p>
        </div>
        <button type="button" className="close small" onClick={onClose} aria-label="Unpin (Esc)" title="Unpin (Esc)">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M5 5l10 10M15 5 5 15" />
          </svg>
        </button>
      </div>
      <div className="bc-stats">
        <div title={fh ? srcTitle(d?.sources.checks, "height_m", `From ${fh[1]}: ${fh[2]}`) : srcTitle(d?.sources.model, "height_m")}>
          <b>{height != null && height > 0 ? num(height, height < 100 ? 1 : 0) : "–"}</b>
          <span>m tall</span>
        </div>
        <div>
          <b>{height != null && height > 0 ? ftOf(height) : "–"}</b>
          <span>ft</span>
        </div>
        <div title={fs ? srcTitle(d?.sources.checks, "stories", `From ${fs[1]}: ${fs[2]}`) : opa?.stories ? srcTitle(d?.sources.opa, "stories") : undefined}>
          <b>{fs ? fs[0] : (opa?.stories ?? b?.stories ?? "–")}</b>
          <span>stories</span>
        </div>
        <div title={opa?.market_value != null ? srcTitle(d?.sources.opa, "market_value") : undefined}>
          <b>{opa?.market_value != null ? usdShort(opa.market_value) : b?.market_value ? usdShort(b.market_value) : "–"}</b>
          <span>value</span>
        </div>
      </div>
      <ul className="bc-badges" aria-label="Designations and flags">
        {badges.map((x) => (
          <li key={x.label}>
            <button type="button" className={"bc-badge" + (x.hot ? " hot" : "")} title={srcTitle(d?.sources[x.k], x.f)} onClick={() => go(x.k)}>
              {x.label}
            </button>
          </li>
        ))}
      </ul>
      <div className="bc-tabs" role="tablist" aria-label="Building information" ref={tabsRef} onKeyDown={onTabKey}>
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`bc-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls="bc-panel"
            tabIndex={tab === t.id ? 0 : -1}
            className={empty(t) ? "dim" : undefined}
            onClick={() => {
              setTab(t.id);
              if (t.id !== "sources") setFocus(null);
            }}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="bc-body" id="bc-panel" role="tabpanel" aria-labelledby={`bc-tab-${tab}`} ref={bodyRef} tabIndex={0}>
        {body()}
      </div>
    </div>
  );
}
