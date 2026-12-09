import { Line } from "@react-three/drei";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import type { Data } from "../data";
import { LAYER_KEYS, useStore } from "../state";

const MARGIN = 18; // m between the map edge and its frame

export function layerShare(data: Data, i: number, source: "model" | "city"): number | null {
  const st = data.meta.stats;
  if (i === 0) return null;
  if (i === 6) return st.disagreement.all;
  const key = data.meta.classes[i - 1];
  return (source === "city" ? st.class_share_city : st.class_share_model)[key];
}

export function layerName(data: Data, i: number): string {
  if (i === 0) return "Base plate";
  if (i === 6) return "Disagreement";
  return data.meta.layers[i - 1].label;
}

/** The terrain with the NAIP photo on it: layer 00. It flattens as the stack explodes. */
export function BasePlate({ data }: { data: Data }) {
  const tex = useLoader(THREE.TextureLoader, data.photoUrl);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const group = useRef<THREE.Group>(null);
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  const geo = useMemo(() => {
    const { cols, rows, cell_m } = data.meta.terrain;
    const g = new THREE.PlaneGeometry((cols - 1) * cell_m, (rows - 1) * cell_m, cols - 1, rows - 1);
    g.rotateX(-Math.PI / 2);
    g.translate((cols * cell_m) / 2, 0, (rows * cell_m) / 2);
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) pos.setY(i, data.terrain[i] - 0.4);
    g.computeVertexNormals();
    return g;
  }, [data]);
  useEffect(() => () => geo.dispose(), [geo]);
  useFrame(() => {
    const s = useStore.getState();
    const g = group.current;
    if (!g) return;
    g.scale.y = 1 + (data.meta.explode.terrain_exploded - 1) * s.explode;
    g.visible = s.visible[0] && s.out < 0.999;
    const m = mat.current;
    if (m) {
      // the photo fades with a site switch, a little ahead of the pixels
      m.opacity = 1 - Math.min(1, s.out * 1.4);
      m.transparent = m.opacity < 1;
      m.depthWrite = m.opacity > 0.5;
    }
  });
  return (
    <group ref={group}>
      <mesh geometry={geo} receiveShadow>
        <meshStandardMaterial ref={mat} map={tex} roughness={0.95} />
      </mesh>
    </group>
  );
}

/** Thin frames per layer, leader lines at the corners, and the layer labels: the drawing language. */
export function Frames({ data }: { data: Data }) {
  const size = data.meta.grid.cols * data.meta.grid.voxel_m;
  const gap = data.meta.explode.gap_m;
  const k = data.meta.explode.terrain_exploded;
  const levels = useRef<(THREE.Group | null)[]>([]);
  const leaders = useRef<THREE.Group>(null);
  const lo = -MARGIN;
  const hi = size + MARGIN;
  const rect = useMemo(
    () => [new THREE.Vector3(lo, 0, lo), new THREE.Vector3(hi, 0, lo), new THREE.Vector3(hi, 0, hi), new THREE.Vector3(lo, 0, hi), new THREE.Vector3(lo, 0, lo)],
    [lo, hi],
  );
  const relief = 150 * k; // top of a flattened slab
  const { camera, size: view } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const s = useStore.getState();
    const e = s.explode;
    levels.current.forEach((g, i) => {
      if (!g) return;
      g.position.y = i * gap * e;
      g.visible = e > 0.04 && s.visible[i] && s.out < 0.15;
      // the label sits at the frame's north-west corner (screen right in the default view)
      const el = document.getElementById(`tag-${i}`);
      if (el) placeAt(el, v.set(lo, i * gap * e, lo), camera, view);
    });
    if (leaders.current) {
      leaders.current.scale.y = Math.max(6 * gap * e + relief * e, 0.001);
      leaders.current.visible = e > 0.04 && s.out < 0.15;
    }
  });

  const corners: [number, number][] = [
    [lo, lo],
    [hi, lo],
    [hi, hi],
    [lo, hi],
  ];
  return (
    <group>
      {LAYER_KEYS.map((key, i) => (
        <group key={key} ref={(g) => void (levels.current[i] = g)}>
          <Line points={rect} color={i === 6 ? data.meta.disagree.core : "#a78bfa"} lineWidth={1} transparent opacity={0.75} />
        </group>
      ))}
      <group ref={leaders}>
        {corners.map(([x, z]) => (
          <Line key={`${x}${z}`} points={[new THREE.Vector3(x, 0, z), new THREE.Vector3(x, 1, z)]} color="#a78bfa" lineWidth={1} dashed dashSize={0.012} gapSize={0.008} transparent opacity={0.6} />
        ))}
      </group>
    </group>
  );
}

/** Screen position of a world point, written straight to a label's transform (no React render). */
export function placeAt(el: HTMLElement, p: THREE.Vector3, camera: THREE.Camera, view: { width: number; height: number }) {
  p.project(camera);
  el.style.transform = `translate(${(((p.x + 1) / 2) * view.width).toFixed(1)}px, ${(((1 - p.y) / 2) * view.height).toFixed(1)}px)`;
}

/** Landmarks traced on the photo (the Incline, Grandview Avenue), drawn on the base plate. */
export function Landmarks({ data }: { data: Data }) {
  const group = useRef<THREE.Group>(null);
  const { camera, size: view } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);
  const lines = useMemo(
    () => Object.entries(data.meta.landmarks).map(([name, pts]) => ({ name, pts: pts.map(([x, y, z]) => new THREE.Vector3(x, y + 1.5, z)) })),
    [data],
  );
  useFrame(() => {
    const s = useStore.getState();
    if (!group.current) return;
    const k = 1 + (data.meta.explode.terrain_exploded - 1) * s.explode;
    group.current.scale.y = k;
    group.current.visible = s.visible[0] && s.explode > 0.85 && s.out < 0.15;
    lines.forEach(({ pts }, i) => {
      const el = document.getElementById(`landmark-${i}`);
      const m = pts[Math.floor(pts.length / 2)];
      if (el) placeAt(el, v.set(m.x, m.y * k, m.z), camera, view);
    });
  });
  return (
    <group ref={group}>
      {lines.map(({ name, pts }) => (
        <group key={name}>
          <Line points={pts} color="#ffffff" lineWidth={2.5} />
        </group>
      ))}
    </group>
  );
}

/** The DOM labels the scene positions each frame: layer tags and landmark names. */
export function Labels({ data }: { data: Data }) {
  const e = useStore((s) => (s.explode > 0.85 ? 2 : s.explode > 0.3 ? 1 : 0));
  const visible = useStore((s) => s.visible);
  const camera = useStore((s) => s.camera);
  const source = useStore((s) => s.source);
  const gone = useStore((s) => s.out > 0.15); // a site switch is under way
  const tags = (camera === "iso" || camera === "section") && !gone;
  const date = data.meta.stats.dates.naip?.slice(0, 4);
  return (
    <div className="labels" aria-hidden="true">
      {visible.map((on, i) => {
        const share = layerShare(data, i, source);
        return (
          <div key={i} id={`tag-${i}`} className="anchor">
            <div className={"tag fade" + (i === 6 ? " tag-hot" : "") + (tags && on && e >= 1 ? " on" : "")}>
              <span className="tag-n">{String(i).padStart(2, "0")}</span>
              <span className="tag-name">{layerName(data, i)}</span>
              <span className="tag-share">{share == null ? `NAIP ${date}` : `${(share * 100).toFixed(1)}%`}</span>
            </div>
          </div>
        );
      })}
      {Object.keys(data.meta.landmarks).map((name, i) => (
        <div key={name} id={`landmark-${i}`} className="anchor">
          <div className={"landmark fade" + (visible[0] && e === 2 && camera !== "section" && !gone ? " on" : "")}>{name}</div>
        </div>
      ))}
    </div>
  );
}
