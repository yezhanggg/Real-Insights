// The flood tool's part of the 3D scene (inside the R3F canvas, model mode), on only while the Flood tool is open:
// - FEMA's flood zones: draped on the lidar ground in the box, and flat on a map sheet around it (the river is
//   west of the box), coloured by zone, the floodway hatched, with outlines and FEMA's base flood elevation lines;
// - the water of the chosen model (bathtub, river by HAND, rain ponding): the terrain mesh again, every vertex lifted
//   to its water surface where the ground is lower, shaded by depth, with walls where the water meets the box's
//   edges. The surface at each vertex comes from floodStore's waterGrid(), as the panel's and the probe's do;
// - an orange ring around every building the water reaches.
// It all rides in the ground layer's group, so it follows the explode lift. The water is modelled and illustrative
// (content/methods/flood-depth.md); the zones are FEMA's.
import { Html } from "@react-three/drei";
import { createPortal, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { useStore } from "../../state";
import type { LoadedModel } from "../load";
import {
  cellAt,
  DRAWN,
  type FloodData,
  FT_PER_M,
  type HandData,
  type HandGrid,
  buildingsBelow,
  buildingsWet,
  loadFlood,
  loadHand,
  RING_COLOR,
  specKey,
  useFlood,
  WATER,
  waterGrid,
  waterSpec,
  ZONE_STYLE,
} from "./floodStore";

const SHEET = "#ffffff";

/** A flat fill (draped or not) in one colour; the floodway gets diagonal hatching. */
function zoneMaterial(color: string, opacity: number, hatch: boolean) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity }, uHatch: { value: hatch ? 1 : 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uHatch;
      varying vec3 vPos;
      void main() {
        float a = uOpacity;
        if (uHatch > 0.5) {
          float t = (vPos.x + vPos.z) / 9.0;
          float f = abs(fract(t) - 0.5);
          float w = fwidth(t);
          a *= mix(0.45, 1.35, smoothstep(0.25 - w, 0.25 + w, f));
        }
        gl_FragColor = vec4(uColor, min(a, 0.95));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
}

/** The water: a copy of the terrain's geometry, each vertex lifted to its water surface (aSurf, model y) where the
 *  ground is lower. Dry vertices carry their own ground (depth 0), so the shore falls between them and the wet ones. */
function waterMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uShallow: { value: new THREE.Color(WATER.shallow) },
      uDeep: { value: new THREE.Color(WATER.deep) },
      uSky: { value: new THREE.Color("#eef4ff") },
    },
    vertexShader: /* glsl */ `
      attribute float aSurf;
      varying float vDepth;
      varying vec3 vWorld;
      void main() {
        vDepth = aSurf - position.y;
        vec3 p = vec3(position.x, max(position.y, aSurf), position.z);
        vec4 w = modelMatrix * vec4(p, 1.0);
        vWorld = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uSky;
      varying float vDepth;
      varying vec3 vWorld;
      void main() {
        float d = vDepth;
        if (d <= 0.01) discard;
        float t = 1.0 - exp(-d / 1.8);
        vec3 c = mix(uShallow, uDeep, t);
        // a faint line at every whole metre of depth, so depth reads from above
        float w = fwidth(d);
        float f = abs(fract(d + 0.5) - 0.5);
        c = mix(c, uDeep * 0.7, (1.0 - smoothstep(0.0, 1.2 * w, f)) * step(0.6, d) * 0.35);
        // the sky in the water at a glancing view
        vec3 v = normalize(cameraPosition - vWorld);
        c = mix(c, uSky, pow(1.0 - clamp(v.y, 0.0, 1.0), 4.0) * 0.45);
        float a = mix(0.5, 0.86, t) * smoothstep(0.0, 0.12, d);
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

/** Polylines [x, y, z, ...] -> segment pairs for LineSegmentsGeometry. */
function segments(lines: number[][], y?: number): number[] {
  const out: number[] = [];
  for (const l of lines)
    for (let i = 0; i + 5 < l.length; i += 3) out.push(l[i], y ?? l[i + 1], l[i + 2], l[i + 3], y ?? l[i + 4], l[i + 5]);
  return out;
}

/** Clip a segment to the square |x|, |z| <= h (Liang-Barsky); null when it is outside. */
function clipSeg(x0: number, z0: number, x1: number, z1: number, h: number): [number, number, number, number] | null {
  let t0 = 0;
  let t1 = 1;
  const dx = x1 - x0;
  const dz = z1 - z0;
  for (const [p, q] of [
    [-dx, x0 + h],
    [dx, h - x0],
    [-dz, z0 + h],
    [dz, h - z0],
  ]) {
    if (p === 0) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
      if (t0 > t1) return null;
    }
  }
  return [x0 + t0 * dx, z0 + t0 * dz, x0 + t1 * dx, z0 + t1 * dz];
}

function lineMesh(pos: number[], color: string, width: number, opacity = 1) {
  const g = new LineSegmentsGeometry();
  g.setPositions(pos);
  const m = new LineMaterial({ color: new THREE.Color(color).getHex(), linewidth: width, transparent: opacity < 1, opacity, depthWrite: false });
  const l = new LineSegments2(g, m);
  l.frustumCulled = false;
  return l;
}

/** The terrain mesh of the ground layer (by name, else the one with the most vertices). */
function terrainOf(model: LoadedModel): THREE.Mesh | null {
  const ground = model.layers.find((l) => l.info.id === "ground");
  const meshes = (ground?.meshes ?? []).filter((m) => m.isMesh);
  return meshes.find((m) => /terrain/i.test(m.name)) ?? meshes.sort((a, b) => b.geometry.attributes.position.count - a.geometry.attributes.position.count)[0] ?? null;
}

/** The terrain's vertices along the box's four edges, in order: the water's walls stand on them. */
function edgeProfiles(terrain: THREE.Mesh, half: number): number[][] {
  const p = terrain.geometry.attributes.position;
  const sides: [number, number][][] = [[], [], [], []]; // north (z = -h), east (x = h), south (z = h), west (x = -h)
  const eps = 0.05;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    if (Math.abs(z + half) < eps) sides[0].push([x, y]);
    if (Math.abs(x - half) < eps) sides[1].push([z, y]);
    if (Math.abs(z - half) < eps) sides[2].push([x, y]);
    if (Math.abs(x + half) < eps) sides[3].push([z, y]);
  }
  return sides.map((s, k) => {
    s.sort((a, b) => a[0] - b[0]);
    const out: number[] = [];
    for (const [t, y] of s) {
      if (k === 0) out.push(t, y, -half);
      else if (k === 1) out.push(half, y, t);
      else if (k === 2) out.push(t, y, half);
      else out.push(-half, y, t);
    }
    return out;
  });
}

type Built = {
  root: THREE.Group;
  zones: THREE.Group; // in the box, draped
  map: THREE.Group; // the flat map sheet around the box, with the zones and BFE lines on it
  water: THREE.Group;
  waterMat: THREE.ShaderMaterial;
  waterGeo: THREE.BufferGeometry | null;
  vertY: Float32Array; // the ground y at each water vertex
  vertXZ: Float32Array; // x, z of each water vertex
  walls: THREE.Mesh | null;
  wallBase: Float32Array; // the ground y at each wall vertex pair
  wallXZ: Float32Array; // x, z of each wall vertex pair
  rings: LineSegments2;
  ringsOn: boolean; // any building under the water
  dispose: () => void;
};

function build(model: LoadedModel, d: FloodData): Built {
  const half = d.frame.size_m / 2;
  const root = new THREE.Group();
  root.name = "flood";
  root.visible = false;
  const zones = new THREE.Group();
  const map = new THREE.Group();
  const water = new THREE.Group();
  root.add(map, zones, water);
  const owned: { dispose: () => void }[] = [];

  // the map sheet around the box: a white square ring under the zones outside the box
  const M = half + d.frame.margin_m;
  const shape = new THREE.Shape([new THREE.Vector2(-M, -M), new THREE.Vector2(M, -M), new THREE.Vector2(M, M), new THREE.Vector2(-M, M)]);
  shape.holes.push(new THREE.Path([new THREE.Vector2(-half, -half), new THREE.Vector2(-half, half), new THREE.Vector2(half, half), new THREE.Vector2(half, -half)]));
  const sheetGeo = new THREE.ShapeGeometry(shape);
  sheetGeo.rotateX(Math.PI / 2); // shape y -> model z
  const sheetMat = new THREE.MeshBasicMaterial({ color: SHEET, transparent: true, opacity: 0.82, depthWrite: false, side: THREE.DoubleSide });
  const sheet = new THREE.Mesh(sheetGeo, sheetMat);
  sheet.position.y = -0.06;
  sheet.renderOrder = 1;
  map.add(sheet);
  const edge = lineMesh(
    [-M, 0, -M, M, 0, -M, M, 0, -M, M, 0, M, M, 0, M, -M, 0, M, -M, 0, M, -M, 0, -M],
    "#cfc9de",
    1,
  );
  edge.renderOrder = 2;
  map.add(edge);
  owned.push(sheetGeo, sheetMat, edge.geometry, edge.material);

  // the zones, worst on top
  for (const c of [...DRAWN].reverse()) {
    const g = d.classes[c];
    if (!g) continue;
    const st = ZONE_STYLE[c];
    for (const [part, into] of [
      [g.outside, map],
      [g.inside, zones],
    ] as const) {
      if (!part || !part.idx.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(part.pos, 3));
      geo.setIndex(part.idx);
      const mat = zoneMaterial(st.fill, st.opacity, !!st.hatch);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.renderOrder = 2;
      mesh.frustumCulled = false;
      into.add(mesh);
      owned.push(geo, mat);
    }
    // outlines: draped ones (in the box) stand above y = 0; the map's lie flat on it
    const inBox = (g.lines ?? []).filter((l) => l.length >= 3 && l[1] !== 0);
    const flat = (g.lines ?? []).filter((l) => l.length >= 3 && l[1] === 0);
    for (const [lines, into] of [
      [inBox, zones],
      [flat, map],
    ] as const) {
      if (!lines.length) continue;
      const l = lineMesh(segments(lines), st.line, c === "x02" ? 1.6 : 1.4, 0.9);
      l.renderOrder = 3;
      into.add(l);
      owned.push(l.geometry, l.material);
    }
  }

  // FEMA's base flood elevation lines on the map sheet
  const bfePos: number[] = [];
  for (const b of d.bfe) {
    for (let i = 0; i + 3 < b.line.length; i += 2) {
      const c = clipSeg(b.line[i], b.line[i + 1], b.line[i + 2], b.line[i + 3], M);
      if (c) bfePos.push(c[0], 0.08, c[1], c[2], 0.08, c[3]);
    }
  }
  if (bfePos.length) {
    const l = lineMesh(bfePos, "#0f2f6b", 1.5, 0.9);
    l.renderOrder = 3;
    map.add(l);
    owned.push(l.geometry, l.material);
  }

  // the water: a copy of the terrain geometry with its own surface attribute, lifted in the shader
  const waterMat = waterMaterial();
  const terrain = terrainOf(model);
  let waterGeo: THREE.BufferGeometry | null = null;
  let vertY = new Float32Array(0);
  let vertXZ = new Float32Array(0);
  if (terrain) {
    const tp = terrain.geometry.attributes.position;
    waterGeo = new THREE.BufferGeometry();
    waterGeo.setAttribute("position", tp.clone());
    if (terrain.geometry.index) waterGeo.setIndex(terrain.geometry.index.clone());
    vertY = new Float32Array(tp.count);
    vertXZ = new Float32Array(tp.count * 2);
    for (let i = 0; i < tp.count; i++) {
      vertY[i] = tp.getY(i);
      vertXZ[2 * i] = tp.getX(i);
      vertXZ[2 * i + 1] = tp.getZ(i);
    }
    waterGeo.setAttribute("aSurf", new THREE.BufferAttribute(new Float32Array(tp.count).fill(-1e4), 1));
    owned.push(waterGeo);
    const w = new THREE.Mesh(waterGeo, waterMat);
    w.frustumCulled = false;
    w.renderOrder = 4;
    w.raycast = () => {};
    water.add(w);
  }
  owned.push(waterMat);

  // its walls on the box's edges: a quad strip per edge from the ground up to the water
  let walls: THREE.Mesh | null = null;
  let wallBase = new Float32Array(0);
  let wallXZ = new Float32Array(0);
  if (terrain) {
    const prof = edgeProfiles(terrain, half);
    const pos: number[] = [];
    const idx: number[] = [];
    const base: number[] = [];
    const xz: number[] = [];
    for (const e of prof) {
      const n = e.length / 3;
      const start = pos.length / 3;
      for (let k = 0; k < n; k++) {
        const [x, y, z] = [e[3 * k], e[3 * k + 1], e[3 * k + 2]];
        pos.push(x, y, z, x, y, z);
        base.push(y);
        xz.push(x, z);
        if (k > 0) {
          const a = start + 2 * (k - 1);
          const b = start + 2 * k;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    }
    if (idx.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(WATER.deep), transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
      walls = new THREE.Mesh(geo, mat);
      walls.frustumCulled = false;
      walls.renderOrder = 4;
      water.add(walls);
      wallBase = new Float32Array(base);
      wallXZ = new Float32Array(xz);
      owned.push(geo, mat);
    }
  }

  // the rings around flooded buildings: rebuilt when the set changes
  const rings = lineMesh([0, 0, 0, 0, 0, 0], RING_COLOR, 2.4, 0.98); // transparent, so it draws after the water
  rings.renderOrder = 6;
  rings.visible = false;
  root.add(rings);
  owned.push(rings.material, { dispose: () => rings.geometry.dispose() });

  return {
    root,
    zones,
    map,
    water,
    waterMat,
    waterGeo,
    vertY,
    vertXZ,
    walls,
    wallBase,
    wallXZ,
    rings,
    ringsOn: false,
    dispose: () => owned.forEach((o) => o.dispose()),
  };
}

/** Lift the water and its walls to the model's surface: one level everywhere for the bathtub, else the store's grid
 *  (vertices on the terrain lattice look up their cell). Dry vertices keep their ground: depth 0. */
function applyWater(b: Built, d: FloodData, h: HandData | null, g: HandGrid | null, spec: NonNullable<ReturnType<typeof waterSpec>>) {
  const gmin = d.frame.ground_min_m;
  const flat = spec.level - gmin;
  const surf = h && g ? waterGrid(spec, h, g).surf : null;
  const at = (x: number, z: number, ground: number) => {
    if (!surf || !g) return flat;
    const c = cellAt(g, x, z);
    const s = c < 0 ? Number.NaN : surf[c];
    return Number.isNaN(s) ? ground : Math.max(ground - 0.5, s - gmin);
  };
  if (b.waterGeo) {
    const a = b.waterGeo.attributes.aSurf as THREE.BufferAttribute;
    const arr = a.array as Float32Array;
    for (let i = 0; i < arr.length; i++) arr[i] = at(b.vertXZ[2 * i], b.vertXZ[2 * i + 1], b.vertY[i]);
    a.needsUpdate = true;
  }
  if (b.walls) {
    const p = b.walls.geometry.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < b.wallBase.length; k++) p.setY(2 * k + 1, Math.max(b.wallBase[k], at(b.wallXZ[2 * k], b.wallXZ[2 * k + 1], b.wallBase[k])));
    p.needsUpdate = true;
  }
}

export function FloodTool({ model }: { model: LoadedModel; size: number }) {
  const tool = useStore((s) => s.tool);
  const data = useFlood((s) => s.data);
  const ground = model.layers.find((l) => l.info.id === "ground") ?? model.layers[0];

  // the buildings' names for the panel's list; flood.json once the tool is first opened
  useEffect(() => {
    useFlood.getState().set({ names: model.buildings });
  }, [model]);
  useEffect(() => {
    if (tool !== "flood") return;
    void loadFlood(model.ref.base);
    void loadHand(model.ref.base);
  }, [tool, model]);

  const built = useMemo(() => (data && data.site === model.ref.info.site ? build(model, data) : null), [model, data]);
  useEffect(() => {
    if (!built) return;
    ground.group.add(built.root);
    return () => {
      ground.group.remove(built.root);
      built.dispose();
    };
  }, [built, ground]);

  // the rings: the buildings the water reaches, rebuilt only when that set changes
  useEffect(() => {
    if (!built || !data) return;
    const byIndex = new Map(data.buildings.map((b) => [b.i, b]));
    let shown = "";
    const fit = () => {
      const f = useFlood.getState();
      const w = waterSpec(f);
      const wet = !w ? [] : w.mode === "bathtub" || !f.hand || !f.grid ? buildingsBelow(data, w.level) : buildingsWet(w, f.hand, f.grid);
      const ids = wet.map(([i]) => i).sort((a, b) => a - b);
      const sig = ids.join(",");
      if (sig === shown) return;
      shown = sig;
      const pos: number[] = [];
      for (const i of ids) {
        const b = byIndex.get(i);
        if (b) pos.push(...segments(b.ring));
      }
      built.ringsOn = pos.length > 0;
      if (!pos.length) return;
      // a new geometry each time: an instanced geometry keeps the instance count of its first draw
      const g = new LineSegmentsGeometry();
      g.setPositions(pos);
      built.rings.geometry.dispose();
      built.rings.geometry = g;
    };
    fit();
    return useFlood.subscribe(fit);
  }, [built, data]);

  const drawn = useRef("");
  useEffect(() => {
    drawn.current = "";
  }, [built]);
  const [labels, setLabels] = useState(false);
  const [mapShown, setMapShown] = useState(false);
  useFrame(() => {
    if (!built || !data) return;
    const s = useStore.getState();
    const f = useFlood.getState();
    const on = s.tool === "flood" && s.mode === "model" && s.modelIn > 0.5 && !s.real;
    built.root.visible = on;
    if (on !== labels) setLabels(on);
    if (!on) return;
    built.zones.visible = f.zones;
    // the map around the box lies at the ground's level: only while the stack is together
    const mapOn = f.zones && s.explode < 0.05;
    built.map.visible = mapOn;
    if (mapOn !== mapShown) setMapShown(mapOn);
    const spec = waterSpec(f);
    built.water.visible = f.water && spec != null;
    if (!spec) return;
    const key = specKey(spec);
    if (key !== drawn.current) {
      drawn.current = key;
      applyWater(built, data, spec.mode === "bathtub" ? null : f.hand, spec.mode === "bathtub" ? null : f.grid, spec);
    }
    built.rings.visible = built.ringsOn && f.water;
  });

  // a tag on each base flood elevation line that crosses the map sheet
  const tags = useMemo(() => {
    if (!data) return [];
    const M = data.frame.size_m / 2 + data.frame.margin_m;
    const out: { key: string; at: [number, number, number]; text: string }[] = [];
    const seen = new Set<string>();
    for (const b of data.bfe) {
      const pts: [number, number][] = [];
      for (let i = 0; i + 3 < b.line.length; i += 2) {
        const c = clipSeg(b.line[i], b.line[i + 1], b.line[i + 2], b.line[i + 3], M);
        if (c) pts.push([(c[0] + c[2]) / 2, (c[1] + c[3]) / 2]);
      }
      if (!pts.length) continue;
      const [x, z] = pts[Math.floor(pts.length / 2)];
      const key = `${b.elev_ft}-${Math.round(x / 60)}-${Math.round(z / 60)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ key, at: [x, 0.5, z], text: `1% BFE ${(b.elev_m * FT_PER_M).toFixed(1)} ft` });
    }
    return out;
  }, [data]);

  if (!built || !labels || !mapShown || !tags.length) return null;
  return createPortal(
    <>
      {tags.map((t) => (
        <Html key={t.key} position={t.at} center zIndexRange={[12, 0]} style={{ pointerEvents: "none" }}>
          <span
            style={{
              display: "inline-block",
              padding: "1px 6px",
              borderRadius: 999,
              background: "rgb(255 255 255 / 0.9)",
              boxShadow: "0 0 0 1px #bfdbfe",
              color: "#1e3a8a",
              font: "600 10.5px/1.5 'DM Sans', system-ui, sans-serif",
              whiteSpace: "nowrap",
            }}
          >
            {t.text}
          </span>
        </Html>
      ))}
    </>,
    built.root,
  );
}
