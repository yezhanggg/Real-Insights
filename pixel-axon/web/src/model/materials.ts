// Shader patches for the model's materials (MeshStandardMaterial via onBeforeCompile, so lights, shadows,
// clipping and AO all keep working):
//  - buildings: per-building colour from a lookup texture indexed by featureId (Colour by), a violet tint for
//    the hovered and pinned building, and a staggered rise as the model builds. Where the Cut slices a building,
//    a second pass draws its inside faces flat violet behind the outside ones: the section caps.
//  - trees and anything else that stands up: each instance (instanced meshes) or each feature (merged meshes with
//    a _FEATURE_ID, like the trees) grows in at its own moment.
//  - both: as the stack explodes, heights ease to s * ln(1 + y / s), the voxel drawing's squash, so the towers
//    stay inside their own layer and the layers below them can be seen.
//  - a picking twin of the buildings that writes each building's index as a colour (GPU picking: it sees the
//    rise, the squash and the Cut exactly as drawn).
//  - a per-building state (featureState.ts): a building taken down sinks into its footprint and is gone (from the
//    drawing, the shadows and the picking); a ghosted one is drawn see-through. The state rides in uFeatA's alpha
//    (packStateTexel), not a texture of its own: the real look's building program already binds 16 textures, the
//    most many GPUs (Apple's among them) allow, and a 17th sampler is silently left unbound.
import * as THREE from "three";

export const FEATURE_TEX_W = 1024; // building lookup texture width; height = ceil(n / width)

export type AxonUniforms = { uSquash: { value: number }; uExplode: { value: number } };
export type FeatureUniforms = AxonUniforms & {
  uGrow: { value: number };
  uFeatA: { value: THREE.DataTexture }; // rgb: the colour on screen before a Colour by blend; a: the state, packed
  uFeatB: { value: THREE.DataTexture }; // rgb: the Colour by colour; a: the building's rise delay
  uFeatMix: { value: number };
  /** CPU side only (never a sampler, see the top): RGBA8, one texel per building, r = gone, g = ghost. featureState.ts
   *  writes it and packs each texel into uFeatA's alpha. */
  uFeatState: { value: THREE.DataTexture };
  uHover: { value: number };
  uPin: { value: number };
  uHi: { value: THREE.Color };
};
export type InstanceUniforms = AxonUniforms & { uGrow: { value: number } };

/** The squash, in JS, for anything drawn outside the shaders (the Cut plane, the pinned outline). */
export const squashY = (y: number, s: number, e: number) => (s > 0 && y > 0 ? y + (s * Math.log1p(y / s) - y) * e : y);

const SQUASH = /* glsl */ `
uniform float uSquash;
uniform float uExplode;
float axonSquash(float y) { return uSquash > 0.0 && y > 0.0 ? mix(y, uSquash * log(1.0 + y / uSquash), uExplode) : y; }
`;
// project_vertex and worldpos_vertex with the squash after instancing (the meshes sit in model space)
const PROJECT = /* glsl */ `
vec4 mvPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition.y = axonSquash(mvPosition.y);
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`;
const WORLDPOS = /* glsl */ `
#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
  vec4 worldPosition = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    worldPosition = instanceMatrix * worldPosition;
  #endif
  worldPosition.y = axonSquash(worldPosition.y);
  worldPosition = modelMatrix * worldPosition;
#endif
`;

const squashed = (vs: string) => vs.replace("#include <project_vertex>", PROJECT).replace("#include <worldpos_vertex>", WORLDPOS);

/** draw: the clay look; real: the vertex half of draw, for the real look (realLook.ts writes its fragment); depth:
 *  the shadow pass; pick: the picking twin. */
type Variant = "draw" | "real" | "depth" | "pick";

export function patchFeature(sh: THREE.WebGLProgramParametersWithUniforms, u: FeatureUniforms, v: Variant) {
  Object.assign(sh.uniforms, u);
  // the see-through code is compiled in only while some building is ghosted: a shader that can discard is slower on
  // Apple GPUs (see realBuildingMaterial), so the everyday programs stay without it
  const ghost = (v === "draw" || v === "real") && ghosting(u);
  if (ghost)
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying float vGhost;\n${BAYER}`)
      .replace("#include <clipping_planes_fragment>", `#include <clipping_planes_fragment>\n${GHOST_OUT}`);
  sh.vertexShader = squashed(
    sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
${SQUASH}
attribute float featureId;
uniform sampler2D uFeatA;
uniform sampler2D uFeatB;
uniform float uFeatMix;
uniform float uGrow;
uniform float uHover;
uniform float uPin;
${v === "draw" || v === "real" ? "varying vec3 vFeat;\nvarying float vHi;" : v === "pick" ? "varying float vFid;" : ""}
${ghost ? "varying float vGhost;" : ""}`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
{
  int fid = int(featureId + 0.5);
  ivec2 ft = ivec2(fid % ${FEATURE_TEX_W}, fid / ${FEATURE_TEX_W});
  vec4 fa = texelFetch(uFeatA, ft, 0);
  vec4 fb = texelFetch(uFeatB, ft, 0);
  float fd = fb.a * 0.7; // the building's moment in the rise, 0..0.7
  transformed.y *= max(smoothstep(fd, fd + 0.3, uGrow), 0.002);
  // the state (packStateTexel): ghost byte * 256 + gone byte, exact in a float
  float fsGhost = floor((fa.a + 0.5) / 256.0);
  float fsGone = (fa.a - fsGhost * 256.0) / 255.0;
  // taken down (edit/): it sinks into its footprint, then collapses to a point (no pixels, no shadow, no pick)
  transformed.y *= 1.0 - fsGone;
  if (fsGone > 0.999) transformed = vec3(0.0);
${ghost ? "  vGhost = fsGhost / 255.0;" : ""}
${
  v === "draw" || v === "real"
    ? `  vFeat = mix(fa.rgb, fb.rgb, uFeatMix);
  vHi = abs(featureId - uPin) < 0.5 ? 2.0 : (abs(featureId - uHover) < 0.5 ? 1.0 : 0.0);`
    : v === "pick"
      ? "  vFid = featureId + 1.0;"
      : ""
}
}`,
      ),
  );
  if (v === "depth" || v === "real") return;
  if (v === "pick") {
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vFid;").replace(
      "#include <dithering_fragment>",
      `#include <dithering_fragment>
${PICK_OUT}`,
    );
    return;
  }
  sh.fragmentShader = sh.fragmentShader
    .replace(
      "#include <common>",
      `#include <common>
uniform vec3 uHi;
varying vec3 vFeat;
varying float vHi;`,
    )
    .replace(
      "#include <color_fragment>",
      `#include <color_fragment>
diffuseColor.rgb = mix(vFeat, uHi, vHi > 1.5 ? 0.62 : (vHi > 0.5 ? 0.3 : 0.0));`,
    )
    ;
}

// a ghosted building: screen-door transparency (a 4 x 4 ordered dither), so it needs no sorting and keeps its depth
const BAYER = /* glsl */ `
float axonBayer2(vec2 p) { return mod(2.0 * p.x + 3.0 * p.y, 4.0); }
float axonBayer4(vec2 p) { return (4.0 * axonBayer2(mod(p, 2.0)) + axonBayer2(mod(floor(p / 2.0), 2.0)) + 0.5) / 16.0; }
`;
const GHOST_OUT = /* glsl */ `if (vGhost > 0.0 && axonBayer4(floor(gl_FragCoord.xy)) < vGhost * 0.75) discard;`;

/** Whether any building is ghosted (featureState.ts keeps the flag on the state texture). */
export const ghosting = (u: FeatureUniforms) => u.uFeatState.value.userData.ghost === true;
/** The program cache key's suffix for the see-through variant. */
export const ghostKey = (u: FeatureUniforms) => (ghosting(u) ? "-ghost" : "");
/** Materials whose program changes when ghosting starts or stops (featureState.ts recompiles them). */
export function ghostable(u: FeatureUniforms, mat: THREE.Material) {
  const d = u.uFeatState.value.userData as { mats?: Set<THREE.Material> };
  (d.mats ??= new Set()).add(mat);
}

export function patchInstance(sh: THREE.WebGLProgramParametersWithUniforms, u: InstanceUniforms, ids: boolean) {
  Object.assign(sh.uniforms, u);
  sh.vertexShader = squashed(
    sh.vertexShader.replace("#include <common>", `#include <common>\n${SQUASH}\nuniform float uGrow;\n${ids ? "attribute float featureId;" : ""}`).replace(
      "#include <begin_vertex>",
      ids
        ? `#include <begin_vertex>
{
  // merged features (trees with a _FEATURE_ID): each one rises from the ground at its own moment
  float id = fract(sin(featureId * 12.9898 + 4.1) * 43758.5453) * 0.7;
  transformed.y *= max(smoothstep(id, id + 0.3, uGrow), 0.002);
}`
        : `#include <begin_vertex>
{
#ifdef USE_INSTANCING
  float id = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453) * 0.7;
#else
  float id = 0.0;
#endif
  transformed *= max(smoothstep(id, id + 0.3, uGrow), 0.002);
}`,
    ),
  );
}

/** The clay material for buildings, its shadow-pass twin (so shadows rise, squash and get cut with them) and its
 *  picking twin. */
export function featureMaterials(u: FeatureUniforms, clip: THREE.Plane[]) {
  const mat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.86, metalness: 0 });
  mat.clippingPlanes = clip;
  mat.clipShadows = true;
  mat.onBeforeCompile = (sh) => patchFeature(sh, u, "draw");
  mat.customProgramCacheKey = () => "axon-feature" + ghostKey(u);
  ghostable(u, mat);
  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (sh) => patchFeature(sh, u, "depth");
  depth.customProgramCacheKey = () => "axon-feature-depth";
  return { mat, depth };
}

/** The section caps: the buildings' inside faces, flat violet, pushed back in depth so a wall shared by two
 *  buildings never shows them. Seen only through the Cut. */
export function capMaterial(u: FeatureUniforms, clip: THREE.Plane[]) {
  const mat = new THREE.MeshBasicMaterial({ color: "#8b5cf6", side: THREE.BackSide, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 });
  mat.clippingPlanes = clip;
  mat.onBeforeCompile = (sh) => patchFeature(sh, u, "depth");
  mat.customProgramCacheKey = () => "axon-feature-cap";
  return mat;
}

/** Pick colours: the index + 1, plus TREE_PICK for the trees, in 24 bits of RGB. */
export const TREE_PICK = 1 << 20;
const PICK_OUT = /* glsl */ `gl_FragColor = vec4(mod(vFid, 256.0), mod(floor(vFid / 256.0), 256.0), floor(vFid / 65536.0), 255.0) / 255.0;`;

/** The picking twin of merged features that are not buildings (the trees): their index, marked TREE_PICK. */
export function standingPickMaterial(u: InstanceUniforms, clip: THREE.Plane[]) {
  const mat = new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide });
  mat.clippingPlanes = clip;
  mat.onBeforeCompile = (sh) => {
    patchInstance(sh, u, true);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vFid;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvFid = featureId + 1.0 + ${TREE_PICK}.0;`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vFid;").replace("#include <dithering_fragment>", `#include <dithering_fragment>\n${PICK_OUT}`);
  };
  mat.customProgramCacheKey = () => "axon-standing-pick";
  return mat;
}

export function pickMaterial(u: FeatureUniforms, clip: THREE.Plane[]) {
  const mat = new THREE.MeshBasicMaterial({ toneMapped: false });
  mat.clippingPlanes = clip;
  mat.onBeforeCompile = (sh) => patchFeature(sh, u, "pick");
  mat.customProgramCacheKey = () => "axon-feature-pick";
  return mat;
}

/** Only the exploded squash, for anything else that stands up in a squashed layer (keeps the material as it is). */
export function squashMaterial(mat: THREE.Material, u: AxonUniforms) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = squashed(sh.vertexShader.replace("#include <common>", `#include <common>\n${SQUASH}`));
  };
  mat.customProgramCacheKey = () => "axon-squash";
}

/** Patch a loaded material (keeps its colour and map) so its instances, or its features when `ids`, grow in and
 *  squash with the stack. */
export function instanceMaterials(src: THREE.Material, u: InstanceUniforms, clip: THREE.Plane[], ids = false) {
  const mat = src.clone() as THREE.MeshStandardMaterial;
  mat.clippingPlanes = clip;
  mat.clipShadows = true;
  mat.onBeforeCompile = (sh) => patchInstance(sh, u, ids);
  mat.customProgramCacheKey = () => (ids ? "axon-standing" : "axon-instance");
  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (sh) => patchInstance(sh, u, ids);
  depth.customProgramCacheKey = () => (ids ? "axon-standing-depth" : "axon-instance-depth");
  return { mat, depth };
}

/** The per-building state (RGBA8, one texel per building): r = gone, g = ghost, b and a spare. All zero: as built.
 *  Written by featureState.ts; the shaders read it from uFeatA's alpha (packStateTexel), so this one is never
 *  uploaded. */
export function featureStateTexture(n: number): THREE.DataTexture {
  const h = Math.max(1, Math.ceil(n / FEATURE_TEX_W));
  const tex = new THREE.DataTexture(new Uint8Array(FEATURE_TEX_W * h * 4), FEATURE_TEX_W, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

/** Copy building `i`'s state (or every building's, when `i` is left out) into uFeatA's alpha: ghost byte * 256 + gone
 *  byte, an integer a float holds exactly. */
export function packStateTexel(u: FeatureUniforms, i?: number) {
  const st = u.uFeatState.value.image.data as Uint8Array;
  const a = u.uFeatA.value.image.data as Float32Array;
  const n = Math.min(st.length, a.length) >> 2;
  for (let k = i ?? 0, end = i === undefined ? n : Math.min(n, i + 1); k < end; k++) a[k * 4 + 3] = st[k * 4 + 1] * 256 + st[k * 4];
  u.uFeatA.value.needsUpdate = true;
}

/** A float RGBA lookup texture, one texel per building: linear colour + its rise delay in alpha. */
export function featureTexture(n: number): THREE.DataTexture {
  const h = Math.max(1, Math.ceil(n / FEATURE_TEX_W));
  const tex = new THREE.DataTexture(new Float32Array(FEATURE_TEX_W * h * 4), FEATURE_TEX_W, h, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}
