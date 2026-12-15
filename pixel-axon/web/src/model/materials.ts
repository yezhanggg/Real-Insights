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
import * as THREE from "three";

export const FEATURE_TEX_W = 1024; // building lookup texture width; height = ceil(n / width)

export type AxonUniforms = { uSquash: { value: number }; uExplode: { value: number } };
export type FeatureUniforms = AxonUniforms & {
  uGrow: { value: number };
  uFeatA: { value: THREE.DataTexture };
  uFeatB: { value: THREE.DataTexture };
  uFeatMix: { value: number };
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
${v === "draw" || v === "real" ? "varying vec3 vFeat;\nvarying float vHi;" : v === "pick" ? "varying float vFid;" : ""}`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
{
  int fid = int(featureId + 0.5);
  ivec2 ft = ivec2(fid % ${FEATURE_TEX_W}, fid / ${FEATURE_TEX_W});
  vec4 fb = texelFetch(uFeatB, ft, 0);
  float fd = fb.a * 0.7; // the building's moment in the rise, 0..0.7
  transformed.y *= max(smoothstep(fd, fd + 0.3, uGrow), 0.002);
${
  v === "draw" || v === "real"
    ? `  vFeat = mix(texelFetch(uFeatA, ft, 0).rgb, fb.rgb, uFeatMix);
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
  mat.customProgramCacheKey = () => "axon-feature";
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

/** A float RGBA lookup texture, one texel per building: linear colour + its rise delay in alpha. */
export function featureTexture(n: number): THREE.DataTexture {
  const h = Math.max(1, Math.ceil(n / FEATURE_TEX_W));
  const tex = new THREE.DataTexture(new Float32Array(FEATURE_TEX_W * h * 4), FEATURE_TEX_W, h, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}
