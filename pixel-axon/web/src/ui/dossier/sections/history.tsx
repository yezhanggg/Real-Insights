// Designations and the registers (moved unchanged from ui/BuildingCard.tsx).
import { type DetailRec, has } from "../../../model/detail";
import { num, day, type Ctx, Chip, Row, Missing, H } from "./common";

export function History({ r, c }: { r: DetailRec; c: Ctx }) {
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
