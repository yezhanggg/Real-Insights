// What is inside: places, licences, OSM (moved unchanged from ui/BuildingCard.tsx).
import { type Detail, type DetailRec, has, term } from "../../../model/detail";
import { num, day, type Ctx, Chip, Row, Missing, H } from "./common";

export const POI_LABEL: [string, string][] = [
  ["poi_food_drink", "Food & drink"],
  ["poi_shops", "Shops"],
  ["poi_offices", "Offices"],
  ["poi_lodging", "Lodging"],
  ["poi_health", "Health"],
  ["poi_culture", "Culture"],
  ["poi_other", "Other"],
];
export const GROUP_LABEL: Record<string, string> = {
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
export const groupLabel = (d: Detail, k: string | number) => GROUP_LABEL[term(d, k) ?? ""] ?? term(d, k) ?? "";
export const catLabel = (s?: string) => (s ? s.replace(/_/g, " ") : "");

export function Inside({ r, c }: { r: DetailRec; c: Ctx }) {
  return (
    <>
      <Places r={r} c={c} />
      <Licences r={r} c={c} />
      <H>OpenStreetMap</H>
      <OsmInside r={r} c={c} />
    </>
  );
}

export function Places({ r, c }: { r: DetailRec; c: Ctx }) {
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

export function Licences({ r, c }: { r: DetailRec; c: Ctx }) {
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

export function OsmInside({ r, c }: { r: DetailRec; c: Ctx }) {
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
