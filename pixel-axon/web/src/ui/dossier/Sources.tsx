// Sources: every dataset with vintage, licence and URL (the old card's list, unchanged), then every web source the
// research used, with its access date and confidence, and what the research looked for and did not find.
import { type Bld, Skeleton } from "./Dossier";
import { Conflicts, hasResearch, ResearchState, WebHead } from "./ResearchBits";
import { day, H } from "./sections/common";
import { Sources } from "./sections/sources";

const CONF: Record<string, string> = { high: "high confidence", medium: "medium confidence", low: "low confidence" };

export function SourcesTab({ x }: { x: Bld }) {
  const { r, c, w } = x;
  return (
    <>
      <H>Datasets</H>
      {x.loaded === undefined ? <Skeleton rows={3} /> : <Sources r={r} c={c} focus={x.focus} />}
      <H>Web</H>
      {hasResearch(w) ? (
        <>
          <WebHead w={w} />
          {w.identity?.note && <p className="bc-note">Matched by {w.identity.matched_by?.replace(/_/g, " ") ?? "?"}: {w.identity.note}</p>}
          <ul className="bc-sources">
            {(w.sources ?? []).map((s, i) => (
              <li key={i}>
                <b>{s.publisher}</b>
                <span className="bc-meta">
                  <span>Accessed {day(s.accessed)}</span>
                  <span>{CONF[s.confidence] ?? s.confidence}</span>
                </span>
                <a className="bc-link" href={s.url} target="_blank" rel="noreferrer">
                  {s.url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 64)}
                </a>
              </li>
            ))}
          </ul>
          <Conflicts w={w} />
          {w.not_found && w.not_found.length > 0 && (
            <ul className="bc-notfound">
              {w.not_found.map((n, i) => (
                <li key={i}>
                  Looked for {n.topic.replace(/_/g, " ")}, not found: {n.reason}
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <ResearchState w={w} />
      )}
    </>
  );
}
