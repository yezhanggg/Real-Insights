import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import CustomShaderMaterial from "three-custom-shader-material/vanilla";
import type { Meta, Voxels as VoxelData } from "../data";
import { useStore } from "../state";
import { voxelFragment, voxelVertex } from "./shaders";

/** A unit box with its base on y = 0 and no bottom face (never seen; 20 vertices, not 24). */
function columnGeometry(): THREE.BufferGeometry {
  const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const idx = box.getIndex()!.array;
  const keep: number[] = [];
  for (const g of box.groups) if (g.materialIndex !== 3) for (let i = g.start; i < g.start + g.count; i++) keep.push(idx[i]);
  box.setIndex(keep);
  box.clearGroups();
  box.deleteAttribute("uv");
  return box;
}

/** A unit quad facing +z, turned to face the camera in the shader and cut to a round dot. */
function dotGeometry(): THREE.BufferGeometry {
  const q = new THREE.PlaneGeometry(1, 1);
  q.deleteAttribute("uv");
  return q;
}

const COLOR_MODE = { palette: 0, true: 1, false: 2 } as const;

export function makeUniforms(meta: Meta) {
  const palette = meta.layers.flatMap((l) => l.palette.map((h) => new THREE.Color(h)));
  return {
    uExplode: { value: 0 },
    uGap: { value: meta.explode.gap_m },
    uTerrainK: { value: meta.explode.terrain_exploded },
    uDissolve: { value: 60 },
    uTime: { value: 0 },
    uV: { value: meta.grid.voxel_m },
    uFlat: { value: meta.explode.flat_height_m },
    uJitterH: { value: meta.jitter.height_m },
    uJitterB: { value: meta.jitter.brightness },
    uSource: { value: 0 },
    uJitter: { value: 1 },
    uColorMode: { value: 0 },
    uGhost: { value: 0 },
    uDots: { value: 1 },
    uPx: { value: 1 },
    uOut: { value: 0 },
    uSquash: { value: 0 },
    uVisible: { value: [1, 1, 1, 1, 1, 1, 1] },
    uPalette: { value: palette },
    uCore: { value: new THREE.Color(meta.disagree.core) },
    uEdge: { value: new THREE.Color(meta.disagree.edge) },
  };
}

export function VoxelMesh({ data, meta, squash = 0, ghost = false }: { data: VoxelData; meta: Meta; squash?: number; ghost?: boolean }) {
  const shape = useStore((s) => s.shape);
  const { mesh, uniforms } = useMemo(() => {
    const base = shape === "dots" ? dotGeometry() : columnGeometry();
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = base.index;
    geo.setAttribute("position", base.getAttribute("position"));
    geo.setAttribute("normal", base.getAttribute("normal"));
    geo.setAttribute("aCell", new THREE.InstancedBufferAttribute(data.cell, 2));
    geo.setAttribute("aGH", new THREE.InstancedBufferAttribute(data.gh, 4));
    geo.setAttribute("aClass", new THREE.InstancedBufferAttribute(data.klass, 4));
    geo.setAttribute("aColor", new THREE.InstancedBufferAttribute(data.color, 4, true));
    geo.setAttribute("aMisc", new THREE.InstancedBufferAttribute(data.misc, 4));
    geo.instanceCount = data.n;
    const uniforms = makeUniforms(meta);
    uniforms.uGhost.value = ghost ? 1 : 0;
    uniforms.uSquash.value = squash;
    uniforms.uDots.value = shape === "dots" ? 1 : 0;
    const mat = new CustomShaderMaterial({
      baseMaterial: THREE.MeshStandardMaterial,
      vertexShader: voxelVertex,
      fragmentShader: voxelFragment,
      uniforms,
      roughness: 0.82,
      metalness: 0,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false; // positions are made in the shader
    return { mesh, uniforms };
  }, [data, meta, ghost, shape, squash]);

  // a site switch or a shape change builds a new mesh: free the old one's buffers and program
  useEffect(
    () => () => {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    },
    [mesh],
  );

  useFrame(({ camera, size }, dt) => {
    const s = useStore.getState();
    if (camera instanceof THREE.OrthographicCamera) uniforms.uPx.value = (camera.right - camera.left) / camera.zoom / size.width;
    uniforms.uExplode.value = s.explode;
    uniforms.uDissolve.value = s.dissolve;
    uniforms.uOut.value = s.out;
    mesh.visible = s.out < 0.999; // gone (a site switch, or Model mode): skip 300k instances
    uniforms.uTime.value += dt;
    uniforms.uSource.value = s.source === "city" ? 1 : 0;
    uniforms.uJitter.value = s.jitter ? 1 : 0;
    uniforms.uColorMode.value = COLOR_MODE[s.color];
    for (let i = 0; i < 7; i++) uniforms.uVisible.value[i] = s.visible[i] ? 1 : 0;
  });

  return <primitive object={mesh} />;
}
