// Loads a site's 3D model: every layer's .glb (meshopt-compressed; the decoder is bundled, no CDN) and
// buildings.json, with byte progress. Each layer becomes one group in model space (metres, origin at the box
// centre), node transforms baked into the geometry, with its own materials: clay buildings with a per-building
// lookup, trees that grow in, and the rest (ground, land cover, parcels, transit) as loaded, faded in and out.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { squashFor } from "../data";
import { type BuildingStats, buildingStats, buildingColors } from "./colors";
import { assetUrl, type BuildingInfo, type ModelLayerInfo, type ModelRef, type TreeInfo } from "./info";
import {
  type AxonUniforms,
  FEATURE_TEX_W,
  type FeatureUniforms,
  capMaterial,
  featureMaterials,
  featureTexture,
  type InstanceUniforms,
  instanceMaterials,
  pickMaterial,
  squashMaterial,
  standingPickMaterial,
  squashY,
} from "./materials";

/** feature: the buildings (lookup colours, hover, pin); instance: instanced meshes (trees); standing: merged meshes
 *  with feature ids that are not the buildings (trees again); flat: the rest (ground, land cover, parcels, transit). */
export type LayerKind = "feature" | "instance" | "standing" | "flat";

export type ModelLayer = {
  info: ModelLayerInfo;
  kind: LayerKind;
  group: THREE.Group;
  meshes: THREE.Mesh[]; // and any lines or points the file has
  fades: THREE.Material[]; // what is not a building or an instance fades with the reveal
  yMin: number;
  yMax: number;
  off: number; // lift when fully exploded, m
  clip: THREE.Plane | null; // the Cut, for layers that stand up (buildings, trees)
  sheet: boolean; // a draped map over another one (land cover on the photo): shown only as the stack opens
  squashed: boolean; // stands up (buildings, trees): heights ease down as the stack opens
};

export type LoadedModel = {
  ref: ModelRef;
  layers: ModelLayer[];
  buildings: BuildingInfo[];
  trees: TreeInfo[]; // trees.json, if the model has one (hover a tree)
  stats: BuildingStats;
  features: THREE.Mesh[]; // meshes whose vertices carry a building index
  treeMeshes: THREE.Mesh[]; // merged trees with a tree index, picked with treePick
  treePick: THREE.MeshBasicMaterial | null;
  ghosts: THREE.Mesh[]; // the part above the Cut, drawn faintly
  caps: THREE.Mesh[]; // the inside faces, violet where the Cut opens a building
  ghostClip: THREE.Plane;
  feature: FeatureUniforms;
  instance: InstanceUniforms;
  pick: THREE.MeshBasicMaterial; // writes building indices, for GPU picking
  squash: number; // s of the exploded height squash, m (0 = none)
  top: number; // top of the fully exploded stack, m above the lowest ground
  featureTop: number; // the tallest point of the buildings layer, m above the lowest ground
  bytes: number;
};

/** The render layer the picking pass draws: building meshes only. */
export const PICK_LAYER = 7;

type Progress = (fraction: number) => void;
const cache = new Map<string, Promise<LoadedModel>>();
const watchers = new Map<string, Set<Progress>>();

/** Load a model once (switching back and forth reuses it). onProgress sees 0..1 of the download. */
export function loadModel(ref: ModelRef, onProgress?: Progress): Promise<LoadedModel> {
  const set = watchers.get(ref.base) ?? new Set<Progress>();
  watchers.set(ref.base, set);
  if (onProgress) set.add(onProgress);
  let p = cache.get(ref.base);
  if (!p) {
    p = fetchModel(ref, (f) => set.forEach((cb) => cb(f)));
    p.catch(() => cache.delete(ref.base));
    cache.set(ref.base, p);
  }
  if (onProgress) p.then(() => set.delete(onProgress), () => set.delete(onProgress));
  return p;
}

/** Download several files at once and report one fraction: by bytes when every size is known, else by files. */
async function fetchAll(urls: string[], onProgress: Progress): Promise<ArrayBuffer[]> {
  const res = await Promise.all(urls.map((u) => fetch(u)));
  res.forEach((r, i) => {
    if (!r.ok || !r.body) throw new Error(`${urls[i]}: ${r.status}`);
  });
  const sizes = res.map((r) => +(r.headers.get("content-length") ?? 0));
  const known = sizes.every((s) => s > 0);
  const total = sizes.reduce((a, b) => a + b, 0);
  const got = sizes.map(() => 0);
  const done = sizes.map(() => false);
  const report = () =>
    onProgress(known ? got.reduce((a, b) => a + b, 0) / total : done.reduce((a, d, i) => a + (d ? 1 : sizes[i] ? Math.min(1, got[i] / sizes[i]) : 0), 0) / urls.length);
  return Promise.all(
    res.map(async (r, i) => {
      const reader = r.body!.getReader();
      const parts: Uint8Array[] = [];
      for (;;) {
        const { done: end, value } = await reader.read();
        if (end) break;
        parts.push(value);
        got[i] += value.length;
        report();
      }
      done[i] = true;
      report();
      const out = new Uint8Array(got[i]);
      let o = 0;
      for (const part of parts) {
        out.set(part, o);
        o += part.length;
      }
      return out.buffer;
    }),
  );
}

function toFloat(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): THREE.BufferAttribute {
  if (a instanceof THREE.BufferAttribute && a.array instanceof Float32Array && !a.normalized) return a;
  const k = a.itemSize;
  const out = new Float32Array(a.count * k);
  const get = [a.getX, a.getY, a.getZ, a.getW];
  for (let i = 0; i < a.count; i++) for (let j = 0; j < k; j++) out[i * k + j] = get[j].call(a, i);
  return new THREE.BufferAttribute(out, k);
}

/** Integer building ids as floats, whatever the file stored (uint16/32, float, or a normalized quantization). */
function featureIds(a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): THREE.BufferAttribute {
  const out = new Float32Array(a.count);
  const raw = a instanceof THREE.BufferAttribute && a.normalized ? a.array : null;
  for (let i = 0; i < a.count; i++) out[i] = raw ? raw[i] : a.getX(i);
  return new THREE.BufferAttribute(out, 1);
}

async function fetchModel(ref: ModelRef, onProgress: Progress): Promise<LoadedModel> {
  const { info } = ref;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const hasFeatures = info.layers.some((l) => l.id === "buildings");
  const json = <T,>(file: string) =>
    fetch(ref.base + file)
      .then((r) => (r.ok ? (r.json() as Promise<T[]>) : []))
      .then((x) => (Array.isArray(x) ? x : []))
      .catch(() => [] as T[]);
  const [buffers, buildings, trees] = await Promise.all([
    fetchAll(
      info.layers.map((l) => assetUrl(ref, l.file)),
      onProgress,
    ),
    hasFeatures ? json<BuildingInfo>("buildings.json") : Promise.resolve([] as BuildingInfo[]),
    info.layers.some((l) => l.id === "trees") ? json<TreeInfo>("trees.json") : Promise.resolve([] as TreeInfo[]),
  ]);
  const bytes = buffers.reduce((a, b) => a + b.byteLength, 0);

  const nFeat = Math.max(1, buildings.length);
  const axon: AxonUniforms = { uSquash: { value: 0 }, uExplode: { value: 0 } };
  const feature: FeatureUniforms = {
    ...axon,
    uGrow: { value: 0 },
    uFeatA: { value: featureTexture(nFeat) },
    uFeatB: { value: featureTexture(nFeat) },
    uFeatMix: { value: 1 },
    uHover: { value: -1 },
    uPin: { value: -1 },
    uHi: { value: new THREE.Color("#7c3aed") },
  };
  const instance: InstanceUniforms = { ...axon, uGrow: { value: 0 } };
  const ghostClip = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1e6);
  const ghostMat = new THREE.MeshBasicMaterial({ color: "#8b5cf6", transparent: true, opacity: 0.07, depthWrite: false, clippingPlanes: [ghostClip] });

  const layers: ModelLayer[] = [];
  const features: THREE.Mesh[] = [];
  const ghosts: THREE.Mesh[] = [];
  const caps: THREE.Mesh[] = [];
  const treeMeshes: THREE.Mesh[] = [];
  let treePick: THREE.MeshBasicMaterial | null = null;
  for (let li = 0; li < info.layers.length; li++) {
    const linfo = info.layers[li];
    const gltf = await loader.parseAsync(buffers[li], ref.base);
    gltf.scene.updateMatrixWorld(true);
    // meshes, and lines or points (parcel outlines may come as lines)
    const found: THREE.Mesh[] = [];
    gltf.scene.traverse((o) => {
      const r = o as THREE.Mesh & { isLine?: boolean; isPoints?: boolean };
      if (r.isMesh || r.isLine || r.isPoints) found.push(r);
    });
    const group = new THREE.Group();
    group.name = linfo.id;
    const baked = new Set<THREE.BufferGeometry>();
    for (const m of found) {
      const world = m.matrixWorld.clone();
      m.removeFromParent();
      if ((m as THREE.InstancedMesh).isInstancedMesh) {
        // bake the node transform into every instance, so instance space is model space (the shaders squash there)
        const im = m as THREE.InstancedMesh;
        const t = new THREE.Matrix4();
        for (let i = 0; i < im.count; i++) {
          im.getMatrixAt(i, t);
          im.setMatrixAt(i, t.premultiply(world));
        }
        im.instanceMatrix.needsUpdate = true;
        im.position.set(0, 0, 0);
        im.quaternion.identity();
        im.scale.set(1, 1, 1);
        im.computeBoundingSphere();
        im.computeBoundingBox();
      } else {
        // bake the node transform (and any quantization scale) into plain float geometry
        let g = m.geometry;
        if (baked.has(g)) g = g.clone();
        for (const name of ["position", "normal", "uv"]) if (g.attributes[name]) g.setAttribute(name, toFloat(g.attributes[name] as THREE.BufferAttribute));
        g.applyMatrix4(world);
        baked.add(g);
        m.geometry = g;
        m.position.set(0, 0, 0);
        m.quaternion.identity();
        m.scale.set(1, 1, 1);
      }
      m.updateMatrix();
      const idName = Object.keys(m.geometry.attributes).find((k) => k.startsWith("_feature_id"));
      if (idName) m.geometry.setAttribute("featureId", featureIds(m.geometry.attributes[idName] as THREE.BufferAttribute));
      group.add(m);
    }
    const meshes = [...group.children] as THREE.Mesh[];
    const hasIds = meshes.some((m) => m.isMesh && m.geometry.attributes.featureId);
    // buildings.json indexes the buildings layer's ids (another layer's ids, like the trees', are its own)
    const isBuildings = linfo.id === "buildings" || (!info.layers.some((l) => l.id === "buildings") && !layers.some((l) => l.kind === "feature"));
    const kind: LayerKind =
      hasIds && isBuildings ? "feature" : meshes.some((m) => (m as THREE.InstancedMesh).isInstancedMesh) ? "instance" : hasIds ? "standing" : "flat";
    const box = new THREE.Box3().setFromObject(group);
    const clip = kind === "flat" ? null : new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6);
    const fades: THREE.Material[] = [];
    const stands = kind !== "flat";
    for (const m of meshes) {
      const srcs = (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[];
      if (kind === "feature" && m.geometry.attributes.featureId && m.isMesh) {
        const { mat, depth } = featureMaterials(feature, [clip!]);
        if (!m.geometry.attributes.normal) mat.flatShading = true;
        m.material = mat;
        m.customDepthMaterial = depth;
        m.castShadow = m.receiveShadow = true;
        m.layers.enable(PICK_LAYER);
        features.push(m);
        const ghost = new THREE.Mesh(m.geometry, ghostMat);
        ghost.visible = false;
        ghosts.push(ghost);
        const cap = new THREE.Mesh(m.geometry, capMaterial(feature, [clip!]));
        cap.visible = false;
        caps.push(cap);
      } else if ((kind === "instance" && (m as THREE.InstancedMesh).isInstancedMesh) || (kind === "standing" && m.isMesh && m.geometry.attributes.featureId)) {
        const made = srcs.map((src) => instanceMaterials(src, instance, [clip!], kind === "standing"));
        for (const { mat } of made) {
          mat.metalness = 0;
          mat.roughness = Math.max(0.8, mat.roughness ?? 1);
        }
        m.material = made.length > 1 ? made.map((x) => x.mat) : made[0].mat;
        m.customDepthMaterial = made[0].depth;
        m.castShadow = m.receiveShadow = true;
        if (kind === "standing" && linfo.id === "trees" && trees.length) {
          treePick ??= standingPickMaterial(instance, [clip!]);
          m.layers.enable(PICK_LAYER);
          treeMeshes.push(m);
        }
      } else {
        const mats = srcs.map((src) => {
          const mat = src.clone();
          mat.userData.transparent = src.transparent; // the reveal fades it; keep a file's own transparency after
          if ("metalness" in mat) mat.metalness = 0; // glTF defaults to metallic 1 when unset
          if ("roughness" in mat) mat.roughness = Math.max(0.75, mat.roughness ?? 1);
          if (clip) {
            mat.clippingPlanes = [clip];
            mat.clipShadows = true;
          }
          if (stands) squashMaterial(mat, axon); // a part without ids in a standing layer still squashes with it
          fades.push(mat);
          return mat;
        });
        m.material = mats.length > 1 ? mats : mats[0];
        m.receiveShadow = !!m.isMesh;
        m.castShadow = !!m.isMesh && linfo.id !== "ground" && linfo.id !== "landcover" && linfo.id !== "parcels";
      }
    }
    for (const g of [...ghosts, ...caps]) if (!g.parent && kind === "feature") group.add(g);
    const textured = kind === "flat" && fades.some((m) => !!(m as THREE.MeshStandardMaterial).map);
    const sheet = kind === "flat" && (linfo.id === "landcover" || (textured && layers.some((l) => l.kind === "flat" && l.fades.some((m) => !!(m as THREE.MeshStandardMaterial).map))));
    layers.push({ info: linfo, kind, group, meshes, fades, yMin: box.isEmpty() ? 0 : box.min.y, yMax: box.isEmpty() ? 0 : box.max.y, off: 0, clip, sheet, squashed: kind !== "flat" });
  }

  // exploded, each layer clears the one below it by a gap, and whatever stands up (buildings, trees) eases to at
  // most 90% of a gap, like the voxel drawing, so the layers under the towers can be seen
  const gap = Math.max(40, info.explode?.gap_m ?? 0.09 * info.size_m);
  const tallest = Math.max(0, ...layers.filter((l) => l.squashed).map((l) => l.yMax));
  const squash = squashFor(tallest, 0.9 * gap);
  axon.uSquash.value = squash;
  const exploded = (l: ModelLayer) => (l.squashed ? squashY(l.yMax, squash, 1) : l.yMax);
  let top = 0;
  layers.forEach((l, i) => {
    if (i > 0) {
      const below = layers[i - 1];
      l.off = below.off + Math.max(0, exploded(below) - l.yMin) + gap;
    }
    top = Math.max(top, l.off + exploded(l));
  });
  const featureLayer = layers.find((l) => l.kind === "feature");

  // per-building colours and rise delays: the towers come up last, from the centre outward
  const stats = buildingStats(buildings, info.max_height_m);
  const delays = new Float32Array(nFeat);
  if (features.length) {
    const cx = new Float32Array(nFeat);
    const cz = new Float32Array(nFeat);
    const cn = new Float32Array(nFeat);
    for (const m of features) {
      const p = m.geometry.attributes.position;
      const f = m.geometry.attributes.featureId;
      for (let i = 0; i < p.count; i += 3) {
        const id = Math.round(f.getX(i));
        if (id < 0 || id >= nFeat) continue;
        cx[id] += p.getX(i);
        cz[id] += p.getZ(i);
        cn[id]++;
      }
    }
    const R = info.size_m * 0.71;
    for (let i = 0; i < nFeat; i++) {
      const r = cn[i] ? Math.hypot(cx[i] / cn[i], cz[i] / cn[i]) / R : 0.5;
      const h = Math.min(1, (buildings[i]?.height_m ?? 10) / stats.maxH);
      delays[i] = Math.min(1, 0.75 * r + 0.25 * Math.sqrt(h) + (((i * 2654435761) >>> 0) / 2 ** 32) * 0.08);
    }
  }
  const tb = feature.uFeatB.value;
  const data = tb.image.data as Float32Array;
  buildingColors(buildings.length ? buildings : [{ id: "" }], "clay", stats, data);
  for (let i = 0; i < nFeat; i++) data[i * 4 + 3] = delays[i];
  (feature.uFeatA.value.image.data as Float32Array).set(data);
  feature.uFeatA.value.needsUpdate = tb.needsUpdate = true;

  const pick = pickMaterial(feature, featureLayer?.clip ? [featureLayer.clip] : []);

  return {
    ref,
    layers,
    buildings,
    trees,
    stats,
    features,
    treeMeshes,
    treePick,
    ghosts,
    caps,
    ghostClip,
    feature,
    instance,
    pick,
    squash,
    top,
    featureTop: featureLayer ? featureLayer.yMax : info.max_height_m,
    bytes,
  };
}

export { FEATURE_TEX_W };
