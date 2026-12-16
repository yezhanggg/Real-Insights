// The census tract around the building (moved unchanged from ui/BuildingCard.tsx).
import { type DetailRec, type Est, has } from "../../../model/detail";
import { num, usd, usdShort, type Ctx, Row, Missing, H } from "./common";

export const usd0 = (e?: Est) => (e && e[0] != null ? usd(e[0]) : null);
export function Area({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const cs = has(r, "census");
  const t = cs?.tract != null ? d.tracts?.[cs.tract] : undefined;
  if (!t) return <Missing why={r.census?._m} k="census" c={c} />;
  const moe = (e?: Est, f: (n: number) => string = (n) => num(n)) => (e && e[1] != null ? ` ± ${f(e[1])}` : "");
  const pc = (x?: number) => (x != null ? `${num(x, 1)}%` : null);
  return (
    <>
      <p className="bc-note">
        The tract around the building, not the building: {t.name}
        {cs?.tract_share != null ? ` (${num(cs.tract_share * 100)}% of the footprint)` : ""}. Estimates ± 90% margin of error.
      </p>
      <dl className="bc-rows">
        <Row label="People" c={c} k="census" f="population">{t.population?.[0] != null ? `${num(t.population[0])}${moe(t.population)}` : null}</Row>
        <Row label="Median age" c={c} k="census" f="median_age">{t.median_age?.[0] != null ? `${num(t.median_age[0], 1)}${moe(t.median_age, (n) => num(n, 1))}` : null}</Row>
        <Row label="Household income" c={c} k="census" f="median_household_income">{t.median_household_income?.[0] != null ? `${usd0(t.median_household_income)}${moe(t.median_household_income, usd)} median` : null}</Row>
        <Row label="Gross rent" c={c} k="census" f="median_gross_rent">{t.median_gross_rent?.[0] != null ? `${usd0(t.median_gross_rent)}${moe(t.median_gross_rent, usd)} a month, median` : null}</Row>
        <Row label="Home value" c={c} k="census" f="median_home_value">{t.median_home_value?.[0] != null ? `${usd0(t.median_home_value)}${moe(t.median_home_value, usd)} median` : null}</Row>
        <Row label="Homes" c={c} k="census" f="housing_units">{t.housing_units?.[0] != null ? `${num(t.housing_units[0])}${moe(t.housing_units)}${t.vacancy_rate != null ? ` · ${num(t.vacancy_rate, 1)}% vacant` : ""}` : null}</Row>
        <Row label="Renters" c={c} k="census" f="renter_share" kind="derived">{pc(t.renter_share)}</Row>
        <Row label="Degree" c={c} k="census" f="bachelors_share" kind="derived">{t.bachelors_share != null ? `${pc(t.bachelors_share)} of adults have a bachelor's or more` : null}</Row>
        <Row label="Poverty" c={c} k="census" f="poverty_share" kind="derived">{t.poverty_share != null ? `${pc(t.poverty_share)} below the line` : null}</Row>
        <Row label="Walk or transit" c={c} k="census" f="walk_transit_share" kind="derived">{t.walk_transit_share != null ? `${pc(t.walk_transit_share)} of workers` : null}</Row>
      </dl>
      <H>Real-estate tax · the tract</H>
      <dl className="bc-rows">
        <Row label="Owing" c={c} k="census" f="tax_props_owing" tag="Revenue" miss="no tract figure published">
          {t.tax_props_owing != null ? `${num(t.tax_props_owing)} properties with an overdue balance` : null}
        </Row>
        <Row label="Owed" c={c} k="census" f="tax_balance" tag="Revenue">{t.tax_balance != null ? `${usdShort(t.tax_balance)} in all${t.tax_periods ? ` (tax years ${t.tax_periods})` : ""}` : null}</Row>
      </dl>
      <p className="bc-note">
        <a href={`https://censusreporter.org/profiles/14000US${t.geoid}`} target="_blank" rel="noreferrer">
          Tract profile
        </a>{" "}
        · GEOID {t.geoid}
      </p>
    </>
  );
}
