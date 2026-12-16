// Loads a site's 3D model: every layer's .glb (meshopt-compressed; the decoder is bundled, no CDN) and
// buildings.json, with byte progress. Each layer becomes one group in model space (metres, origin at the box
// centre), node transforms baked into the geometry, with its own materials: clay buildings with a per-building
// lookup, trees that grow in, and the rest (ground, land cover, parcels, transit) as loaded, faded in and out.
// Progressive: what the assembled city shows (buildings, ground, trees) comes first; the layers seen only as the
// stack opens follow with LoadedModel.rest(). Their heights come from their files' headers, so the stack's layout
// (offsets, top) is fixed from the first picture on.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { squashFor } from "../data";
import { wake } from "../scene/frameloop";
import { type BuildingStats, buildingStats, buildingColors } from "./colors";
import { assetUrl, type BuildingInfo, type ModelLayerInfo, type ModelRef, type TreeInfo } from "./info";
import {
  type AxonUniforms,
  FEATURE_TEX_W,
  type FeatureUniforms,
  capMaterial,
  featureMaterials,
  featureStateTexture,
  packStateTexel,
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
  ready: boolean; // its file is in (a later layer's group stays empty until then; its place in the stack is kept)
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
  /** Every layer is in. loadModel resolves with buildings, ground and trees (the first picture); rest() fetches the
   *  layers that show only as the stack opens (land cover, parcels, transit), each filling its group in place. */
  complete: boolean;
  rest: () => Promise<void>;
  /** Each building's triangles and box, built on first use (one pass over the buildings layer, ~10 ms) and kept:
   *  the pinned outline and flyTo read one building without scanning the city. */
  parts: () => BuildingParts;
};

/** Per building: its runs of triangles in each feature mesh, and its box (model space, as built). */
export type BuildingParts = {
  /** runs[b]: [mesh index in features, first index (or vertex) of the run, index count] for building b */
  runs: [number, number, number][][];
  /** min x, y, z, max x, y, z per building (model space; empty buildings have min > max) */
  boxes: Float32Array;
};

/** One pass over the feature meshes: contiguous runs of triangles per building, and boxes. */
export function buildingParts(features: THREE.Mesh[], n: number): BuildingParts {
  const runs: [number, number, number][][] = Array.from({ length: n }, () => []);
  const boxes = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) boxes.set([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], i * 6);
  features.forEach((m, mi) => {
    const g = (m.userData.axonDrawGeometry ?? m.geometry) as THREE.BufferGeometry;
    const P = g.attributes.position.array as ArrayLike<number>;
    const F = (g.attributes.featureId as THREE.BufferAttribute).array as ArrayLike<number>;
    const idx = g.index?.array;
    const count = idx ? idx.length : P.length / 3;
    let runId = -1;
    let runStart = 0;
    const close = (end: number) => {
      if (runId >= 0 && runId < n) runs[runId].push([mi, runStart, end - runStart]);
    };
    for (let t = 0; t < count; t += 3) {
      const a = idx ? idx[t] : t;
      const id = Math.round(F[a]);
      if (id !== runId) {
        close(t);
        runId = id;
        runStart = t;
      }
      if (id < 0 || id >= n) continue;
      const o = id * 6;
      for (let k = 0; k < 3; k++) {
        const v = (idx ? idx[t + k] : t + k) * 3;
        const x = P[v], y = P[v + 1], z = P[v + 2];
        if (x < boxes[o]) boxes[o] = x;
        if (y < boxes[o + 1]) boxes[o + 1] = y;
        if (z < boxes[o + 2]) boxes[o + 2] = z;
        if (x > boxes[o + 3]) boxes[o + 3] = x;
        if (y > boxes[o + 4]) boxes[o + 4] = y;
        if (z > boxes[o + 5]) boxes[o + 5] = z;
      }
    }
    close(count);
  });
  return { runs, boxes };
}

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

/** Download several files at once and report one fraction: by bytes when every size is known, else by files.
 *  One promise per file, so each can be parsed the moment it is in. */
function fetchEach(urls: string[], onProgress: Progress): Promise<ArrayBuffer>[] {
  const heads = Promise.all(urls.map((u) => fetch(u))).then((res) => {
    res.forEach((r, i) => {
      if (!r.ok || !r.body) throw new Error(`${urls[i]}: ${r.status}`);
    });
    return res;
  });
  const sizes = urls.map(() => 0);
  const got = urls.map(() => 0);
  const done = urls.map(() => false);
  let known = false;
  let total = 0;
  const report = () =>
    onProgress(known ? got.reduce((a, b) => a + b, 0) / total : done.reduce((a, d, i) => a + (d ? 1 : sizes[i] ? Math.min(1, got[i] / sizes[i]) : 0), 0) / urls.length);
  heads.then((res) => {
    res.forEach((r, i) => (sizes[i] = +(r.headers.get("content-length") ?? 0)));
    known = sizes.every((x) => x > 0);
    total = sizes.reduce((a, b) => a + b, 0);
  }, () => {});
  return urls.map(async (_, i) => {
    const r = (await heads)[i];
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
  });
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

/** Layers drawn only once the stack opens (or, for the parcel lines, in the drawing look): they download after the
 *  first picture (LoadedModel.rest), while buildings, ground and trees come first. */
const LATER = new Set(["landcover", "parcels", "transit"]);

async function fetchModel(ref: ModelRef, onProgress: Progress): Promise<LoadedModel> {
  const { info } = ref;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const hasFeatures = info.layers.some((l) => l.id === "buildings");
  const json = <T,>(file: string) =>
    fetch(ref.base + file)
      .then((r) => (r.ok ? (r.json() as Promise<T[]>) : []))
      .then((x) => (Array.isArray(x) ? x : []))
      .catch(() => [] as T[]);
  const all = info.layers.map((_, i) => i);
  let later = all.filter((i) => LATER.has(info.layers[i].id));
  if (later.length === all.length) later = [];
  const first = all.filter((i) => !later.includes(i));
  const treesFirst = first.some((i) => info.layers[i].id === "trees");
  const files = fetchEach(
    first.map((i) => assetUrl(ref, info.layers[i].file)),
    onProgress,
  );
  files.forEach((f) => f.catch(() => {})); // a failure is thrown below, once
  const [buildings, trees, heads] = await Promise.all([
    hasFeatures ? json<BuildingInfo>("buildings.json") : Promise.resolve([] as BuildingInfo[]),
    treesFirst ? json<TreeInfo>("trees.json") : Promise.resolve([] as TreeInfo[]),
    // the later layers' heights, from their files' headers, so the exploded stack is laid out once, now
    Promise.all(later.map((i) => glbExtentY(assetUrl(ref, info.layers[i].file)))),
  ]);
  let bytes = 0;

  const nFeat = Math.max(1, buildings.length);
  const axon: AxonUniforms = { uSquash: { value: 0 }, uExplode: { value: 0 } };
  const feature: FeatureUniforms = {
    ...axon,
    uGrow: { value: 0 },
    uFeatA: { value: featureTexture(nFeat) },
    uFeatB: { value: featureTexture(nFeat) },
    uFeatMix: { value: 1 },
    uFeatState: { value: featureStateTexture(nFeat) },
    uHover: { value: -1 },
    uPin: { value: -1 },
    uHi: { value: new THREE.Color("#7c3aed") },
  };
  const instance: InstanceUniforms = { ...axon, uGrow: { value: 0 } };
  const ghostClip = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1e6);
  const ghostMat = new THREE.MeshBasicMaterial({ color: "#8b5cf6", transparent: true, opacity: 0.07, depthWrite: false, clippingPlanes: [ghostClip] });

  // every layer has its place in the stack from the start; a later one's group fills when its file arrives
  const layers: ModelLayer[] = info.layers.map((linfo) => {
    const group = new THREE.Group();
    group.name = linfo.id;
    return { info: linfo, kind: "flat", group, meshes: [], fades: [], yMin: 0, yMax: 0, off: 0, clip: null, sheet: false, squashed: false, ready: false };
  });
  const features: THREE.Mesh[] = [];
  const ghosts: THREE.Mesh[] = [];
  const caps: THREE.Mesh[] = [];
  const treeMeshes: THREE.Mesh[] = [];
  const treeList: TreeInfo[] = trees;
  let treePick: THREE.MeshBasicMaterial | null = null;

  /** Parse one layer's file into its group: geometry baked to model space, materials made for its kind. */
  const build = async (li: number, buffer: ArrayBuffer) => {
    const layer = layers[li];
    const linfo = layer.info;
    const deferred = deferMaps(buffer);
    const gltf = await loader.parseAsync(deferred?.glb ?? buffer, ref.base);
    gltf.scene.updateMatrixWorld(true);
    // meshes, and lines or points (parcel outlines may come as lines)
    const found: THREE.Mesh[] = [];
    gltf.scene.traverse((o) => {
      const r = o as THREE.Mesh & { isLine?: boolean; isPoints?: boolean };
      if (r.isMesh || r.isLine || r.isPoints) found.push(r);
    });
    const group = new THREE.Group(); // filled here, then moved into the layer's own group in one step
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
    const isBuildings = linfo.id === "buildings" || (!hasFeatures && !layers.some((l) => l.ready && l.kind === "feature"));
    const kind: LayerKind =
      hasIds && isBuildings ? "feature" : meshes.some((m) => (m as THREE.InstancedMesh).isInstancedMesh) ? "instance" : hasIds ? "standing" : "flat";
    const box = new THREE.Box3().setFromObject(group);
    const clip = kind === "flat" ? null : new THREE.Plane(new THREE.Vector3(0, -1, 0), 1e6);
    const fades: THREE.Material[] = [];
    const stands = kind !== "flat";
    const myGhosts: THREE.Mesh[] = [];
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
        myGhosts.push(ghost, cap);
      } else if ((kind === "instance" && (m as THREE.InstancedMesh).isInstancedMesh) || (kind === "standing" && m.isMesh && m.geometry.attributes.featureId)) {
        const made = srcs.map((src) => instanceMaterials(src, instance, [clip!], kind === "standing"));
        for (const { mat } of made) {
          mat.metalness = 0;
          mat.roughness = Math.max(0.8, mat.roughness ?? 1);
        }
        m.material = made.length > 1 ? made.map((x) => x.mat) : made[0].mat;
        m.customDepthMaterial = made[0].depth;
        m.castShadow = m.receiveShadow = true;
        if (kind === "standing" && linfo.id === "trees" && treeList.length) {
          treePick ??= standingPickMaterial(instance, [clip!]);
          m.layers.enable(PICK_LAYER);
          treeMeshes.push(m);
        }
      } else {
        const mats = srcs.map((src) => {
          const mat = src.clone();
          mat.userData.transparent = src.transparent; // the reveal fades it; keep a file's own transparency after
          const later = deferred?.maps.get(gltf.parser.associations.get(src)?.materials ?? -1);
          if (later) {
            mat.userData.map = true; // textured, the map still decoding
            later.then((t) => {
              if (!t) return;
              (mat as THREE.MeshStandardMaterial).map = t;
              mat.needsUpdate = true;
              wake(); // the frame loop rests when nothing moves: draw the photo now
            });
          }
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
    for (const g of myGhosts) group.add(g);
    const hasMap = (m: THREE.Material) => !!(m as THREE.MeshStandardMaterial).map || m.userData.map === true;
    const textured = kind === "flat" && fades.some(hasMap);
    const below = layers.slice(0, li).filter((l) => l.ready);
    const sheet = kind === "flat" && (linfo.id === "landcover" || (textured && below.some((l) => l.kind === "flat" && l.fades.some(hasMap))));
    // a later layer joins in place: ModelScene reads these fields every frame
    Object.assign(layer, { kind, meshes, fades, clip, sheet, squashed: kind !== "flat", ready: true });
    if (!box.isEmpty()) {
      layer.yMin = box.min.y;
      layer.yMax = box.max.y;
    }
    layer.group.add(...group.children);
  };

  // each layer is parsed as soon as its own file is in (the ground's photo decodes while the buildings parse)
  await Promise.all(
    first.map(async (li, k) => {
      const buf = await files[k];
      bytes += buf.byteLength;
      await build(li, buf);
    }),
  );
  heads.forEach((h, k) => {
    if (!h) return; // no header: the layer takes its height when it arrives
    layers[later[k]].yMin = h[0];
    layers[later[k]].yMax = h[1];
  });

  // exploded, each layer clears the one below it by a gap, and whatever stands up (buildings, trees) eases to at
  // most 90% of a gap, like the voxel drawing, so the layers under the towers can be seen
  const gap = Math.max(40, info.explode?.gap_m ?? 0.09 * info.size_m);
  const stack = () => {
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
    return { squash, top };
  };
  const { squash, top } = stack();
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
  packStateTexel(feature); // A's alpha holds the per-building state (all standing), not B's rise delay
  feature.uFeatA.value.needsUpdate = tb.needsUpdate = true;

  const pick = pickMaterial(feature, featureLayer?.clip ? [featureLayer.clip] : []);

  const model: LoadedModel = {
    ref,
    layers,
    buildings,
    trees: treeList,
    stats,
    features,
    treeMeshes,
    get treePick() {
      return treePick;
    },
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
    complete: later.length === 0,
    rest: () => rest(),
    parts: () => (partsCache ??= buildingParts(features, buildings.length)),
  };
  let partsCache: BuildingParts | null = null;

  // the later layers: fetched when asked for, each joining the stack as soon as its own file is parsed
  let resting: Promise<void> | null = later.length ? null : Promise.resolve();
  const rest = () =>
    (resting ??= (async () => {
      const wantTrees = !treesFirst && later.some((i) => info.layers[i].id === "trees");
      const treesJson = wantTrees ? json<TreeInfo>("trees.json").then((t) => void treeList.push(...t)) : Promise.resolve();
      await Promise.all(
        later.map(async (li) => {
          const buf = await fetchEach([assetUrl(ref, info.layers[li].file)], () => {})[0];
          if (info.layers[li].id === "trees") await treesJson;
          const [y0, y1] = [layers[li].yMin, layers[li].yMax];
          await build(li, buf);
          bytes += buf.byteLength;
          model.bytes = bytes;
          // a header that was missing or off: open the stack around the layer's real height (the camera's fit, top,
          // stays as it was, so the view doesn't jump)
          if (Math.abs(layers[li].yMin - y0) > 0.5 || Math.abs(layers[li].yMax - y1) > 0.5) model.squash = stack().squash;
        }),
      );
      model.complete = true;
    })().catch((e) => {
      resting = null; // a failed download can be tried again
      throw e;
    }));
  return model;
}

/** glTF component types -> the divisor of a normalized (quantized) accessor. */
const NORM: Record<number, number> = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };

type GltfJson = {
  scene?: number;
  scenes?: { nodes?: number[] }[];
  nodes?: { mesh?: number; children?: number[]; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]; extensions?: Record<string, unknown> }[];
  meshes?: { primitives: { attributes: Record<string, number> }[] }[];
  accessors?: { min?: number[]; max?: number[]; normalized?: boolean; componentType: number }[];
};

type GltfFull = GltfJson & {
  materials?: { pbrMetallicRoughness?: { baseColorTexture?: { index: number; texCoord?: number; extensions?: unknown } } & Record<string, unknown> }[] & Record<string, unknown>[];
  textures?: { source?: number; sampler?: number; extensions?: unknown }[];
  images?: { bufferView?: number; mimeType?: string; uri?: string }[];
  samplers?: { magFilter?: number; minFilter?: number; wrapS?: number; wrapT?: number }[];
  bufferViews?: { byteOffset?: number; byteLength: number }[];
};
const FILTER: Record<number, THREE.MinificationTextureFilter> = {
  9728: THREE.NearestFilter,
  9729: THREE.LinearFilter,
  9984: THREE.NearestMipmapNearestFilter,
  9985: THREE.LinearMipmapNearestFilter,
  9986: THREE.NearestMipmapLinearFilter,
  9987: THREE.LinearMipmapLinearFilter,
};
const WRAP: Record<number, THREE.Wrapping> = { 33071: THREE.ClampToEdgeWrapping, 33648: THREE.MirroredRepeatWrapping, 10497: THREE.RepeatWrapping };

/**
 * A .glb whose only textures are plain base-colour images (the ground's photo) is parsed without them, so the layer
 * shows the moment its geometry is in instead of after the image decodes (100-500 ms for the ground's 2048 px JPEG);
 * the map joins its material as soon as it is decoded (it fades in with the layer anyway). Null for anything else.
 */
function deferMaps(buffer: ArrayBuffer): { glb: ArrayBuffer; maps: Map<number, Promise<THREE.Texture | null>> } | null {
  if (typeof createImageBitmap === "undefined" || buffer.byteLength < 20) return null;
  const dv = new DataView(buffer);
  if (dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(16, true) !== 0x4e4f534a) return null;
  const len = dv.getUint32(12, true);
  const j = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, len))) as GltfFull;
  if (!j.images?.length || !j.textures?.length || !j.materials || !j.bufferViews) return null;
  const plain = new Set(["name", "pbrMetallicRoughness", "doubleSided", "alphaMode", "alphaCutoff", "extras"]);
  const binStart = 20 + len + 8; // the BIN chunk's data
  const maps = new Map<number, Promise<THREE.Texture | null>>();
  for (const [mi, m] of j.materials.entries()) {
    if (Object.keys(m).some((k) => !plain.has(k))) return null; // other maps, extensions: leave it to the loader
    const pbr = m.pbrMetallicRoughness;
    if (pbr && ("metallicRoughnessTexture" in pbr || "extensions" in pbr)) return null;
    const ref = pbr?.baseColorTexture;
    if (!ref) continue;
    const tex = j.textures[ref.index];
    const img = tex ? j.images[tex.source ?? -1] : undefined;
    if (ref.texCoord || ref.extensions || !tex || tex.extensions || !img || img.uri || img.bufferView == null) return null;
    const view = j.bufferViews[img.bufferView];
    const bytes = new Uint8Array(buffer, binStart + (view.byteOffset ?? 0), view.byteLength);
    const sm = j.samplers?.[tex.sampler ?? -1] ?? {};
    maps.set(
      mi,
      createImageBitmap(new Blob([bytes], { type: img.mimeType ?? "image/jpeg" }), { premultiplyAlpha: "none", colorSpaceConversion: "none" }).then(
        (bitmap) => {
          const t = new THREE.Texture(bitmap);
          t.flipY = false;
          t.colorSpace = THREE.SRGBColorSpace;
          t.magFilter = sm.magFilter === 9728 ? THREE.NearestFilter : THREE.LinearFilter;
          t.minFilter = FILTER[sm.minFilter ?? 9987] ?? THREE.LinearMipmapLinearFilter;
          t.wrapS = WRAP[sm.wrapS ?? 10497] ?? THREE.RepeatWrapping;
          t.wrapT = WRAP[sm.wrapT ?? 10497] ?? THREE.RepeatWrapping;
          t.generateMipmaps = t.minFilter !== THREE.NearestFilter && t.minFilter !== THREE.LinearFilter;
          t.needsUpdate = true;
          return t;
        },
        () => null,
      ),
    );
    delete pbr!.baseColorTexture;
  }
  if (!maps.size) return null;
  delete j.textures;
  delete j.images;
  delete j.samplers;
  const text = new TextEncoder().encode(JSON.stringify(j));
  const padded = (text.length + 3) & ~3;
  const rest = new Uint8Array(buffer, 20 + len); // the BIN chunk, as it was
  const out = new Uint8Array(20 + padded + rest.length);
  const ov = new DataView(out.buffer);
  ov.setUint32(0, 0x46546c67, true);
  ov.setUint32(4, 2, true);
  ov.setUint32(8, out.length, true);
  ov.setUint32(12, padded, true);
  ov.setUint32(16, 0x4e4f534a, true);
  out.set(text, 20);
  out.fill(0x20, 20 + text.length, 20 + padded);
  out.set(rest, 20 + padded);
  return { glb: out.buffer, maps };
}

/** The lowest and highest y of a .glb, from its JSON header alone (the first few kB, asked for with a Range request):
 *  every POSITION accessor's bounds through its node transforms. Null when it cannot tell (instancing, no bounds). */
async function glbExtentY(url: string, bytes = 16384): Promise<[number, number] | null> {
  try {
    const res = await fetch(url, { headers: { Range: `bytes=0-${bytes - 1}` } });
    if (!res.ok || !res.body) return null;
    const reader = res.body.getReader();
    let buf = new Uint8Array(0);
    let need = 20;
    let len = -1;
    while (buf.length < need) {
      const { done, value } = await reader.read();
      if (done) break;
      const next = new Uint8Array(buf.length + value.length);
      next.set(buf);
      next.set(value, buf.length);
      buf = next;
      if (len < 0 && buf.length >= 20) {
        const dv = new DataView(buf.buffer);
        if (dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(16, true) !== 0x4e4f534a) break; // "glTF", then a JSON chunk
        len = dv.getUint32(12, true);
        need = 20 + len;
      }
    }
    reader.cancel().catch(() => {}); // a server that ignores Range sends the whole file: stop it here
    if (len >= 0 && buf.length < need && need > bytes && need <= 1 << 20) return glbExtentY(url, need); // a long header: ask again
    if (len < 0 || buf.length < need) return null;
    return extentY(JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + len))) as GltfJson);
  } catch {
    return null;
  }
}

function extentY(g: GltfJson): [number, number] | null {
  const roots = g.scenes?.[g.scene ?? 0]?.nodes;
  if (!roots || !g.nodes || !g.meshes || !g.accessors) return null;
  let lo = Infinity;
  let hi = -Infinity;
  const v = new THREE.Vector3();
  const visit = (ni: number, parent: THREE.Matrix4): boolean => {
    const n = g.nodes![ni];
    if (!n || n.extensions?.EXT_mesh_gpu_instancing) return false;
    const local = n.matrix
      ? new THREE.Matrix4().fromArray(n.matrix)
      : new THREE.Matrix4().compose(
          new THREE.Vector3().fromArray(n.translation ?? [0, 0, 0]),
          new THREE.Quaternion().fromArray(n.rotation ?? [0, 0, 0, 1]),
          new THREE.Vector3().fromArray(n.scale ?? [1, 1, 1]),
        );
    const world = parent.clone().multiply(local);
    if (n.mesh != null) {
      for (const p of g.meshes![n.mesh]?.primitives ?? []) {
        const a = g.accessors![p.attributes.POSITION];
        if (!a?.min || !a?.max) return false;
        const k = a.normalized ? 1 / (NORM[a.componentType] ?? 1) : 1;
        for (let c = 0; c < 8; c++) {
          v.set(c & 1 ? a.max[0] : a.min[0], c & 2 ? a.max[1] : a.min[1], c & 4 ? a.max[2] : a.min[2])
            .multiplyScalar(k)
            .applyMatrix4(world);
          lo = Math.min(lo, v.y);
          hi = Math.max(hi, v.y);
        }
      }
    }
    return (n.children ?? []).every((c) => visit(c, world));
  };
  const id = new THREE.Matrix4();
  if (!roots.every((r) => visit(r, id)) || !Number.isFinite(lo)) return null;
  return [lo, hi];
}

export { FEATURE_TEX_W };
