// Space and floor plan: reported areas first (OPA, building benchmarking, the web), then the schematic plates
// (modelled from the model's own levels, labelled so), then links to any public plans (links only: nothing
// re-hosted), then what is inside (places, licences, OSM).
import { has } from "../../model/detail";
import { Fold } from "../shell/FoldCard";
import { type Bld, NeedsLists, Skeleton } from "./Dossier";
import { Plates } from "./Plates";
import { Conflicts, Corroborations, hasResearch, NotFound, ResearchState, WebHead, webNum, WebRow } from "./ResearchBits";
import { H, m2, num, Row } from "./sections/common";
import { Inside } from "./sections/inside";

const PLAN_KIND: Record<string, string> = {
  measured_drawing: "Measured drawing",
  nomination_figure: "Register nomination figure",
  leasing_plan: "Leasing plan",
  archive_scan: "Archive scan",
};
const RIGHTS: Record<string, string> = { public_domain: "public domain", publisher_copyright: "publisher's copyright", unknown: "rights unknown" };

const SPACE_LABEL: [string, string][] = [
  ["gfa", "Gross area"],
  ["rentable_area", "Rentable area"],
  ["floors_above", "Floors above"],
  ["floors_below", "Floors below"],
  ["units", "Units"],
  ["hotel_keys", "Hotel rooms"],
  ["parking_spaces", "Parking"],
  ["typical_plate", "Typical floor"],
  ["floor_to_floor", "Floor to floor"],
];

export function SpaceTab({ x }: { x: Bld }) {
  const { r, c, w, floors } = x;
  const opa = has(r, "opa");
  const e = has(r, "energy");
  const sp = hasResearch(w) ? w.space : undefined;
  return (
    <>
      <H>Reported areas</H>
      {x.d && r ? (
        <dl className="bc-rows">
          <Row label="OPA livable" c={c} k="opa" f="livable_area_sqft" miss={r.opa?._m}>
            {opa?.livable_area_sqft ? `${num(opa.livable_area_sqft)} ft² · ${m2(opa.livable_area_sqft)} m²` : null}
          </Row>
          <Row label="Benchmarked" c={c} k="energy" f="floor_area_ft2" miss={r.energy?._m ?? "not a benchmarked building"}>
            {e?.floor_area_ft2 ? `${num(e.floor_area_ft2)} ft² · ${m2(e.floor_area_ft2)} m²${e.floor_area_year ? ` (${e.floor_area_year})` : ""}` : null}
          </Row>
          {sp &&
            hasResearch(w) &&
            SPACE_LABEL.map(([k, label]) => {
              const n = sp[k as keyof typeof sp];
              return n && !Array.isArray(n) ? <WebRow key={k} w={w} label={label} n={n} /> : null;
            })}
        </dl>
      ) : (
        <Skeleton rows={2} />
      )}
      {hasResearch(w) && (
        <>
          <Corroborations w={w} facts={["floor_area", "stories"]} />
          <Conflicts w={w} fields={["area", "stor", "floor", "unit"]} />
          {sp?.use_mix && sp.use_mix.length > 0 && (
            <>
              <H>Uses by floor</H>
              <dl className="bc-rows">
                {sp.use_mix.map((u, i) => (
                  <WebRow key={i} w={w} label={u.use} r={u.src}>
                    {`floors ${u.floors}${u.area ? ` · ${webNum(u.area)}` : ""}`}
                  </WebRow>
                ))}
              </dl>
            </>
          )}
        </>
      )}

      <H>Floor plates</H>
      {floors === undefined ? <Skeleton rows={3} /> : floors ? <Plates f={floors} /> : <p className="bc-miss">No schematic plates for this model yet.</p>}

      <H>Plans</H>
      {hasResearch(w) ? (
        w.floor_plans && w.floor_plans.length > 0 ? (
          <ul className="bc-plans">
            {w.floor_plans.map((p, i) => (
              <li key={i}>
                <a href={p.url} target="_blank" rel="noreferrer">
                  {PLAN_KIND[p.kind] ?? p.kind}: {p.floors}
                </a>
                <span className="bc-sub">
                  {p.publisher} · {RIGHTS[p.rights] ?? p.rights} · opens the source{p.note ? ` · ${p.note}` : ""}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <>
            <p className="bc-miss">No public plan found.</p>
            <NotFound w={w} topics={["floor_plans", "space"]} />
          </>
        )
      ) : (
        <ResearchState w={w} />
      )}
      {hasResearch(w) && <WebHead w={w} />}

      <div className="folds">
        <Fold title="What is inside" hint="places, licences, OSM">
          <NeedsLists x={x}>{() => <Inside r={r!} c={c} />}</NeedsLists>
        </Fold>
      </div>
    </>
  );
}
