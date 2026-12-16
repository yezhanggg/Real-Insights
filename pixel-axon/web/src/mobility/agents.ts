// The moving agents' meshes: one InstancedMesh per kind (vehicles, buses, people, bikes), their blob shadows and the
// headlight pools at night. Every instance reads its place from two snapshot buffers (protocol.ts STRIDE floats per
// agent) and the vertex shader blends the older and the newer by uAlpha, so motion is smooth at any refresh rate
// while the worker posts 10 a second. Walk and pedal motion is a sine on a per-vertex limb weight. Agents cast no
// shadow into the sun's shadow map: a soft blob under each stands in.
import * as THREE from "three";
import { STRIDE } from "./protocol";

/** Limb weights (aLimb): 0 rigid; +-1 legs (walk swing / pedal circle), +-2 arms (walk swing). Parts (aPart):
 *  vehicles 0 body, 1 glass, 2 headlight, 3 tail light, 4 wheels; people 0 top, 1 legs, 2 skin; bikes 0 frame,
 *  1 rider top, 2 rider legs, 3 skin, 4 wheels. */
type Box = { c: [number, number, number]; s: [number, number, number]; part: number; limb?: number };

function boxes(list: Box[]): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const part: number[] = [];
  const limb: number[] = [];
  const idx: number[] = [];
  const faces: [number[], number[], number[]][] = [
    // normal, u axis, v axis
    [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
    [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
    [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
    [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
  ];
  for (const b of list) {
    for (const [n, u, v] of faces) {
      const base = pos.length / 3;
      for (const [su, sv] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        for (let k = 0; k < 3; k++) pos.push(b.c[k] + (b.s[k] / 2) * (n[k] + su * u[k] + sv * v[k]));
        nor.push(...n);
        part.push(b.part);
        limb.push(b.limb ?? 0);
      }
      idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 1));
  g.setAttribute("aLimb", new THREE.Float32BufferAttribute(limb, 1));
  g.setIndex(idx);
  return g;
}

// local frame: +z forward, +y up, x across; a car is 1.8 x 1.5 x 4.5 m
export function carGeometry(detail: boolean): THREE.BufferGeometry {
  if (!detail)
    return boxes([
      { c: [0, 0.75, 0], s: [1.8, 1.1, 4.5], part: 0 },
      { c: [0, 0.75, 2.26], s: [1.4, 0.18, 0.02], part: 2 },
      { c: [0, 0.75, -2.26], s: [1.4, 0.18, 0.02], part: 3 },
    ]);
  return boxes([
    { c: [0, 0.62, 0], s: [1.8, 0.66, 4.5], part: 0 },
    { c: [0, 1.2, -0.25], s: [1.6, 0.52, 2.4], part: 1 },
    { c: [0, 1.46, -0.25], s: [1.5, 0.02, 2.2], part: 0 }, // the roof over the glass
    { c: [0.62, 0.72, 2.26], s: [0.38, 0.16, 0.02], part: 2 },
    { c: [-0.62, 0.72, 2.26], s: [0.38, 0.16, 0.02], part: 2 },
    { c: [0.66, 0.78, -2.26], s: [0.36, 0.14, 0.02], part: 3 },
    { c: [-0.66, 0.78, -2.26], s: [0.36, 0.14, 0.02], part: 3 },
    { c: [0.86, 0.32, 1.45], s: [0.16, 0.64, 0.64], part: 4 },
    { c: [-0.86, 0.32, 1.45], s: [0.16, 0.64, 0.64], part: 4 },
    { c: [0.86, 0.32, -1.45], s: [0.16, 0.64, 0.64], part: 4 },
    { c: [-0.86, 0.32, -1.45], s: [0.16, 0.64, 0.64], part: 4 },
  ]);
}

// a 12 m bus, 2.55 wide, 3.1 tall
export function busGeometry(): THREE.BufferGeometry {
  return boxes([
    { c: [0, 1.0, 0], s: [2.55, 1.3, 12], part: 0 },
    { c: [0, 2.05, 0.1], s: [2.56, 0.8, 11.4], part: 1 },
    { c: [0, 2.85, 0], s: [2.5, 0.5, 11.9], part: 0 },
    { c: [0.85, 0.75, 6.01], s: [0.4, 0.2, 0.02], part: 2 },
    { c: [-0.85, 0.75, 6.01], s: [0.4, 0.2, 0.02], part: 2 },
    { c: [0.95, 0.9, -6.01], s: [0.3, 0.3, 0.02], part: 3 },
    { c: [-0.95, 0.9, -6.01], s: [0.3, 0.3, 0.02], part: 3 },
    { c: [1.2, 0.48, 3.8], s: [0.2, 0.96, 0.96], part: 4 },
    { c: [-1.2, 0.48, 3.8], s: [0.2, 0.96, 0.96], part: 4 },
    { c: [1.2, 0.48, -3.2], s: [0.2, 0.96, 0.96], part: 4 },
    { c: [-1.2, 0.48, -3.2], s: [0.2, 0.96, 0.96], part: 4 },
  ]);
}

// a person 1.72 m tall
export function personGeometry(): THREE.BufferGeometry {
  return boxes([
    { c: [0, 1.17, 0], s: [0.42, 0.62, 0.24], part: 0 },
    { c: [0, 1.6, 0], s: [0.2, 0.24, 0.22], part: 2 },
    { c: [0.11, 0.43, 0], s: [0.15, 0.86, 0.17], part: 1, limb: 1 },
    { c: [-0.11, 0.43, 0], s: [0.15, 0.86, 0.17], part: 1, limb: -1 },
    { c: [0.27, 1.12, 0], s: [0.1, 0.6, 0.12], part: 0, limb: 2 },
    { c: [-0.27, 1.12, 0], s: [0.1, 0.6, 0.12], part: 0, limb: -2 },
  ]);
}

// a bike and rider, 1.75 m long
export function bikeGeometry(): THREE.BufferGeometry {
  return boxes([
    { c: [0, 0.34, 0.6], s: [0.05, 0.66, 0.66], part: 4 },
    { c: [0, 0.34, -0.6], s: [0.05, 0.66, 0.66], part: 4 },
    { c: [0, 0.68, 0], s: [0.06, 0.06, 1.1], part: 0 },
    { c: [0, 0.82, 0.48], s: [0.5, 0.05, 0.06], part: 0 }, // handlebar
    { c: [0, 1.25, -0.1], s: [0.38, 0.6, 0.24], part: 1 },
    { c: [0, 1.66, 0.02], s: [0.2, 0.24, 0.22], part: 3 },
    { c: [0.12, 0.6, -0.05], s: [0.13, 0.5, 0.15], part: 2, limb: 1 },
    { c: [-0.12, 0.6, -0.05], s: [0.13, 0.5, 0.15], part: 2, limb: -1 },
    { c: [0.2, 1.2, 0.2], s: [0.08, 0.08, 0.5], part: 1 },
    { c: [-0.2, 1.2, 0.2], s: [0.08, 0.08, 0.5], part: 1 },
  ]);
}

/** A unit quad on the ground (x, z in -0.5..0.5), for the blobs and the light pools. */
export function quadGeometry(): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1, 1);
  g.rotateX(-Math.PI / 2);
  return g;
}

export type Snapshots = { a: THREE.InstancedInterleavedBuffer; b: THREE.InstancedInterleavedBuffer; cap: number };

export function snapshots(cap: number): Snapshots {
  const mk = () => {
    const arr = new Float32Array(cap * STRIDE);
    for (let i = 0; i < cap; i++) arr[i * STRIDE + 4] = -1;
    const b = new THREE.InstancedInterleavedBuffer(arr, STRIDE, 1);
    b.setUsage(THREE.DynamicDrawUsage);
    return b;
  };
  return { a: mk(), b: mk(), cap };
}

export function attachSnapshots(g: THREE.BufferGeometry, s: Snapshots) {
  g.setAttribute("aA0", new THREE.InterleavedBufferAttribute(s.a, 4, 0));
  g.setAttribute("aA1", new THREE.InterleavedBufferAttribute(s.a, 4, 4));
  g.setAttribute("aB0", new THREE.InterleavedBufferAttribute(s.b, 4, 0));
  g.setAttribute("aB1", new THREE.InterleavedBufferAttribute(s.b, 4, 4));
}

/** Shared uniforms (one object per class so its flip and blend are its own; time, night, box shared by value). */
export type AgentUniforms = {
  uAlpha: { value: number };
  uFlip: { value: number }; // 0: A is the older, B the newer; 1: the other way round
  uHalf: { value: number };
  uNight: { value: number };
  uDay: { value: number };
  uPick: { value: number }; // kind to draw: -2 any, -1 any but buses, 1 buses only
};

export function agentUniforms(half: number, pick = -1): AgentUniforms {
  return { uAlpha: { value: 1 }, uFlip: { value: 0 }, uHalf: { value: half }, uNight: { value: 0 }, uDay: { value: 1 }, uPick: { value: pick } };
}

/** The common vertex code: where this instance is now (aPos, aHead), its kind, phase, flags and scale. */
const HEAD = /* glsl */ `
attribute vec4 aA0; attribute vec4 aA1; attribute vec4 aB0; attribute vec4 aB1;
uniform float uAlpha; uniform float uFlip; uniform float uHalf; uniform float uPick;
vec3 agPos; float agHead; float agKind; float agPhase; float agFlags; float agScale; float agSeed;
void agentState() {
  vec4 p0 = mix(aA0, aB0, uFlip); vec4 i0 = mix(aA1, aB1, uFlip);
  vec4 p1 = mix(aB0, aA0, uFlip); vec4 i1 = mix(aB1, aA1, uFlip);
  agKind = i1.x;
  agFlags = i1.z;
  bool fresh = i0.x < 0.0 || mod(floor(agFlags / 2.0), 2.0) > 0.5;
  float a = fresh ? 1.0 : uAlpha;
  agPos = mix(p0.xyz, p1.xyz, a);
  float dh = p1.w - p0.w;
  dh = mod(dh + 3.14159265, 6.2831853) - 3.14159265;
  agHead = fresh ? p1.w : p0.w + dh * a;
  float dp = i1.y - i0.y;
  dp = mod(dp + 3.14159265, 6.2831853) - 3.14159265;
  agPhase = fresh ? i1.y : i0.y + dp * a;
  agScale = fresh ? i1.w : mix(i0.w, i1.w, a);
  bool want = uPick < -1.5 ? true : uPick < 0.0 ? abs(agKind - 1.0) > 0.5 : abs(agKind - uPick) < 0.5;
  if (agKind < 0.0 || !want || abs(agPos.x) > uHalf || abs(agPos.z) > uHalf) agScale = 0.0;
  agSeed = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453);
}
vec3 agentPlace(vec3 p) {
  float c = cos(agHead), s = sin(agHead);
  return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c) * agScale + agPos;
}
vec3 agentTurn(vec3 n) {
  float c = cos(agHead), s = sin(agHead);
  return vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
}
`;

export type AgentClass = "veh" | "bus" | "ped" | "bike";

/** A lit material for one class of agents: MeshStandardMaterial with the instance placing and the colours. */
export function agentMaterial(cls: AgentClass, U: AgentUniforms): THREE.MeshStandardMaterial {
  // a little of the sky in the paint: the real look's environment is a blue sky, which at full strength turns white
  // and silver cars blue (the vertex colours below are sRGB, warmed slightly to sit with the photo)
  const m = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.0, envMapIntensity: 0.2 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
${HEAD}
attribute float aPart; attribute float aLimb;
uniform float uNight;
varying vec3 vCol; varying vec3 vEmit; varying float vGloss;
vec3 pick(float h, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e, vec3 f) {
  return h < 0.32 ? a : h < 0.5 ? b : h < 0.64 ? c : h < 0.76 ? d : h < 0.88 ? e : f;
}`,
      )
      .replace(
        "#include <beginnormal_vertex>",
        `agentState();
vec3 objectNormal = agentTurn(normal);
#ifdef USE_TANGENT
vec3 objectTangent = vec3(tangent.xyz);
#endif`,
      )
      .replace(
        "#include <begin_vertex>",
        `vec3 lp = position;
${limbCode(cls)}
vec3 transformed = agentPlace(lp);
${colourCode(cls)}`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vCol; varying vec3 vEmit; varying float vGloss;`,
      )
      .replace("vec4 diffuseColor = vec4( diffuse, opacity );", "vec4 diffuseColor = vec4( pow(vCol * vec3(1.03, 1.0, 0.94), vec3(2.2)), opacity );")
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor = mix(roughness, 0.18, vGloss);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vEmit;");
  };
  m.customProgramCacheKey = () => `agent-${cls}`;
  return m;
}

function limbCode(cls: AgentClass): string {
  if (cls === "ped")
    return /* glsl */ `
float sw = sin(agPhase);
if (abs(aLimb) > 0.5 && abs(aLimb) < 1.5) {
  float hip = 0.86;
  float k = max(0.0, hip - lp.y) / hip;
  lp.z += sign(aLimb) * sw * 0.32 * k;
  lp.y += abs(sw) * 0.02 * k;
} else if (abs(aLimb) > 1.5) {
  float sh = 1.42;
  float k = max(0.0, sh - lp.y) / 0.6;
  lp.z -= sign(aLimb) * sw * 0.22 * k;
}
lp.y += abs(cos(agPhase)) * 0.025;`;
  if (cls === "bike")
    return /* glsl */ `
if (abs(aLimb) > 0.5) {
  float k = clamp((0.85 - lp.y) / 0.5, 0.0, 1.0);
  float a = agPhase + (aLimb > 0.0 ? 0.0 : 3.14159265);
  lp.y += cos(a) * 0.13 * k;
  lp.z += sin(a) * 0.13 * k;
}`;
  return "";
}

function colourCode(cls: AgentClass): string {
  const lights = /* glsl */ `
float brake = mod(agFlags, 2.0);
vEmit = vec3(0.0);
if (aPart > 1.5 && aPart < 2.5) vEmit = vec3(1.0, 0.93, 0.78) * (0.15 + 3.2 * uNight);
if (aPart > 2.5 && aPart < 3.5) vEmit = vec3(1.0, 0.08, 0.04) * (0.08 + 1.4 * uNight + brake * (1.2 + 1.2 * uNight));`;
  if (cls === "veh")
    return /* glsl */ `
vGloss = 0.0;
vec3 paint = pick(agSeed, vec3(0.86), vec3(0.08), vec3(0.55, 0.56, 0.58), vec3(0.34, 0.35, 0.37), vec3(0.1, 0.17, 0.32), agKind > 2.5 ? vec3(0.9, 0.9, 0.88) : vec3(0.55, 0.08, 0.07));
if (agKind > 2.5) paint = mix(paint, vec3(0.92, 0.92, 0.9), 0.6);
vCol = paint;
if (aPart > 0.5 && aPart < 1.5) { vCol = vec3(0.05, 0.07, 0.09); vGloss = 1.0; }
if (aPart > 3.5) vCol = vec3(0.04);
if (aPart > 1.5 && aPart < 2.5) vCol = vec3(0.9, 0.88, 0.8);
if (aPart > 2.5 && aPart < 3.5) vCol = vec3(0.45, 0.04, 0.03);
${lights}
// vans and trucks: longer, taller boxes of the same car
if (agKind > 1.5) { transformed = agentPlace(lp * (agKind > 2.5 ? vec3(1.3, 2.0, 1.9) : vec3(1.08, 1.3, 1.17))); }`;
  if (cls === "bus")
    return /* glsl */ `
vGloss = 0.0;
vCol = vec3(0.9, 0.9, 0.88); // SEPTA's white bus
if (aPart > 0.5 && aPart < 1.5) { vCol = vec3(0.06, 0.08, 0.1); vGloss = 1.0; }
if (aPart < 0.5 && lp.y < 0.7 && lp.y > 0.45) vCol = vec3(0.12, 0.28, 0.62);
if (aPart > 3.5) vCol = vec3(0.04);
if (aPart > 1.5 && aPart < 2.5) vCol = vec3(0.9, 0.88, 0.8);
if (aPart > 2.5 && aPart < 3.5) vCol = vec3(0.45, 0.04, 0.03);
${lights}`;
  if (cls === "ped")
    return /* glsl */ `
vGloss = 0.0;
vEmit = vec3(0.0);
float s2 = fract(agSeed * 7.13);
float s3 = fract(agSeed * 3.71);
vec3 top = pick(agSeed, vec3(0.12, 0.13, 0.16), vec3(0.85, 0.84, 0.8), vec3(0.42, 0.18, 0.16), vec3(0.2, 0.3, 0.45), vec3(0.55, 0.5, 0.42), vec3(0.3, 0.38, 0.3));
vec3 legs = s2 < 0.55 ? vec3(0.1, 0.11, 0.14) : s2 < 0.8 ? vec3(0.2, 0.24, 0.34) : vec3(0.45, 0.4, 0.33);
vec3 skin = s3 < 0.3 ? vec3(0.36, 0.24, 0.17) : s3 < 0.6 ? vec3(0.62, 0.45, 0.34) : vec3(0.85, 0.68, 0.56);
vCol = aPart < 0.5 ? top : aPart < 1.5 ? legs : skin;`;
  // bike
  return /* glsl */ `
vGloss = 0.0;
vEmit = vec3(0.0);
float s2 = fract(agSeed * 7.13);
vec3 top = pick(agSeed, vec3(0.12, 0.13, 0.16), vec3(0.9, 0.5, 0.1), vec3(0.2, 0.3, 0.45), vec3(0.85, 0.84, 0.8), vec3(0.3, 0.38, 0.3), vec3(0.6, 0.15, 0.2));
vCol = aPart < 0.5 ? (s2 < 0.5 ? vec3(0.1) : vec3(0.2, 0.25, 0.3)) : aPart < 1.5 ? top : aPart < 2.5 ? vec3(0.12, 0.13, 0.16) : aPart < 3.5 ? vec3(0.62, 0.45, 0.34) : vec3(0.04);`;
}

/** The soft blob under each agent: a quad (w x l metres per kind), darker by day. */
export function blobMaterial(cls: AgentClass, U: AgentUniforms): THREE.ShaderMaterial {
  const size = cls === "ped" ? "vec2(0.9, 0.9)" : cls === "bike" ? "vec2(0.8, 2.0)" : cls === "bus" ? "vec2(3.3, 12.8)" : "agKind > 2.5 ? vec2(3.0, 9.2) : agKind > 1.5 ? vec2(2.5, 5.9) : vec2(2.4, 5.1)";
  return new THREE.ShaderMaterial({
    uniforms: U,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `
${HEAD}
uniform float uDay;
varying vec2 vUv; varying float vA;
void main() {
  agentState();
  vec2 sz = ${size};
  vec3 p = vec3(position.x * sz.x, 0.04, position.z * sz.y);
  vec3 w = agentPlace(p);
  vUv = position.xz * 2.0;
  vA = (agScale > 0.0 ? 1.0 : 0.0) * mix(0.18, 0.42, uDay);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 1.0);
}`,
    fragmentShader: /* glsl */ `
varying vec2 vUv; varying float vA;
void main() {
  float r = length(vUv);
  float a = vA * pow(clamp(1.0 - r, 0.0, 1.0), 1.6);
  if (a < 0.003) discard;
  gl_FragColor = vec4(0.04, 0.03, 0.06, a);
}`,
  });
}

/** Headlight pools on the road ahead of each vehicle at night (additive). */
export function beamMaterial(U: AgentUniforms): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: U,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
    vertexShader: /* glsl */ `
${HEAD}
uniform float uNight;
varying vec2 vUv; varying float vA;
void main() {
  agentState();
  bool bus = abs(agKind - 1.0) < 0.5;
  vec3 p = vec3(position.x * (bus ? 3.4 : 3.0), 0.05, (position.z + 0.5) * 11.0 + (bus ? 6.0 : 2.25));
  vec3 w = agentPlace(p);
  vUv = vec2(position.x * 2.0, position.z + 0.5);
  vA = (agScale > 0.0 ? 1.0 : 0.0) * uNight;
  if (agKind < 0.0 || abs(agPos.x) > uHalf || abs(agPos.z) > uHalf) vA = 0.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 1.0);
}`,
    fragmentShader: /* glsl */ `
varying vec2 vUv; varying float vA;
void main() {
  float a = vA * 0.32 * (1.0 - vUv.y) * pow(clamp(1.0 - abs(vUv.x) * (1.0 - 0.45 * vUv.y), 0.0, 1.0), 1.5) * smoothstep(0.0, 0.08, vUv.y);
  if (a < 0.002) discard;
  gl_FragColor = vec4(vec3(1.0, 0.86, 0.62) * a, 1.0);
}`,
  });
}
