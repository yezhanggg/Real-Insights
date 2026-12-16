// The building's key facts and the cross-check (moved unchanged from ui/BuildingCard.tsx).
import { footprintWords, tidyUse as tidy } from "../../../model/format";
import { type DetailRec, fixOf, has, mainUse, term } from "../../../model/detail";
import type { BuildingInfo } from "../../../model/info";
import { SRC_NAME, num, usd, ftOf, m2, day, type Ctx, Row, H, wdBuilt } from "./common";

// ---- the tabs' contents ----
export function Overview({ r, b, c, rows, more }: { r?: DetailRec; b?: BuildingInfo; c: Ctx; rows: [string, string][]; more: boolean }) {
  if (!r || !c.d) {
    // the instant rows (buildings.json) while the detail loads
    return (
      <dl className="bc-rows">
        {rows.map(([k, v]) => (
          <div className="bc-row" key={k}>
            <dt>{k}</dt>
            <dd className={v === "not recorded" ? "nd" : undefined}>{v}</dd>
          </div>
        ))}
        {b?.source && <p className="bc-foot">{b.source}</p>}
      </dl>
    );
  }
  const d = c.d;
  const opa = has(r, "opa");
  const osm = has(r, "osm");
  const z = has(r, "zoning");
  const h = b?.height_m;
  const other = r.name.other ?? [];
  const fh = fixOf(r, "height_m");
  const fs = fixOf(r, "stories");
  const fy = fixOf(r, "year_built");
  const fa = fixOf(r, "address");
  return (
    <>
    <dl className="bc-rows">
      {b?.address && (
        <Row label="Address" c={c} k="model" tag={b.footprint ? "OSM" : "City"}
          extra={b.footprint ? "Address from the OpenStreetMap building the outline comes from (addr:* tags)." : "Address from the City's footprint and OPA records, as the model holds it (buildings.json)."}>
          {b.address}
        </Row>
      )}
      <FootprintRows b={b} c={c} />
      {!b?.address && fa && <Row label="Address" c={c} k="checks" f="address" extra={fa[2]}>{String(fa[0])}</Row>}
      {fh && (
        <Row label="Height" c={c} k="checks" f="height_m" extra={`From ${fh[1]}: ${fh[2]}`}>
          {`${num(Number(fh[0]), 1)} m · ${ftOf(Number(fh[0]))} ft (checked)`}
        </Row>
      )}
      <Row label={fh ? "Lidar height" : "Height"} c={c} k="model" f="height_m">
        {h != null && h > 0 ? `${num(h, h < 100 ? 1 : 0)} m · ${ftOf(h)} ft` : null}
      </Row>
      {osm?.height != null && (
        <Row label="OSM height" c={c} k="osm" f="height" extra="Mapped in OSM; may describe a whole complex. The model's height is the lidar one above.">
          {`${num(osm.height, 1)} m · ${ftOf(osm.height)} ft`}
        </Row>
      )}
      {fs && (
        <Row label="Stories" c={c} k="checks" f="stories" extra={`From ${fs[1]}: ${fs[2]}`}>
          {`${fs[0]} (checked; OPA says ${opa?.stories ?? "?"})`}
        </Row>
      )}
      {!fs && (
        <Row label="Stories" c={c} k="opa" f="stories" miss={r.opa?._m}>
          {opa?.stories ? String(opa.stories) : null}
        </Row>
      )}
      {osm?.building_levels != null && (
        <Row label="OSM floors" c={c} k="osm" f="building_levels">
          {String(osm.building_levels)}
        </Row>
      )}
      {fy && (
        <Row label="Built" c={c} k="checks" f="year_built" extra={`From ${fy[1]}: ${fy[2]}`}>
          {`${fy[0]} (checked)`}
        </Row>
      )}
      <Row label={fy ? "Built (OPA)" : "Built"} c={c} k="opa" f="year_built" kind={opa?.year_built_estimated ? "estimate" : undefined} miss={r.opa?._m}>
        {opa?.year_built ? `${opa.year_built}${opa.year_built_estimated ? " (estimated)" : ""}` : null}
      </Row>
      {wdBuilt(r) && wdBuilt(r) !== opa?.year_built && (
        <Row label="Built (Wikidata)" c={c} k="wikidata" f="built_year">
          {String(wdBuilt(r))}
        </Row>
      )}
      <Row label="Use" c={c} k="opa" f="use" miss={r.opa?._m} extra={opa?.use_value_share != null ? `${num(opa.use_value_share * 100)}% of the market value is in this use.` : undefined}>
        {tidy(mainUse(d, opa)) ?? null}
      </Row>
      {opa?.use_conflict && (
        <Row label="Note" c={c} k="opa" f="use_conflict">
          <span className="bc-hot">{opa.use_conflict}</span>
        </Row>
      )}
      <Row label="Floor area" c={c} k="opa" f="livable_area_sqft" miss={r.opa?._m}>
        {opa?.livable_area_sqft ? `${num(opa.livable_area_sqft)} ft² · ${m2(opa.livable_area_sqft)} m²` : null}
      </Row>
      <Row label="Market value" c={c} k="opa" f="market_value" miss={r.opa?._m}>
        {opa?.market_value != null ? usd(opa.market_value) : null}
      </Row>
      <Row label="Zoning" c={c} k="zoning" f="zoning" miss={r.zoning?._m}>
        {z?.zoning ? `${z.zoning} · ${d.zoning_rules[z.zoning]?.name ?? z.zoning_name ?? ""}` : null}
      </Row>
      {other.length > 0 && (
        <Row label="Also called" c={c} k="name" f="v" extra={other.map(([n, s]) => `${n}: ${SRC_NAME[s] ?? s}`).join("\n")}>
          {other.map(([n]) => n).join(" · ")}
        </Row>
      )}
    </dl>
    {more && <CrossCheck r={r} c={c} />}
    </>
  );
}

/** Where the outline came from, for a building the City footprints miss or a City footprint edited from the lidar. */
export function FootprintRows({ b, c }: { b?: BuildingInfo; c: Ctx }) {
  if (!b?.footprint && !b?.footprint_note) return null;
  return (
    <>
      {b.footprint && (
        <Row label="Footprint" c={c} k="model" f="footprint" kind={b.footprint === "lidar" ? "derived" : undefined}
          tag={b.footprint === "overture" ? "Overture" : b.footprint === "osm" ? "OSM" : "lidar"}
          extra={[b.footprint_ref, b.footprint_vintage ? `Vintage: ${b.footprint_vintage}` : null].filter(Boolean).join("\n")}>
          {footprintWords(b)}
        </Row>
      )}
      {b.part_of != null && (
        <Row label="Part of" c={c} k="model" f="footprint" extra="The City footprint this outline continues: an edge or a court of the same building that the City outline leaves out.">
          {c.d?.buildings[b.part_of]?.name?.v?.trim() || b.part_of_name || `building ${b.part_of + 1}`}
        </Row>
      )}
      {b.footprint_note && (
        <Row label="Footprint" c={c} k="model" f="footprint_note" kind="derived" tag="City + lidar">
          {b.footprint_note.charAt(0).toUpperCase() + b.footprint_note.slice(1)}
        </Row>
      )}
    </>
  );
}

export const signed = (x: number) => `${x > 0 ? "+" : x < 0 ? "−" : "±"}${num(Math.abs(x), 1)} m`;

/** Other datasets' outline of the same building, against the model's lidar height. */
export function CrossCheck({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const ob = has(r, "overture_buildings");
  const st = has(r, "structures");
  const cs = r.checks?.c ?? [];
  return (
    <>
      <H>Cross-check</H>
      <dl className="bc-rows">
      {cs.map(([kind, text], i) => (
        <Row key={i} label={i === 0 ? "Disagree" : ""} c={c} k="checks" f="c" extra={`Kind: ${kind}`}>
          {text}
        </Row>
      ))}
      <Row label="Overture" c={c} k="overture_buildings" f="height" miss={r.overture_buildings?._m}
        extra={ob ? `Outline from ${term(d, ob.source) ?? "?"}${ob.height_source ? `; height from ${term(d, ob.height_source)}` : ""}; ${num((ob.overlap ?? 0) * 100)}% overlap.` : undefined}>
        {ob ? [ob.height != null ? `${num(ob.height, 1)} m (${signed(ob.height_diff ?? 0)} vs lidar)` : "no height", ob.num_floors ? `${ob.num_floors} floors` : null, term(d, ob.subtype)].filter(Boolean).join(" · ") : null}
      </Row>
      <Row label="FEMA type" c={c} k="structures" f="occ_cls" miss={r.structures?._m}
        extra={st ? `USA Structures outline (${term(d, st.source) ?? "?"}, imagery ${day(st.image_date)}); ${num((st.overlap ?? 0) * 100)}% overlap.${st.height != null ? ` Height ${num(st.height, 1)} m (${signed(st.height_diff ?? 0)} vs lidar).` : ""}` : undefined}>
        {st ? [term(d, st.occ_cls), term(d, st.prim_occ)].filter(Boolean).join(" · ") : null}
      </Row>
      </dl>
    </>
  );
}
