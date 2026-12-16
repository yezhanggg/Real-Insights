// Price: the City's assessment and its history (spark line), recorded sales without parties, and what the web
// adds (construction cost, reported sales, asking rent only where the building or a public agency publishes it).
import { Fold } from "../shell/FoldCard";
import { type Bld, NeedsLists } from "./Dossier";
import { Conflicts, hasResearch, NotFound, ResearchState, WebHead, webNum, WebRow } from "./ResearchBits";
import { day, H } from "./sections/common";
import { Sales } from "./sections/sales";
import { Value } from "./sections/value";

const SCOPE: Record<string, string> = { whole_building: "whole building", portfolio: "in a portfolio", interest: "a part interest" };

export function PriceTab({ x }: { x: Bld }) {
  const { r, c, w } = x;
  const pr = hasResearch(w) ? w.price : undefined;
  const any = !!(pr?.construction_cost || pr?.sales?.length || pr?.asking_rent?.length);
  return (
    <>
      <NeedsLists x={x}>{() => <Value r={r!} c={c} />}</NeedsLists>
      <div className="folds">
        <Fold title="Sales" hint="recorded deeds" storageKey="dossier.sales">
          <NeedsLists x={x}>{() => <Sales r={r!} c={c} />}</NeedsLists>
        </Fold>
      </div>
      <H>From the web</H>
      {hasResearch(w) ? (
        <>
          <WebHead w={w} />
          {any ? (
            <dl className="bc-rows">
              <WebRow w={w} label="Construction cost" n={pr?.construction_cost} />
              {pr?.sales?.map((s, i) => (
                <WebRow key={i} w={w} label={day(s.date)} r={s.src}>
                  {`${webNum(s.price)} · ${SCOPE[s.scope] ?? s.scope}`}
                </WebRow>
              ))}
              {pr?.asking_rent?.map((a, i) => (
                <WebRow key={`r${i}`} w={w} label="Asking rent" r={a.src}>
                  {`${webNum(a.rent)} · ${a.what}`}
                </WebRow>
              ))}
            </dl>
          ) : (
            <p className="bc-miss">No published price found.</p>
          )}
          <Conflicts w={w} fields={["price", "sale", "cost", "rent"]} />
          <NotFound w={w} topics={["price"]} />
        </>
      ) : (
        <ResearchState w={w} />
      )}
    </>
  );
}
