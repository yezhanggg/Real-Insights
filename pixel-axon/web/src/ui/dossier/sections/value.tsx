// Assessment, value over time, public ownership, stormwater (moved unchanged from ui/BuildingCard.tsx).
import { tidyUse as tidy } from "../../../model/format";
import { type DetailRec, has, term } from "../../../model/detail";
import { num, usd, usdShort, m2, day, pct, type Ctx, Row, Missing, H, Spark } from "./common";

export function Value({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const opa = has(r, "opa");
  const a = has(r, "assessments");
  const series = a?.market_value_by_year;
  return (
    <>
      <H>Assessment · OPA</H>
      {opa ? (
        <dl className="bc-rows">
          <Row label="Market value" c={c} k="opa" f="market_value">{opa.market_value != null ? usd(opa.market_value) : null}</Row>
          <Row label="Taxable" c={c} k="opa" f="taxable_value">{opa.taxable_value != null ? usd(opa.taxable_value) : null}</Row>
          <Row label="Exempt" c={c} k="opa" f="exempt_value">{opa.exempt_value != null ? usd(opa.exempt_value) : null}</Row>
          <Row label="Per m² floor" c={c} k="opa" f="market_value_per_m2" kind="derived">{opa.market_value_per_m2 ? `${usd(opa.market_value_per_m2)} /m²` : null}</Row>
          <Row label="Lot area" c={c} k="opa" f="land_area_sqft">{opa.land_area_sqft ? `${num(opa.land_area_sqft)} ft² · ${m2(opa.land_area_sqft)} m²` : null}</Row>
          <Row label="Category" c={c} k="opa" f="category" extra={opa.category_mix?.map(([k, n]) => `${k}: ${n}`).join("\n")}>
            {tidy(term(d, opa.category))}
            {opa.category_mix ? ` (+${opa.category_mix.length - 1} more)` : ""}
          </Row>
          <Row label="Condition" c={c} k="opa" f="exterior_condition_label">
            {term(d, opa.exterior_condition_label) ? `outside ${term(d, opa.exterior_condition_label)?.toLowerCase()}, inside ${term(d, opa.interior_condition_label)?.toLowerCase() ?? "not recorded"}` : null}
          </Row>
          <Row label="Grade" c={c} k="opa" f="quality_grade">{term(d, opa.quality_grade)}</Row>
          <Row label="Records" c={c} k="opa" f="records">{opa.records != null ? `${num(opa.records)} OPA account${opa.records === 1 ? "" : "s"}` : null}</Row>
          <Row label="Parcel" c={c} k="opa" f="main_parcel">
            {opa.main_parcel ? (
              <a href={`https://property.phila.gov/?p=${opa.main_parcel}`} target="_blank" rel="noreferrer">
                {opa.main_parcel}
              </a>
            ) : null}
          </Row>
        </dl>
      ) : (
        <Missing why={r.opa?._m} k="opa" c={c} />
      )}
      <H>Value over time</H>
      {a && series && series.length > 2 ? (
        <>
          <Spark
            years={series.slice(1).map((_, i) => (series[0] as number) + i)}
            values={series.slice(1)}
            fmt={usdShort}
            label="Assessed market value by tax year"
          />
          <dl className="bc-rows">
            {a.change_pct_total != null && (
              <Row label="Change" c={c} k="assessments" f="change_pct_total" kind="derived">
                {`${pct(a.change_pct_total)} since ${series[0]}`}
              </Row>
            )}
            {a.change_pct_5y != null && (
              <Row label="Last 5 years" c={c} k="assessments" f="change_pct_5y" kind="derived">
                {pct(a.change_pct_5y)}
              </Row>
            )}
            {a.parcels_shared ? (
              <Row label="Note" c={c} k="assessments" f="parcels_shared">
                {`${a.parcels_shared} parcel${a.parcels_shared === 1 ? " is" : "s are"} shared with another building, summed in full here; the current value above is OPA's.`}
              </Row>
            ) : null}
          </dl>
        </>
      ) : (
        <Missing why={r.assessments?._m ?? "Not enough tax years with a value to draw a history."} k="assessments" c={c} />
      )}
      <PublicStatus r={r} c={c} />
      <Stormwater r={r} c={c} />
    </>
  );
}

export function PublicStatus({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const ct = has(r, "city");
  return (
    <>
      <H>Public ownership · City</H>
      {ct ? (
        <dl className="bc-rows">
          <Row label="Public owner" c={c} k="city" f="public_owner" extra={ct.public_records ? `${ct.public_records} of ${ct.records ?? "?"} OPA records` : undefined}
            miss={ct.records ? `no public body among the owners of ${num(ct.records)} OPA record${ct.records === 1 ? "" : "s"} (other owners are never named)` : undefined}>
            {ct.public_owner?.length ? `${ct.public_owner.join(", ")}${ct.public_value_share != null && ct.public_value_share < 0.995 ? ` (${num(ct.public_value_share * 100)}% of the value)` : ""}` : null}
          </Row>
          {ct.facility && (
            <Row label="City facility" c={c} k="city" f="facility" extra={ct.facilities ? `${ct.facilities} facilities here; the City-owned one shown.` : undefined}>
              {`${ct.facility}${term(d, ct.facility_type) ? ` · ${term(d, ct.facility_type)}` : ""} · ${ct.facility_city_owned ? "City-owned" : `City ${(term(d, ct.facility_use) ?? "tenant").toLowerCase()}`}`}
            </Row>
          )}
          {ct.vacant_indicator && (
            <Row label="Vacancy" c={c} k="city" f="vacant_indicator" kind="estimate">
              <span className="bc-hot">{`On the City's likely-vacant list (score ${num(ct.vacant_score ?? 0, 2)}, ${day(ct.vacant_updated)})`}</span>
            </Row>
          )}
        </dl>
      ) : (
        <Missing why={r.city?._m} k="city" c={c} />
      )}
    </>
  );
}

export function Stormwater({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const w = has(r, "pwd");
  return (
    <>
      <H>Stormwater · PWD</H>
      {w ? (
        <dl className="bc-rows">
          <Row label="Lot" c={c} k="pwd" f="gross_area_sqft" extra={w.parcels && w.parcels > 1 ? `${w.parcels} billing parcels` : undefined}>
            {w.gross_area_sqft != null ? `${num(w.gross_area_sqft)} ft² · ${m2(w.gross_area_sqft)} m²` : null}
          </Row>
          <Row label="Impervious" c={c} k="pwd" f="impervious_area_sqft">
            {w.impervious_area_sqft != null ? `${num(w.impervious_area_sqft)} ft²${w.impervious_share != null ? ` · ${num(w.impervious_share * 100)}% of the lot` : ""}` : null}
          </Row>
          <Row label="Charge" c={c} k="pwd" f="charge_month">
            {w.charge_month != null ? `$${num(w.charge_month, 2)} a month${w.credits ? " (with credits)" : ""}` : null}
          </Row>
          <Row label="Billed as" c={c} k="pwd" f="billing_class">{term(d, w.billing_class)}</Row>
        </dl>
      ) : (
        <Missing why={r.pwd?._m} k="pwd" c={c} />
      )}
    </>
  );
}
