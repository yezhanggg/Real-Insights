// The leafy trees' shadows on the photo as flown. The photo holds the real shadows of the buildings (it was lit by the
// same sun) but was flown in April, trees bare: so, as in the Blender renders (blender/real_look.py link_photo_sun),
// the photo surfaces (ground and roofs) take the shadows of the trees alone. A depth map of the trees seen from the
// photo's sun (the trees only, so the buildings' shadows are never doubled), sampled by the photo shaders; in shade
// the photo keeps only its sky light (divided by the photo's own sun-to-sky ratio, the lift ratio). With a live sun
// the photo is lit by the scene's sun and its shadow map instead, trees included.
import * as THREE from "three";

const SIZE = 2048; // over the whole box: about 0.75 m a texel, soft enough for crowns

export class TreeShade {
  readonly target: THREE.WebGLRenderTarget;
  /** model space to the map's [0, 1] texture space and depth */
  readonly matrix = new THREE.Matrix4();
  private readonly cam: THREE.OrthographicCamera;
  private readonly bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

  /** half: half the box's size, top: the tallest tree or building (m). */
  constructor(half: number, top: number) {
    this.target = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: true, generateMipmaps: false });
    this.target.depthTexture = new THREE.DepthTexture(SIZE, SIZE, THREE.UnsignedIntType);
    this.target.depthTexture.minFilter = this.target.depthTexture.magFilter = THREE.NearestFilter;
    const r = half * 1.45 + top;
    this.cam = new THREE.OrthographicCamera(-r, r, r, -r, 1, 6000);
  }

  /** Draw the trees' depth from the sun. trees: the drawn trees (instanced, model space inside `space`); sun: toward the
   *  sun, world; space: the object whose world matrix takes model space to the world (the tree layer's group). */
  render(gl: THREE.WebGLRenderer, trees: THREE.Object3D, sun: THREE.Vector3, space: THREE.Object3D) {
    space.updateWorldMatrix(true, false);
    const centre = new THREE.Vector3().setFromMatrixPosition(space.matrixWorld);
    this.cam.position.copy(centre).addScaledVector(sun, 3000);
    this.cam.up.set(0, 1, 0);
    if (Math.abs(sun.y) > 0.999) this.cam.up.set(0, 0, -1);
    this.cam.lookAt(centre);
    this.cam.updateMatrixWorld();
    this.cam.updateProjectionMatrix();
    this.matrix.copy(this.bias).multiply(this.cam.projectionMatrix).multiply(this.cam.matrixWorldInverse).multiply(space.matrixWorld);
    // the trees' own shadow materials (alpha-tested leaves) stand in while the map is drawn
    const swapped: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
    trees.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.customDepthMaterial) {
        swapped.push([m, m.material]);
        m.material = m.customDepthMaterial;
      }
    });
    const before = gl.getRenderTarget();
    const shadows = [gl.shadowMap.autoUpdate, gl.shadowMap.needsUpdate];
    gl.shadowMap.autoUpdate = gl.shadowMap.needsUpdate = false;
    gl.setRenderTarget(this.target);
    gl.clear(true, true, false);
    gl.render(trees, this.cam);
    gl.setRenderTarget(before);
    [gl.shadowMap.autoUpdate, gl.shadowMap.needsUpdate] = shadows;
    for (const [m, mat] of swapped) m.material = mat;
  }

  dispose() {
    this.target.depthTexture?.dispose();
    this.target.dispose();
  }
}

/** GLSL: the trees' shade at a model-space point, 0 (sun) .. 1 (shade), 3 x 3 PCF. */
export const TREE_SHADE = /* glsl */ `
uniform sampler2D uTreeShade;
uniform mat4 uTreeShadeM;
uniform float uTreeShadeOn;
float treeShade(vec3 p) {
  if (uTreeShadeOn < 0.5) return 0.0;
  vec4 s = uTreeShadeM * vec4(p, 1.0);
  s.xyz /= s.w;
  if (any(lessThan(s.xy, vec2(0.0))) || any(greaterThan(s.xy, vec2(1.0)))) return 0.0;
  float t = 1.0 / ${SIZE}.0;
  float sh = 0.0;
  for (int i = -1; i <= 1; i++)
    for (int j = -1; j <= 1; j++)
      sh += step(texture2D(uTreeShade, s.xy + vec2(float(i), float(j)) * t).r, s.z - 0.0004);
  return sh / 9.0;
}
`;
