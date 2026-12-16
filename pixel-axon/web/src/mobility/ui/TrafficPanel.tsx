// The Traffic tool's panel (left, under the tool rail: ui/tools/ToolRail.tsx): the layer on or off, the clock (the
// sun tool's, shared) with play and speed, which agents show, live simulation or flow, the measured/modelled legend
// and the methods. The layer stays on when another tool is picked (the sun's day play shows it as flow).
import type { CSSProperties } from "react";
import { clockLabel } from "../../model/tools/sunMath";
import { useSun } from "../../model/tools/sunStore";
import { useStore } from "../../state";
import { MethodBadge } from "../../ui/MethodBadge";
import { Seg } from "../../ui/Seg";
import type { Show } from "../protocol";
import { oneInLabel, type TrafficMode, useTraffic } from "../store";
import "./traffic.css";

const fmt = (n: number) => Math.round(n).toLocaleString("en-US");

function PlayIcon({ on }: { on: boolean }) {
  return on ? (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" />
    </svg>
  );
}

const SHOW: { k: keyof Show; label: string; title: string }[] = [
  { k: "veh", label: "Cars", title: "Cars, vans and trucks (simulated)" },
  { k: "bus", label: "Buses", title: "SEPTA buses where the timetable puts them (GTFS schedule)" },
  { k: "bike", label: "Bikes", title: "Bikes (simulated; they appear as you zoom in)" },
  { k: "ped", label: "People", title: "People on the sidewalks (simulated; they appear as you zoom in)" },
];

export function TrafficPanel() {
  const mode3d = useStore((s) => s.mode);
  const t = useTraffic();
  const minutes = useSun((s) => s.minutes);
  const sunPlaying = useSun((s) => s.playing);
  if (mode3d !== "model") return null;
  const set = t.set;
  const flow = t.running === "flow";
  const why = sunPlaying ? "while the sun tool plays, traffic shows as flow" : t.mode === "flow" ? "flow view chosen" : t.slow ? "this computer ran the live simulation too slowly" : null;
  const shown = (["veh", "bike", "ped"] as const).map((k) => oneInLabel(t.oneIn[k])).filter(Boolean);

  return (
    <section className="traffic-card" aria-labelledby="h-traffic">
      <div className="traffic-head">
        <h3 id="h-traffic">Show traffic</h3>
        <button type="button" role="switch" aria-checked={t.on} className={"traffic-switch" + (t.on ? " on" : "")} onClick={() => set({ on: !t.on, ...(t.on ? { link: null } : {}) })} title={t.on ? "Hide the traffic" : "Show cars, buses, bikes and people on the streets"}>
          <span />
          <span className="sr-only">Traffic</span>
        </button>
      </div>
      {!t.on ? (
        <p className="traffic-note">Cars, SEPTA buses, bikes and people on the real street network, at the hour of the clock. Counted streets use their counts; the rest are modelled.</p>
      ) : t.data === "loading" || t.data === "idle" ? (
        <p className="traffic-note">Loading the street network…</p>
      ) : t.data === "missing" ? (
        <p className="traffic-note">The street network for this place is not built yet (mobility.json).</p>
      ) : (
        <div className="traffic-body">
          <div className="traffic-time">
            <button
              type="button"
              className={"traffic-play" + (t.playing && !flow ? " on" : "")}
              aria-label={t.playing ? "Pause the street" : "Play the street"}
              title={t.playing ? "Pause" : `Play at ${t.speed}× real time`}
              onClick={() => set({ playing: !t.playing })}
              disabled={sunPlaying}
            >
              <PlayIcon on={t.playing} />
            </button>
            <input
              type="range"
              min={0}
              max={1439}
              step={1}
              value={Math.round(minutes) % 1440}
              onChange={(e) => useSun.getState().set({ minutes: Number(e.target.value), playing: false })}
              style={{ "--fill": `${((minutes % 1440) / 1439) * 100}%` } as CSSProperties}
              aria-label="Time of day"
              aria-valuetext={clockLabel(minutes)}
            />
            <span className="traffic-clock">{clockLabel(minutes)}</span>
          </div>
          <Seg<"1" | "2" | "4" | "8">
            id="traffic-speed"
            className="traffic-speed"
            label="Speed"
            value={String(t.speed) as "1" | "2" | "4" | "8"}
            options={(["1", "2", "4", "8"] as const).map((v) => ({ value: v, label: `${v}×`, title: `${v} times real time` }))}
            onChange={(v) => set({ speed: Number(v) as 1 | 2 | 4 | 8 })}
          />
          <div className="traffic-show" role="group" aria-label="What to show">
            {SHOW.map((o) => (
              <button key={o.k} type="button" aria-pressed={t.show[o.k]} title={o.title} onClick={() => set({ show: { ...t.show, [o.k]: !t.show[o.k] } })}>
                <i className={`dot ${o.k}`} aria-hidden="true" />
                {o.label}
              </button>
            ))}
          </div>
          <Seg<TrafficMode>
            id="traffic-mode"
            className="traffic-mode"
            label="Simulation"
            value={t.mode}
            options={[
              { value: "auto", label: "Auto", title: "Live simulation; flow while the sun plays its day or on a slow computer" },
              { value: "sim", label: "Live", title: "Live simulation: car following, lane changes, signals (assumed timing)" },
              { value: "flow", label: "Flow", title: "Flow: agents placed from the hour's volume, no queues; any time jump is instant" },
            ]}
            onChange={(v) => set({ mode: v, slow: false })}
          />
          <p className="traffic-status" aria-live="polite">
            <b>{flow ? "Flow view" : t.running === "sim" ? "Live simulation" : "Starting…"}</b>
            {why ? `: ${why}` : null}
            <br />
            {fmt(t.alive.veh)} vehicles, {fmt(t.alive.bus)} buses, {fmt(t.alive.bike)} bikes, {fmt(t.alive.ped)} people
            {shown.length ? (
              <>
                {" "}
                · <span className="traffic-onein" title="More would be on the streets than the cap draws: one agent stands for several">showing {shown.join(" / ")}</span>
              </>
            ) : null}
          </p>
          <div className="traffic-legend">
            <div>
              <i className="swatch measured" aria-hidden="true" />
              <span>
                <b>Measured</b>: a DVRPC count on the street (its year in the readout)
              </span>
            </div>
            <div>
              <i className="swatch modelled" aria-hidden="true" />
              <span>
                <b>Modelled</b>: everywhere else, from the volume model
              </span>
            </div>
            <label className="traffic-check">
              <input type="checkbox" checked={t.counted} onChange={(e) => set({ counted: e.target.checked })} />
              Outline the counted streets
            </label>
          </div>
          <p className="traffic-note">
            Signals run an <b>assumed timing</b> (a {t.net?.signal.cycle ?? 90} s cycle, two phases): no City signal timing is published. Buses follow the SEPTA timetable. Click a street for its hourly volumes.
          </p>
          <div className="traffic-methods">
            <span title="Hourly volumes on streets without a count">
              Volumes <MethodBadge id="traffic-volume-model" />
            </span>
            <span title="The moving cars and bikes">
              Movement <MethodBadge id="street-microsim" />
            </span>
            <span title="People and bikes">
              People, bikes <MethodBadge id="pedestrian-bike-activity" />
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
