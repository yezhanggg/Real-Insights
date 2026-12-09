import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { EffectComposer, N8AO } from "@react-three/postprocessing";
import { BlendFunction, Effect } from "postprocessing";
import { Suspense, useEffect, useMemo } from "react";
import * as THREE from "three";
import type { Data } from "../data";
import { useStore } from "../state";
import { Picking } from "./Picking";
import { Rig } from "./Rig";
import { BasePlate, Frames, Landmarks } from "./Stack";
import { VoxelMesh } from "./Voxels";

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

function Effects() {
  const crunch = useStore((s) => s.crunch);
  const dither = useMemo(() => new DitherEffect(), []);
  return (
    <EffectComposer multisampling={4}>
      <N8AO aoRadius={7} distanceFalloff={1.5} intensity={2.6} quality="medium" halfRes />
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

export function Scene({ data }: { data: Data }) {
  const sun = useMemo(() => new THREE.Vector3(-500, 900, -350), []);
  return (
    <Canvas dpr={[1, 1.75]} gl={{ antialias: false, powerPreference: "high-performance" }} flat={false}>
      <Background />
      <hemisphereLight args={["#ffffff", "#8a8f98", 1.1]} />
      <directionalLight position={sun} intensity={2.2} />
      <directionalLight position={[700, 300, 900]} intensity={0.35} />
      <Rig data={data} />
      <Suspense fallback={null}>
        <BasePlate data={data} />
      </Suspense>
      <VoxelMesh data={data.all} meta={data.meta} squash={data.squash} />
      <VoxelMesh data={data.ghost} meta={data.meta} ghost />
      <Frames data={data} />
      <Landmarks data={data} />
      <Picking data={data} />
      <Player />
      <Effects />
    </Canvas>
  );
}
