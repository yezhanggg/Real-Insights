// Vertex and fragment chunks for three-custom-shader-material on a MeshStandardMaterial.
// One instanced box per voxel; the shader does the explode, the curl-noise dissolve, the
// jitter, the layer toggles and the colour modes, so the CPU never touches 300k matrices.

// 3D simplex noise with analytic gradient. Stefan Gustavson and Ian McEwan,
// https://github.com/stegu/webgl-noise (MIT licence).
const NOISE = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 10.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v, out vec3 gradient) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.5 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  vec4 m2 = m * m;
  vec4 m4 = m2 * m2;
  vec4 pdotx = vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3));
  vec4 temp = m2 * m * pdotx;
  gradient = -8.0 * (temp.x * x0 + temp.y * x1 + temp.z * x2 + temp.w * x3);
  gradient += m4.x * p0 + m4.y * p1 + m4.z * p2 + m4.w * p3;
  gradient *= 105.0;
  return 105.0 * dot(m4, pdotx);
}

// Divergence-free flow: the cross product of two noise gradients (Bridson's trick, cheaper
// than finite differences: two noise calls instead of six).
vec3 curlNoise(vec3 p) {
  vec3 g1; vec3 g2;
  snoise(p, g1);
  snoise(p + vec3(31.416, 17.32, 9.71), g2);
  return cross(g1, g2) * 0.12;
}
`;

export const voxelVertex = /* glsl */ `
attribute vec2 aCell;   // col, row
attribute vec4 aGH;     // ground cm, height cm, hag cm, -
attribute vec4 aClass;  // cls model, cls city (255 = none), shade, flags
attribute vec4 aColor;  // r, g, b, nir (normalised)
attribute vec4 aMisc;   // seed, jit + 128, prob, -

uniform float uExplode;
uniform float uGap;
uniform float uTerrainK;
uniform float uDissolve;
uniform float uTime;
uniform float uV;
uniform float uFlat;
uniform float uJitterH;
uniform float uJitterB;
uniform float uSource;     // 0 model, 1 city
uniform float uJitter;     // 0 / 1
uniform float uColorMode;  // 0 palette, 1 true, 2 false
uniform float uGhost;      // 1 for the disagreement mesh
uniform float uDots;       // 1: a round dot at the top of the column, 0: the column itself
uniform float uPx;         // world metres per screen pixel
uniform float uOut;        // site switch: 0 drawn, 1 dissolved away
uniform float uSquash;     // > 0: exploded, heights ease to s * ln(1 + h / s) so towers stay inside their layer
uniform float uVisible[7];
uniform vec3 uPalette[20];
uniform vec3 uCore;
uniform vec3 uEdge;

varying vec3 vColor;
varying vec2 vDot;

${NOISE}

void main() {
  float seed = aMisc.x / 255.0;
  float jit = (aMisc.y - 128.0) / 127.0;
  float clsM = aClass.x;
  float clsC = aClass.y;
  float cls = (uSource > 0.5 && clsC < 254.5) ? clsC : clsM;
  float flags = aClass.w;
  bool core = mod(flags, 2.0) > 0.5;
  bool deck = mod(floor(flags / 8.0), 2.0) > 0.5;
  float layer = uGhost > 0.5 ? 6.0 : cls + 1.0;
  // site switch: each pixel lifts off on the curl field and shrinks away, at its own time (or the reverse)
  float o = smoothstep(seed * 0.4, seed * 0.4 + 0.6, uOut);
  float fade = 1.0 - smoothstep(0.45, 1.0, o);
  float vis = uVisible[int(layer + 0.5)] * fade;

  // per-voxel timing: some pixels leave early, some late
  float e = smoothstep(seed * 0.3, seed * 0.3 + 0.7, uExplode);

  float g = aGH.x * 0.01;
  float h;
  if (deck || uSource < 0.5) h = aGH.y * 0.01;
  else h = cls > 2.5 ? max(aGH.z * 0.01, uFlat) : uFlat;
  if (uJitter > 0.5 && cls > 2.5 && !deck) h = max(h + uJitterH * jit, uFlat);
  if (uSquash > 0.0) h = mix(h, uSquash * log(1.0 + h / uSquash), e);
  if (uGhost > 0.5) {
    h = 1.2;
    vis *= smoothstep(0.5, 0.92, uExplode);  // hidden when assembled, grows in as the stack settles
  }

  vec3 home = vec3((aCell.x + 0.5) * uV, g * mix(1.0, uTerrainK, e) + layer * uGap * e, (aCell.y + 0.5) * uV);
  float s = uGhost > 0.5 ? 0.86 * vis : fade;  // disagreement tiles grow in as they fade in
  vec3 p = position * vec3(uV * s, h * vis, uV * s) + home;
  vDot = position.xy * 2.0;
  if (uDots > 0.5) {
    // a dot of 0.9 voxel at the top of the column, facing the camera (the model matrix is identity)
    float r = max(0.45 * uV, 0.8 * uPx) * s;  // never under ~1.6 px, so the stack stays solid zoomed out
    vec3 centre = home + vec3(0.0, max(h, r) * vis, 0.0);
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    p = centre + (right * position.x + up * position.y) * 2.0 * r;
  }

  // dissolve: strongest halfway, zero when assembled and when fully exploded
  float d = sin(3.14159265 * e);
  if (uDissolve > 0.0 && d > 0.002) {
    vec3 drift = curlNoise(home * 0.004 + vec3(0.0, uTime * 0.05, seed * 4.0)) * uDissolve * d * (0.4 + seed);
    p += drift;
  }
  if (o > 0.0) {
    vec3 swirl = curlNoise(home * 0.003 + vec3(seed * 4.0, 7.0 + uTime * 0.05, 0.0));
    p += (swirl * 150.0 * (0.4 + seed) + vec3(0.0, 60.0 * (0.3 + seed), 0.0)) * o;
  }
  if (vis <= 0.001) p = vec3(0.0, -1.0e5, 0.0);

  vec3 col;
  if (uGhost > 0.5) {
    col = core ? uCore : uEdge;
  } else if (uColorMode < 0.5) {
    col = uPalette[int(cls + 0.5) * 4 + int(aClass.z + 0.5)];
  } else if (uColorMode < 1.5) {
    col = pow(aColor.rgb, vec3(2.2));  // photo bytes are sRGB; three.js works in linear
  } else {
    col = pow(vec3(aColor.a, aColor.r, aColor.g), vec3(2.2));
  }
  if (uJitter > 0.5 && uGhost < 0.5) col *= 1.0 + uJitterB * jit;
  vColor = col;
  csm_Position = p;
}
`;

export const voxelFragment = /* glsl */ `
uniform float uGhost;
uniform float uDots;
varying vec3 vColor;
varying vec2 vDot;
void main() {
  if (uDots > 0.5) {
    // round, and lit as a sphere: the normal is in view space, z towards the camera
    float r2 = dot(vDot, vDot);
    if (r2 > 1.0) discard;
    csm_FragNormal = vec3(vDot, sqrt(1.0 - r2));
  }
  csm_DiffuseColor = vec4(vColor, 1.0);
  if (uGhost > 0.5) csm_Emissive = vColor * 0.85;
}
`;
