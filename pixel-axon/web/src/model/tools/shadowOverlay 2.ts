// Maps draped on the model: the hours-of-sun and days-to-melt colour ramps, and the snow cover. Each is a second
// copy of the ground and building meshes (and, for snow, the tree crowns), sharing their geometry, added to the same
// layer groups so they ride the explode lift, squash with the stack and are cut by the Cut. A fragment is coloured
// only where it faces up (roofs and ground, not walls) and is the top surface the map was made from (its height
// matches the map's), so a wall or a lower roof under an overhang keeps its own look.
import * as THREE from "three";
import type { LoadedModel } from "../load";
import { GRID } from "./shadowEngine";
import { HOURS_RAMP } from "./shadowRamps";

export type OverlayKind = "ramp" | "snow";


const SQUASH = /* glsl */ `
uniform float uSquash;
uniform float uExplode;
float axonSquash(float y) { return uSquash > 0.0 && y > 0.0 ? mix(y, uSquash * log(1.0 + y / uSquash), uExplode) : y; }
varying vec3 vModelPos;
`;
const PROJECT = /* glsl */ `
vec4 mvPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
vModelPos = mvPosition.xyz;
#ifdef AXON_SQUASH
  mvPosition.y = axonSquash(mvPosition.y);
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`;
const WORLDPOS = /* glsl */ `
#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
  vec4 worldPosition = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    worldPosition = instanceMatrix * worldPosition;
  #endif
  #ifdef AXON_SQUASH
    worldPosition.y = axonSquash(worldPosition.y);
  #endif
  worldPosition = modelMatrix * worldPosition;
#endif
`;

const FRAG_COMMON = /* glsl */ `
uniform sampler2D uTex;
uniform sampler2D uHeight;
uniform float uSize;
uniform float uTexel;
uniform float uScale;
uniform float uMax;
uniform float uMin;
uniform float uMode;
uniform vec3 uRamp[5];
uniform float uWater;
uniform float uAir;
uniform float uSunK;
uniform float uDays;
uniform float uCover;
varying vec3 vModelPos;
vec3 rampAt(float t) {
  float x = clamp(t, 0.0, 1.0) * 4.0;
  int i = int(min(floor(x), 3.0));
  return mix(uRamp[i], uRamp[i + 1], x - float(i));
}
// the map cell that holds this fragment's surface (this cell, or one beside it at an edge); false: not the top
bool topUv(out vec2 uv) {
  uv = vec2(vModelPos.x / uSize + 0.5, 0.5 - vModelPos.z / uSize);
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return false;
#ifdef AXON_TOP
  vec4 h = texture2D(uHeight, uv);
  if (h.a > 0.5 && abs(h.r - vModelPos.y) < 1.2) return true;
  vec2 o[4] = vec2[4](vec2(1.0, 0.0), vec2(-1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, -1.0));
  for (int i = 0; i < 4; i++) {
    vec2 q = uv + o[i] * uTexel;
    vec4 hn = texture2D(uHeight, q);
    if (hn.a > 0.5 && abs(hn.r - vModelPos.y) < 1.2) { uv = q; return true; }
  }
  return false;
#else
  return true;
#endif
}
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
// days for the snow here to melt, from the winter day's hours of sun (snowStore.ts: daysToMelt)
float meltDays(float sunHours) { return uWater / (uAir + uSunK * sunHours); }
`;

// the colour ramps: hours of sun (uMode 0), or days for snow to melt (uMode 1)
const RAMP_FRAG = /* glsl */ `
#include <color_fragment>
{
  vec3 fn = normalize(cross(dFdx(vModelPos), dFdy(vModelPos)));
  vec2 uv;
  if (fn.y < 0.55 || !topUv(uv)) discard;
  float hrs = texture2D(uTex, uv).r * uScale;
  float v = uMode < 0.5 ? hrs : meltDays(hrs);
  diffuseColor.rgb = rampAt((v - uMin) / max(uMax - uMin, 1e-3));
}`;

// snow: white on what faces up, as long as it lasts there; patchy as it thins out
const SNOW_FRAG = /* glsl */ `
#include <color_fragment>
{
  vec3 fn = normalize(cross(dFdx(vModelPos), dFdy(vModelPos)));
  float up = smoothstep(0.45, 0.8, fn.y);
  if (up <= 0.0) discard;
  float n = vnoise(vModelPos.xz * 0.45) * 0.65 + vnoise(vModelPos.xz * 1.7) * 0.35;
#ifdef AXON_TREE
  // crowns hold a little snow, for a day or so
  float left = uCover * (1.0 - smoothstep(0.5, 2.0, uDays));
  float a = 0.6 * smoothstep(n - 0.1, n + 0.1, left * 0.9);
#else
  vec2 uv;
  if (!topUv(uv)) discard;
  float days = meltDays(texture2D(uTex, uv).r * uScale);
  float left = uCover * (1.0 - uDays / max(days, 1e-3));
  float a = smoothstep(n - 0.08, n + 0.08, left * 1.3);
#endif
  a *= up;
  if (a < 0.02) discard;
  // a cool white that reads against the clay: bright where it lies deep, bluish where it thins out
  diffuseColor.rgb = mix(vec3(0.74, 0.83, 0.96), vec3(0.97, 0.985, 1.0), smoothstep(0.1, 0.7, a));
  diffuseColor.a = a;
  vSnow = a;
}`;

type Part = "ground" | "building" | "tree";

export class SurfaceOverlay {
  readonly meshes: THREE.Mesh[] = [];
  readonly uniforms = {
    uTex: { value: null as THREE.Texture | null },
    uHeight: { value: null as THREE.Texture | null },
    uSize: { value: 1 },
    uTexel: { value: 1 / GRID },
    uScale: { value: 1 }, // map value x uScale = hours of sun
    uMin: { value: 0 },
    uMax: { value: 1 },
    uMode: { value: 0 },
    uRamp: { value: HOURS_RAMP.map((c) => new THREE.Color(c)) },
    uWater: { value: 15 }, // snow's water, mm
    uAir: { value: 1 }, // melt from the air, mm a day
    uSunK: { value: 0 }, // melt per hour of direct sun, mm
    uDays: { value: 0 }, // days since the storm
    uCover: { value: 1 }, // 0..1: how fully the storm covered the ground
  };
  private mats: THREE.Material[] = [];
  private shown = false;

  constructor(model: LoadedModel, kind: OverlayKind) {
    this.uniforms.uSize.value = model.ref.info.size_m;
    const squash = { uSquash: model.feature.uSquash, uExplode: model.feature.uExplode };
    const parts: [Part, THREE.Mesh[], THREE.Plane | null][] = [];
    const ground = model.layers.find((l) => l.info.id === "ground");
    const buildings = model.layers.find((l) => l.kind === "feature");
    const trees = model.layers.find((l) => l.info.id === "trees");
    if (ground) parts.push(["ground", ground.meshes, null]);
    if (buildings) parts.push(["building", model.features, buildings.clip]);
    if (trees && kind === "snow") parts.push(["tree", trees.meshes, trees.clip]);
    for (const [part, meshes, clip] of parts) {
      const layer = part === "ground" ? ground! : part === "building" ? buildings! : trees!;
      const mat = this.material(kind, part, clip, squash);
      for (const src of meshes) {
        if (!src.isMesh || !src.geometry?.attributes.position) continue;
        let m: THREE.Mesh;
        if ((src as THREE.InstancedMesh).isInstancedMesh) {
          const s = src as THREE.InstancedMesh;
          const im = new THREE.InstancedMesh(s.geometry, mat, s.count);
          im.instanceMatrix = s.instanceMatrix;
          m = im;
        } else m = new THREE.Mesh(src.geometry, mat);
        m.name = `overlay-${kind}-${part}`;
        m.frustumCulled = false;
        m.renderOrder = 3;
        m.receiveShadow = kind === "snow";
        m.castShadow = false;
        m.visible = false;
        m.matrixAutoUpdate = false;
        layer.group.add(m);
        this.meshes.push(m);
      }
    }
  }

  private material(kind: OverlayKind, part: Part, clip: THREE.Plane | null, squash: Record<string, { value: number }>): THREE.Material {
    const common = {
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -4,
      clippingPlanes: clip ? [clip] : [],
    };
    const mat =
      kind === "ramp"
        ? new THREE.MeshBasicMaterial({ ...common, color: "#ffffff", opacity: 0.92, toneMapped: false })
        : new THREE.MeshStandardMaterial({ ...common, color: "#ffffff", roughness: 0.92, metalness: 0, flatShading: true });
    mat.clipShadows = true;
    mat.defines = { ...(part !== "ground" ? { AXON_SQUASH: "" } : {}), ...(part === "tree" ? { AXON_TREE: "" } : { AXON_TOP: "" }) };
    const u = this.uniforms;
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u, squash);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", `#include <common>\n${SQUASH}`)
        .replace("#include <project_vertex>", PROJECT)
        .replace("#include <worldpos_vertex>", WORLDPOS);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>\n${FRAG_COMMON}\nfloat vSnow = 0.0;`).replace("#include <color_fragment>", kind === "ramp" ? RAMP_FRAG : SNOW_FRAG);
      if (kind === "snow") sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.16 * vSnow;");
    };
    mat.customProgramCacheKey = () => `axon-overlay-${kind}-${part}`;
    this.mats.push(mat);
    return mat;
  }

  /** Show or hide (cheap to call every frame). */
  show(on: boolean) {
    if (on === this.shown) return;
    this.shown = on;
    for (const m of this.meshes) m.visible = on;
  }

  dispose() {
    for (const m of this.meshes) m.removeFromParent();
    for (const m of this.mats) m.dispose();
    this.meshes.length = 0;
  }
}
