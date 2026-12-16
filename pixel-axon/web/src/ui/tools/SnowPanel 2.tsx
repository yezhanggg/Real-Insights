// The snow tool's controls in the Tools card: the storm (a real one at Philadelphia International Airport, or a typical
// late-January snowfall of a chosen depth), the days since it, and the view: the snow as it lies on that day, or how
// many days it lasts at each spot. The storms and the weather are observed; the melt is modelled, and says so.
import type { CSSProperties } from "react";
import { useEffect, useMemo } from "react";
import { type ModelInfo, modelBase } from "../../model/info";
import { MELT_RAMP } from "../../model/tools/shadowRamps";
import { clearLabel, daysToClear, stormLabel } from "../../model/tools/snowModel";
import { cmLabel, loadSnowClimate, scenarioOf, type SnowView, TYPICAL_DEPTHS, tempLabel, useSnow } from "../../model/tools/snowStore";
import { dateLabel } from "../../model/tools/sunMath";
import { jobKey, setSunGeo, useSunJobs } from "../../model/tools/sunStore";
import "../../model/tools/sunTools.css";
import { Seg } from "../Seg";
import "./snowPanel.css";

const MAX_DEPTH = 70;

export function SnowPanel({ info }: { info: ModelInfo }) {
  useEffect(() => setSunGeo(info), [info]);
  useEffect(() => void loadSnowClimate(modelBase(info.site)), [info]);
  const scenario = useSnow((s) => s.scenario);
  const depth = useSnow((s) => s.depth);
  const days = useSnow((s) => s.days);
  const view = useSnow((s) => s.view);
  const data = useSnow((s) => s.data);
  const status = useSnow((s) => s.status);
  const set = useSnow((s) => s.set);
  const sc = useMemo(() => (data ? scenarioOf({ scenario, depth, data }, data.point.lat, data.point.lon) : null), [scenario, depth, data]);
  const progress = useSunJobs((s) => (sc ? s.progress[jobKey(sc.sunDate, false)] : undefined));

  if (status === "missing") return <p className="sun-cap snow-panel">No weather record for this model yet (model3d/snow_climate.py).</p>;
  if (!data || !sc) return <p className="sun-cap snow-panel">Loading the storms…</p>;

  const n = sc.days.length;
  const d = Math.min(days, n);
  const fast = daysToClear(sc, 1);
  const slow = daysToClear(sc, 0);
  const storm = sc.storm;
  const today = d > 0 ? sc.days[Math.ceil(d) - 1] : null;
  const storms = [...data.storms].reverse();
  const preset = TYPICAL_DEPTHS.find((p) => Math.abs(p.depth - depth) < 0.05);
  const allGone = slow != null && d >= slow;
  const sunGone = fast != null && d >= fast;

  return (
    <div className="sun-panel snow-panel">
      <div className="snow-pick">
        <label htmlFor="snow-storm">Storm</label>
        <select id="snow-storm" value={sc.id} onChange={(e) => set({ scenario: e.target.value, days: Math.min(useSnow.getState().days, 45) })}>
          <optgroup label="Biggest storm of each winter at PHL">
            {storms.map((s) => (
              <option key={s.id} value={s.id}>
                {stormLabel(s)} · {Math.round(s.snow_cm)} cm ({Math.round(s.snow_cm / 2.54)} in)
              </option>
            ))}
          </optgroup>
          <optgroup label="Not a real storm">
            <option value="typical">Typical late January, any depth</option>
          </optgroup>
        </select>
      </div>

      {storm ? (
        <p className="sun-cap">
          <b className="snow-strong">{cmLabel(storm.snow_cm)}</b> of snow, {sc.waterMm.toFixed(0)} mm of water ({sc.waterNote}). Observed at Philadelphia
          International Airport, NOAA GHCN-Daily.
        </p>
      ) : (
        <>
          <Seg<string>
            id="snow-size"
            className="sun-seasons"
            label="Snowfall"
            value={preset?.id ?? "custom"}
            options={TYPICAL_DEPTHS.map((p) => ({ value: p.id, label: p.label, title: p.note }))}
            onChange={(id) => {
              const p = TYPICAL_DEPTHS.find((x) => x.id === id);
              if (p) set({ depth: p.depth });
            }}
          />
          <div className="snow-slider">
            <label htmlFor="snow-depth">Snow</label>
            <input
              id="snow-depth"
              type="range"
              min={0}
              max={MAX_DEPTH}
              step={1}
              value={depth}
              onChange={(e) => set({ depth: Number(e.target.value) })}
              style={{ "--fill": `${(depth / MAX_DEPTH) * 100}%` } as CSSProperties}
              aria-valuetext={cmLabel(depth)}
            />
            <span className="value">{depth > 0 ? cmLabel(depth) : "none"}</span>
          </div>
          <p className="sun-cap">An illustrative depth ending on {dateLabel(sc.sunDate, false)}, then normal weather: NOAA 1991–2020 normals at PHL and NASA POWER's average sky.</p>
        </>
      )}

      <div className="snow-slider">
        <label htmlFor="snow-days">After</label>
        <input
          id="snow-days"
          type="range"
          min={0}
          max={n}
          step={1}
          value={d}
          onChange={(e) => set({ days: Number(e.target.value) })}
          style={{ "--fill": `${(d / Math.max(1, n)) * 100}%` } as CSSProperties}
          aria-valuetext={d ? `${d} days after the storm${today ? `, ${dateLabel(today.date, !!storm)}` : ""}` : "the storm has just ended"}
        />
        <span className="value">{d ? `day ${d}` : "storm's end"}</span>
      </div>
      <p className="sun-cap snow-day">
        {today ? (
          <>
            <b className="snow-strong">{dateLabel(today.date, !!storm)}</b>: high {tempLabel(today.tmax ?? null)}, low {tempLabel(today.tmin ?? null)}, sun{" "}
            {Math.round((today.ghi / Math.max(today.clear, 1e-3)) * 100)}% of a clear day
            {storm ? (today.skyFromAverage ? " (sky: month's average)" : "") : " (normals)"}
            {storm && today.snow != null && today.snow > 0 ? `; ${today.snow} cm more snow fell (not added)` : ""}
          </>
        ) : (
          <>The storm ended on {dateLabel(sc.sunDate, !!storm)}. Move the slider to follow the days after it.</>
        )}
      </p>

      <Seg<SnowView>
        id="snow-view"
        className="sun-views"
        label="Snow view"
        value={view}
        options={[
          { value: "cover", label: "Snow cover", title: "Where the snow still lies on the chosen day" },
          { value: "melt", label: "Days to clear", title: "How many days the snow lasts at each spot" },
        ]}
        onChange={(v) => set({ view: v })}
      />
      {progress == null || progress < 1 ? (
        <div className="sun-progress" role="status" aria-live="polite">
          <span>
            Working out the sun on {dateLabel(sc.sunDate, !!storm)}
            {progress != null ? ` · ${Math.round(progress * 100)}%` : ""}
          </span>
          <div className="sun-bar">
            <div style={{ width: `${Math.round((progress ?? 0) * 100)}%` }} />
          </div>
        </div>
      ) : sc.waterMm <= 0 ? (
        <p className="sun-cap">Set a snowfall to see where it lies.</p>
      ) : view === "melt" ? (
        <div className="legend ramp sun-legend">
          <p className="sun-cap">Days until the snow is gone, on the ground and roofs</p>
          <div className="bar" style={{ background: `linear-gradient(90deg, ${MELT_RAMP.join(", ")})` }} />
          <div className="ticks">
            <span className="first" style={{ left: 0 }}>
              {clearLabel(fast, n).replace("about ", "")} in sun
            </span>
            <span className="last" style={{ left: "100%" }}>
              {clearLabel(slow, n).replace("about ", "")} in shade
            </span>
          </div>
        </div>
      ) : (
        <p className="sun-cap">
          {allGone
            ? "By now it has melted everywhere, even in all-day shade."
            : sunGone
              ? "Gone from the sunniest spots; it lingers where buildings shade the ground."
              : d === 0
                ? "Fresh snow everywhere. Sunny spots clear first."
                : "Still lying everywhere, thinner where the sun reaches."}
        </p>
      )}

      {storm && (
        <p className="sun-cap snow-check">
          Check, open ground: the model clears it in {clearLabel(fast, n).replace("about ", "")}; at the airport it was{" "}
          {storm.observed_clear_day != null ? `gone by the morning of day ${storm.observed_clear_day}` : `still there after ${n} days`} (observed snow depth)
          {storm.later_snow_day != null && (storm.observed_clear_day == null || storm.later_snow_day <= storm.observed_clear_day) ? `, with more snow on day ${storm.later_snow_day}` : ""}.
        </p>
      )}

      <p className="sun-note">
        <span className="snow-tag">Modelled</span> Melt from the air's warmth, the sky's light and each spot's direct sun on the storm's last day (2024 lidar model,
        bare trees). Not a forecast: plowing, heated roofs, wind, rain and later snow are left out. Tested against observed snow depth at seven Philadelphia stations (138 melt events, 2011–2026): off by about a day on
        average. Sources: NOAA GHCN-Daily (PHL), NOAA 1991–2020 normals, NASA POWER (retrieved {data.retrieved}).
      </p>
    </div>
  );
}
