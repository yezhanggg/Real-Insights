// Recorded sales, never names (moved unchanged from ui/BuildingCard.tsx).
import { type DetailRec, has } from "../../../model/detail";
import { num, usd, day, type Ctx, Row, Missing, H } from "./common";

export function Sales({ r, c }: { r: DetailRec; c: Ctx }) {
  const s = has(r, "sales");
  if (!s) return <Missing why={r.sales?._m} k="sales" c={c} />;
  return (
    <>
      <p className="bc-note">Dates and prices from recorded deeds; never names.</p>
      <dl className="bc-rows">
        <Row label="Sold as" c={c} k="sales" f="kind">{s.kind === "condo" ? "Condo units, one by one" : "Whole building"}</Row>
        <Row label="Sales" c={c} k="sales" f="sales_count">{s.sales_count != null ? `${num(s.sales_count)} since ${day(s.first_sale_date).slice(-4)}, ${num(s.sales_count_10y ?? 0)} in the last 10 years` : null}</Row>
        <Row label="Latest" c={c} k="sales" f="latest_sale_price">
          {s.latest_sale_price != null ? `${usd(s.latest_sale_price)} · ${day(s.latest_sale_date)}${s.latest_sale_parcels ? ` (deed for ${s.latest_sale_parcels} parcels)` : ""}` : null}
        </Row>
        {s.kind === "condo" && (
          <>
            <Row label="Unit sales" c={c} k="sales" f="unit_sales_5y">{s.unit_sales_5y != null ? `${num(s.unit_sales_5y)} in 5 years (${num(s.unit_sales_prev_5y ?? 0)} the 5 before)` : null}</Row>
            <Row label="Median unit" c={c} k="sales" f="unit_median_price_5y" kind="derived">
              {s.unit_median_price_5y != null ? `${usd(s.unit_median_price_5y)}${s.unit_median_price_prev_5y != null ? ` (was ${usd(s.unit_median_price_prev_5y)})` : ""}` : null}
            </Row>
            {s.bulk_sales ? <Row label="Bulk sales" c={c} k="sales" f="bulk_sales">{num(s.bulk_sales)}</Row> : null}
          </>
        )}
      </dl>
      {s.last_sales && s.last_sales.length > 0 && (
        <>
          <H>Last sales</H>
          <ul className="bc-list">
            {s.last_sales.map((x, i) => (
              <li key={i}>
                <span className="bc-date">{day(x.date)}</span>
                <span className="bc-num">{usd(x.price)}</span>
                {x.parcels ? <span className="bc-sub">deed for {x.parcels} parcels</span> : null}
              </li>
            ))}
          </ul>
        </>
      )}
      {s.nominal_dropped ? <p className="bc-note">{`${num(s.nominal_dropped)} nominal transfers (under $1,000) not counted.`}</p> : null}
    </>
  );
}
