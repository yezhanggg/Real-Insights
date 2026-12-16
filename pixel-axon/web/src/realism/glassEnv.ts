// The real look's glass: one prefiltered environment that holds the real skyline, so towers reflect their neighbours
// and not only the sky. The sky (real/sky.ts) draws a procedural city below ~15 degrees; this captures the model
// itself (buildings, trees, ground, the sky behind them) from one point over an open plaza near the box centre
// (street_furniture.json env_probe: 30 m over Dilworth Park, below the towers around it), into a 128 px cube,
// prefiltered (PMREM), and gives it to the real-look building materials as their envMap. The glass reads it in
// real/glsl.ts GLASS (folded to the band over the horizon, where the towers around now stand); the walls' sky light
// reads its blurred levels, which now see the real street walls where the procedural blocks were.
// One static capture, redrawn only once the sun has stood still for a moment after it moved (a sun drag keeps the
// last capture), and only with the model assembled. A few ms per capture; nothing per frame but an intensity copy.
// After dark (the sun tool's clock) the buildings go back to the sky alone: a night capture holds the lit windows,
// which would light the walls through their sky light.
// The reflection is from one point: towers far from it see their neighbours from the wrong place (no parallax
// correction). This is a look, not a measurement.
import * as THREE from "three";
import type { RealLook } from "../model/realLook";

const CUBE = 128; // the sky's own cube size (512 px equirect / 4): the same PMREM layout, so the building shader is not recompiled
const SETTLE_MS = 350; // the sun must stand still this long before a new capture
const MOVED = 0.01; // rad of sun movement that asks for a new capture
const NIGHT_OFF = 0.3; // uNight above which the glass goes back to the sky alone

export class GlassEnv {
  private readonly cubeRT = new THREE.WebGLCubeRenderTarget(CUBE, { type: THREE.HalfFloatType, generateMipmaps: false });
  private readonly cam: THREE.CubeCamera;
  private readonly pmrem: THREE.PMREMGenerator;
  private target: THREE.WebGLRenderTarget | null = null;
  private readonly sun = new THREE.Vector3(0, -2, 0);
  private night = -1;
  private movedAt = 0;
  private pending = true;
  private ev = 1; // the exposure the capture was made at
  private applied: THREE.MeshStandardMaterial[] = [];
  captures = 0;
  lastMs = 0; // the last capture, ms on the main thread
  split: [number, number] = [0, 0]; // of which: the six faces, the prefilter

  constructor(
    private readonly gl: THREE.WebGLRenderer,
    private readonly probe: THREE.Vector3, // model space
  ) {
    this.cam = new THREE.CubeCamera(1, 4000, this.cubeRT);
    this.pmrem = new THREE.PMREMGenerator(gl);
    this.pmrem.compileCubemapShader(); // now, with the look's own loading, not at the first capture
  }

  /** Per frame: copy the exposure onto the materials, and capture when the sun has moved and settled. After dark
   *  the materials go back to the sky alone: a capture then holds the lit windows, which would light the walls. */
  update(r: RealLook, scene: THREE.Scene, space: THREE.Object3D, assembled: boolean, now: number) {
    const sun = r.uniforms.uSunW.value;
    const night = r.uniforms.uNight.value;
    if (sun.angleTo(this.sun) > MOVED || Math.abs(night - this.night) > 0.02) {
      this.sun.copy(sun);
      this.night = night;
      this.movedAt = now;
      this.pending = true;
    }
    const dark = night > NIGHT_OFF;
    if (this.pending && !dark && assembled && now - this.movedAt > SETTLE_MS) {
      this.pending = false;
      this.capture(r, scene, space);
    }
    const env = dark || !this.target ? null : this.target.texture;
    const k = env ? scene.environmentIntensity / this.ev : 1;
    for (const b of r.buildings) {
      const m = b.material;
      if (m.envMap !== env) {
        m.envMap = env;
        if (!this.applied.includes(m)) this.applied.push(m);
      }
      m.envMapIntensity = k;
    }
  }

  private capture(r: RealLook, scene: THREE.Scene, space: THREE.Object3D) {
    const t0 = performance.now();
    const gl = this.gl;
    space.updateWorldMatrix(true, false);
    this.cam.position.copy(this.probe).applyMatrix4(space.matrixWorld);
    this.cam.updateMatrixWorld();
    const keep = {
      bg: scene.background,
      bgI: scene.backgroundIntensity,
      bgB: scene.backgroundBlurriness,
      auto: gl.shadowMap.autoUpdate,
      need: gl.shadowMap.needsUpdate,
      target: gl.getRenderTarget(),
    };
    // the sky behind the city, at the exposure the lights are at now (so the capture is in one unit throughout)
    this.ev = scene.environmentIntensity;
    scene.background = r.env;
    scene.backgroundIntensity = this.ev;
    scene.backgroundBlurriness = 0;
    gl.shadowMap.autoUpdate = gl.shadowMap.needsUpdate = false;
    this.cam.update(gl, scene);
    const t1 = performance.now();
    scene.background = keep.bg;
    scene.backgroundIntensity = keep.bgI;
    scene.backgroundBlurriness = keep.bgB;
    gl.shadowMap.autoUpdate = keep.auto;
    gl.shadowMap.needsUpdate = keep.need;
    this.target = this.pmrem.fromCubemap(this.cubeRT.texture, (this.target ?? null) as unknown as THREE.WebGLCubeRenderTarget | null);
    gl.setRenderTarget(keep.target);
    this.captures++;
    this.lastMs = performance.now() - t0;
    this.split = [t1 - t0, this.lastMs - (t1 - t0)];
  }

  /** Back to the sky alone (the look's own environment). */
  release() {
    for (const m of this.applied) {
      m.envMap = null;
      m.envMapIntensity = 1;
    }
    this.applied = [];
  }

  dispose() {
    this.release();
    this.cubeRT.dispose();
    this.target?.dispose();
    this.pmrem.dispose();
  }
}
