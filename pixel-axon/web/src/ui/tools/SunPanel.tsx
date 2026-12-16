// The sun tool's controls in the Tools card: the day (season presets, any date, or the day-of-year scrubber with play
// through the year), the clock from sunrise to sunset with play, a sun dial (the sun's path across the sky and where
// it is now), the trees (in leaf, bare, none), and the view: shadows at the chosen moment, hours of direct sun over
// the day, or the sunlight energy of a typical year or month (worked out on the GPU, SunTool.tsx).
import type { CSSProperties } from "react";
import { useEffect, useMemo } from "react";
import type { ModelInfo } from "../../model/info";
import type { TreeMode } from "../../model/tools/canopy";
import { HOURS_RAMP, SOLAR_RAMP } from "../../model/tools/shadowRamps";
import { clockLabel, compassWord, dateLabel, dialPoint, easternNow, type Geo, hoursLabel, isDaylightTime, sunAtClock, sunDay, ymd } from "../../model/tools/sunMath";
import { BARE_TRANSMIT, clockRange, dateOfDay, dayOfYear, daysInYear, jobKey, type Season, seasonDate, seasonOf, setSunDate, setSunGeo, solarKey, type SunView, useSun, useSunJobs, useSunSources } from "../../model/tools/sunStore";
import "../../model/tools/sunTools.css";
import { Seg } from "../Seg";

/** The sky with the sun below the horizon, by how far below (the usual twilight steps: 6, 12 and 18 degrees). */
function darkWords(el: number, morning: boolean): string {
  if (el > -6) return morning ? "Sun just below the horizon: dawn" : "Sun just below the horizon: dusk, lights coming on";
  if (el > -12) return "Twilight: the sky still blue, the city lit";
  return "Night: the city lit";
}

const SEASONS: { value: Season; label: string; title: string }[] = [
  { value: "winter", label: "Winter", title: "December 21, the shortest day" },
  { value: "equinox", label: "Equinox", title: "March 20: day and night about equal (September 22 is close)" },
  { value: "summer", label: "Summer", title: "June 21, the longest day" },
  { value: "today", label: "Today", title: "Today, at the time now" },
];

/** A small sky dial: the rim is the horizon, the centre straight overhead, north up. */
export function SunDial({ geo, date, minutes }: { geo: Geo; date: string; minutes: number }) {
  const R = 29;
  const day = useMemo(() => sunDay(date, geo), [date, geo]);
  const path = useMemo(() => {
    if (!Number.isFinite(day.sunrise)) return "";
    const pts: string[] = [];
    for (let m = day.sunrise; m <= day.sunset + 0.01; m += (day.sunset - day.sunrise) / 48) {
      const s = sunAtClock(date, m, geo);
      const p = dialPoint(s.az, Math.max(0, s.el), R);
      pts.push(`${pts.length ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`);
    }
    return pts.join(" ");
  }, [date, geo, day]);
  const sun = sunAtClock(date, minutes, geo);
  const up = sun.el > 0;
  const p = dialPoint(sun.az, Math.max(0, sun.el), R);
  // the shadow falls away from the sun, longer the lower it is
  const len = 5 + 17 * (1 - Math.min(90, Math.max(0, sun.el)) / 90);
  const a = ((sun.az + 180) * Math.PI) / 180;
  return (
    <svg className="sun-dial" viewBox="-40 -40 80 80" role="img" aria-label={up ? `Sun ${Math.round(sun.el)} degrees above the horizon, in the ${compassWord(sun.az)}` : "The sun is below the horizon"}>
      <circle r={R} className="sun-dial-sky" />
      <circle r={R / 2} className="sun-dial-ring" />
      <circle r={R * (1 - 30 / 90)} className="sun-dial-ring faint" />
      <text y={-R - 5.5} textAnchor="middle" dominantBaseline="central" className="sun-dial-n">
        N
      </text>
      <path d={path} className="sun-dial-path" />
      {up && <line x1="0" y1="0" x2={(len * Math.sin(a)).toFixed(1)} y2={(-len * Math.cos(a)).toFixed(1)} className="sun-dial-shadow" />}
      <circle r="2.2" className="sun-dial-you" />
      {up && (
        <>
          <circle cx={p.x} cy={p.y} r="7.5" className="sun-dial-glow" />
          <circle cx={p.x} cy={p.y} r="4.4" className="sun-dial-sun" />
        </>
      )}
    </svg>
  );
}

function PlayIcon({ on }: { on: boolean }) {
  return on ? (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <rect x="5" y="4" width="3.4" height="12" rx="1" />
      <rect x="11.6" y="4" width="3.4" height="12" rx="1" />
    </svg>
  ) : (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      <path d="M6.5 4.2v11.6c0 .7.8 1.1 1.4.7l8.6-5.8c.5-.3.5-1.1 0-1.4L7.9 3.5c-.6-.4-1.4 0-1.4.7Z" />
    </svg>
  );
}

/** A map's progress while it is being made, or null when ready. */
function Progress({ k, what }: { k: string; what: string }) {
  const progress = useSunJobs((s) => s.progress[k]);
  if (progress != null && progress >= 1) return null;
  return (
    <div className="sun-progress" role="status" aria-live="polite">
      <span>
        {what}
        {progress != null ? ` · ${Math.round(progress * 100)}%` : ""}
      </span>
      <div className="sun-bar">
        <div style={{ width: `${Math.round((progress ?? 0) * 100)}%` }} />
      </div>
    </div>
  );
}

/** A colour ramp with its ends and middle labelled, and what it measures. */
function RampLegend({ ramp, lo, mid, hi, caption }: { ramp: string[]; lo: string; mid: string; hi: string; caption: string }) {
  return (
    <div className="legend ramp sun-legend" role="img" aria-label={`${caption}: from ${lo} to ${hi}`}>
      <div className="bar" style={{ background: `linear-gradient(90deg, ${ramp.join(", ")})` }} />
      <div className="ticks">
        <span className="first" style={{ left: 0 }}>
          {lo}
        </span>
        <span style={{ left: "50%" }}>{mid}</span>
        <span className="last" style={{ left: "100%" }}>
          {hi}
        </span>
      </div>
      <p className="sun-cap sun-legend-cap">{caption}</p>
    </div>
  );
}

/** The hours-of-sun legend, or the work's progress while the day's map is being made. */
function HoursLegend({ date, trees, length }: { date: string; trees: TreeMode; length: number }) {
  const progress = useSunJobs((s) => s.progress[jobKey(date, trees)]);
  if (progress == null || progress < 1) return <Progress k={jobKey(date, trees)} what="Working out the hours of sun" />;
  const top = Math.max(0.25, length);
  return <RampLegend ramp={HOURS_RAMP} lo="0 h" mid={hoursLabel(top / 2, 30)} hi={hoursLabel(top, 5)} caption="hours of direct sun, modelled (clear sky)" />;
}

const kwh = (v: number) => Math.round(v).toLocaleString("en-US");

/** The solar legend: 0 to what open flat ground gets in the period (the weather data's global horizontal). */
function SolarLegend({ trees, month }: { trees: TreeMode; month: number }) {
  const progress = useSunJobs((s) => s.progress[solarKey(trees)]);
  const solar = useSunSources((s) => s.solar);
  if (!solar) return <Progress k={solarKey(trees)} what="Loading the typical-year weather" />;
  if (progress == null || progress < 1) return <Progress k={solarKey(trees)} what="Working out a typical year of sunlight" />;
  const top = month ? solar.ghi[month - 1] : solar.annualGhi;
  return (
    <RampLegend
      ramp={SOLAR_RAMP}
      lo="0"
      mid={kwh(top / 2)}
      hi={`${kwh(top)} kWh/m²`}
      caption={`sunlight energy ${month ? `in ${MONTH_NAMES[month - 1]}` : "a year"}, modelled; the top of the scale is open flat ground`}
    />
  );
}

const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const TREES: { value: TreeMode; label: string; title: string }[] = [
  { value: "leaf", label: "In leaf", title: "Trees cast full shade (crowns in leaf, solid)" },
  { value: "bare", label: "Bare", title: `Winter: leafless crowns let ${Math.round(BARE_TRANSMIT * 100)}% of the sun through (modelled, after Heisler 1986)` },
  { value: "off", label: "No trees", title: "Trees cast no shade" },
];

/** The day and the clock (season presets, a date, the year and the day scrubbers with play): the one clock that
 *  the sun, the night lights and traffic share (useSun). Shown in the Time card, or inside the sun tool. */
export function TimeControls({ info }: { info: ModelInfo }) {
  useEffect(() => setSunGeo(info), [info]);
  const geo = useSun((s) => s.geo);
  const date = useSun((s) => s.date);
  const minutes = useSun((s) => s.minutes);
  const playing = useSun((s) => s.playing);
  const playMode = useSun((s) => s.playMode);
  const view = useSun((s) => s.view);
  const set = useSun((s) => s.set);
  if (!geo) return <p className="sun-note">This model has no place on the globe, so the sun cannot be placed.</p>;
  const day = sunDay(date, geo);
  const { lo, hi } = clockRange(day);
  const pct = hi > lo ? ((Math.min(hi, Math.max(lo, minutes)) - lo) / (hi - lo)) * 100 : 0;
  const season = seasonOf(date);
  const [year] = ymd(date);
  const doy = dayOfYear(date);
  const nDays = daysInYear(year);
  const dayPlaying = playing && playMode === "day";
  const yearPlaying = playing && playMode === "year";
  const pick = (s: Season) => {
    if (s === "today") {
      const now = easternNow();
      const d = sunDay(now.date, geo);
      const r = clockRange(d);
      setSunDate(now.date, now.minutes >= r.lo && now.minutes <= r.hi ? now.minutes : Math.round(d.noon));
    } else setSunDate(seasonDate(s, year));
  };
  return (
    <div className="sun-panel sun-clockset">
      <div className="sun-row">
        <Seg<Season | "custom">
          id="sun-season"
          className="sun-seasons"
          label="Day of the year"
          value={season ?? "custom"}
          options={SEASONS}
          onChange={(v) => v !== "custom" && pick(v)}
        />
      </div>
      <div className="sun-date-row">
        <label className="sun-date">
          <span className="sr-only">Date</span>
          <input type="date" value={date} min="1950-01-01" max="2100-12-31" onChange={(e) => e.target.value && setSunDate(e.target.value)} />
        </label>
        <span className="sun-daylen" title={`Sunrise ${clockLabel(day.sunrise)}, sunset ${clockLabel(day.sunset)}, Eastern time`}>
          {hoursLabel(day.length)} of daylight
        </span>
      </div>

      <div className="sun-time sun-days">
        <button
          type="button"
          className={"sun-play small" + (yearPlaying ? " on" : "")}
          aria-label={yearPlaying ? "Pause" : "Play the year at this time of day"}
          title={yearPlaying ? "Pause" : "Play the year: the same clock time, day by day"}
          onClick={() => set({ playing: !yearPlaying, playMode: "year", view: yearPlaying ? view : "time", date: !yearPlaying && doy >= nDays ? dateOfDay(year, 1) : date })}
        >
          <PlayIcon on={yearPlaying} />
        </button>
        <input
          type="range"
          min={1}
          max={nDays}
          step={1}
          value={doy}
          onChange={(e) => {
            set({ playing: false });
            setSunDate(dateOfDay(year, Number(e.target.value)));
          }}
          style={{ "--fill": `${((doy - 1) / (nDays - 1)) * 100}%` } as CSSProperties}
          aria-label="Day of the year"
          aria-valuetext={dateLabel(date)}
        />
        <span className="sun-clock">{dateLabel(date, false)}</span>
      </div>

      <div className="sun-time">
        <button
          type="button"
          className={"sun-play" + (dayPlaying ? " on" : "")}
          aria-label={dayPlaying ? "Pause" : "Play the day"}
          title={dayPlaying ? "Pause" : "Play the day, dawn to dark"}
          onClick={() => set({ playing: !dayPlaying, playMode: "day", minutes: !dayPlaying && (minutes >= hi - 1 || minutes < lo) ? lo : minutes })}
        >
          <PlayIcon on={dayPlaying} />
        </button>
        <input
          type="range"
          min={lo}
          max={hi}
          step={1}
          value={Math.min(hi, Math.max(lo, Math.round(minutes)))}
          onChange={(e) => set({ minutes: Number(e.target.value), playing: false })}
          style={{ "--fill": `${pct}%` } as CSSProperties}
          aria-label="Time of day"
          aria-valuetext={clockLabel(minutes)}
        />
        <span className="sun-clock" title={isDaylightTime(date) ? "Eastern daylight time" : "Eastern standard time"}>
          {clockLabel(minutes)}
        </span>
      </div>

    </div>
  );
}

/** The sun tool. time: false when the Time card (TimeControls) is shown elsewhere, so the clock is not drawn twice. */
export function SunPanel({ info, time = true }: { info: ModelInfo; time?: boolean }) {
  useEffect(() => setSunGeo(info), [info]);
  const geo = useSun((s) => s.geo);
  const date = useSun((s) => s.date);
  const minutes = useSun((s) => s.minutes);
  const playing = useSun((s) => s.playing);
  const view = useSun((s) => s.view);
  const trees = useSun((s) => s.trees);
  const solarMonth = useSun((s) => s.solarMonth);
  const set = useSun((s) => s.set);
  const canopy = useSunSources((s) => s.canopy);
  const solar = useSunSources((s) => s.solar);
  if (!geo) return <p className="sun-note">This model has no place on the globe, so the sun cannot be placed.</p>;

  const day = sunDay(date, geo);
  const sun = sunAtClock(date, minutes, geo);
  const up = sun.el > 0;
  const ratio = up ? 1 / Math.tan((Math.max(0.5, sun.el) * Math.PI) / 180) : Infinity;

  const treeNote = trees === "off" ? "trees not counted" : canopy ? `measured tree canopy (${canopy.extent}; heights ${canopy.height})${trees === "bare" ? ", bare" : ", in leaf"}` : trees === "bare" ? "trees as crowns, bare" : "trees as solid crowns";

  return (
    <div className="sun-panel">
      {time && <TimeControls info={info} />}

      <div className="sun-sky">
        <SunDial geo={geo} date={date} minutes={minutes} />
        <div className="sun-read">
          {up ? (
            <>
              <div title={`Azimuth ${Math.round(sun.az)}° from true north`}>
                Sun <b>{Math.round(sun.el)}°</b> up, {compassWord(sun.az)}
              </div>
              <div>{ratio > 20 ? "Shadows very long" : <>Shadows <b>{ratio < 10 ? ratio.toFixed(1) : Math.round(ratio)}×</b> as long as things are tall</>}</div>
            </>
          ) : (
            <div>{darkWords(sun.el, minutes < day.noon)}</div>
          )}
          <div className="sun-faint">
            Rises {clockLabel(day.sunrise)}, sets {clockLabel(day.sunset)}; highest {Math.round(day.noonEl)}° at {clockLabel(day.noon)}
          </div>
        </div>
      </div>

      <Seg<SunView>
        id="sun-view"
        className="sun-views"
        label="Sun view"
        value={view}
        options={[
          { value: "time", label: "By time", title: "Shadows at the chosen moment" },
          { value: "hours", label: "Hours of sun", title: "Hours of direct sun over the chosen day, on the ground and roofs" },
          { value: "solar", label: "Solar", title: "Sunlight energy on the ground and roofs over a typical year (real weather), kWh/m²" },
        ]}
        onChange={(v) => set({ view: v, playing: v === "time" ? playing : false })}
      />
      <Seg<TreeMode> id="sun-trees" className="sun-trees" label="Trees in the shade" value={trees} options={TREES} onChange={(v) => set({ trees: v })} />
      {view === "hours" && (
        <>
          <p className="sun-cap">Hours of direct sun on {dateLabel(date)}, on the ground and roofs</p>
          <HoursLegend date={date} trees={trees} length={day.length} />
        </>
      )}
      {view === "solar" && (
        <>
          <label className="sun-month">
            <span>Period</span>
            <select value={solarMonth} onChange={(e) => set({ solarMonth: Number(e.target.value) })}>
              <option value={0}>The whole year</option>
              {MONTH_NAMES.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <SolarLegend trees={trees} month={solarMonth} />
        </>
      )}
      <p className="sun-note">
        {view === "hours"
          ? `Modelled from the 2024 lidar model: buildings and terrain, ${treeNote}. Clear sky, 15-minute steps; nothing outside the 1 km box casts shade.`
          : view === "solar"
            ? `Modelled: direct sun and sky light on up-facing surfaces, shaded by buildings, terrain and ${treeNote}. Weather: ${solar ? `${solar.dataset}, typical months ${solar.years}` : "PVGIS"}. Not yet approved (method: solar irradiance).`
            : `Sun position from the NOAA solar equations, for this spot; Eastern time. Shadows from the 2024 lidar model; the probe counts ${treeNote}.`}
      </p>
    </div>
  );
}
