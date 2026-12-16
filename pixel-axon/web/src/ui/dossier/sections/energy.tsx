// Building benchmarking (moved unchanged from ui/BuildingCard.tsx).
import { type DetailRec, has, term } from "../../../model/detail";
import { num, type Ctx, Row, Missing, H, Spark, seriesOf } from "./common";

export function Energy({ r, c, index }: { r: DetailRec; c: Ctx; index: number }) {
  const d = c.d!;
  const e = has(r, "energy");
  if (!e) return <Missing why={r.energy?._m} k="energy" c={c} />;
  const star = seriesOf(e.energy_star_series);
  const eui = seriesOf(e.site_eui_series);
  const shared = e.shares_property_with?.length ? e.shares_property_with.length + 1 : 0;
  return (
    <>
      <p className="bc-note">
        Reported by the owner to the City ({e.year}), unaudited{e.property_name ? `, as “${e.property_name}”` : ""}.
        {shared ? ` One property of ${shared} model buildings; the values are the whole property's${e.property_main_building === index ? "" : ", not this footprint's"}.` : ""}
      </p>
      <dl className="bc-rows">
        <Row label="ENERGY STAR" c={c} k="energy" f="energy_star_score">{e.energy_star_score != null ? `${e.energy_star_score} of 100` : null}</Row>
        <Row label="Site EUI" c={c} k="energy" f="site_eui">{e.site_eui != null ? `${num(e.site_eui, 1)} kBtu/ft²` : null}</Row>
        <Row label="Source EUI" c={c} k="energy" f="source_eui">{e.source_eui != null ? `${num(e.source_eui, 1)} kBtu/ft²` : null}</Row>
        <Row label="Emissions" c={c} k="energy" f="ghg_tco2e">{e.ghg_tco2e != null ? `${num(e.ghg_tco2e)} t CO₂e a year` : null}</Row>
        {e.ghg_kgco2e_per_ft2 != null && (
          <Row label="Intensity" c={c} k="energy" f="ghg_kgco2e_per_ft2" kind="derived">
            {`${num(e.ghg_kgco2e_per_ft2, 2)} kg CO₂e/ft² · ${num(e.ghg_kgco2e_per_ft2 / 0.09290304, 1)} /m²`}
          </Row>
        )}
        <Row label="Floor area" c={c} k="energy" f="floor_area_ft2" kind="reported" extra={e.floor_area_flag ? `Warning: ${e.floor_area_flag}` : undefined}>
          {e.floor_area_ft2 != null ? `${num(e.floor_area_ft2)} ft² as reported${e.floor_area_year ? ` (${e.floor_area_year})` : ""}${e.floor_area_flag ? " ⚠" : ""}` : null}
        </Row>
        {e.water_kgal != null && <Row label="Water" c={c} k="energy" f="water_kgal">{`${num(e.water_kgal)} thousand gallons`}</Row>}
        <Row label="Type" c={c} k="energy" f="property_type">{term(d, e.property_type)}</Row>
      </dl>
      {star && (
        <>
          <H>ENERGY STAR score by year</H>
          <Spark years={star.years} values={star.values} fmt={(n) => String(n)} label="ENERGY STAR score by year" domain={[0, 100]} />
        </>
      )}
      {eui && (
        <>
          <H>Site EUI by year</H>
          <Spark years={eui.years} values={eui.values} fmt={(n) => num(n, 1)} label="Site energy use intensity by year, kBtu per square foot" />
        </>
      )}
    </>
  );
}
