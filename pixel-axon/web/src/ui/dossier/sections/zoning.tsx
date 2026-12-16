// Zoning district and its limits (moved unchanged from ui/BuildingCard.tsx).
import { type DetailRec, has, type ZoningRule } from "../../../model/detail";
import { num, type Ctx, Chip, Row, Missing, H } from "./common";

export const LIMIT_LABEL: Record<string, string> = {
  max_far_pct: "Max floor area",
  max_far_pct_far_map: "With the FAR map",
  max_height_ft: "Max height",
  max_occupied_area: "Lot coverage",
  min_side_yard: "Side yard",
  min_side_yard_ft: "Side yard",
  min_rear_yard: "Rear yard",
  min_rear_yard_ft: "Rear yard",
  min_lot_width_ft: "Min lot width",
  min_lot_area_sqft: "Min lot area",
  dwelling_unit_density: "Density",
  dimensions: "Dimensions",
};
export function limitText(k: string, v: unknown): string {
  if (typeof v === "number") {
    if (k.endsWith("_pct")) return `${num(v)}% of lot area (FAR ${num(v / 100, 1)})`;
    if (k.endsWith("_ft")) return `${num(v)} ft`;
    if (k.endsWith("_sqft")) return `${num(v)} ft²`;
    return num(v);
  }
  if (v && typeof v === "object")
    return Object.entries(v as Record<string, unknown>)
      .map(([kk, vv]) => `${kk.replace(/_/g, " ")}: ${vv}`)
      .join("; ");
  return String(v);
}

export function Zoning({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const z = has(r, "zoning");
  if (!z) return <Missing why={r.zoning?._m} k="zoning" c={c} />;
  const rule: ZoningRule | undefined = z.zoning ? d.zoning_rules[z.zoning] : undefined;
  const limits = Object.entries(rule?.limits ?? {}).filter(([k]) => !k.endsWith("_note") && !k.startsWith("bonus_"));
  const bonus = Object.entries(rule?.limits ?? {}).filter(([k]) => k.startsWith("bonus_"));
  const ovs = (z.overlays ?? []).map((i) => d.overlays[i]).filter(Boolean);
  const ruleSrc = rule?.source ? `District limits: ${rule.code_section ?? "Phila. Code Title 14"}, via the City Planning Commission's Zoning Quick Guide (${rule.source}).` : undefined;
  return (
    <>
      <div className="bc-zone">
        <span className="bc-zone-code">{z.zoning}</span>
        <span>
          <b>{rule?.name ?? z.zoning_name}</b>
          <span className="bc-sub">{rule?.intent ?? z.zoning_group}</span>
        </span>
        <Chip c={c} k="zoning" f="zoning" />
      </div>
      <dl className="bc-rows">
        {z.zoning_share != null && z.zoning_share < 0.995 && (
          <Row label="Coverage" c={c} k="zoning" f="zoning_share" kind="derived">
            {`${num(z.zoning_share * 100)}% of the footprint${z.zoning_2 ? `; ${z.zoning_2} on ${num((z.zoning_2_share ?? 0) * 100)}%` : ""}${z.zoning_outside_share ? `; ${num(z.zoning_outside_share * 100)}% over the street line` : ""}`}
          </Row>
        )}
        {limits.map(([k, v]) => (
          <Row key={k} label={LIMIT_LABEL[k] ?? k.replace(/_/g, " ")} c={c} k="zoning" f="zoning" extra={ruleSrc}>
            {limitText(k, v)}
          </Row>
        ))}
        {bonus.length > 0 &&
          bonus.map(([k, v]) => (
            <Row key={k} label={k === "bonus_far_pct" ? "FAR bonuses" : "Height bonuses"} c={c} k="zoning" f="zoning" extra={ruleSrc}>
              {limitText(k, v)}
            </Row>
          ))}
      </dl>
      {rule?.code_url && (
        <p className="bc-note">
          Base limits only; overlays can change them.{" "}
          <a href={rule.source ?? rule.code_url} target="_blank" rel="noreferrer">
            Zoning Quick Guide
          </a>{" "}
          ·{" "}
          <a href={rule.code_url} target="_blank" rel="noreferrer">
            {rule.code_section ?? "Code"}
          </a>
        </p>
      )}
      {ovs.length > 0 && (
        <>
          <H>Overlays · {ovs.length}</H>
          <ul className="bc-tags">
            {ovs.map((o) => (
              <li key={o} title={o}>
                {o.replace("/CTR Center City Overlay District - ", "CTR: ").replace("/CTR Center City Overlay District", "Center City Overlay (/CTR)")}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
