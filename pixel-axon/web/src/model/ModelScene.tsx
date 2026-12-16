// The 3D model inside the shared canvas: its layers (exploded with the same slider as the voxels), the clay
// light with soft shadows, layer frames and leader lines, hover and pin on buildings, the Cut and Colour by, and
// the real look (realLook.ts): its sky, haze, live sun, photo tiles and close-up shadows.
// Everything per frame reads the store directly; no React render per building or per frame.
import { Line } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { flyTo, registerBuildingBoxes, registerModelSpace } from "../scene/camera";
import { pollAwake, wake } from "../scene/frameloop";
import { placeAt } from "../scene/Stack";
import { isSmallScreen, prefersReducedMotion, useStore } from "../state";
import { buildingColors } from "./colors";
import { buildingRows, buildingTitle, treeRows, treeTitle } from "./format";
import { loadDetail } from "./detail";
import { type LoadedModel, PICK_LAYER } from "./load";
import { squashY, TREE_PICK } from "./materials";
import { HeightGrid, ShadowFit, visibleSurface } from "./real/view";
import { PhysicalSky } from "./real/sky";
import { BOUNCE, prepareReal, type RealLook, setCut } from "./realLook";
import { ModelTools } from "./tools";
import { getSunLight } from "./tools/sun";
import { useSun } from "./tools/sunStore";

const MARGIN = 18; // m between the box and its frame, as in the voxel drawing
const SUN = new THREE.Vector3(-500, 900, -350).normalize(); // the voxel scene's sun, from the north-west
const WARM = new THREE.Color(1, 0.97, 0.92);
const WHITE = new THREE.Color(1, 1, 1);
const remap = (x: number, a: number, b: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));

// the scenario's revision (edit/: a building taken down or put up), part of the shadow map's key
let scenarioRev = 0;
/** Redraw the shadow map on the next frame: something it sees changed outside the store (featureState.ts, edit/). */
export function invalidateShadows() {
  scenarioRev++;
  wake();
}

export function ModelScene({ model, size }: { model: LoadedModel; size: number }) {
  const { gl, camera, scene } = useThree();
  const root = useMemo(() => {
    const g = new THREE.Group();
    g.name = "model";
    g.position.set(size / 2, 0, size / 2); // model space has its origin at the box centre
    for (const l of model.layers) g.add(l.group);
    g.visible = false;
    return g;
  }, [model, size]);

  // one key light with soft shadows; the shadow map is redrawn only when something it sees changes
  const res = isSmallScreen ? 2048 : 4096;
  const light = useMemo(() => {
    const l = new THREE.DirectionalLight("#ffffff", 0);
    l.castShadow = true;
    l.shadow.mapSize.set(res, res);
    l.shadow.bias = -0.0003;
    l.shadow.normalBias = 0.4;
    l.shadow.radius = 2.5;
    return l;
  }, [res]);
  // the whole box in one shadow map (the drawing look, and the real look from afar)
  const full = useMemo(() => {
    const half = 0.78 * size + 0.3 * model.top;
    return { l: -half, r: half, b: -half, t: half };
  }, [size, model]);
  const fit = useMemo(() => new ShadowFit(), []);
  useEffect(() => {
    const c = light.shadow.camera;
    c.left = full.l;
    c.right = full.r;
    c.bottom = full.b;
    c.top = full.t;
    c.near = 10;
    c.far = 8000;
    c.updateProjectionMatrix();
    fit.reset();
    light.target.position.set(size / 2, model.top * 0.35, size / 2);
    light.position.copy(light.target.position).addScaledVector(SUN, 3000);
    light.target.updateMatrixWorld();
  }, [light, model, size, full, fit]);
  // the model's shaders compiled in parallel while it is still hidden (KHR_parallel_shader_compile), not on its first
  // frame; layers that arrive later compile when they are first drawn
  useEffect(() => {
    gl.compileAsync(root, camera, scene).catch(() => {});
  }, [gl, root, camera, scene]);
  // the merged building detail (~0.4 MB gzip) fetched once the model is up, so the hover tooltip has the main
  // record's use and the merged names before the first pin
  useEffect(() => {
    const t = setTimeout(() => void loadDetail(), 3000);
    return () => clearTimeout(t);
  }, [model]);
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = true;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl]);

  // Colour by: the new colours go in texture B and the shader blends over from what was showing
  useEffect(() => {
    const U = model.feature;
    const apply = (by: ReturnType<typeof useStore.getState>["colorBy"], instant: boolean) => {
      const a = U.uFeatA.value.image.data as Float32Array;
      const b = U.uFeatB.value.image.data as Float32Array;
      const k = U.uFeatMix.value;
      for (let i = 0; i < a.length; i++) if ((i & 3) !== 3) a[i] += (b[i] - a[i]) * k; // what is on screen now
      buildingColors(model.buildings, by, model.stats, b);
      U.uFeatA.value.needsUpdate = U.uFeatB.value.needsUpdate = true;
      U.uFeatMix.value = instant || prefersReducedMotion ? 1 : 0;
    };
    let last = useStore.getState().colorBy;
    if (last !== "clay") apply(last, true);
    return useStore.subscribe((s) => {
      if (s.colorBy === last) return;
      last = s.colorBy;
      apply(last, s.modelIn < 0.01);
    });
  }, [model]);

  // the look: the real look is made the first time it is asked for, then swapped in and out
  const real = useRef<RealLook | null>(null);
  // scripted look-dev checks (web/tools): the renderer, camera, scene and the real look
  if (import.meta.env.DEV) (window as unknown as { axon3d?: unknown }).axon3d = { gl, camera, scene, model, real: () => real.current };
  const haze = useMemo(() => new THREE.Fog(new THREE.Color("#cfd6de"), 2000, 12000), []);
  // the real look's materials go on (and come off) per mesh; layers that arrive later (progressive loading) are
  // dressed when they show up
  const dressed = useRef(0);
  const dress = useMemo(() => {
    const layer = (id: string) => model.layers.find((l) => l.info.id === id);
    const put = (m: THREE.Mesh, material: THREE.Material, depth?: THREE.Material | null) => {
      if (!("axonDraw" in m.userData)) {
        m.userData.axonDraw = m.material;
        m.userData.axonDrawDepth = m.customDepthMaterial;
      }
      m.material = material;
      if (depth) m.customDepthMaterial = depth;
    };
    const on = (r: RealLook) => {
      for (const b of r.buildings) {
        if (!("axonDrawGeometry" in b.mesh.userData)) b.mesh.userData.axonDrawGeometry = b.mesh.geometry;
        b.mesh.geometry = b.geometry;
        put(b.mesh, b.material);
      }
      const ground = layer("ground");
      for (const m of ground?.meshes ?? []) {
        const mat = r.groundMaterial(m);
        if (!mat) continue;
        put(m, mat);
        if (!ground!.fades.includes(mat)) ground!.fades.push(mat);
      }
      const trees = layer("trees");
      const rt = trees ? r.realTrees(trees.meshes) : null;
      for (const m of trees?.meshes ?? []) {
        const t = r.treeMaterial(m);
        if (t) {
          put(m, t.material, t.depth);
          m.userData.axonCast = m.castShadow; // the drawn trees cast instead
          m.castShadow = false;
        }
      }
      if (rt && trees && rt.group.parent !== trees.group) trees.group.add(rt.group);
      dressed.current = count();
    };
    const off = () => {
      for (const l of model.layers)
        for (const m of l.meshes) {
          if (!("axonDraw" in m.userData)) continue;
          m.material = m.userData.axonDraw;
          m.customDepthMaterial = m.userData.axonDrawDepth;
          if ("axonDrawGeometry" in m.userData) m.geometry = m.userData.axonDrawGeometry;
          if ("axonCast" in m.userData) m.castShadow = m.userData.axonCast;
          delete m.userData.axonCast;
          delete m.userData.axonDraw;
          delete m.userData.axonDrawDepth;
          delete m.userData.axonDrawGeometry;
        }
      model.layers.find((l) => l.info.id === "trees")?.group.getObjectByName("real-trees")?.removeFromParent();
      dressed.current = 0;
    };
    const count = () => model.layers.reduce((n, l) => n + l.meshes.length, 0);
    return { on, off, count };
  }, [model]);
  useEffect(() => {
    let alive = true;
    // the real look's shaders compiled in parallel before they go on (KHR_parallel_shader_compile), against the scene's
    // own lights with the sky and haze the real look will have, on stand-ins that are never drawn
    let compiled = false;
    const precompile = async (r: RealLook) => {
      if (compiled) return;
      compiled = true;
      const g = new THREE.Group();
      const add = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
        const p = new THREE.Mesh(geo, mat);
        p.frustumCulled = false;
        g.add(p);
      };
      for (const b of r.buildings) add(b.geometry, b.material);
      for (const l of model.layers)
        for (const m of l.meshes) {
          const gm = l.info.id === "ground" ? r.groundMaterial(m) : null;
          if (gm) add(m.geometry, gm);
        }
      const rt = r.realTrees(model.layers.find((l) => l.info.id === "trees")?.meshes ?? []);
      for (const im of rt?.group.children ?? []) {
        const s = new THREE.InstancedMesh((im as THREE.InstancedMesh).geometry, (im as THREE.InstancedMesh).material, 1);
        s.frustumCulled = false;
        g.add(s);
      }
      const keep = [scene.environment, scene.fog] as const;
      scene.environment = r.env;
      scene.fog = haze;
      let wait: Promise<unknown> = Promise.resolve();
      try {
        wait = gl.compileAsync(g, camera, scene);
      } catch (err) {
        console.warn("real look: precompile", err);
      }
      [scene.environment, scene.fog] = keep;
      await wait.catch(() => {});
    };
    const apply = async (look: string) => {
      if (look === "real") {
        const st = useStore.getState();
        if (!real.current) st.set({ lookBusy: true });
        const r = await prepareReal(model, gl).catch((err) => {
          console.warn("real look:", err);
          return null;
        });
        if (!alive) return;
        if (!r) return useStore.getState().set({ look: "drawing", lookBusy: false });
        if (useStore.getState().look === "real") await precompile(r);
        if (!alive) return;
        useStore.getState().set({ lookBusy: false });
        if (useStore.getState().look !== "real") return;
        dress.on(r);
        scene.environment = r.env;
        scene.fog = haze;
        real.current = r;
      } else {
        dress.off();
        if (real.current) {
          scene.environment = null;
          scene.fog = null;
        }
        real.current = null;
      }
      drawn.current.force = true; // redraw the shadows
      wake();
    };
    let last = useStore.getState().look;
    if (last === "real") void apply(last);
    const unsub = useStore.subscribe((s) => {
      if (s.look === last) return;
      last = s.look;
      void apply(last);
    });
    return () => {
      alive = false;
      unsub();
      if (real.current) void apply("drawing");
    };
  }, [model, gl, scene, camera, haze, dress]);

  // the shadow map is redrawn only when something it sees changed: the last values it was drawn with
  const drawn = useRef({ force: true, e: NaN, m: NaN, cut: NaN, vis: null as boolean[] | null, real: false, sx: NaN, sy: NaN, sz: NaN, fit: null as unknown, fl: NaN, fb: NaN, fw: NaN, trees: -1, rev: -1 });
  // while something animates (explode, the rise, a moving sun, the Cut) the map is drawn at half size (a quarter of the
  // fill), and at full size again on the first still frame
  const maps = useRef<{ hi: THREE.RenderTarget | null; lo: THREE.RenderTarget | null; cur: "hi" | "lo" }>({ hi: null, lo: null, cur: "hi" });
  const setRes = (want: "hi" | "lo") => {
    const M = maps.current;
    if (M.cur === want) return;
    M[M.cur] = light.shadow.map; // kept, not freed: switching back is free
    light.shadow.map = M[want]; // null: three makes it at mapSize on the next shadow pass
    const n = want === "hi" ? res : res / 2;
    light.shadow.mapSize.set(n, n);
    M.cur = want;
    fit.reset(); // its texel snapping follows the size
    drawn.current.force = true;
  };
  useEffect(
    () => () => {
      const M = maps.current;
      for (const k of ["hi", "lo"] as const) if (M[k] && M[k] !== light.shadow.map) M[k]!.dispose();
    },
    [light],
  );
  const treesKey = useRef(0);
  const pts = useMemo(() => [] as THREE.Vector3[], []);
  const grid = useRef<HeightGrid | null>(null);
  // the real look's height grid (one pass over the buildings' triangles) made while the page is idle, not on the
  // first frame that needs it
  useEffect(() => {
    const ric = (globalThis as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const make = () => void (grid.current ??= new HeightGrid(model.features, size));
    const id = ric ? ric(make, { timeout: 5000 }) : (setTimeout(make, 2000) as unknown as number);
    return () => {
      const cic = (globalThis as { cancelIdleCallback?: (n: number) => void }).cancelIdleCallback;
      if (cic) cic(id);
      else clearTimeout(id);
    };
  }, [model, size]);
  const v2 = useMemo(() => ({ corners: [0, 1, 2, 3].map(() => new THREE.Vector2()), centre: new THREE.Vector2(), dir: new THREE.Vector3(), c: new THREE.Vector3(), t: new THREE.Vector3(), t0: new THREE.Vector3() }), []);
  const treeLayer = useMemo(() => model.layers.findIndex((l) => l.info.id === "trees"), [model]);
  // what the view saw last: visibleSurface and the photo tiles wanted are worked out again only when the camera moved
  const view = useRef({ mw: new Float32Array(16), pm: new Float32Array(16), e: NaN, valid: false, seen: null as THREE.Vector3[] | null, wanted: [] as [number, number][], ppm: NaN });
  const camMoved = () => {
    const V = view.current;
    const a = camera.matrixWorld.elements;
    const p = camera.projectionMatrix.elements;
    let moved = !V.valid;
    for (let i = 0; i < 16 && !moved; i++) moved = a[i] !== V.mw[i] || p[i] !== V.pm[i];
    if (moved) {
      V.mw.set(a);
      V.pm.set(p);
      V.valid = true;
    }
    return moved;
  };
  // Shaders for what is hidden now but shown later (the layers that arrive after the first picture, the layer frames,
  // the section caps): compiled in parallel as soon as they exist, not on the frame they first show (the first
  // explode used to stall ~0.5 s on them). compile() skips invisible objects, so they are shown for the call.
  const precompile = () => {
    const hidden: THREE.Object3D[] = [];
    const roots = [root, scene.getObjectByName("model-frames")].filter(Boolean) as THREE.Object3D[];
    for (const r of roots)
      r.traverse((o) => {
        if (!o.visible) {
          hidden.push(o);
          o.visible = true;
        }
      });
    try {
      for (const r of roots) gl.compileAsync(r, camera, scene).catch(() => {});
    } finally {
      for (const o of hidden) o.visible = false;
    }
  };
  // keep drawing while the colours fade, layers arrive, or photo tiles stream in
  const meshCount = useRef(-1);
  useEffect(
    () =>
      pollAwake(() => {
        if (model.feature.uFeatMix.value < 1) return true;
        const n = model.layers.reduce((k, l) => k + l.meshes.length, 0);
        if (n !== meshCount.current) {
          meshCount.current = n;
          precompile();
          return true;
        }
        const t = real.current?.tiles as unknown as { slots: { slot: THREE.Vector4; target: number }[]; tiles?: Map<string, { loading: boolean }> } | null | undefined;
        if (t) {
          if (t.slots.some((sl) => Math.abs(sl.slot.z - sl.target) > 1e-3 && sl.slot.x >= 0)) return true;
          if (t.tiles) for (const x of t.tiles.values()) if (x.loading) return true;
        }
        return false;
      }),
    [model],
  );
  useFrame((_, dt) => {
    const s = useStore.getState();
    const e = s.explode;
    const m = s.modelIn;
    root.visible = m > 0.001;
    model.feature.uExplode.value = e; // shared with the trees: the exploded height squash
    model.feature.uGrow.value = remap(m, 0.25, 1);
    model.instance.uGrow.value = remap(m, 0.1, 0.75);
    if (model.feature.uFeatMix.value < 1) model.feature.uFeatMix.value = Math.min(1, model.feature.uFeatMix.value + dt / 0.5);
    const cutOn = s.cut < 0.999 && m > 0.999;
    const cutH = squashY(s.cut * model.featureTop, model.squash, e); // the cut is set in real metres
    const layers = model.layers;
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i];
      const y = l.off * e;
      l.group.position.y = y;
      const fade = remap(m, i * 0.05, i * 0.05 + 0.3) * (l.sheet ? remap(e, 0.04, 0.3) : 1);
      // the parcel lines are the drawing's language: the real look shows the street as photographed
      const hide = !!real.current && l.info.id === "parcels";
      l.group.visible = !hide && s.modelVisible[i] !== false && (l.kind === "flat" ? fade > 0.001 : m > 0.001);
      for (const mat of l.fades) {
        mat.opacity = fade;
        mat.transparent = fade < 0.999 || mat.userData.transparent === true;
        mat.depthWrite = fade > 0.5;
      }
      if (l.clip) l.clip.constant = cutOn ? y + cutH : 1e6;
      if (l.kind === "feature") model.ghostClip.constant = -(y + cutH);
    }
    for (const g of model.ghosts) g.visible = cutOn;
    for (const c of model.caps) c.visible = cutOn;
    const r = real.current;
    // the sun tool's live sun, else the photo's own sun (real look) or the drawing's
    const live = getSunLight();
    const sun = live ? live.dir : r ? r.sunDir : SUN;
    light.position.copy(light.target.position).addScaledVector(sun, 3000);
    light.intensity = (r ? r.sunI : 2.8) * m * (live ? live.intensity : 1);
    light.color.copy(r ? WARM : WHITE); // the Blender renders' sun: a touch warm
    if (r && live) {
      // a live sun through more or less air than the photo's: dimmer and warmer toward the horizon
      PhysicalSky.transmittance(sun, v2.t);
      PhysicalSky.transmittance(r.sunDir, v2.t0);
      v2.t.divide(v2.t0);
      const lum = 0.2126 * v2.t.x + 0.7152 * v2.t.y + 0.0722 * v2.t.z;
      light.intensity *= lum;
      light.color.setRGB((WARM.r * v2.t.x) / lum, (WARM.g * v2.t.y) / lum, (WARM.b * v2.t.z) / lum);
    }
    // the sun tool's sun below the horizon: the light stays a shadow caster (at no intensity, its map not redrawn, see
    // `dark` below). Turning castShadow off changes every lit program (three.js counts shadow-casting lights in the
    // program key), so opening the tool after dusk, or playing a day into the night, relinked them all on the frame
    // (0.1-0.7 s); kept on, nothing recompiles.
    light.castShadow = m > 0.001;
    const dark = !!live && live.intensity <= 0.001;
    // the shadow map's size: half while anything it sees animates (explode, rise, a moving sun, the Cut moving)
    const D = drawn.current;
    const animating =
      Math.abs(e - D.e) > 5e-5 || (Math.abs(m - D.m) > 5e-4 && m < 0.999) || Math.abs(sun.x - D.sx) + Math.abs(sun.y - D.sy) + Math.abs(sun.z - D.sz) > 1e-4 || (cutOn && Math.abs(cutH - D.cut) > 0.005);
    setRes(animating && !isSmallScreen ? "lo" : "hi");
    const mapSize = light.shadow.mapSize.x;
    const moved = camMoved();
    const V = view.current;
    if (r) {
      if (dress.count() !== dressed.current) {
        dress.on(r); // a layer arrived
        D.force = true;
      }
      for (const b of r.buildings) setCut(b.material, cutOn);
      const tl = treeLayer >= 0 ? layers[treeLayer] : null;
      const rt = tl ? r.realTrees(tl.meshes) : null;
      const ortho = camera as THREE.OrthographicCamera;
      if (rt) {
        for (const mat of rt.materials) setCut(mat, cutOn);
        // the trees in view, at the detail the zoom needs (only when the view or the explode changed)
        const ppm = ortho.isOrthographicCamera ? ortho.zoom * gl.getPixelRatio() : 4;
        if ((moved || e !== V.e || ppm !== V.ppm) && rt.update(camera, tl!.group, ppm, e)) treesKey.current++;
        V.ppm = ppm;
        // with the sun tool's live sun, its trees setting: in leaf, bare (winter) or not casting
        const tm = live ? useSun.getState().trees : "leaf";
        if (rt.setMode(tm !== "bare", tm !== "off")) treesKey.current++;
      }
      // the sky and haze belong to the model: off while the voxels show
      const env = m > 0.001 ? r.env : null;
      if (scene.environment !== env) scene.environment = env;
      const fog = m > 0.001 ? haze : null;
      if (scene.fog !== fog) scene.fog = fog;
      const U = r.uniforms;
      U.uTint.value = s.colorBy === "clay" ? 0 : 1;
      // as flown (the photo's own light, unlit) or live sun (the lifted photo, lit, live shadows)
      U.uLive.value = live ? 1 : 0;
      if (live) r.needLift();
      U.uDay.value = live ? live.intensity : 1;
      U.uNight.value = live ? live.night : 0;
      // the sky for this sun: what the walls take their sky light from and the glass reflects
      r.sky.update(sun);
      // a live sun lower than the photo's: the exposure opens up part of the way, as a camera's would (half the
      // difference in stops, at most 2 stops around sunset, easing to 1.5 stops once it is dark, so the lit windows
      // still carry the night), so dusk reads darker and warmer without going black
      let ev = 1;
      if (live) {
        const eLive = (light.intensity / Math.max(1e-3, m)) * Math.max(0, sun.y) + r.sky.irradiance;
        ev = Math.min(4 - 1.17 * live.night, Math.max(1, Math.sqrt(r.eFull / Math.max(1e-3, eLive))));
        light.intensity *= ev;
      }
      U.uBounce.value = (BOUNCE * light.intensity * Math.max(0, sun.y)) / Math.max(1e-3, m);
      U.uSunW.value.copy(sun);
      scene.environmentIntensity = ev;
      // what the view sees (model space hits of a grid of screen rays): the photo tiles under it, and the shadow fit
      const off = root.position;
      const assembled = e < 0.002 && m > 0.999;
      if (assembled && !grid.current) grid.current = new HeightGrid(model.features, size);
      if (moved || e !== V.e) {
        V.seen = assembled && grid.current ? visibleSurface(camera, grid.current, off, pts) : null;
        V.wanted = [];
        const pxPerM = ortho.isOrthographicCamera ? ortho.zoom * gl.getPixelRatio() : 0;
        const seen = V.seen;
        if (r.tiles && seen && seen.length && pxPerM > 0) {
          let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
          for (const p of seen) {
            const x = p.x - off.x;
            const z = p.z - off.z;
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (z < z0) z0 = z;
            if (z > z1) z1 = z;
          }
          const pad = 25;
          v2.corners[0].set(x0 - pad, z0 - pad);
          v2.corners[1].set(x1 + pad, z0 - pad);
          v2.corners[2].set(x1 + pad, z1 + pad);
          v2.corners[3].set(x0 - pad, z1 + pad);
          const mid = seen[seen.length >> 1]; // the middle ray's hit
          v2.centre.set(mid.x - off.x, mid.z - off.z);
          V.wanted = r.tiles.wanted(v2.corners, v2.centre, pxPerM);
        }
      }
      V.e = e;
      const seen = V.seen;
      if (r.tiles) r.tiles.update(V.wanted, dt);
      // close up, the sun's shadow map covers only what is in view (crisper), refitted only when the view leaves it
      const changed = fit.update(light, seen && seen.length ? seen : null, full, mapSize);
      const tx = fit.texel;
      light.shadow.radius = Math.min(4, Math.max(1.5, 0.3 / tx));
      light.shadow.normalBias = Math.min(0.4, Math.max(0.04, tx * 0.9));
      light.shadow.bias = -0.00005;
      if (changed) D.force = true;
      // aerial perspective: a light haze with distance from the camera
      camera.getWorldDirection(v2.dir);
      v2.c.copy(off).sub(camera.position);
      const d0 = v2.c.dot(v2.dir);
      haze.near = d0 - 450;
      haze.far = d0 + 9000;
    } else {
      // the drawing look: the whole box, as it always was
      if (fit.update(light, null, full, mapSize)) D.force = true;
      light.shadow.radius = 2.5;
      light.shadow.normalBias = 0.4;
      light.shadow.bias = -0.0003;
      V.e = e;
    }
    const fr = fit.rect;
    const redraw =
      D.force ||
      animating ||
      Math.abs(m - D.m) > 5e-4 ||
      (cutOn ? Math.abs(cutH - D.cut) > 0.005 : D.cut !== -1) ||
      s.modelVisible !== D.vis ||
      !!r !== D.real ||
      fr !== D.fit ||
      (fr ? fr.l !== D.fl || fr.b !== D.fb || fr.r - fr.l !== D.fw : false) ||
      treesKey.current !== D.trees ||
      scenarioRev !== D.rev;
    if (redraw && !dark) {
      Object.assign(D, { force: false, e, m, cut: cutOn ? cutH : -1, vis: s.modelVisible, real: !!r, sx: sun.x, sy: sun.y, sz: sun.z, fit: fr, fl: fr?.l ?? NaN, fb: fr?.b ?? NaN, fw: fr ? fr.r - fr.l : NaN, trees: treesKey.current, rev: scenarioRev });
      gl.shadowMap.needsUpdate = true;
      // as flown, assembled: the leafy trees' shade on the photo (the photo has the buildings' own)
      const tl = r && treeLayer >= 0 ? layers[treeLayer] : null;
      const rt = r && tl ? r.realTrees(tl.meshes) : null;
      const shade = !!(r && rt && !live && e < 0.02 && m > 0.999 && tl!.group.visible && s.modelVisible[treeLayer] !== false);
      if (r && rt && shade) r.treeShade.render(gl, rt.group, r.sunDir, tl!.group);
      if (r) r.uniforms.uTreeShadeOn.value = shade ? 1 : 0;
    }
  });

  return (
    <>
      <primitive object={root} />
      <primitive object={light} />
      <primitive object={light.target} />
      <ModelFrames model={model} size={size} />
      <ModelPicking model={model} size={size} />
      <PinOutline model={model} />
      <ModelTools model={model} size={size} />
    </>
  );
}

/** Thin frames per layer, dashed leaders at the box corners, and the layer tags: the voxel drawing's language. */
function ModelFrames({ model, size }: { model: LoadedModel; size: number }) {
  const lo = -MARGIN;
  const hi = size + MARGIN;
  const rect = useMemo(
    () => [new THREE.Vector3(lo, 0, lo), new THREE.Vector3(hi, 0, lo), new THREE.Vector3(hi, 0, hi), new THREE.Vector3(lo, 0, hi), new THREE.Vector3(lo, 0, lo)],
    [lo, hi],
  );
  const frames = useRef<(THREE.Group | null)[]>([]);
  const leaders = useRef<THREE.Group>(null);
  const { camera, size: view } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);
  const n = model.layers.length;
  const corners: [number, number][] = [
    [lo, lo],
    [hi, lo],
    [hi, hi],
    [lo, hi],
  ];
  useFrame(() => {
    const s = useStore.getState();
    const e = s.explode;
    const show = e > 0.04 && s.modelIn > 0.5;
    const base = (i: number) => model.layers[i].yMin + model.layers[i].off * e;
    frames.current.forEach((g, i) => {
      if (!g) return;
      g.position.y = base(i);
      g.visible = show && s.modelVisible[i] !== false;
      const el = document.getElementById(`mtag-${i}`);
      if (el) placeAt(el, v.set(lo, base(i), lo), camera, view);
    });
    const l = leaders.current;
    if (l) {
      l.position.y = base(0);
      l.scale.y = Math.max(base(n - 1) - base(0), 0.001);
      l.visible = show;
    }
  });
  return (
    <group name="model-frames">
      {model.layers.map((l, i) => (
        <group key={l.info.id} ref={(g) => void (frames.current[i] = g)} visible={false}>
          <Line points={rect} color="#a78bfa" lineWidth={1} transparent opacity={0.7} />
        </group>
      ))}
      <group ref={leaders} visible={false}>
        {corners.map(([x, z]) => (
          <Line key={`${x}${z}`} points={[new THREE.Vector3(x, 0, z), new THREE.Vector3(x, 1, z)]} color="#a78bfa" lineWidth={1} dashed dashSize={0.012} gapSize={0.008} transparent opacity={0.6} />
        ))}
      </group>
    </group>
  );
}

/** Hover a building for its figures; click to pin it (Esc or a click on nothing lets go). GPU picking: the buildings
 *  (and trees) are drawn once more into an id buffer at half the canvas's CSS resolution, each in a colour that is its
 *  index, so the pick sees the rise, the exploded squash and the Cut exactly as they are drawn. The buffer is redrawn
 *  only when what it shows changed (camera, explode, Cut, layers, look, edits) and the view has been still for a
 *  moment, and copied back once, asynchronously (readRenderTargetPixelsAsync: the page never waits on the GPU);
 *  hovering and clicking then read that copy, with no GPU work at all. */
function ModelPicking({ model, size }: { model: LoadedModel; size: number }) {
  const { camera, gl, scene } = useThree();
  useEffect(() => {
    const el = gl.domElement;
    const li = model.layers.findIndex((l) => l.kind === "feature");
    const ti = model.layers.findIndex((l) => l.info.id === "trees");
    const SCALE = 0.5; // id buffer px per CSS px
    const STILL_MS = 120; // the view must rest this long before the buffer is redrawn
    const target = new THREE.WebGLRenderTarget(1, 1);
    const clear = new THREE.Color();
    // what the buffer was drawn with, and what the view is now
    const sig = new Float64Array(16 + 16 + 8);
    const now = new Float64Array(sig.length);
    const prev = new Float64Array(sig.length); // the view at the last check
    let have = false;
    let visAt: boolean[] | null = null;
    let changedAt = 0; // when the view last differed from the buffer
    let raf = 0;
    let last: PointerEvent | null = null;
    let down: { x: number; y: number; t: number } | null = null;
    // the CPU copy of the buffer: ready when `copy` is set for the current generation
    let gen = 0;
    let copy: { gen: number; w: number; h: number; px: Uint8Array } | null = null;
    let pending: Promise<void> | null = null;
    let hoverId = -1;

    const pickable = () => {
      const s = useStore.getState();
      const buildings = li >= 0 && s.modelVisible[li] !== false && model.features.length > 0;
      const trees = ti >= 0 && s.modelVisible[ti] !== false && model.treeMeshes.length > 0 && !!model.treePick;
      return s.mode === "model" && s.modelIn >= 0.999 && (buildings || trees);
    };
    /** Does the buffer still show the view? (Also notes when the view last moved.) */
    const current = (): boolean => {
      const s = useStore.getState();
      const r = el.getBoundingClientRect();
      camera.updateMatrixWorld();
      now.set(camera.matrixWorld.elements, 0);
      now.set(camera.projectionMatrix.elements, 16);
      now[32] = s.explode;
      now[33] = s.cut;
      now[34] = Math.max(1, Math.round(r.width * SCALE));
      now[35] = Math.max(1, Math.round(r.height * SCALE));
      now[36] = scenarioRev;
      now[37] = s.look === "real" ? 1 : 0;
      now[38] = model.features.length + model.treeMeshes.length;
      let same = have && visAt === s.modelVisible;
      for (let i = 0; i < sig.length && same; i++) same = sig[i] === now[i];
      // moving: the view differs from the last check
      let still = true;
      for (let i = 0; i < sig.length && still; i++) still = prev[i] === now[i];
      if (!still) {
        changedAt = performance.now();
        prev.set(now);
      }
      return same;
    };
    /** Redraw the id buffer for the view as it is now, and start copying it back. */
    const redraw = () => {
      const s = useStore.getState();
      sig.set(now);
      visAt = s.modelVisible;
      have = true;
      const g = ++gen;
      const w = now[34];
      const h = now[35];
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      const mats = model.features.map((f) => f.material);
      const treeMats = model.treeMeshes.map((f) => f.material);
      model.pick.side = s.cut < 0.999 ? THREE.DoubleSide : THREE.FrontSide; // inside a cut building is still it
      for (const f of model.features) f.material = model.pick;
      if (model.treePick) for (const t of model.treeMeshes) t.material = model.treePick;
      const mask = camera.layers.mask;
      camera.layers.set(PICK_LAYER);
      const bg = scene.background;
      const fog = scene.fog;
      scene.background = null;
      scene.fog = null;
      const shadows = [gl.shadowMap.autoUpdate, gl.shadowMap.needsUpdate];
      gl.shadowMap.autoUpdate = gl.shadowMap.needsUpdate = false;
      gl.getClearColor(clear);
      const alpha = gl.getClearAlpha();
      const before = gl.getRenderTarget();
      gl.setRenderTarget(target);
      gl.setClearColor(0x000000, 0);
      gl.clear();
      gl.render(scene, camera);
      gl.setRenderTarget(before);
      gl.setClearColor(clear, alpha);
      [gl.shadowMap.autoUpdate, gl.shadowMap.needsUpdate] = shadows;
      scene.background = bg;
      scene.fog = fog;
      camera.layers.mask = mask;
      model.features.forEach((f, i) => (f.material = mats[i]));
      model.treeMeshes.forEach((t, i) => (t.material = treeMats[i]));
      const px = new Uint8Array(w * h * 4);
      const p: Promise<void> = gl.readRenderTargetPixelsAsync(target, 0, 0, w, h, px).then(
        () => {
          if (g === gen) copy = { gen: g, w, h, px };
          if (pending === p) pending = null;
        },
        () => {
          if (pending === p) pending = null;
        },
      );
      pending = p;
      return p;
    };
    const decode = (px: Uint8Array, o: number) => {
      const code = px[o] + px[o + 1] * 256 + px[o + 2] * 65536 - 1;
      if (code >= TREE_PICK) return code - TREE_PICK < model.trees.length ? code : -1; // TREE_PICK + tree index
      return code < model.buildings.length || !model.buildings.length ? code : -1;
    };
    /** From the copy: what is under (x, y) CSS px in the canvas, or null if the copy is not the view's. */
    const lookup = (x: number, y: number): number | null => {
      const c = copy;
      if (!c || c.gen !== gen) return null;
      const bx = Math.min(c.w - 1, Math.max(0, Math.floor(x * SCALE)));
      const by = Math.min(c.h - 1, Math.max(0, c.h - 1 - Math.floor(y * SCALE)));
      return decode(c.px, (by * c.w + bx) * 4);
    };
    /** The answer at (x, y): at once from the copy, or after the view has rested and the buffer is redrawn. */
    const read = async (x: number, y: number, settle: boolean): Promise<number | null> => {
      if (!current()) {
        if (settle) {
          const wait = STILL_MS - (performance.now() - changedAt);
          if (wait > 0) return null; // still moving: ask again later
        }
        void redraw();
      }
      const hit = lookup(x, y);
      if (hit !== null) return hit;
      // the copy for this view is on its way (one wait; a newer redraw meanwhile makes this answer stale: none)
      if (pending) await pending;
      return lookup(x, y) ?? -1;
    };
    const clearHover = () => {
      hoverId = -1;
      if (model.feature.uHover.value !== -1) {
        model.feature.uHover.value = -1;
        wake();
      }
      el.style.cursor = "";
      const s = useStore.getState();
      if (s.hover?.head) s.set({ hover: null });
    };
    const show = (id: number, x: number, y: number) => {
      if (id < 0) return clearHover();
      const at = { x, y, text: [] };
      const changed = id !== hoverId;
      hoverId = id;
      if (id >= TREE_PICK) {
        // a tree: its species and size from the city's inventory (no pin)
        if (model.feature.uHover.value !== -1) {
          model.feature.uHover.value = -1;
          wake();
        }
        el.style.cursor = "";
        const t = model.trees[id - TREE_PICK];
        const cur = useStore.getState().hover;
        if (changed || !cur) useStore.getState().set({ hover: { ...at, head: treeTitle(t), rows: treeRows(t) } });
        else useStore.getState().set({ hover: { ...cur, x, y } });
        return;
      }
      if (model.feature.uHover.value !== id) {
        model.feature.uHover.value = id;
        wake();
      }
      el.style.cursor = "pointer";
      const cur = useStore.getState().hover;
      if (changed || !cur) {
        const b = model.buildings[id];
        useStore.getState().set({ hover: { ...at, head: buildingTitle(b, id), rows: buildingRows(b, id) } });
      } else useStore.getState().set({ hover: { ...cur, x, y } }); // same building: the tooltip only moves
    };
    let retry = 0;
    const run = () => {
      raf = 0;
      const ev = last;
      if (!ev || ev.buttons || !pickable()) return clearHover();
      const r = el.getBoundingClientRect();
      const x = ev.clientX - r.left;
      const y = ev.clientY - r.top;
      void read(x, y, true).then((id) => {
        if (id === null) {
          // the view is moving (a glide, damping after a drag): the hover waits until it rests
          clearTimeout(retry);
          retry = window.setTimeout(() => {
            if (!raf) raf = requestAnimationFrame(run);
          }, STILL_MS);
          return;
        }
        // the pointer may have moved on, pressed or left while the copy came back
        if (last !== ev) {
          if (!raf && last) raf = requestAnimationFrame(run);
          return;
        }
        if (!ev.buttons && pickable()) show(id, x, y);
      });
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerType === "touch") return; // touch: tap to pin, no hover
      last = ev;
      if (!raf) raf = requestAnimationFrame(run);
    };
    const leave = () => {
      last = null;
      clearHover();
    };
    const press = (ev: PointerEvent) => {
      down = { x: ev.clientX, y: ev.clientY, t: performance.now() };
    };
    const pin = (id: number, ev: PointerEvent) => {
      const s = useStore.getState();
      const hit = id >= 0 && id < TREE_PICK;
      // the highlight goes on in the very next frame, before React hears of the pin
      model.feature.uPin.value = hit ? id : -1;
      wake();
      s.set({ pinned: hit ? id : null, probe: hit || id >= TREE_PICK ? null : groundAt(ev) });
    };
    const release = (ev: PointerEvent) => {
      const d = down;
      down = null;
      if (!d || Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 5 || performance.now() - d.t > 700) return; // a drag, not a click
      const s = useStore.getState();
      if (s.mode !== "model" || s.modelIn < 0.999) return;
      const r = el.getBoundingClientRect();
      const x = ev.clientX - r.left;
      const y = ev.clientY - r.top;
      // from the copy of the id buffer (at once when the view has not moved since it was made)
      if (!pickable()) return pin(-1, ev);
      void read(x, y, false).then((id) => pin(id ?? -1, ev));
    };
    // the probe: where a click on no building meets the ground (model space, the layer's explode lift taken off)
    const ray = new THREE.Raycaster();
    const gi = model.layers.findIndex((l) => l.info.id === "ground");
    const groundAt = (ev: PointerEvent) => {
      if (gi < 0) return null;
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -(((ev.clientY - r.top) / r.height) * 2 - 1)), camera);
      const L = model.layers[gi];
      const hits = ray.intersectObjects(L.meshes.filter((m) => m.isMesh && m.visible), false);
      if (!hits.length) return null;
      const p = hits[0].point;
      return { x: p.x - size / 2, y: p.y - L.group.position.y, z: p.z - size / 2 };
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerleave", leave);
    el.addEventListener("pointerdown", press);
    el.addEventListener("pointerup", release);
    const unsub = useStore.subscribe((s, p) => {
      if (s.mode !== p.mode || (s.modelIn < 0.999 && p.modelIn >= 0.999)) clearHover();
    });
    return () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerleave", leave);
      el.removeEventListener("pointerdown", press);
      el.removeEventListener("pointerup", release);
      unsub();
      if (raf) cancelAnimationFrame(raf);
      clearTimeout(retry);
      clearHover();
      target.dispose();
    };
  }, [camera, gl, scene, model, size]);
  return null;
}

/** The pinned building: tinted in the shader, outlined here (solid where seen, faint where hidden). Its triangles come
 *  from the per-building runs (LoadedModel.parts), so a pin costs one building, not the city. A pinned building the
 *  view (or a panel) hides is flown into the free part of the stage (scene/camera.ts flyTo). */
function PinOutline({ model }: { model: LoadedModel }) {
  const pinned = useStore((s) => s.pinned);
  const layer = model.layers.find((l) => l.kind === "feature");
  // the building lookup for flyTo, and model space for boxes others pass in
  useEffect(() => {
    const root = layer?.group.parent;
    registerModelSpace((b) => {
      const o = root?.position;
      return o ? b.clone().translate(o) : b.clone();
    });
    registerBuildingBoxes((i) => {
      const P = model.parts();
      if (!Number.isInteger(i) || i < 0 || i * 6 + 5 >= P.boxes.length) return null;
      const B = P.boxes;
      const box = new THREE.Box3(new THREE.Vector3(B[i * 6], B[i * 6 + 1], B[i * 6 + 2]), new THREE.Vector3(B[i * 6 + 3], B[i * 6 + 4], B[i * 6 + 5]));
      return box.isEmpty() ? null : box;
    });
    // the runs and boxes are worked out while the page is idle, not on the first pin
    const ric = (globalThis as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const id = ric ? ric(() => void model.parts(), { timeout: 4000 }) : (setTimeout(() => void model.parts(), 1500) as unknown as number);
    return () => {
      registerBuildingBoxes(null);
      registerModelSpace(null);
      const cic = (globalThis as { cancelIdleCallback?: (n: number) => void }).cancelIdleCallback;
      if (cic) cic(id);
      else clearTimeout(id);
    };
  }, [model, layer]);
  useEffect(() => {
    model.feature.uPin.value = pinned ?? -1;
    wake();
    if (pinned == null || !layer) return;
    const P = model.parts();
    const pos: number[] = [];
    for (const [mi, start, count] of P.runs[pinned] ?? []) {
      const m = model.features[mi];
      const g = (m.userData.axonDrawGeometry ?? m.geometry) as THREE.BufferGeometry;
      const p = g.attributes.position.array as ArrayLike<number>;
      const idx = g.index?.array;
      for (let t = start; t < start + count; t++) {
        const v = (idx ? idx[t] : t) * 3;
        pos.push(p[v], p[v + 1], p[v + 2]);
      }
    }
    // in view, or flown there (a panel may cover it a moment later: checked again when the padding changes)
    flyTo(pinned, { ifHidden: true });
    const unpad = useStore.subscribe((s, p) => {
      if (s.stagePad !== p.stagePad) setTimeout(() => flyTo(pinned, { ifHidden: true }), 260);
    });
    if (!pos.length) return unpad;
    const tri = new THREE.BufferGeometry();
    tri.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    const edges = new THREE.EdgesGeometry(tri, 24);
    const raw = edges.attributes.position.array as Float32Array;
    const now = new Float32Array(raw.length);
    const geo = new LineSegmentsGeometry();
    const seen = new LineSegments2(geo, new LineMaterial({ color: 0x6d28d9, linewidth: 2.2 }));
    const hidden = new LineSegments2(geo, new LineMaterial({ color: 0x7c3aed, linewidth: 1.2, transparent: true, opacity: 0.35, depthTest: false }));
    seen.renderOrder = 6;
    hidden.renderOrder = 5;
    // the outline is drawn on the CPU, so it takes the exploded squash here, whenever the explode moves
    let at = -1;
    const fit = (e: number) => {
      if (Math.abs(e - at) < 1e-4) return;
      at = e;
      for (let i = 0; i < raw.length; i += 3) {
        now[i] = raw[i];
        now[i + 1] = squashY(raw[i + 1], model.squash, e);
        now[i + 2] = raw[i + 2];
      }
      geo.setPositions(now);
    };
    fit(useStore.getState().explode);
    const unsub = useStore.subscribe((s) => fit(s.explode));
    layer.group.add(hidden, seen);
    wake();
    return () => {
      unsub();
      unpad();
      layer.group.remove(hidden, seen);
      tri.dispose();
      edges.dispose();
      geo.dispose();
      seen.material.dispose();
      hidden.material.dispose();
      wake();
    };
  }, [pinned, model, layer]);
  useEffect(() => () => void (model.feature.uPin.value = -1), [model]);
  return null;
}
