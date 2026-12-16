// "modelled · not yet approved" (or "modelled · approved") for a value made by a method in
// Real-Insights/content/methods/<id>.md. tools/methods.mjs writes data/methods.json from the files' front matter
// before dev and build; until it loads, or if the method is not listed, the badge says "not yet approved".
import { useEffect, useState } from "react";
import "./method-badge.css";

export type Method = { id: string; title: string; approved: boolean; approved_by: string | null; summary: string };

let list: Promise<Map<string, Method>> | null = null;
/** data/methods.json, fetched once. */
export function loadMethods(): Promise<Map<string, Method>> {
  list ??= fetch(`${import.meta.env.BASE_URL}data/methods.json`)
    .then((r) => (r.ok ? (r.json() as Promise<{ methods: Method[] }>) : { methods: [] }))
    .then((j) => new Map(j.methods.map((m) => [m.id, m])))
    .catch(() => new Map<string, Method>());
  return list;
}

export function MethodBadge({ id, className }: { id: string; className?: string }) {
  const [m, setM] = useState<Method | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    loadMethods().then((all) => live && setM(all.get(id) ?? null));
    return () => {
      live = false;
    };
  }, [id]);
  const ok = !!m?.approved;
  return (
    <span className={"method-badge" + (ok ? " approved" : "") + (className ? ` ${className}` : "")} title={m ? `Method: ${m.title}${m.approved_by ? ` (approved by ${m.approved_by})` : ""}` : `Method: ${id}`}>
      modelled · {ok ? "approved" : "not yet approved"}
    </span>
  );
}
