// The 3D model inside the shared canvas: its layers (exploded with the same slider as the voxels), the clay
// light with soft shadows, layer frames and leader lines, hover and pin on buildings, the Cut and Colour by.
// Everything per frame reads the store directly; no React render per building or per frame.
import { Line } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { placeAt } from "../scene/Stack";
import { isSmallScreen, prefersReducedMotion, useStore } from "../state";
import { buildingColors } from "./colors";
import { buildingRows, buildingTitle, treeRows, treeTitle } from "./format";
import { type LoadedModel, PICK_LAYER } from "./load";
import { squashY, TREE_PICK } from "./materials";
import { prepareReal, type RealLook } from "./realLook";

const MARGIN = 18; // m between the box and its frame, as in the voxel drawing
const SUN = new THREE.Vector3(-500, 900, -350).normalize(); // the voxel scene's sun, from the north-west
const remap = (x: number, a: number, b: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));

export function ModelScene({ model, size }: { model: LoadedModel; size: number }) {
  const { gl } = useThree();
  const root = useMemo(() => {
    const g = new THREE.Group();
    g.name = "model";
    g.position.set(size / 2, 0, size / 2); // model space has its origin at the box centre
    for (const l of model.layers) g.add(l.group);
    g.visible = false;
    return g;
  }, [model, size]);

  // one key light with soft shadows; the shadow map is redrawn only when the model moves
  const light = useMemo(() => {
    const l = new THREE.DirectionalLight("#ffffff", 0);
    l.castShadow = true;
    const res = isSmallScreen ? 2048 : 4096;
    l.shadow.mapSize.set(res, res);
    l.shadow.bias = -0.0003;
    l.shadow.normalBias = 0.4;
    l.shadow.radius = 2.5;
    return l;
  }, []);
  useEffect(() => {
    const half = 0.78 * size + 0.3 * model.top;
    const c = light.shadow.camera;
    c.left = c.bottom = -half;
    c.right = c.top = half;
    c.near = 10;
    c.far = 8000;
    c.updateProjectionMatrix();
    light.target.position.set(size / 2, model.top * 0.35, size / 2);
    light.position.copy(light.target.position).addScaledVector(SUN, 3000);
    light.target.updateMatrixWorld();
  }, [light, model, size]);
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
  useEffect(() => {
    let alive = true;
    const drawing = model.features.map((m) => ({ m, geometry: m.geometry, material: m.material }));
    const groundLayer = model.layers.find((l) => l.info.id === "ground");
    const groundDrawing = (groundLayer?.meshes ?? []).map((m) => ({ m, material: m.material }));
    // trees: the drawing's mint crowns become leaf green in the real look
    const treeMats = (model.layers.find((l) => l.info.id === "trees")?.meshes ?? [])
      .flatMap((m) => (Array.isArray(m.material) ? m.material : [m.material]))
      .filter((x): x is THREE.MeshStandardMaterial => !!(x as THREE.MeshStandardMaterial).color)
      .map((mat) => ({ mat, color: mat.color.clone() }));
    const LEAF = new THREE.Color("#5d7a45");
    const apply = async (look: string) => {
      if (look === "real") {
        const st = useStore.getState();
        if (!real.current) st.set({ lookBusy: true });
        const r = await prepareReal(model).catch((err) => {
          console.warn("real look:", err);
          return null;
        });
        if (!alive) return;
        useStore.getState().set({ lookBusy: false });
        if (!r) return useStore.getState().set({ look: "drawing" });
        if (useStore.getState().look !== "real") return;
        for (const b of r.buildings) {
          b.mesh.geometry = b.geometry;
          b.mesh.material = b.material;
        }
        for (const g of r.ground) {
          g.mesh.material = g.material;
          if (groundLayer && !groundLayer.fades.includes(g.material)) groundLayer.fades.push(g.material);
        }
        for (const t of treeMats) t.mat.color.copy(t.color).multiply(LEAF).multiplyScalar(1.6);
        real.current = r;
      } else {
        for (const d of drawing) {
          d.m.geometry = d.geometry;
          d.m.material = d.material;
        }
        for (const d of groundDrawing) d.m.material = d.material;
        for (const t of treeMats) t.mat.color.copy(t.color);
        real.current = null;
      }
      sig.current = ""; // redraw the shadows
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
  }, [model]);

  const sig = useRef("");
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
    model.layers.forEach((l, i) => {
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
    });
    for (const g of model.ghosts) g.visible = cutOn;
    for (const c of model.caps) c.visible = cutOn;
    const r = real.current;
    const sun = r ? r.sunDir : SUN;
    light.position.copy(light.target.position).addScaledVector(sun, 3000);
    light.intensity = (r ? 6.5 : 2.8) * m;
    light.castShadow = m > 0.001;
    if (r) r.uniforms.uTint.value = s.colorBy === "clay" ? 0 : 1;
    const key = `${e.toFixed(4)}|${m.toFixed(3)}|${cutOn ? cutH.toFixed(2) : "-"}|${s.modelVisible.join()}|${r ? "real" : "drawing"}`;
    if (key !== sig.current) {
      sig.current = key;
      gl.shadowMap.needsUpdate = true;
    }
  });

  return (
    <>
      <primitive object={root} />
      <primitive object={light} />
      <primitive object={light.target} />
      <ModelFrames model={model} size={size} />
      <ModelPicking model={model} />
      <PinOutline model={model} />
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
    <group>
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
 *  are drawn once more into a single pixel under the pointer, each in a colour that is its index, so the pick sees
 *  the rise, the exploded squash and the Cut exactly as they are drawn. */
function ModelPicking({ model }: { model: LoadedModel }) {
  const { camera, gl, scene } = useThree();
  useEffect(() => {
    const el = gl.domElement;
    const li = model.layers.findIndex((l) => l.kind === "feature");
    const target = new THREE.WebGLRenderTarget(1, 1);
    const px = new Uint8Array(4);
    const zoomIn = new THREE.Matrix4();
    const proj = new THREE.Matrix4();
    const projInv = new THREE.Matrix4();
    const clear = new THREE.Color();
    let raf = 0;
    let last: PointerEvent | null = null;
    let down: { x: number; y: number; t: number } | null = null;
    let picked = 0; // when the last hover pick ran: at most ~25 a second, the pass draws every building

    const ti = model.layers.findIndex((l) => l.info.id === "trees");
    /** What is under the pointer: a building index, TREE_PICK + a tree index, or -1. */
    const pick = (ev: PointerEvent): number => {
      const s = useStore.getState();
      const buildings = li >= 0 && s.modelVisible[li] !== false && model.features.length > 0;
      const trees = ti >= 0 && s.modelVisible[ti] !== false && model.treeMeshes.length > 0 && !!model.treePick;
      if (s.mode !== "model" || s.modelIn < 0.999 || (!buildings && !trees)) return -1;
      const r = el.getBoundingClientRect();
      const nx = ((ev.clientX - r.left) / r.width) * 2 - 1;
      const ny = -(((ev.clientY - r.top) / r.height) * 2 - 1);
      // the camera's own projection (with the rig's shear and nudge), zoomed so the pixel fills the 1 x 1 target
      proj.copy(camera.projectionMatrix);
      projInv.copy(camera.projectionMatrixInverse);
      camera.projectionMatrix.premultiply(zoomIn.makeScale(r.width, r.height, 1).multiply(new THREE.Matrix4().makeTranslation(-nx, -ny, 0)));
      const mats = model.features.map((f) => f.material);
      const treeMats = model.treeMeshes.map((f) => f.material);
      model.pick.side = useStore.getState().cut < 0.999 ? THREE.DoubleSide : THREE.FrontSide; // inside a cut building is still it
      for (const f of model.features) f.material = model.pick;
      if (model.treePick) for (const t of model.treeMeshes) t.material = model.treePick;
      const mask = camera.layers.mask;
      camera.layers.set(PICK_LAYER);
      const bg = scene.background;
      scene.background = null;
      const shadows = [gl.shadowMap.autoUpdate, gl.shadowMap.needsUpdate];
      gl.shadowMap.autoUpdate = gl.shadowMap.needsUpdate = false;
      gl.getClearColor(clear);
      const alpha = gl.getClearAlpha();
      const before = gl.getRenderTarget();
      gl.setRenderTarget(target);
      gl.setClearColor(0x000000, 0);
      gl.clear();
      gl.render(scene, camera);
      gl.readRenderTargetPixels(target, 0, 0, 1, 1, px);
      gl.setRenderTarget(before);
      gl.setClearColor(clear, alpha);
      [gl.shadowMap.autoUpdate, gl.shadowMap.needsUpdate] = shadows;
      scene.background = bg;
      camera.layers.mask = mask;
      model.features.forEach((f, i) => (f.material = mats[i]));
      model.treeMeshes.forEach((t, i) => (t.material = treeMats[i]));
      camera.projectionMatrix.copy(proj);
      camera.projectionMatrixInverse.copy(projInv);
      const code = px[0] + px[1] * 256 + px[2] * 65536 - 1;
      if (code >= TREE_PICK) return code - TREE_PICK < model.trees.length ? code : -1; // TREE_PICK + tree index
      return code < model.buildings.length || !model.buildings.length ? code : -1;
    };
    const clearHover = () => {
      model.feature.uHover.value = -1;
      el.style.cursor = "";
      const s = useStore.getState();
      if (s.hover?.head) s.set({ hover: null });
    };
    const run = (now: number) => {
      raf = 0;
      const ev = last;
      if (!ev || ev.buttons) return clearHover();
      if (now - picked < 40) {
        raf = requestAnimationFrame(run);
        return;
      }
      picked = now;
      const id = pick(ev);
      if (id < 0) return clearHover();
      const r = el.getBoundingClientRect();
      const at = { x: ev.clientX - r.left, y: ev.clientY - r.top, text: [] };
      if (id >= TREE_PICK) {
        // a tree: its species and size from the city's inventory (no pin)
        model.feature.uHover.value = -1;
        el.style.cursor = "";
        const t = model.trees[id - TREE_PICK];
        useStore.getState().set({ hover: { ...at, head: treeTitle(t), rows: treeRows(t) } });
        return;
      }
      model.feature.uHover.value = id;
      el.style.cursor = "pointer";
      const b = model.buildings[id];
      useStore.getState().set({ hover: { ...at, head: buildingTitle(b, id), rows: buildingRows(b) } });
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
    const release = (ev: PointerEvent) => {
      const d = down;
      down = null;
      if (!d || Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 5 || performance.now() - d.t > 700) return; // a drag, not a click
      const s = useStore.getState();
      if (s.mode !== "model" || s.modelIn < 0.999) return;
      const id = pick(ev);
      s.set({ pinned: id >= 0 && id < TREE_PICK ? id : null });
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
      clearHover();
      target.dispose();
    };
  }, [camera, gl, scene, model]);
  return null;
}

/** The pinned building: tinted in the shader, outlined here (solid where seen, faint where hidden). */
function PinOutline({ model }: { model: LoadedModel }) {
  const pinned = useStore((s) => s.pinned);
  const layer = model.layers.find((l) => l.kind === "feature");
  useEffect(() => {
    model.feature.uPin.value = pinned ?? -1;
    if (pinned == null || !layer) return;
    const pos: number[] = [];
    for (const m of model.features) {
      const p = m.geometry.attributes.position;
      const f = m.geometry.attributes.featureId;
      const idx = m.geometry.index;
      const n = idx ? idx.count : p.count;
      for (let t = 0; t < n; t += 3) {
        const a = idx ? idx.getX(t) : t;
        if (Math.round(f.getX(a)) !== pinned) continue;
        for (let k = 0; k < 3; k++) {
          const v = idx ? idx.getX(t + k) : t + k;
          pos.push(p.getX(v), p.getY(v), p.getZ(v));
        }
      }
    }
    if (!pos.length) return;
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
    return () => {
      unsub();
      layer.group.remove(hidden, seen);
      tri.dispose();
      edges.dispose();
      geo.dispose();
      seen.material.dispose();
      hidden.material.dispose();
    };
  }, [pinned, model, layer]);
  useEffect(() => () => void (model.feature.uPin.value = -1), [model]);
  return null;
}
