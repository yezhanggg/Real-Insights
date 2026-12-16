// A clicked street's readout (right panel): its hourly volumes by direction, measured (DVRPC count, with its year) or
// modelled (with the volume model's held-out error), bikes and people, and what the simulation sees now. Placed by
// ui/shell/Shell.tsx; shows while a street is chosen.
import { useEffect } from "react";
import { clockLabel } from "../../model/tools/sunMath";
import { useSun } from "../../model/tools/sunStore";
import { useStore } from "../../state";
import { MethodBadge } from "../../ui/MethodBadge";
import { metrics } from "../api";
import { BIKE_NAMES, CLASS_NAMES, type Heldout, type MobilityNet, type ModeKey, volAt } from "../data";
import { oneInLabel, useTraffic } from "../store";
import "./traffic.css";

const fmt = (n: number) => (n >= 100 ? Math.round(n / 10) * 10 : Math.round(n)).toLocaleString("en-US");
const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];

/** Which way a link runs, as a compass word (model space: x east, z = -north). */
function heading(net: MobilityNet, l: number): string {
  const s = net.linkLane0[l];
  const a = net.segStart[s];
  const b = net.segStart[s + 1] - 1;
  const dx = net.pts[b * 3] - net.pts[a * 3];
  const dn = -(net.pts[b * 3 + 2] - net.pts[a * 3 + 2]);
  const az = ((Math.atan2(dx, dn) * 180) / Math.PI + 360) % 360;
  return COMPASS[Math.round(az / 45) % 8];
}

/** The model's street group for a link (from its hour profile's key), for the held-out error by class. */
function group(net: MobilityNet, l: number, m: number): string | null {
  const k = net.profileKeys[net.volProfile[l * 3 + m]];
  return k ? (k.split("|")[1] ?? null) : null;
}

function errLine(h: Heldout | undefined, grp: string | null): string | null {
  if (!h) return null;
  const pick = (o: unknown): { mdape?: number; n?: number; r2_log?: number | null } | null => (o && typeof o === "object" ? (o as { mdape?: number }) : null);
  const byc = grp && h.daily_by_class ? pick((h.daily_by_class as Record<string, unknown>)[grp]) : null;
  const d = byc && byc.n ? byc : pick(h.daily);
  const hr = pick(h.hourly);
  const parts: string[] = [];
  if (d?.mdape != null) parts.push(`daily volume off by ${d.mdape}% (median) on held-out ${byc && byc.n ? `${grp} ` : ""}counts${d.n ? `, n = ${d.n}` : ""}`);
  if (hr?.mdape != null) parts.push(`hourly ${hr.mdape}%`);
  return parts.length ? `Held-out error: ${parts.join("; ")}.` : null;
}

function Bars({ vol, l, hour, flag }: { vol: Float32Array; l: number; hour: number; flag: number }) {
  const v = Array.from({ length: 24 }, (_, h) => vol[l * 24 + h]);
  const max = Math.max(1, ...v);
  const W = 264;
  const H = 64;
  const bw = W / 24;
  return (
    <svg className={"traffic-bars" + (flag ? " measured" : " modelled")} viewBox={`0 0 ${W} ${H + 14}`} role="img" aria-label={`Vehicles per hour through the day, ${flag ? "counted" : "modelled"}; highest ${fmt(max)} an hour`}>
      {v.map((x, h) => (
        <rect key={h} x={h * bw + 1} y={H - (x / max) * H} width={bw - 2} height={Math.max(0.5, (x / max) * H)} rx={1.5} className={h === Math.floor(hour) ? "now" : undefined}>
          <title>{`${String(h).padStart(2, "0")}:00  ${fmt(x)} an hour`}</title>
        </rect>
      ))}
      {[0, 6, 12, 18].map((h) => (
        <text key={h} x={h * bw + 1} y={H + 11}>
          {h === 0 ? "0h" : `${h}h`}
        </text>
      ))}
      <text x={W - 1} y={8} textAnchor="end">
        {fmt(max)}/h
      </text>
    </svg>
  );
}

function Source({ net, l, m }: { net: MobilityNet; l: number; m: number }) {
  const f = net.volFlag[l * 3 + m];
  const c = net.counts[net.cntRef[l * 3 + m]];
  if (f > 0 && c)
    return (
      <p className="traffic-src measured">
        <b>Counted</b>: DVRPC count {String(c.num)}
        {c.type ? `, ${c.type}` : ""}, {c.year ?? "year unknown"}
        {f === 2 ? "; the daily total is counted, its hours follow the model's profile" : "; weekday hours as counted"}.
      </p>
    );
  const mode = (["veh", "bike", "ped"] as ModeKey[])[m];
  const err = errLine(net.heldout[mode], group(net, l, m));
  return (
    <p className="traffic-src modelled">
      <b>Modelled</b> <MethodBadge id="traffic-volume-model" />
      {err ? <span className="traffic-err">{err}</span> : null}
    </p>
  );
}

export function TrafficReadout() {
  const on = useTraffic((s) => s.on);
  const link = useTraffic((s) => s.link);
  const net = useTraffic((s) => s.net);
  const running = useTraffic((s) => s.running);
  const m = useTraffic((s) => s.metrics);
  const oneIn = useTraffic((s) => s.oneIn);
  const detail = useStore((s) => s.detail);
  const minutes = useSun((s) => s.minutes);
  const open = on && net != null && link != null && (detail === "traffic" || detail == null);

  // the simulation's own numbers for the street, every 2 s
  useEffect(() => {
    if (!open || running !== "sim") return;
    let live = true;
    const pull = () => metrics().then((r) => live && useTraffic.getState().set({ metrics: r }));
    void pull();
    const id = setInterval(pull, 2000);
    return () => {
      live = false;
      clearInterval(id);
    };
  }, [open, running]);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [open]);

  if (!open || !net || link == null) return null;
  const hour = (minutes / 60) % 24;
  const edge = net.linkEdge[link];
  const links: number[] = [];
  for (let l = 0; l < net.nLinks; l++) if (net.linkEdge[l] === edge) links.push(l);
  const name = net.names[net.linkName[link]] || null;
  const lanes = links.reduce((s, l) => s + net.linkLane0[l + 1] - net.linkLane0[l], 0);
  const bike = Math.max(...links.map((l) => net.linkBike[l]));
  const shown = oneInLabel(oneIn.veh);

  return (
    <aside className="traffic-readout" aria-labelledby="h-street">
      <div className="traffic-readout-head">
        <div>
          <span className="traffic-eyebrow">Street</span>
          <h2 id="h-street">{name ?? `Street piece ${edge}`}</h2>
          <span className="traffic-sub">
            {CLASS_NAMES[net.linkClass[link]]}, {lanes} {lanes === 1 ? "lane" : "lanes"}
            {links.length === 1 ? ", one-way" : ""}; {BIKE_NAMES[bike]}
          </span>
        </div>
        <button type="button" className="close small" onClick={close} aria-label="Close (Esc)" title="Close (Esc)">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      <p className="traffic-answer">
        At {clockLabel(minutes)}: {links.map((l, i) => `${i ? ", " : ""}${fmt(volAt(net.volVeh, l, hour))} vehicles an hour heading ${heading(net, l)}`).join("")}.
      </p>
      {links.map((l) => {
        // the simulation's own flow, once it has 5 simulated minutes to count over
        const sim = m && running === "sim" && m.window >= 5 ? m.flow[l] : null;
        return (
          <section key={l} className="traffic-dir">
            <h3>
              Heading {heading(net, l)}
              <span>vehicles per hour, weekday</span>
            </h3>
            <Bars vol={net.volVeh} l={l} hour={hour} flag={net.volFlag[l * 3]} />
            <Source net={net} l={l} m={0} />
            <dl className="traffic-figs">
              <div>
                <dt>Bikes now</dt>
                <dd>
                  {fmt(volAt(net.volBike, l, hour))}/h <small>{net.volFlag[l * 3 + 1] ? "counted" : "modelled"}</small>
                </dd>
              </div>
              <div>
                <dt>People now</dt>
                <dd>
                  {fmt(volAt(net.volPedLink, l, hour))}/h <small>{net.volFlag[l * 3 + 2] ? "counted" : "modelled"}</small>
                </dd>
              </div>
              {sim != null && (
                <div>
                  <dt>Simulated</dt>
                  <dd>
                    {fmt(sim)}/h
                    <small>
                      {m!.window < 15 ? `last ${m!.window} min` : "last 15 min"}
                      {m!.queue[l] ? `, ${m!.queue[l]} queued` : ""}
                    </small>
                  </dd>
                </div>
              )}
            </dl>
          </section>
        );
      })}
      <p className="traffic-note">
        Moving agents: <MethodBadge id="street-microsim" /> {shown ? <>Showing {shown} vehicles.</> : null} Signals run an assumed timing.
      </p>
    </aside>
  );
}

function close() {
  useTraffic.getState().set({ link: null });
  if (useStore.getState().detail === "traffic") useStore.getState().set({ detail: null });
}
