// The real look's sky: a physical (analytic) daylight sky for the sun of the moment, made in the browser, the one the
// Blender renders light with (blender/real_look.py sky_and_sun) as near as an analytic model gets. It is the
// environment the walls take their sky light from and the glass towers reflect, so both follow the sun tool's clock.
//  - Model: Preetham et al. 1999, "A Practical Analytic Model for Daylight", as three.js's Sky shader writes it
//    (three/examples/jsm/objects/Sky.js, MIT), without its sun disc (the sun is the scene's own light).
//  - A city sky, a little bluer than Blender's (SKY_SAT of the clean sky's saturation; Blender: 0.42), and a band of bright haze along and below the horizon
//    (#e5e8eb, Blender: #e9e6df; 1.6 x the clean sky's mean brightness, 85 %), the glow city air has; curtain walls mostly reflect it.
//  - A few procedural fair-weather clouds (coverage about 15 %), for the glass to reflect.
//  - Below ~15 degrees, the city around the box: a procedural skyline of blocks, lit on the sun's side (the sky a
//    street wall does not see, and what glass low down reflects).
//  - Scale: one factor for the model, set so that under the photo's own sun the sky's light on level ground is the
//    photo's measured share (ortho.json lift ratio), as Blender scales its sky. Other suns keep that factor, so dusk
//    is darker and warmer by the model itself.
// Each new sun: the sky drawn into a 512 x 256 equirect, prefiltered (PMREM) for the lighting; and its light on level
// ground measured over a 32 x 16 copy (the haze is set from it). A few ms, at most ten times a second.
// That copy is measured on the CPU (skyIrradianceCpu, below): reading it back from the GPU, even asynchronously, waits
// on the GPU process and stalled the page while the sun played.
import * as THREE from "three";

const HAZE = new THREE.Color("#e5e8eb"); // linear after Color's sRGB parse (Blender's #e9e6df read warm and dusty: a clear day's haze is neutral to cool)
// a city sky's saturation, of the clean sky's (Blender: 0.42; a little bluer, as the 2025 aerial and street photos show it)
const SKY_SAT = 0.55;
const HAZE_GAIN = 1.6;
const HAZE_AMOUNT = 0.85;
const TURBIDITY = 3.5; // a clear city day (Blender: aerosol density 1.4)
const RAYLEIGH = 1.0;
const MIE = 0.005;
const MIE_G = 0.8;
// the night sky's brightness, as a share of the day sky's light on level ground under the photo's sun: a look, not a
// measurement (a real night is thousands of times darker; the viewer shows it as the eye and a camera adapt to it)
const NIGHT_SHARE = 0.12;

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

// Preetham, as three.js's Sky.js (MIT) computes it, per direction of the equirect (three.js's layout: u = 0.5 looks
// along +x (east), v = 1 straight up).
const FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 uSun;
uniform vec3 uHaze;   // haze colour (linear, absolute), 0 for the clean sky
uniform float uHazeAmt;
uniform float uScale;
uniform float uNightL; // the twilight and night sky's brightness (scene units), 0 while the clean sky is measured
const float pi = 3.141592653589793;
const vec3 totalRayleigh = vec3(5.804542996261093E-6, 1.3562911419845635E-5, 3.0265902468824876E-5);
const vec3 MieConst = vec3(1.8399918514433978E14, 2.7798023919660528E14, 4.0790479543861094E14);
const float cutoffAngle = 1.6110731556870734;
const float steepness = 1.5;
const float EE = 1000.0;
const float rayleighZenithLength = 8.4E3;
const float mieZenithLength = 1.25E3;
float h21(vec2 p) { vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, r = 0.0; for (int i = 0; i < 5; i++) { r += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return r; }
float sunIntensity(float c) { c = clamp(c, -1.0, 1.0); return EE * max(0.0, 1.0 - exp(-((cutoffAngle - acos(c)) / steepness))); }
float rayleighPhase(float c) { return 0.05968310365946075 * (1.0 + c * c); }
float hgPhase(float c, float g) { float g2 = g * g; return 0.07957747154594767 * (1.0 - g2) / pow(1.0 - 2.0 * g * c + g2, 1.5); }
void main() {
  float phi = (vUv.x - 0.5) * 2.0 * pi;
  float el = (vUv.y - 0.5) * pi;
  vec3 d = vec3(cos(el) * cos(phi), sin(el), cos(el) * sin(phi));
  vec3 s = normalize(uSun);
  float sunE = sunIntensity(s.y);
  float sunfade = 1.0 - clamp(1.0 - exp(s.y * 400000.0 / 450000.0), 0.0, 1.0);
  vec3 betaR = totalRayleigh * (${RAYLEIGH.toFixed(3)} - (1.0 - sunfade));
  vec3 betaM = 0.434 * (0.2 * ${TURBIDITY.toFixed(3)} * 10E-18) * MieConst * ${MIE.toFixed(4)};
  float zen = acos(max(0.0, d.y));
  float inv = 1.0 / (cos(zen) + 0.15 * pow(93.885 - zen * 180.0 / pi, -1.253));
  vec3 Fex = exp(-(betaR * rayleighZenithLength * inv + betaM * mieZenithLength * inv));
  float cosT = dot(d, s);
  vec3 bRT = betaR * rayleighPhase(cosT * 0.5 + 0.5);
  vec3 bMT = betaM * hgPhase(cosT, ${MIE_G.toFixed(3)});
  vec3 Lin = pow(sunE * ((bRT + bMT) / (betaR + betaM)) * (1.0 - Fex), vec3(1.5));
  Lin *= mix(vec3(1.0), pow(sunE * ((bRT + bMT) / (betaR + betaM)) * Fex, vec3(0.5)), clamp(pow(1.0 - s.y, 5.0), 0.0, 1.0));
  vec3 c = (Lin + vec3(0.1) * Fex) * 0.04 + vec3(0.0, 0.0003, 0.00075);
  // a city sky: less saturated than the clean sky, and the haze band along (and below) the horizon
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, ${SKY_SAT.toFixed(3)});
  float band = pow(clamp(1.0 - max(d.y, 0.0) / 0.45, 0.0, 1.0), 2.2);
  c = mix(c, uHaze, band * uHazeAmt);
  // a few fair-weather clouds (cumulus humilis), lit by the sky's own brightness and the sun: what glass reflects
  // besides the sky's gradient. Off while the clean sky is measured.
  if (uHazeAmt > 0.0 && d.y > 0.0) {
    vec2 cuv = d.xz / (d.y + 0.12) * 1.7;
    float n = fbm(cuv + 3.0);
    float cov = smoothstep(0.58, 0.78, n) * smoothstep(0.0, 0.12, d.y);
    float lit = 0.75 + 0.5 * max(0.0, dot(normalize(vec3(cuv.x, 1.0, cuv.y)), s));
    c = mix(c, uHaze * 1.25 * lit * smoothstep(-0.05, 0.25, s.y), cov * 0.85);
  }
  // the city around the box: a skyline of blocks up to ~15 degrees (what curtain walls low down reflect, and the sky a
  // street wall does not see), lit by the sun on the side facing it. Off while the clean sky is measured.
  if (uHazeAmt > 0.0) {
    float az = phi / (2.0 * pi) + 0.5;
    float blk = floor(az * 180.0);
    float h1 = fract(sin(blk * 12.9898) * 43758.5453);
    float h2 = fract(sin(floor(az * 36.0) * 78.233) * 43758.5453);
    float top = radians(2.0 + 13.0 * h2 * (0.35 + 0.65 * h1));
    if (el < top) {
      vec3 dh = normalize(vec3(d.x, 0.0, d.z));
      vec3 sh = normalize(vec3(s.x, 0.0, s.z) + 1e-5);
      float lit = max(0.0, -dot(dh, sh)) * smoothstep(0.0, 0.15, s.y);
      vec3 alb = mix(vec3(0.20, 0.18, 0.16), vec3(0.32, 0.30, 0.27), fract(h1 * 7.31));
      vec3 city = alb * uHaze * (0.45 + 2.2 * lit);
      c = mix(city, uHaze, 0.35); // a little of the air between
    }
  }
  // after sunset the analytic sky dies away; a city's twilight and night sky takes over: blue twilight overhead
  // fading to a dark night sky, and the warm glow of the city's own lights low down (skyglow)
  float dusk = smoothstep(0.035, -0.035, s.y);
  float dark = smoothstep(-0.03, -0.12, s.y);
  float up = pow(clamp(d.y, 0.0, 1.0), 0.4);
  vec3 twi = mix(vec3(0.70, 0.55, 0.52), vec3(0.22, 0.34, 0.68), up);
  vec3 nite = mix(vec3(0.75, 0.48, 0.30), vec3(0.08, 0.10, 0.20), pow(clamp(d.y, 0.0, 1.0), 0.3));
  vec3 below = vec3(0.36, 0.26, 0.18);
  vec3 ns = d.y >= 0.0 ? mix(twi * 3.0, nite, dark) : below * mix(2.0, 1.0, dark);
  gl_FragColor = vec4(c * uScale + uNightL * dusk * ns, 1.0);
}`;

const LUMA = [0.2126, 0.7152, 0.0722];

// ---- the sky's light on level ground, measured on the CPU: FRAG above, line for line, at the centres of the 32 x 16
// equirect's upper rows (the same samples the GPU copy was read back at). A read-back, even an asynchronous one, waits
// on the GPU process in Chrome (up to ~0.3 s while the sun plays); these 256 directions cost well under a millisecond.
// The cloud hash runs in float32 (Math.fround), as the GPU's highp does. Checked against the GPU's read-back
// (2026-12-15, eight suns from 60 degrees up to 30 below): the clean sky agrees exactly, the city sky within 0.1 %.
const W = 32;
const H = 16;
const F = Math.fround;
const fract = (x: number) => x - Math.floor(x);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (e0: number, e1: number, x: number) => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const mixf = (a: number, b: number, t: number) => a + (b - a) * t;
const TOTAL_RAYLEIGH = [5.804542996261093e-6, 1.3562911419845635e-5, 3.0265902468824876e-5];
const MIE_CONST = [1.8399918514433978e14, 2.7798023919660528e14, 4.0790479543861094e14];
const CUTOFF = 1.6110731556870734;
function h21(x: number, y: number): number {
  let q0 = F(fract(F(x * F(0.1031))));
  let q1 = F(fract(F(y * F(0.103))));
  let q2 = F(fract(F(x * F(0.0973))));
  const d = F(F(F(q0 * F(q1 + F(33.33))) + F(q1 * F(q2 + F(33.33)))) + F(q2 * F(q0 + F(33.33))));
  q0 = F(q0 + d);
  q1 = F(q1 + d);
  q2 = F(q2 + d);
  return F(fract(F(F(q0 + q1) * q2)));
}
function vnoise(x: number, y: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  return mixf(mixf(h21(ix, iy), h21(ix + 1, iy), fx), mixf(h21(ix, iy + 1), h21(ix + 1, iy + 1), fx), fy);
}
function fbm(x: number, y: number): number {
  let a = 0.5, r = 0;
  for (let i = 0; i < 5; i++) {
    r += a * vnoise(x, y);
    x = x * 2.03 + 17.1;
    y = y * 2.03 + 17.1;
    a *= 0.5;
  }
  return r;
}

// The skyline's heights hash fract(sin(x) * 43758.5453): its value depends on the GPU's own sin, so the 32 columns'
// hashes are drawn by the GPU once (FRAG's expressions) and read back once, at load.
const HASH_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
const float pi = 3.141592653589793;
void main() {
  float phi = (vUv.x - 0.5) * 2.0 * pi;
  float az = phi / (2.0 * pi) + 0.5;
  float blk = floor(az * 180.0);
  float h1 = fract(sin(blk * 12.9898) * 43758.5453);
  float h2 = fract(sin(floor(az * 36.0) * 78.233) * 43758.5453);
  gl_FragColor = vec4(h1, h2, 0.0, 1.0);
}`;
function skylineHashes(gl: THREE.WebGLRenderer, render: (m: THREE.Material, rt: THREE.WebGLRenderTarget) => void): Float32Array {
  const rt = new THREE.WebGLRenderTarget(W, 1, { type: THREE.FloatType, depthBuffer: false, generateMipmaps: false });
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: HASH_FRAG, depthTest: false, depthWrite: false });
  const px = new Float32Array(W * 4);
  try {
    render(mat, rt);
    gl.readRenderTargetPixels(rt, 0, 0, W, 1, px);
  } finally {
    rt.dispose();
    mat.dispose();
  }
  const out = new Float32Array(W * 2);
  for (let i = 0; i < W; i++) {
    out[i * 2] = px[i * 4];
    out[i * 2 + 1] = px[i * 4 + 1];
  }
  return out;
}

/** sum of L cos(theta) d(omega) over the upper half of the 32 x 16 equirect, for these uniforms (FRAG's); hashes:
 *  skylineHashes() */
export function skyIrradianceCpu(sunIn: THREE.Vector3, haze: THREE.Color, hazeAmt: number, scale: number, nightL: number, hashes: Float32Array): number {
  const sl = Math.hypot(sunIn.x, sunIn.y, sunIn.z) || 1;
  const sx = sunIn.x / sl, sy = sunIn.y / sl, sz = sunIn.z / sl;
  const sunE = 1000 * Math.max(0, 1 - Math.exp(-((CUTOFF - Math.acos(Math.min(1, Math.max(-1, sy)))) / 1.5)));
  const sunfade = 1 - clamp01(1 - Math.exp((sy * 400000) / 450000));
  const bR = TOTAL_RAYLEIGH.map((t) => t * (RAYLEIGH - (1 - sunfade)));
  const bM = MIE_CONST.map((m) => 0.434 * (0.2 * TURBIDITY * 10e-18) * m * MIE);
  const hz = [haze.r, haze.g, haze.b];
  const shl = Math.hypot(sx + 1e-5, 1e-5, sz + 1e-5);
  const shx = (sx + 1e-5) / shl, shz = (sz + 1e-5) / shl;
  const dusk = smooth(0.035, -0.035, sy);
  const dark = smooth(-0.03, -0.12, sy);
  const g2 = MIE_G * MIE_G;
  const c = [0, 0, 0];
  let e = 0;
  for (let j = H / 2; j < H; j++) {
    const v = (j + 0.5) / H;
    const el = (v - 0.5) * Math.PI;
    const dw = ((2 * Math.PI) / W) * (Math.PI / H) * Math.cos(el);
    for (let i = 0; i < W; i++) {
      const u = (i + 0.5) / W;
      const phi = (u - 0.5) * 2 * Math.PI;
      const dx = Math.cos(el) * Math.cos(phi), dy = Math.sin(el), dz = Math.cos(el) * Math.sin(phi);
      const zen = Math.acos(Math.max(0, dy));
      const inv = 1 / (Math.cos(zen) + 0.15 * Math.pow(93.885 - (zen * 180) / Math.PI, -1.253));
      const cosT = dx * sx + dy * sy + dz * sz;
      const rp = 0.05968310365946075 * (1 + (cosT * 0.5 + 0.5) ** 2);
      const hg = (0.07957747154594767 * (1 - g2)) / Math.pow(1 - 2 * MIE_G * cosT + g2, 1.5);
      const k5 = clamp01(Math.pow(1 - sy, 5));
      for (let ch = 0; ch < 3; ch++) {
        const fex = Math.exp(-(bR[ch] * 8.4e3 * inv + bM[ch] * 1.25e3 * inv));
        const ratio = (bR[ch] * rp + bM[ch] * hg) / (bR[ch] + bM[ch]);
        let lin = Math.pow(Math.max(0, sunE * ratio * (1 - fex)), 1.5);
        lin *= mixf(1, Math.pow(Math.max(0, sunE * ratio * fex), 0.5), k5);
        c[ch] = (lin + 0.1 * fex) * 0.04 + (ch === 1 ? 0.0003 : ch === 2 ? 0.00075 : 0);
      }
      const l = LUMA[0] * c[0] + LUMA[1] * c[1] + LUMA[2] * c[2];
      const band = Math.pow(clamp01(1 - Math.max(dy, 0) / 0.45), 2.2) * hazeAmt;
      for (let ch = 0; ch < 3; ch++) c[ch] = mixf(mixf(l, c[ch], SKY_SAT), hz[ch], band);
      if (hazeAmt > 0 && dy > 0) {
        const cu = (dx / (dy + 0.12)) * 1.7, cv = (dz / (dy + 0.12)) * 1.7;
        const n = fbm(cu + 3, cv + 3);
        const cov = smooth(0.58, 0.78, n) * smooth(0, 0.12, dy);
        if (cov > 0) {
          const nl = Math.hypot(cu, 1, cv);
          const lit = 0.75 + 0.5 * Math.max(0, (cu * sx + sy + cv * sz) / nl);
          const k = 1.25 * lit * smooth(-0.05, 0.25, sy);
          for (let ch = 0; ch < 3; ch++) c[ch] = mixf(c[ch], hz[ch] * k, cov * 0.85);
        }
      }
      if (hazeAmt > 0) {
        const h1 = hashes[i * 2];
        const h2 = hashes[i * 2 + 1];
        const top = ((2 + 13 * h2 * (0.35 + 0.65 * h1)) * Math.PI) / 180;
        if (el < top) {
          const hl = Math.hypot(dx, dz);
          const lit = Math.max(0, -((dx / hl) * shx + (dz / hl) * shz)) * smooth(0, 0.15, sy);
          const t = fract(h1 * 7.31);
          const alb = [mixf(0.2, 0.32, t), mixf(0.18, 0.3, t), mixf(0.16, 0.27, t)];
          for (let ch = 0; ch < 3; ch++) c[ch] = mixf(alb[ch] * hz[ch] * (0.45 + 2.2 * lit), hz[ch], 0.35);
        }
      }
      const up = Math.pow(clamp01(dy), 0.4);
      const up3 = Math.pow(clamp01(dy), 0.3);
      const twi = [mixf(0.7, 0.22, up), mixf(0.55, 0.34, up), mixf(0.52, 0.68, up)];
      const nite = [mixf(0.75, 0.08, up3), mixf(0.48, 0.1, up3), mixf(0.3, 0.2, up3)];
      let lum = 0;
      for (let ch = 0; ch < 3; ch++) lum += LUMA[ch] * (c[ch] * scale + nightL * dusk * mixf(twi[ch] * 3, nite[ch], dark));
      e += lum * Math.sin(el) * dw;
    }
  }
  return e;
}

export class PhysicalSky {
  /** the prefiltered sky (scene.environment); its radiance is already in scene units (environmentIntensity 1) */
  readonly env: THREE.Texture;
  /** the sky's light on level ground under the current sun (scene units) */
  irradiance = 0;
  private readonly big: THREE.WebGLRenderTarget;
  private readonly pmrem: THREE.PMREMGenerator;
  private readonly cube: THREE.WebGLRenderTarget;
  private readonly mat: THREE.ShaderMaterial;
  private readonly quad: THREE.Mesh;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly sun = new THREE.Vector3(0, -2, 0);
  private scale = 1;
  private nightL = 0;
  private last = -1e9;
  private readonly hashes: Float32Array;

  /** photoSun: the sun the photo was lit by; eSky: the sky's light on level ground it should give under that sun. */
  constructor(
    private readonly gl: THREE.WebGLRenderer,
    photoSun: THREE.Vector3,
    eSky: number,
  ) {
    this.big = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false });
    this.big.texture.mapping = THREE.EquirectangularReflectionMapping;
    this.big.texture.minFilter = this.big.texture.magFilter = THREE.LinearFilter;
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      uniforms: { uSun: { value: new THREE.Vector3() }, uHaze: { value: new THREE.Color() }, uHazeAmt: { value: 0 }, uScale: { value: 1 }, uNightL: { value: 0 } },
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
    this.pmrem = new THREE.PMREMGenerator(gl);
    this.hashes = skylineHashes(gl, (m, rt) => {
      this.quad.material = m;
      try {
        this.render(rt);
      } finally {
        this.quad.material = this.mat;
      }
    });
    // the photo's sun first: it sets the scale every other sun keeps
    this.draw(photoSun, false);
    this.scale = eSky / Math.max(1e-6, this.irradiance);
    this.irradiance = eSky;
    this.nightL = (NIGHT_SHARE * eSky) / Math.PI;
    this.mat.uniforms.uScale.value = this.scale;
    this.cube = this.pmrem.fromEquirectangular(this.render(this.big));
    this.env = this.cube.texture;
    this.sun.copy(photoSun);
  }

  /** The sky for a sun (world direction toward it); redrawn when it has moved, at most ten times a second unless
   *  `now`. Returns true when the sky changed. */
  update(sun: THREE.Vector3, now = false): boolean {
    if (sun.angleTo(this.sun) < 0.002) return false;
    const t = performance.now();
    if (!now && t - this.last < 100) return false;
    this.last = t;
    this.sun.copy(sun);
    this.draw(sun, true);
    this.pmrem.fromEquirectangular(this.render(this.big), this.cube as unknown as THREE.WebGLCubeRenderTarget);
    return true;
  }

  /** The direct sun's colour after the air (Preetham's extinction along the sun's path), relative to the photo's sun:
   *  1 under the photo's sun, warmer and dimmer toward the horizon. */
  static transmittance(sun: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    const zen = Math.acos(Math.max(0, Math.min(1, sun.y)));
    const inv = 1 / (Math.cos(zen) + 0.15 * Math.pow(Math.max(1e-3, 93.885 - (zen * 180) / Math.PI), -1.253));
    const tr = [5.804542996261093e-6, 1.3562911419845635e-5, 3.0265902468824876e-5];
    const mc = [1.8399918514433978e14, 2.7798023919660528e14, 4.0790479543861094e14];
    const bm = 0.434 * (0.2 * TURBIDITY * 10e-18) * MIE;
    const f = (k: number) => Math.exp(-(tr[k] * RAYLEIGH * 8.4e3 * inv + bm * mc[k] * 1.25e3 * inv));
    return out.set(f(0), f(1), f(2));
  }

  dispose() {
    this.big.dispose();
    this.cube.dispose();
    this.pmrem.dispose();
    this.mat.dispose();
    this.quad.geometry.dispose();
  }

  // the clean sky measured, the haze set from it, the city sky measured (scene units when scaled); on the CPU
  // (skyIrradianceCpu), so nothing waits on the GPU
  private draw(sun: THREE.Vector3, scaled: boolean) {
    const u = this.mat.uniforms;
    const haze = u.uHaze.value as THREE.Color;
    u.uSun.value.copy(sun);
    const clean = skyIrradianceCpu(sun, haze, 0, 1, 0, this.hashes);
    haze.copy(HAZE).multiplyScalar((clean / Math.PI) * HAZE_GAIN);
    u.uHazeAmt.value = HAZE_AMOUNT;
    u.uNightL.value = scaled ? this.nightL : 0;
    u.uScale.value = scaled ? this.scale : 1;
    this.irradiance = skyIrradianceCpu(sun, haze, HAZE_AMOUNT, u.uScale.value, u.uNightL.value, this.hashes);
  }

  private render(rt: THREE.WebGLRenderTarget): THREE.Texture {
    const gl = this.gl;
    const before = gl.getRenderTarget();
    const xr = gl.xr.enabled;
    const auto = gl.autoClear;
    gl.xr.enabled = false;
    gl.autoClear = true;
    gl.setRenderTarget(rt);
    gl.render(this.quad, this.cam);
    gl.setRenderTarget(before);
    gl.xr.enabled = xr;
    gl.autoClear = auto;
    return rt.texture;
  }
}
