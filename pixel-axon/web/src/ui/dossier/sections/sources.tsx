// Every source with vintage and licence (moved unchanged from ui/BuildingCard.tsx).
import { useEffect, useMemo, useRef } from "react";
import { type DetailRec, has, type SectionKey } from "../../../model/detail";
import { NAME_HOW, SRC_NAME, TABS, day, type Ctx } from "./common";

export function Sources({ r, c, focus }: { r?: DetailRec; c: Ctx; focus: string | null }) {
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
