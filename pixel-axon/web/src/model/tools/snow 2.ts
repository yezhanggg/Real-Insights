// Snow (plan.md, Spec F): the snow tool's lines for the probe card. How long the chosen storm's snow lies at a spot,
// from that spot's hours of direct sun on the day the storm ended (shadowEngine.ts, bare trees) and the real weather
// after it (snowModel.ts, method content/methods/snow-melt.md). The storm and the weather are observed; the melt at
// the spot is modelled, and its lines say so.
import type { LoadedModel } from "../load";
import type { ProbePoint, ProbeSection } from "./contract";
import { whenShadowEngine } from "./shadowEngine";
import { clearLabel, daysToClear, leftShare } from "./snowModel";
import { cmLabel, loadSnowClimate, scenarioOf, useSnow } from "./snowStore";
import { dateLabel, hoursLabel } from "./sunMath";

export async function snowAt(model: LoadedModel, p: ProbePoint): Promise<ProbeSection | null> {
  const data = await loadSnowClimate(model.ref.base);
  if (!data) return null;
  const eng = await whenShadowEngine();
  const s = useSnow.getState();
  const sc = scenarioOf({ ...s, data }, data.point.lat, data.point.lon);
  if (!sc) return null;
  const r = await eng.hoursAt(sc.sunDate, false, p.x, p.z);
  if (!r) return null;
  const f = r.job.dayLength > 0 ? Math.min(1, r.hours / r.job.dayLength) : 0;
  const lasts = daysToClear(sc, f);
  const n = sc.days.length;
  const days = Math.min(s.days, n);
  const storm = sc.storm;
  const rows: ProbeSection["rows"] = [
    storm
      ? { label: "Storm", value: cmLabel(sc.depthCm), note: `${sc.label}, observed at PHL (NOAA GHCN-Daily)` }
      : { label: "Storm", value: cmLabel(sc.depthCm), note: "illustrative size, typical late-January weather (1991–2020 normals)" },
    { label: "Lies for", value: sc.waterMm > 0 ? clearLabel(lasts, n) : "–", note: "until it melts here", modelled: true },
    { label: "Storm-day sun", value: hoursLabel(r.hours, 15), note: `direct, on ${dateLabel(sc.sunDate, !!storm)} (bare trees)`, modelled: true },
  ];
  if (sc.waterMm > 0) {
    const left = leftShare(sc, days, f);
    const date = days > 0 ? sc.days[Math.max(0, Math.ceil(days) - 1)]?.date : null;
    rows.push({
      label: `Day ${Math.round(days)}`,
      value: left <= 0 ? "Melted" : `${Math.round(left * 100)}% of the snow left`,
      note: date ? `after the storm (${dateLabel(date, !!storm)})` : "the storm has just ended",
      modelled: true,
    });
  }
  if (storm && storm.observed_clear_day != null)
    rows.push({
      label: "At the airport",
      value: `gone by the morning of day ${storm.observed_clear_day}`,
      note: `observed snow depth at PHL (open ground)${storm.later_snow_day != null && storm.later_snow_day <= storm.observed_clear_day ? `; more snow fell on day ${storm.later_snow_day}` : ""}`,
    });
  return {
    title: "Snow",
    rows,
    source: storm
      ? "Weather observed: NOAA GHCN-Daily (PHL), NASA POWER sky. Melt modelled from the spot's sun (2024 lidar model), not a forecast. Method: snow melt (awaiting approval)."
      : "Weather: NOAA 1991–2020 normals (PHL), NASA POWER average sky. Melt modelled from the spot's sun (2024 lidar model), not a forecast. Method: snow melt (awaiting approval).",
  };
}
