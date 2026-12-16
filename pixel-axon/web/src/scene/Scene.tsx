import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { EffectComposer, N8AO, ToneMapping } from "@react-three/postprocessing";
import { BlendFunction, Effect, ToneMappingMode } from "postprocessing";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { Data } from "../data";
import type { LoadedModel } from "../model/load";
import { PerfProbe, perfOn, registerPerf } from "../perf/probe";
import { useStore } from "../state";
import { FrameLoop, keepAwake, wake } from "./frameloop";
import { Picking } from "./Picking";
import { Rig } from "./Rig";
import { BasePlate, Frames, Landmarks } from "./Stack";
import { VoxelMesh } from "./Voxels";

// Model mode lives in its own chunk (model/index.ts), fetched the first time a model is opened.
const ModelScene = lazy(() => import("../model").then((m) => ({ default: m.ModelScene })));

/** Top of the fully exploded voxel stack, m: the camera fits were tuned on it. */
export const VOXEL_TOP = 310;

// A light 4 x 4 Bayer dither on the final image, for extra pixel crunch.
const DITHER = /* glsl */ `
uniform float levels;
float bayer4(vec2 p) {
  int x = int(mod(p.x, 4.0)); int y = int(mod(p.y, 4.0));
  int i = x + y * 4;
  float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
  return (m[i] + 0.5) / 16.0;
}
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  float t = bayer4(floor(gl_FragCoord.xy)) - 0.5;
  outputColor = vec4(floor(inputColor.rgb * levels + t + 0.5) / levels, inputColor.a);
}`;

class DitherEffect extends Effect {
  constructor() {
    super("DitherEffect", DITHER, { blendFunction: BlendFunction.NORMAL, uniforms: new Map([["levels", new THREE.Uniform(14)]]) });
  }
}

// The real look's highlight lift, before the tone map (linear light): sunlit light stone and bright roofs a little
// brighter, mid-tones and shadows untouched, the stage background (~0.8) untouched; and a little more saturation. Set against the Blender still
// renders/real-assembled.jpg (without it, the brightest tenth of the city sat about 10 % under it).
const LIFT = /* glsl */ `
void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  float l = dot(inputColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float k = 0.22 * smoothstep(0.22, 0.45, l) * (1.0 - smoothstep(0.55, 0.78, l));
  // and a touch more colour (the Blender still's saturation is ~15 % higher); greys, like the stage, stay grey
  vec3 c = max(mix(vec3(l), inputColor.rgb, 1.12), 0.0);
  outputColor = vec4(c * (1.0 + k), inputColor.a);
}`;

class LiftEffect extends Effect {
  constructor() {
    super("LiftEffect", LIFT, { blendFunction: BlendFunction.NORMAL });
  }
}

function Background() {
  const { scene } = useThree();
  useEffect(() => {
    const read = () => {
      const c = getComputedStyle(document.body).getPropertyValue("--stage").trim() || "#ffffff";
      scene.background = new THREE.Color(c);
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const mq = matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", read);
    return () => {
      mo.disconnect();
      mq.removeEventListener("change", read);
    };
  }, [scene]);
  return null;
}

// ?perf=1 look-dev knobs for the profile (web/tools/perf.mjs ablations): ?msaa=0|2|4, ?ao=0, ?dpr=1..2
const knob = (k: string) => (perfOn ? new URLSearchParams(location.search).get(k) : null);
const MSAA = knob("msaa") != null ? Number(knob("msaa")) : 4;
const AO = knob("ao") !== "0";

function Effects() {
  const crunch = useStore((s) => s.crunch);
  const real = useStore((s) => s.mode === "model" && s.look === "real");
  const dither = useMemo(() => new DitherEffect(), []);
  const lift = useMemo(() => new LiftEffect(), []);
  return (
    <EffectComposer multisampling={MSAA}>
      {AO ? <N8AO aoRadius={7} distanceFalloff={1.5} intensity={real ? 2.1 : 2.6} quality="medium" halfRes /> : <></>}
      {/* the real look: Khronos PBR Neutral, as the Blender renders */}
      {real ? <primitive object={lift} /> : <></>}
      {real ? <ToneMapping mode={ToneMappingMode.NEUTRAL} /> : <></>}
      {crunch ? <primitive object={dither} /> : <></>}
    </EffectComposer>
  );
}

let playT = 0;

function Player() {
  // Play: 0 -> 1 over 4 s (ease in-out), hold, reassemble.
  useFrame((_, dt) => {
    const s = useStore.getState();
    if (!s.playing) return;
    playT += Math.min(dt, 0.1);
    const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
    const T = 4;
    const HOLD = 1.5;
    let e: number;
    if (playT < T) e = ease(playT / T);
    else if (playT < T + HOLD) e = 1;
    else if (playT < 2 * T + HOLD) e = 1 - ease((playT - T - HOLD) / T);
    else return s.set({ playing: false, explode: 0 });
    s.set({ explode: e });
  });
  return null;
}

/** Start the explode loop. Once = only open the stack (0 -> 1), as on first load. */
export function startPlay() {
  playT = 0;
  useStore.getState().set({ playing: true });
}

if (perfOn) registerPerf({ play: startPlay });

export function openOnce() {
  playT = 0;
  useStore.getState().set({ playing: true });
  const stop = useStore.subscribe((s) => {
    if (!s.playing) return stop(); // the viewer took over
    if (s.explode >= 0.999 && playT >= 4) {
      stop(); // first, or set() below would call this again
      useStore.getState().set({ playing: false, explode: 1 });
    }
  });
}

/** The voxels' light. As the model builds, the sun hands over to the model's own shadow-casting light and the
 *  sky brightens, with a lavender bounce from below, for a white clay look. */
function Lights() {
  const sun = useMemo(() => new THREE.Vector3(-500, 900, -350), []);
  const ref = useRef<THREE.DirectionalLight>(null);
  const fill = useRef<THREE.DirectionalLight>(null);
  const hemi = useRef<THREE.HemisphereLight>(null);
  const ground = useMemo(() => [new THREE.Color("#8a8f98"), new THREE.Color("#d6d0e4")], []);
  const skyCol = useMemo(() => [new THREE.Color("#ffffff"), new THREE.Color("#c9d9ea"), new THREE.Color("#7d766c")], []);
  const { scene } = useThree();
  useFrame(() => {
    const s = useStore.getState();
    const m = s.modelIn;
    const real = s.mode === "model" && s.look === "real" ? m : 0; // the real look: a blue sky and the street below
    // the real look's sky (an HDRI, set by the model scene) lights it instead, once it is in
    const sky = real && scene.environment ? 1 : 0;
    if (ref.current) ref.current.intensity = 2.2 * (1 - m);
    if (fill.current) fill.current.intensity = (0.35 + 0.2 * m) * (1 - real);
    if (hemi.current) {
      hemi.current.intensity = (1.1 + 0.35 * m + 0.9 * real) * (1 - sky);
      hemi.current.color.copy(skyCol[0]).lerp(skyCol[1], real);
      hemi.current.groundColor.copy(ground[0]).lerp(ground[1], m).lerp(skyCol[2], real);
    }
  });
  return (
    <>
      <hemisphereLight ref={hemi} args={["#ffffff", "#8a8f98", 1.1]} />
      <directionalLight ref={ref} position={sun} intensity={2.2} />
      <directionalLight ref={fill} position={[700, 300, 900]} intensity={0.35} />
    </>
  );
}

const SHADOWS = { enabled: true, type: THREE.PCFShadowMap };

const DPR_MAX = Math.max(1, Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 1.75));
const DPR_KNOB = knob("dpr") != null ? Math.max(1, Math.min(2, Number(knob("dpr")))) : null;
const TIER_KEY = "clm-dpr-tier";
const readTier = (): number | null => {
  try {
    const v = Number(sessionStorage.getItem(TIER_KEY));
    return v >= 1 && v <= DPR_MAX ? v : null;
  } catch {
    return null;
  }
};

/** The quality tier: the canvas's pixel ratio, chosen once from measured frame times and kept for the session (a
 *  resize reallocates every render target, so it must not flip back and forth as it did with drei's monitor). It
 *  starts at the full ratio (at most 1.75); once the model is in, the loop draws continuously and each 1.2 s whose 90th
 *  percentile frame misses the budget (one frame at 60 Hz, a little slack) steps it down by 0.25, to 1 at the least;
 *  two windows in a row within budget settle it. */
function QualityTier({ start, setDpr }: { start: number; setDpr: (d: number) => void }) {
  const m = useRef({ cur: start, times: [] as number[], last: 0, ok: 0, done: DPR_KNOB != null || readTier() != null || start <= 1 });
  useEffect(() => {
    // measured once, while the model is first shown: the loop keeps drawing until the tier is chosen (a resize is a
    // hitch, better here than at the first drag)
    if (!m.current.done) keepAwake("quality-tier", true);
    return () => keepAwake("quality-tier", false);
  }, [start]);
  // sampled on drawn frames only: a gap over 100 ms is the loop resting, not a slow frame
  useFrame(() => {
    const q = m.current;
    if (q.done) return;
    const s = useStore.getState();
    const t = performance.now();
    const gap = q.last ? t - q.last : 1e9;
    q.last = t;
    if (s.mode !== "model" || s.modelIn < 0.999 || s.lookBusy || gap > 100) {
      q.times.length = 0;
      return;
    }
    q.times.push(gap);
    if (q.times.reduce((a, b) => a + b, 0) < 1200) return;
    const sorted = [...q.times].sort((a, b) => a - b);
    const p90 = sorted[Math.floor(sorted.length * 0.9)];
    q.times.length = 0;
    if (p90 > 19 && q.cur > 1) {
      q.cur = Math.max(1, q.cur - 0.25);
      q.ok = 0;
      setDpr(q.cur);
      wake();
    } else if (++q.ok >= 2 || q.cur <= 1) {
      q.done = true;
      keepAwake("quality-tier", false);
      try {
        sessionStorage.setItem(TIER_KEY, String(q.cur));
      } catch {
        /* private mode */
      }
    }
  });
  return null;
}

export function Scene({ data, model }: { data: Data; model: LoadedModel | null }) {
  const mode = useStore((s) => s.mode);
  // the quality tier's pixel ratio lives here, so a re-render of the Canvas keeps it (R3F re-applies its dpr prop)
  const [dpr, setDpr] = useState(() => DPR_KNOB ?? readTier() ?? DPR_MAX);
  const [tierStart] = useState(dpr);
  const size = data.meta.grid.cols * data.meta.grid.voxel_m;
  const top = mode === "model" && model ? model.top : VOXEL_TOP;
  return (
    <Canvas
      frameloop="never"
      dpr={dpr}
      gl={{ antialias: false, powerPreference: "high-performance" }}
      flat={false}
      shadows={SHADOWS}
      onCreated={({ gl }) => {
        gl.localClippingEnabled = true; // the model's Cut
      }}
    >
      <FrameLoop />
      {perfOn ? <PerfProbe model={model} /> : null}
      <QualityTier start={tierStart} setDpr={setDpr} />
      <Background />
      <Lights />
      <Rig data={data} top={top} />
      <Suspense fallback={null}>
        <BasePlate data={data} />
      </Suspense>
      <VoxelMesh data={data.all} meta={data.meta} squash={data.squash} />
      <VoxelMesh data={data.ghost} meta={data.meta} ghost />
      <Frames data={data} />
      <Landmarks data={data} />
      <Picking data={data} />
      {model && (
        <Suspense fallback={null}>
          <ModelScene model={model} size={size} />
        </Suspense>
      )}
      <Player />
      <Effects />
    </Canvas>
  );
}
