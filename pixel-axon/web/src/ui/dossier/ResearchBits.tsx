// Web research beside the dataset facts (plan decision 1.1.7: claims never overwrite facts). Every claim carries a
// source chip: the publisher, and on hover the URL, the access date, the confidence and the quote it rests on; a
// click opens the source. Where the web and the datasets disagree, both show under "Sources differ".
import type { ReactNode } from "react";
import { MethodBadge } from "../MethodBadge";
import { day, num } from "./sections/common";
import type { SrcRef, WebDossier, WebNum } from "./research";

const host = (u: string) => u.replace(/^https?:\/\/(www\.)?/, "").split("/")[0];

/** The chip on a web claim. */
export function WebChip({ w, r }: { w: WebDossier; r: SrcRef | null | undefined }) {
  const s = r ? w.sources?.[r.s] : undefined;
  if (!s || !r) return <span className="bc-chip web nd">web</span>;
  const title = [`${s.publisher} (${host(s.url)})`, `Accessed ${day(s.accessed)} · confidence ${s.confidence}`, r.q ? `“${r.q}”` : null, s.url, "(Click: open the source)"]
    .filter(Boolean)
    .join("\n");
  return (
    <a className={"bc-chip web" + (s.confidence === "low" ? " low" : "")} href={s.url} target="_blank" rel="noreferrer" title={title} aria-label={`Source: ${s.publisher}, accessed ${day(s.accessed)}`}>
      {s.publisher.length > 18 ? `${s.publisher.slice(0, 17)}…` : s.publisher}
    </a>
  );
}

const UNIT: Record<string, string> = { sqft: "ft²", m2: "m²", ft: "ft", m: "m", count: "", usd: "", usd_per_month: "a month", usd_per_sqft_year: "/ft² a year", year: "" };

/** A web number as published, with its conversion beside it. */
export function webNum(n: WebNum): string {
  if (!n) return "";
  const v = n.value;
  if (n.unit === "usd" || n.unit === "usd_per_month" || n.unit === "usd_per_sqft_year") {
    const money = v >= 1e6 ? `$${num(v / 1e6, 1)}M` : `$${num(v, v < 100 ? 2 : 0)}`;
    return `${money}${UNIT[n.unit] ? ` ${UNIT[n.unit]}` : ""}`;
  }
  if (n.unit === "year") return String(v);
  const conv = n.conv
    ? Object.entries(n.conv)
        .filter(([k]) => k !== n.unit)
        .map(([k, x]) => `${num(x, x < 100 ? 1 : 0)} ${UNIT[k] ?? k}`)
    : [];
  return [`${num(v, v < 100 ? 1 : 0)}${UNIT[n.unit] ? ` ${UNIT[n.unit]}` : ""}`, ...conv].join(" · ") + (n.as_of ? ` (${n.as_of})` : "");
}

/** A row in the dossier's row style, sourced from the web. */
export function WebRow({ w, label, n, children, r }: { w: WebDossier; label: string; n?: WebNum; children?: ReactNode; r?: SrcRef | null }) {
  const body = children ?? (n ? webNum(n) : null);
  if (body == null || body === "") return null;
  return (
    <div className="bc-row web">
      <dt>{label}</dt>
      <dd>{body}</dd>
      <WebChip w={w} r={r ?? n?.src} />
    </div>
  );
}

/** The line that heads every block of web claims: what it is, how far it was checked, and its method. */
export function WebHead({ w, children }: { w: WebDossier; children?: ReactNode }) {
  return (
    <div className="web-head">
      <span className="web-tag">From the web · {w.review === "verified" ? "checked" : "review pending"}</span>
      {w.researched ? <span className="web-when">{day(w.researched)}</span> : null}
      <MethodBadge id="building-web-research" />
      {children}
    </div>
  );
}

/** The web and a dataset disagree: both, side by side. `fields`: only these (matched loosely), else all. */
export function Conflicts({ w, fields }: { w: WebDossier; fields?: string[] }) {
  const list = (w.conflicts ?? []).filter((c) => !fields || fields.some((f) => c.field.toLowerCase().includes(f)));
  if (!list.length) return null;
  return (
    <div className="differ" role="note">
      <p className="differ-h">Sources differ</p>
      <ul>
        {list.map((c, i) => (
          <li key={i}>
            <span className="differ-f">{c.field.replace(/_/g, " ")}</span>
            <span className="differ-ours">
              {c.ours} <span className="bc-chip">{c.ours_source}</span>
            </span>
            <span className="differ-web">
              {c.web} <WebChip w={w} r={c.src} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Dataset facts the web agreed with: a quiet line, so a claim that matches is not shown twice. */
export function Corroborations({ w, facts }: { w: WebDossier; facts: string[] }) {
  const list = (w.corroborations ?? []).filter((c) => facts.includes(c.fact) && c.src);
  if (!list.length) return null;
  return (
    <p className="bc-note corro">
      Web sources agree:{" "}
      {list.map((c, i) => (
        <span key={i}>
          {i > 0 ? "; " : ""}
          {c.fact.replace(/_/g, " ")} {String(c.web)} <WebChip w={w} r={c.src} />
        </span>
      ))}
    </p>
  );
}

/** The research's reasons for finding nothing, in plain words (prompt.md's list; anything else as written). */
const REASON: [RegExp, string][] = [
  [/^nothing published/, "nothing published"],
  [/^budget ended/, "the search stopped before finding a source"],
  [/^only on excluded sources/, "only on sites we do not use (listings, social media)"],
  [/^ambiguous/, "pages found could not be tied to this building"],
  [/^not applicable/, "does not apply to this kind of building"],
];
export const reasonText = (r: string) => REASON.find(([re]) => re.test(r))?.[1] ?? r;

/** Researched, and nothing survived: no claim with a checked source (every topic "budget ended", "nothing
 *  published" and the like, or every claim removed by the checks). */
export const noFindings = (w: WebDossier) => (w.claims ?? 0) === 0;

/** The one line for a building whose research found nothing, with why. */
export function NoFindings({ w }: { w: WebDossier }) {
  const why = [...new Set((w.not_found ?? []).map((n) => reasonText(n.reason)))];
  return (
    <p className="bc-miss web-none">
      No published sources found yet.
      {why.length ? <span className="web-why"> {why.length === 1 ? `Why: ${why[0]}.` : `Why: ${why.join("; ")}.`}</span> : null}
    </p>
  );
}

/** What the research looked for and did not find, for these topics. */
export function NotFound({ w, topics }: { w: WebDossier; topics: string[] }) {
  if (noFindings(w)) return <NoFindings w={w} />;
  const list = (w.not_found ?? []).filter((n) => topics.includes(n.topic));
  if (!list.length) return null;
  return (
    <ul className="bc-notfound">
      {list.map((n, i) => (
        <li key={i}>
          Not found on the web ({n.topic.replace(/_/g, " ")}): {reasonText(n.reason)}
        </li>
      ))}
    </ul>
  );
}

/** The research state when there is nothing to show yet. */
export function ResearchState({ w }: { w: WebDossier | null | undefined }) {
  if (w === undefined) return <div className="skel" aria-label="Loading the web research" role="status"><span /><span /><span /></div>;
  if (w === null) return <p className="bc-miss">No web research for this building yet.</p>;
  if (w.status === "failed") return <p className="bc-miss">The web research for this building did not finish.</p>;
  if (w.status === "pending") return <p className="bc-miss">Web research for this building is not done yet.</p>;
  return null;
}

export const hasResearch = (w: WebDossier | null | undefined): w is WebDossier => !!w && !w.status;
