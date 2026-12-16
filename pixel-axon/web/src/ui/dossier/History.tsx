// History: the web timeline (each event with its sources) beside the registers' designations, then names and dates
// the web adds, then permits, safety and certificates (the City's records) in a fold.
import { Fold } from "../shell/FoldCard";
import { type Bld, NeedsLists } from "./Dossier";
import { Conflicts, Corroborations, hasResearch, NotFound, ResearchState, WebChip, WebHead, WebRow } from "./ResearchBits";
import { H } from "./sections/common";
import { History } from "./sections/history";
import { Permits } from "./sections/permits";

const KIND: Record<string, string> = {
  origin: "Origin",
  construction: "Built",
  alteration: "Altered",
  use_change: "New use",
  designation: "Designated",
  event: "Event",
  predecessor: "Before",
};
const NAME_KIND: Record<string, string> = { current: "Now", former: "Formerly", original: "Originally", popular: "Also known as" };
const ROLE: Record<string, string> = { architect: "Architect", engineer: "Engineer", builder: "Builder", historic_figure: "Historic figure" };

export function HistoryTab({ x }: { x: Bld }) {
  const { r, c, w } = x;
  const web = hasResearch(w) ? w : null;
  return (
    <>
      <H>Timeline</H>
      {web ? (
        <>
          <WebHead w={web} />
          {web.history && web.history.length > 0 ? (
            <ol className="timeline">
              {web.history.map((h, i) => (
                <li key={i} className={h.kind}>
                  <span className="tl-year">{h.year == null ? "–" : h.year_end && h.year_end !== h.year ? `${h.year}–${h.year_end}` : h.year}</span>
                  <div className="tl-text">
                    <span className="tl-kind">{KIND[h.kind] ?? h.kind}</span> {h.text}
                    <span className="tl-src">
                      {h.src.map((s, j) => (
                        <WebChip key={j} w={web} r={s} />
                      ))}
                      {h.corroborates && <span className="bc-chip">{h.corroborates} agrees</span>}
                    </span>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="bc-miss">No events found on the web.</p>
          )}
          {web.cut && <p className="bc-note">{web.cut}.</p>}
          {(web.names?.length || web.dates?.construction_start || web.dates?.completed || web.dates?.opened || web.dates?.renovations?.length || web.people?.length) && (
            <dl className="bc-rows">
              {web.names?.map((n, i) => (
                <WebRow key={`n${i}`} w={web} label={NAME_KIND[n.kind] ?? n.kind} r={n.src}>
                  {`${n.name}${n.from || n.to ? ` (${n.from ?? "?"}–${n.to ?? ""})` : ""}`}
                </WebRow>
              ))}
              <WebRow w={web} label="Construction began" n={web.dates?.construction_start} />
              <WebRow w={web} label="Completed" n={web.dates?.completed} />
              <WebRow w={web} label="Opened" n={web.dates?.opened} />
              {web.dates?.renovations?.map((v, i) => (
                <WebRow key={`v${i}`} w={web} label={`Renovated ${v.year}`} r={v.src}>
                  {v.what}
                </WebRow>
              ))}
              {web.people?.map((p, i) => (
                <div className="bc-row" key={`p${i}`}>
                  <dt>{ROLE[p.role] ?? p.role}</dt>
                  <dd>{p.name}</dd>
                  <span />
                </div>
              ))}
            </dl>
          )}
          <Corroborations w={web} facts={["year_built", "opened", "name", "architect"]} />
          <Conflicts w={web} fields={["year", "open", "name", "architect", "built", "complet"]} />
          <NotFound w={web} topics={["history", "names", "dates"]} />
        </>
      ) : (
        <ResearchState w={w} />
      )}
      <NeedsLists x={x}>{() => <History r={r!} c={c} />}</NeedsLists>
      <div className="folds">
        <Fold title="Permits and safety" hint="L&I" storageKey="dossier.permits">
          <NeedsLists x={x}>{() => <Permits r={r!} c={c} />}</NeedsLists>
        </Fold>
      </div>
    </>
  );
}
