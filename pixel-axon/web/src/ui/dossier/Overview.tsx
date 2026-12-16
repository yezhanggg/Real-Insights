// Overview: the answer first, then the figures and flags, then closed folds (the reference's rule: 90 words or fewer
// with nothing opened). The answer is a template over the dataset values; every number in it is traced (hover for
// its source; a click opens the Sources tab there).
import type { ReactNode } from "react";
import { fixOf, has } from "../../model/detail";
import { Fold } from "../shell/FoldCard";
import { type Bld, NeedsLists } from "./Dossier";
import { Conflicts, Corroborations, hasResearch, NoFindings, noFindings, WebChip, WebHead } from "./ResearchBits";
import { Area } from "./sections/area";
import { Chip, type Ctx, ftOf, num, srcTitle, usdShort } from "./sections/common";
import { Energy } from "./sections/energy";
import { Overview } from "./sections/overview";
import { Zoning } from "./sections/zoning";

/** A number in the answer, traced to its source. */
function T({ c, k, f, children, extra }: { c: Ctx; k: string; f?: string; children: ReactNode; extra?: string }) {
  return (
    <button type="button" className="traced" title={srcTitle(c.d?.sources[k], f, extra) + "\n(Click: all sources)"} onClick={() => c.go(k)}>
      {children}
    </button>
  );
}

const article = (w: string) => (/^[aeiou]/i.test(w) ? "An" : "A");
/** "An 8-storey", "an 11-storey", "a 12-storey". */
const articleNum = (n: number) => (/^8/.test(String(n)) || n === 11 || n === 18 ? "An" : "A");

/** One sentence: what it is, how tall, how old, what it is worth. Only values on record; never a guess. */
function Answer({ x }: { x: Bld }) {
  const { r, c, b, w } = x;
  const opa = has(r, "opa");
  const fh = fixOf(r, "height_m");
  const st = x.storeys;
  const storeys = st?.n ?? null;
  const value = opa?.market_value ?? b?.market_value ?? null;
  const use = x.use?.toLowerCase();
  const h = x.height;
  const parts: ReactNode[] = [];
  const what = use ? (/building|house|tower|church|hotel|garage|school|station/.test(use) ? use : `${use} building`) : "building";
  parts.push(
    <span key="what">
      {st && storeys ? (
        <>
          {articleNum(storeys)}{" "}
          {st.web && hasResearch(w) ? (
            <>
              {storeys}-storey <WebChip w={w} r={st.web} />
            </>
          ) : (
            <T c={c} k={st.k} f={st.f} extra={st.note}>
              {storeys}-storey
            </T>
          )}{" "}
          {what}
        </>
      ) : (
        <>
          {article(what)} {what}
        </>
      )}
    </span>,
  );
  if (h != null && h > 0)
    parts.push(
      <span key="h">
        ,{" "}
        <T c={c} k={fh ? "checks" : "model"} f="height_m">
          {num(h, h < 100 ? 1 : 0)} m ({ftOf(h)} ft)
        </T>{" "}
        tall
      </span>,
    );
  if (x.year)
    parts.push(
      <span key="y">
        , built{" "}
        <T c={c} k={x.yearSrc ?? "opa"} f={x.yearSrc === "wikidata" ? "built_year" : "year_built"}>
          {x.year}
        </T>
      </span>,
    );
  if (value != null)
    parts.push(
      <span key="v">
        , assessed at{" "}
        <T c={c} k="opa" f="market_value">
          {usdShort(value)}
        </T>
      </span>,
    );
  return (
    <p className="answer">
      {parts}.
    </p>
  );
}

function Stats({ x }: { x: Bld }) {
  const { r, d, b, c, w } = x;
  const opa = has(r, "opa");
  const st = x.storeys;
  const fh = fixOf(r, "height_m");
  const h = x.height;
  return (
    <div className="bc-stats">
      <div title={fh ? srcTitle(d?.sources.checks, "height_m", `From ${fh[1]}: ${fh[2]}`) : srcTitle(d?.sources.model, "height_m")}>
        <b>{h != null && h > 0 ? num(h, h < 100 ? 1 : 0) : "–"}</b>
        <span>m tall</span>
      </div>
      <div title={st && !st.web ? srcTitle(d?.sources[st.k], st.f, st.note) : undefined}>
        <b>{st ? num(st.n) : "–"}</b>
        <span>
          storeys
          {/* OPA (and the checked fix) is the usual source; any other is named beside the number */}
          {st && st.web && hasResearch(w) ? <WebChip w={w} r={st.web} /> : st && st.k !== "opa" && st.k !== "checks" ? <Chip c={c} k={st.k} f={st.f} /> : null}
        </span>
      </div>
      <div title={opa?.livable_area_sqft ? srcTitle(d?.sources.opa, "livable_area_sqft") : undefined}>
        <b>{opa?.livable_area_sqft ? num(opa.livable_area_sqft * 0.09290304) : "–"}</b>
        <span>m² floor</span>
      </div>
      <div title={opa?.market_value != null ? srcTitle(d?.sources.opa, "market_value") : undefined}>
        <b>{opa?.market_value != null ? usdShort(opa.market_value) : b?.market_value ? usdShort(b.market_value) : "–"}</b>
        <span>value</span>
      </div>
    </div>
  );
}

export function OverviewTab({ x }: { x: Bld }) {
  const { r, c, w } = x;
  const z = has(r, "zoning");
  const e = has(r, "energy");
  return (
    <>
      {x.d && r ? <Answer x={x} /> : <p className="answer">{x.rows.find(([k]) => k === "Height")?.[1] ?? "Loading the sources…"}</p>}
      <Stats x={x} />
      {x.badges.length > 0 && (
        <ul className="bc-badges" aria-label="Designations and flags">
          {x.badges.map((b) => (
            <li key={b.label}>
              <button type="button" className={"bc-badge" + (b.hot ? " hot" : "")} title={srcTitle(x.d?.sources[b.k], b.f)} onClick={() => c.go(b.k)}>
                {b.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      {hasResearch(w) && <Conflicts w={w} fields={["year", "stor", "floor", "name", "height", "open"]} />}
      <div className="folds">
        <Fold title="Key facts" hint="dataset rows">
          <Overview r={r} b={x.b} c={c} rows={x.rows} more={x.more} />
          {hasResearch(w) && <Corroborations w={w} facts={["year_built", "opened", "stories", "name", "architect"]} />}
        </Fold>
        {hasResearch(w) && (noFindings(w) || w.summary) && (
          <Fold title="From the web" hint={noFindings(w) ? "nothing found yet" : w.review === "verified" ? "checked" : "review pending"}>
            <WebHead w={w} />
            {/* with nothing sourced, the researcher's own note (budgets, links it could not open) says nothing to a reader */}
            {noFindings(w) ? <NoFindings w={w} /> : <p className="web-summary">{w.summary}</p>}
          </Fold>
        )}
        <Fold title="Zoning" hint={z?.zoning ?? undefined}>
          <NeedsLists x={x}>{() => <Zoning r={r!} c={c} />}</NeedsLists>
        </Fold>
        <Fold title="Energy" hint={e?.energy_star_score != null ? `score ${e.energy_star_score}` : undefined}>
          <NeedsLists x={x}>{() => <Energy r={r!} c={c} index={x.index} />}</NeedsLists>
        </Fold>
        <Fold title="Census tract">
          <NeedsLists x={x}>{() => <Area r={r!} c={c} />}</NeedsLists>
        </Fold>
      </div>
    </>
  );
}
