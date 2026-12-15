// The probe: a circle on the ground where the viewer clicked (state.probe, set by ModelScene on a click that hits
// no building), and a card beside it with what each tool says about that spot (sunAt, snowAt, floodAt), the open
// tool's section first. It rides the explode lift (the circle sits in the ground layer's group) and works whatever
// tool is open. Esc or the close button lets go.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { prefersReducedMotion, type Tool, useStore } from "../../state";
import type { LoadedModel } from "../load";
import type { ProbePoint, ProbeSection } from "./contract";
import { floodAt } from "./flood";
import { snowAt } from "./snow";
import { useFlood } from "./floodStore";
import { useSnow } from "./snowStore";
import { sunAt } from "./sun";
import { useSun } from "./sunStore";
import "./sunTools.css";

const RING_PX = 11; // the circle's radius on screen
const GAP = 16; // between the circle and the card

type Source = { id: Exclude<Tool, "none">; title: string; at: (m: LoadedModel, p: ProbePoint) => Promise<ProbeSection | null> };
const SOURCES: Source[] = [
  { id: "sun", title: "Sun and shadow", at: sunAt },
  { id: "snow", title: "Snow", at: snowAt },
  { id: "flood", title: "Flood", at: floodAt },
];
type Got = ProbeSection | null | "wait" | "error";

export function Probe({ model }: { model: LoadedModel; size: number }) {
  const { gl, camera, size: view } = useThree();
  const ground = model.layers.find((l) => l.info.id === "ground") ?? model.layers[0];

  // the circle: a ring and a soft disc flat on the ground, and a ring that pulses out; drawn over everything
  const marker = useMemo(() => {
    const g = new THREE.Group();
    g.name = "probe";
    const mat = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthTest: false, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.74, 1, 64), mat(0x7c3aed, 1));
    const halo = new THREE.Mesh(new THREE.RingGeometry(1, 1.32, 64), mat(0xffffff, 0.9));
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.74, 64), mat(0x8b5cf6, 0.22));
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.16, 24), mat(0x6d28d9, 1));
    const pulse = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64), mat(0x7c3aed, 0.5));
    [halo, disc, ring, dot, pulse].forEach((m, i) => {
      m.rotation.x = -Math.PI / 2;
      m.renderOrder = 30 + i;
      m.frustumCulled = false;
      g.add(m);
    });
    g.visible = false;
    return { g, pulse };
  }, []);
  useEffect(() => {
    ground.group.add(marker.g);
    return () => {
      ground.group.remove(marker.g);
      marker.g.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
        }
      });
    };
  }, [ground, marker]);

  // the card: its own React root in a layer over the canvas (the canvas tree is not react-dom)
  const host = useMemo(() => {
    const el = document.createElement("div");
    el.className = "probe-layer";
    return el;
  }, []);
  const card = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const parent = gl.domElement.parentElement;
    if (!parent) return;
    parent.appendChild(host);
    const root = createRoot(host);
    root.render(<ProbeCard model={model} onCard={(el) => (card.current = el)} />);
    // the orbit controls listen on the canvas's container: keep the card's drags and wheels to itself
    const stop = (e: Event) => e.stopPropagation();
    const kinds = ["pointerdown", "pointerup", "wheel", "dblclick", "contextmenu"];
    for (const k of kinds) host.addEventListener(k, stop);
    return () => {
      for (const k of kinds) host.removeEventListener(k, stop);
      host.remove();
      setTimeout(() => root.unmount(), 0);
    };
  }, [gl, host, model]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && useStore.getState().probe) useStore.getState().set({ probe: null });
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);

  const v = useMemo(() => new THREE.Vector3(), []);
  const t = useRef(0);
  useFrame((_, dt) => {
    const s = useStore.getState();
    const p = s.probe;
    const show = !!p && s.mode === "model" && s.modelIn > 0.999 && ground.group.visible && !s.real;
    marker.g.visible = show;
    host.classList.toggle("on", show);
    if (!show || !p) return;
    marker.g.position.set(p.x, p.y + 0.3, p.z);
    marker.g.getWorldPosition(v);
    // the same size on screen at any zoom
    const ortho = (camera as THREE.OrthographicCamera).isOrthographicCamera;
    const perPx = ortho ? 1 / Math.max(1e-6, (camera as THREE.OrthographicCamera).zoom) : camera.position.distanceTo(v) * 0.0015;
    marker.g.scale.setScalar(RING_PX * perPx);
    t.current = (t.current + Math.min(dt, 0.1)) % 1.8;
    const k = prefersReducedMotion ? 0 : t.current / 1.8;
    marker.pulse.scale.setScalar(1 + k * 1.3);
    (marker.pulse.material as THREE.MeshBasicMaterial).opacity = prefersReducedMotion ? 0 : 0.55 * (1 - k);
    // the card beside the circle: to its right, or its left near the right edge; kept inside the view
    v.project(camera);
    const x = ((v.x + 1) / 2) * view.width;
    const y = ((1 - v.y) / 2) * view.height;
    const el = card.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const right = x + GAP + w < view.width - 8 || x < view.width / 2;
    const left = right ? x + GAP : x - GAP - w;
    const top = Math.min(Math.max(8, y - Math.min(44, h / 2)), Math.max(8, view.height - h - 8));
    el.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
  });
  return null;
}

/** The probe's card: where the spot is, then each tool's section (the open tool's first). */
function ProbeCard({ model, onCard }: { model: LoadedModel; onCard: (el: HTMLElement | null) => void }) {
  const probe = useStore((s) => s.probe);
  const tool = useStore((s) => s.tool);
  const geo = useSun((s) => s.geo);
  // what each section depends on: asked again when it changes (the clock in 5-minute steps, as the slider moves)
  const sunKey = useSun((s) => `${s.date}|${Math.round(s.minutes / 5)}|${s.trees}`);
  const snowKey = useSnow((s) => `${s.scenario}|${s.depth}|${s.days}|${s.status}`);
  // the water at the spot follows the flood model and its slider
  const floodKey = useFlood((s) => `${s.level}|${s.mode}|${s.river}|${s.stage[s.river] ?? ""}|${s.rain}|${s.handStatus}`);
  const [got, setGot] = useState<Record<string, Got>>({});
  const [open, setOpen] = useState<Record<string, boolean>>({}); // sections opened or closed by hand
  const at = useRef<ProbePoint | null>(null);

  useEffect(() => {
    if (!probe) return;
    const fresh = at.current !== probe;
    at.current = probe;
    if (fresh) setGot({ sun: "wait", snow: "wait", flood: "wait" });
    let alive = true;
    const timer = setTimeout(
      () => {
        for (const src of SOURCES) {
          src
            .at(model, probe)
            .then((r) => alive && setGot((g) => ({ ...g, [src.id]: r })))
            .catch((err) => {
              console.warn(`probe ${src.id}:`, err);
              if (alive) setGot((g) => ({ ...g, [src.id]: "error" }));
            });
        }
      },
      fresh ? 0 : 150,
    );
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [probe, model, sunKey, snowKey, floodKey, tool]);

  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    onCard(ref.current);
    return () => onCard(null);
  });

  if (!probe) return null;
  const order = [...SOURCES].sort((a, b) => (a.id === tool ? -1 : b.id === tool ? 1 : 0));
  // where: latitude and longitude of the spot, from the box centre (metres east and north, small angles)
  const lat = geo ? geo.lat - probe.z / 111320 : null;
  const lon = geo && lat != null ? geo.lon + probe.x / (111320 * Math.cos((lat * Math.PI) / 180)) : null;
  return (
    <section ref={ref} className="probe-card" role="dialog" aria-label="This spot">
      <div className="probe-head">
        <div>
          <p className="probe-kicker">Probe</p>
          <h2>This spot</h2>
          {lat != null && lon != null && (
            <p className="probe-where">
              {lat.toFixed(5)}° N, {Math.abs(lon).toFixed(5)}° W
            </p>
          )}
        </div>
        <button type="button" className="close small" onClick={() => useStore.getState().set({ probe: null })} aria-label="Close (Esc)" title="Close (Esc)">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M5 5l10 10M15 5 5 15" />
          </svg>
        </button>
      </div>
      {order.map((src) => {
        const g = got[src.id];
        if (g === null || g === undefined) return null; // this tool has nothing for the spot
        // the open tool's section is open (the sun's when no tool is); the others fold to one line
        const isOpen = open[src.id] ?? src.id === (tool === "none" ? "sun" : tool);
        const toggle = () => setOpen((o) => ({ ...o, [src.id]: !isOpen }));
        const ready = g !== "wait" && g !== "error";
        const first = ready ? (g.rows.find((r) => r.modelled) ?? g.rows[0]) : null; // the headline, shown when folded
        const head = (
          <button type="button" className="probe-sec-head" aria-expanded={isOpen} onClick={toggle}>
            <span className="probe-sec-title">{ready ? g.title : src.title}</span>
            {ready && g.rows.some((r) => r.modelled) && <span className="probe-tag">modelled</span>}
            {!isOpen && first && <span className="probe-peek">{first.value}</span>}
            <svg viewBox="0 0 20 20" aria-hidden="true" className="probe-chev">
              <path d="m6 8 4 4 4-4" />
            </svg>
          </button>
        );
        if (!ready)
          return (
            <div key={src.id} className="probe-sec">
              {head}
              {isOpen && (
                <p className="probe-wait">
                  {g === "wait" ? (
                    <>
                      <span className="ring spin" aria-hidden="true" /> Working it out
                    </>
                  ) : (
                    "Could not be worked out here."
                  )}
                </p>
              )}
            </div>
          );
        return (
          <div key={src.id} className={"probe-sec" + (isOpen ? " open" : "")}>
            {head}
            {isOpen && (
              <>
                <dl>
                  {g.rows.map((r, i) => (
                    <div key={`${r.label}-${i}`}>
                      <dt>{r.label}</dt>
                      <dd>
                        {r.value}
                        {r.note && <small>{r.note}</small>}
                      </dd>
                    </div>
                  ))}
                </dl>
                {g.source && <p className="probe-src">{g.source}</p>}
              </>
            )}
          </div>
        );
      })}
    </section>
  );
}
