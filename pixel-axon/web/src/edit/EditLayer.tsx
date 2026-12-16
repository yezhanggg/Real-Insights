// Knock down and rebuild inside the 3D scene (workstream D). Mounted by ModelTools for the open model; draws in the
// buildings layer (so it rides with it) whatever the scenario's op list says:
//  - buildings taken down sink into their footprint (uFeatState through featureState.ts, eased over a second, with a
//    puff of dust) and leave the drawing, the shadows and the picking; a cleared lot covers the old roof in the photo
//  - proposal massings (massing.ts): pale clay, violet hatch, floor lines, a "Proposal" tag; they cast shadows
//  - street changes painted on the street's polygon, sent to the traffic layer when it is there
//  - the outline being drawn, the street being picked, the shadow change on the ground (impact.ts)
// It also keeps the shadow engine (sun tool) on the same scenario, the scenario in the address (?sc=), and the keys:
// Cmd/Ctrl+Z undo, Shift+Cmd/Ctrl+Z or Ctrl+Y redo, hold B to see the model as built, Esc and Enter while drawing.
import { Html, Line } from "@react-three/drei";
import { createPortal, useFrame, useThree } from "@react-three/fiber";
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { prefersReducedMotion, useStore } from "../state";
import { invalidateShadows } from "../model/ModelScene";
import { wake } from "../scene/frameloop";
import { setFeatureState } from "../model/featureState";
import type { LoadedModel } from "../model/load";
import { shadowEngine, whenShadowEngine } from "../model/tools/shadowEngine";
import "./edit.css";
import { distTo, type P2 } from "./geom";
import { applyNetworkPatch, flyTo } from "./hooks";
import { type BuildNumbers, buildNumbers, cancelShadowImpact, DiffOverlay, diffTarget, runShadowImpact } from "./impact";
import { loadDetail, type ZoningRule } from "../model/detail";
import { groundSampler, loadLots, poly2, type Street } from "./lots";
import { baseOf, type Massing, massing, patchGeometry, proposalMaterial, tagAt } from "./massing";
import { type StreetOp, world } from "./ops";
import { finishDraft, loadOps, redo, undo, useEdit } from "./scenarioStore";
import { ScenarioPill } from "./ui/ScenarioResults";
import { decodeOps, urlScenario, writeUrl } from "./url";

const COLLAPSE_S = 1.0;
const RISE_S = 0.6;
const FADE_S = 0.3; // the before/after toggle

export function EditLayer({ model, size }: { model: LoadedModel; size: number }) {
  const tool = useStore((s) => s.tool);
  const ops = useEdit((s) => s.ops);
  const view = useEdit((s) => s.view);
  const lots = useEdit((s) => s.lots);
  const nOps = ops.length;

  const { gl } = useThree();
  useEffect(() => {
    useEdit.getState().set({ model, lots: null, lotsStatus: "idle", runShadow: () => void runShadowImpact(gl) });
    return () => {
      if (useEdit.getState().model === model) useEdit.getState().set({ model: null, runShadow: null });
    };
  }, [model, gl]);

  // a scenario in the address opens with the model
  useEffect(() => {
    const sc = urlScenario();
    if (!sc) return;
    let live = true;
    void decodeOps(sc, model.buildings.length).then((o) => {
      if (live && o.length) loadOps(o);
    });
    return () => {
      live = false;
    };
  }, [model]);

  // lots.json when the tool opens or a scenario needs it
  useEffect(() => {
    if (tool !== "edit" && !nOps) return;
    const st = useEdit.getState();
    if (st.lotsStatus === "loading" || st.lotsStatus === "ready") return;
    st.set({ lotsStatus: "loading" });
    loadLots(model).then(
      (d) => useEdit.getState().set({ lots: d, lotsStatus: "ready" }),
      () => useEdit.getState().set({ lotsStatus: "error" }),
    );
  }, [tool, nOps, model]);

  // the scenario in the address, as it changes
  useEffect(() => {
    let t = 0;
    const unsub = useEdit.subscribe((s, p) => {
      if (s.ops === p.ops) return;
      clearTimeout(t);
      t = window.setTimeout(() => void writeUrl(useEdit.getState().ops), 400);
      cancelShadowImpact();
    });
    return () => {
      unsub();
      clearTimeout(t);
    };
  }, []);

  // keys
  useEffect(() => {
    const typing = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
    };
    const down = (e: KeyboardEvent) => {
      const s = useStore.getState();
      const ed = useEdit.getState();
      if (typing(e)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (s.tool === "edit" && mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (s.tool === "edit" && mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if ((e.key === "b" || e.key === "B") && !mod && !e.repeat && ed.ops.length) {
        ed.set({ view: "before" });
        heldB = true;
        return;
      }
      if (s.tool !== "edit") return;
      if (e.key === "Escape" && ed.mode !== "select") ed.set({ mode: "select", draft: [], selStreet: null });
      if (e.key === "Backspace" && ed.mode === "draw" && ed.draft.length) {
        e.preventDefault();
        ed.set({ draft: ed.draft.slice(0, -1) });
      }
      if (e.key === "Enter" && ed.mode === "draw") {
        e.preventDefault(); // not also a click on the focused button
        finishDraft();
      }
    };
    let heldB = false;
    const up = (e: KeyboardEvent) => {
      if ((e.key === "b" || e.key === "B") && heldB) {
        heldB = false;
        useEdit.getState().set({ view: "after" });
      }
    };
    const blur = () => {
      if (heldB) {
        heldB = false;
        useEdit.getState().set({ view: "after" });
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);

  // clicks on the ground while drawing an outline or picking a street (the probe's ground point)
  useEffect(
    () =>
      useStore.subscribe((s, p) => {
        if (!s.probe || s.probe === p.probe || s.tool !== "edit") return;
        const ed = useEdit.getState();
        if (ed.mode === "draw") {
          ed.set({ draft: [...ed.draft, s.probe] });
          s.set({ probe: null });
        } else if (ed.mode === "street") {
          const st = nearestStreet(ed.lots?.streets ?? [], [s.probe.x, -s.probe.z]);
          ed.set({ selStreet: st ? { src: st.src, id: st.id } : null });
          s.set({ probe: null });
        }
      }),
    [],
  );
  // leaving the tool ends a drawing
  useEffect(() => {
    if (tool !== "edit") useEdit.getState().set({ mode: "select", draft: [], selStreet: null });
  }, [tool]);

  // the stage pill, over the canvas (a DOM root of its own: this component lives in the 3D scene)
  useEffect(() => {
    const host = gl.domElement.closest(".stage") ?? gl.domElement.parentElement?.parentElement ?? gl.domElement.parentElement;
    if (!host) return;
    const el = document.createElement("div");
    el.className = "edit-layer-dom";
    host.appendChild(el);
    const root = createRoot(el);
    root.render(<ScenarioPill />);
    return () => {
      root.unmount();
      el.remove();
    };
  }, [gl]);

  const layer = model.layers.find((l) => l.kind === "feature");
  if (!layer) return null;
  return createPortal(<EditScene model={model} size={size} lots={lots} ops={ops} view={view} />, layer.group);
}

function nearestStreet(streets: Street[], p: P2): Street | null {
  let best: Street | null = null;
  let bd = 12; // m: a click this close to a street's pavement picks it
  for (const s of streets) {
    for (const r of s.poly) {
      const d = distTo(p, poly2(r));
      if (d < bd) {
        bd = d;
        best = s;
      }
      if (d === 0) return s;
    }
  }
  return best;
}

type Anim = { from: number; to: number; t0: number; dur: number };

function EditScene({ model, size, lots, ops, view }: { model: LoadedModel; size: number; lots: ReturnType<typeof useEdit.getState>["lots"]; ops: ReturnType<typeof useEdit.getState>["ops"]; view: "after" | "before" }) {
  const w = useMemo(() => world(ops), [ops]);
  const after = view === "after";
  const group = useRef<THREE.Group>(null);
  const [shown, setShown] = useState(false);
  const mode = useEdit((s) => s.mode);
  const draft = useEdit((s) => s.draft);
  const selStreet = useEdit((s) => s.selStreet);
  const selBuild = useEdit((s) => s.selBuild);
  const tool = useStore((s) => s.tool);
  const ground = useMemo(() => groundSampler(model), [model]);

  // ---- taking down: the shader's state eased toward what the scenario says
  const cur = useMemo(() => new Float32Array(model.buildings.length), [model]);
  const anims = useRef(new Map<number, Anim>());
  const dust = useRef<DustHandle>(null);
  const held = useRef(false);
  useEffect(() => {
    const want = after ? w.gone : new Set<number>();
    const now = performance.now() / 1000;
    const instant = prefersReducedMotion;
    const toggling = held.current !== !after;
    held.current = !after;
    const touch = new Set<number>([...want]);
    for (let i = 0; i < cur.length; i++) if (cur[i] > 0) touch.add(i);
    for (const a of anims.current.keys()) touch.add(a);
    for (const i of touch) {
      const to = want.has(i) ? 1 : 0;
      const a = anims.current.get(i);
      if ((a ? a.to : cur[i]) === to) continue;
      const dur = instant ? 0 : toggling ? FADE_S : to === 1 ? COLLAPSE_S : RISE_S;
      anims.current.set(i, { from: cur[i], to, t0: now, dur });
      wake(2); // the store that changed is the edit's, which the frame loop does not watch
      if (to === 1 && !toggling && !instant && lots) {
        const rec = lots.buildings[i];
        if (rec) dust.current?.burst(tagAt(rec.footprint, 0), Math.max(6, model.buildings[i]?.height_m ?? 10), Math.sqrt(rec.footprint_m2));
      }
    }
  }, [w, after, cur, lots, model]);
  useEffect(
    () => () => {
      // the model as built when the layer goes (the model closes, or a hot reload)
      for (let i = 0; i < cur.length; i++) if (cur[i] > 0) setFeatureState(model, i, { gone: 0 });
      cur.fill(0);
    },
    [model, cur],
  );

  // ---- proposals
  const massings = useMemo(() => {
    if (!lots) return [] as Massing[];
    const out: Massing[] = [];
    for (const op of w.builds) {
      if (op.lot != null) {
        const rec = lots.buildings[op.lot];
        const rings = rec ? (op.base === "footprint" || !rec.lot ? rec.footprint : rec.lot) : null;
        if (!rings?.length) continue;
        const { parts, baseY } = baseOf(rings);
        out.push(massing(op, parts, baseY));
      } else if (op.ring && op.ring.length >= 3) {
        const baseY = Math.min(...op.ring.map(([e, n]) => ground(e, -n)));
        out.push(massing(op, [{ outer: op.ring, holes: [] }], baseY));
      }
    }
    return out;
  }, [w, lots, ground]);
  useEffect(() => () => massings.forEach((m) => m.geometry.dispose()), [massings]);
  // the numbers of each proposal, for the panels (zoning rules from the building detail)
  const [rules, setRules] = useState<Record<string, ZoningRule> | null>(null);
  useEffect(() => {
    if (!massings.length || rules) return;
    let live = true;
    void loadDetail().then((d) => live && setRules(d?.zoning_rules ?? {}));
    return () => {
      live = false;
    };
  }, [massings.length, rules]);
  useEffect(() => {
    const numbers: Record<string, BuildNumbers> = {};
    for (const m of massings) numbers[m.op.id] = buildNumbers(m, lots, rules);
    useEdit.getState().set({ numbers });
  }, [massings, lots, rules]);
  const mats = useMemo(() => massings.map((m) => proposalMaterial({ base: m.baseY, f2f: m.op.f2f, hatchA: m.op.id === selBuild ? 0.6 : 0.42 })), [massings, selBuild]);
  useEffect(() => () => mats.forEach((m) => m.dispose()), [mats]);
  useEffect(() => {
    invalidateShadows();
  }, [massings, after]);
  // the camera to a new proposal, if the camera can fly
  const flown = useRef<string | null>(null);
  useEffect(() => {
    const m = massings.find((x) => x.op.id === selBuild);
    if (!m || flown.current === selBuild) return;
    flown.current = selBuild;
    m.geometry.computeBoundingBox();
    void flyTo(m.geometry.boundingBox!.clone(), { ifHidden: true });
  }, [selBuild, massings]);

  // ---- the cleared lots
  const patches = useMemo(() => {
    if (!lots || !after) return [];
    const builtOn = new Set(w.builds.map((b) => b.lot));
    return [...w.gone]
      .map((i) => lots.buildings[i])
      .filter((r) => r?.footprint?.length)
      .map((r) => ({ i: r.i, geometry: patchGeometry(r.footprint, 0.07), at: tagAt(r.footprint, 1.5), tag: !builtOn.has(r.i) }));
  }, [w, lots, after]);
  useEffect(() => () => patches.forEach((p) => p.geometry.dispose()), [patches]);
  const patchMat = useMemo(() => proposalMaterial({ color: "#ddd6ca", hatchA: 0.28, offset: true }), []);
  useEffect(() => () => patchMat.dispose(), [patchMat]);

  // ---- streets
  const streetMeshes = useMemo(() => {
    if (!lots || !after) return [];
    const byKey = new Map(lots.streets.map((s) => [`${s.src}:${s.id}`, s]));
    return w.streets
      .map((op) => ({ op, st: byKey.get(`${op.src}:${op.links[0]}`) }))
      .filter((x): x is { op: StreetOp; st: Street } => !!x.st)
      .map(({ op, st }) => ({ key: `${op.src}:${st.id}`, op, geometry: patchGeometry(st.poly, 0.12), at: tagAt(st.poly, 1.5) }));
  }, [w, lots, after]);
  useEffect(() => () => streetMeshes.forEach((s) => s.geometry.dispose()), [streetMeshes]);
  const streetMats = useMemo(
    () => ({
      close: proposalMaterial({ color: "#c9c4bd", hatchA: 0.5, offset: true }),
      plaza: proposalMaterial({ color: "#eadcc6", hatchA: 0.35, offset: true }),
      bike: proposalMaterial({ color: "#86efac", hatchA: 0.35, offset: true }),
      lanes: proposalMaterial({ color: "#ddd6fe", hatchA: 0.45, offset: true }),
      pick: proposalMaterial({ color: "#c4b5fd", hatchA: 0.6, offset: true, opacity: 0.7 }),
    }),
    [],
  );
  useEffect(() => () => Object.values(streetMats).forEach((m) => m.dispose()), [streetMats]);
  const picked = useMemo(() => {
    if (!lots || !selStreet || tool !== "edit") return null;
    const st = lots.streets.find((s) => s.src === selStreet.src && s.id === selStreet.id);
    return st ? { st, geometry: patchGeometry(st.poly, 0.16) } : null;
  }, [lots, selStreet, tool]);
  useEffect(() => () => picked?.geometry.dispose(), [picked]);
  useEffect(() => {
    void applyNetworkPatch(after ? w.streets : []).then((r) => useEdit.getState().set({ traffic: r }));
  }, [w, after]);

  // ---- the shadow engine on the same scenario (the sun tool's maps, the shadow change)
  const extras = useMemo(() => massings.map((m) => new THREE.Mesh(m.geometry)), [massings]);
  useEffect(() => {
    const gone = after ? [...w.gone] : [];
    const ex = after ? extras : [];
    let live = true;
    const put = () => shadowEngine()?.setScenario({ gone, extras: ex });
    if (shadowEngine()) put();
    else void whenShadowEngine().then(() => live && put());
    return () => {
      live = false;
    };
  }, [w, extras, after]);
  useEffect(() => () => shadowEngine()?.setScenario({ gone: [], extras: [] }), [model]);

  // ---- the shadow change on the ground
  const overlay = useMemo(() => {
    const g = model.layers.find((l) => l.info.id === "ground");
    const f = model.layers.find((l) => l.kind === "feature");
    const parts = [];
    if (g) parts.push({ group: g.group, meshes: g.meshes });
    if (f) parts.push({ group: f.group, meshes: model.features });
    return new DiffOverlay(parts, size);
  }, [model, size]);
  useEffect(() => () => overlay.dispose(), [overlay]);

  useFrame(() => {
    // the tween
    const now = performance.now() / 1000;
    for (const [i, a] of anims.current) {
      const t = a.dur > 0 ? Math.min(1, (now - a.t0) / a.dur) : 1;
      const e = a.to > a.from ? t * t * t : 1 - (1 - t) * (1 - t); // falls faster as it goes; rises and settles
      const v = t >= 1 ? a.to : a.from + (a.to - a.from) * e;
      cur[i] = v;
      setFeatureState(model, i, { gone: v });
      if (t >= 1) anims.current.delete(i);
    }
    // only in the assembled model (the edits don't follow the exploded squash or the rise)
    const s = useStore.getState();
    const fi = model.layers.findIndex((l) => l.kind === "feature");
    const on = s.explode < 0.01 && s.modelIn > 0.999 && s.mode === "model" && s.modelVisible[fi] !== false;
    if (group.current) group.current.visible = on;
    if (on !== shown) setShown(on);
    const ed = useEdit.getState();
    const eng = shadowEngine();
    const diffOn = on && ed.showDiff && ed.view === "after" && ed.shadow.status === "done" && ed.shadow.rev === ed.rev && !!diffTarget && !!eng && !!eng.scenario();
    if (diffOn) {
      overlay.uniforms.uDiff.value = diffTarget!.texture;
      overlay.uniforms.uHeight.value = eng!.height(false).texture;
    }
    overlay.show(diffOn);
  });

  const draftPts = useMemo(() => draft.map((p) => new THREE.Vector3(p.x, p.y + 0.3, p.z)), [draft]);
  return (
    <group ref={group} name="edit">
      {patches.map((p) => (
        <mesh key={`p${p.i}`} geometry={p.geometry} material={patchMat} receiveShadow renderOrder={2} />
      ))}
      {streetMeshes.map((s) => (
        <mesh key={s.key} geometry={s.geometry} material={streetMats[s.op.change]} receiveShadow renderOrder={2} />
      ))}
      {picked && mode === "street" && <mesh geometry={picked.geometry} material={streetMats.pick} renderOrder={3} />}
      {after &&
        massings.map((m, k) => (
          <mesh key={m.op.id} geometry={m.geometry} material={mats[k]} castShadow receiveShadow onUpdate={(o) => (o.userData.proposal = m.op.id)} />
        ))}
      {tool === "edit" && mode === "draw" && draftPts.length > 0 && (
        <>
          {draftPts.length > 1 && <Line points={draftPts.length > 2 ? [...draftPts, draftPts[0]] : draftPts} color="#7c3aed" lineWidth={2} />}
          {draftPts.map((p, k) => (
            <mesh key={k} position={p}>
              <sphereGeometry args={[1.1, 12, 8]} />
              <meshBasicMaterial color="#7c3aed" />
            </mesh>
          ))}
        </>
      )}
      <Dust ref={dust} />
      {shown && after && (
        <>
          {massings.map((m) => (
            <Html key={`t${m.op.id}`} position={m.top} center zIndexRange={[14, 0]} style={{ pointerEvents: "none" }}>
              <span className="edit-tag">Proposal · {m.plates.length} floors</span>
            </Html>
          ))}
          {patches.filter((p) => p.tag).map((p) => (
            <Html key={`tp${p.i}`} position={p.at} center zIndexRange={[13, 0]} style={{ pointerEvents: "none" }}>
              <span className="edit-tag edit-tag-soft">Taken down · proposal</span>
            </Html>
          ))}
          {streetMeshes.map((s) => (
            <Html key={`ts${s.key}`} position={s.at} center zIndexRange={[13, 0]} style={{ pointerEvents: "none" }}>
              <span className="edit-tag edit-tag-soft">Proposal · {STREET_WORDS[s.op.change]}{s.op.change === "lanes" ? ` ${s.op.lanes}` : ""}</span>
            </Html>
          ))}
        </>
      )}
    </group>
  );
}

export const STREET_WORDS = { close: "closed to traffic", plaza: "plaza", bike: "bike lane", lanes: "lanes each way:" } as const;

// ---------------------------------------------------------------- dust

type DustHandle = { burst: (at: [number, number, number], height: number, width: number) => void };
const PUFFS = 36;


const Dust = forwardRef<DustHandle>(function Dust(_, ref) {
  const group = useRef<THREE.Group>(null);
  const bursts = useRef<{ mesh: THREE.InstancedMesh; mat: THREE.MeshBasicMaterial; t0: number; seeds: Float32Array; at: THREE.Vector3; h: number; w: number }[]>([]);
  const geo = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);
  const m4 = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const v = useMemo(() => new THREE.Vector3(), []);
  const sc = useMemo(() => new THREE.Vector3(), []);
  useImperativeHandle(ref, () => ({
    burst: (at, height, width) => {
      const g = group.current;
      if (!g) return;
      const mat = new THREE.MeshBasicMaterial({ color: "#d9d1c4", transparent: true, opacity: 0.7, depthWrite: false });
      const mesh = new THREE.InstancedMesh(geo, mat, PUFFS);
      mesh.frustumCulled = false;
      const seeds = new Float32Array(PUFFS * 4);
      for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
      g.add(mesh);
      bursts.current.push({ mesh, mat, t0: performance.now() / 1000, seeds, at: new THREE.Vector3(...at), h: height, w: Math.min(60, Math.max(6, width)) });
    },
  }));
  useFrame(() => {
    const now = performance.now() / 1000;
    // the puffs outlast the collapse (1.8 s against 1 s): keep drawing while any is in the air
    if (bursts.current.length) wake(2);
    bursts.current = bursts.current.filter((b) => {
      const t = (now - b.t0) / 1.8;
      if (t >= 1) {
        b.mesh.removeFromParent();
        b.mat.dispose();
        return false;
      }
      for (let i = 0; i < PUFFS; i++) {
        const s0 = b.seeds[i * 4];
        const s1 = b.seeds[i * 4 + 1];
        const s2 = b.seeds[i * 4 + 2];
        const s3 = b.seeds[i * 4 + 3];
        const ang = s0 * Math.PI * 2;
        const r = (0.3 + 0.7 * s1) * b.w * 0.5 * (0.4 + t);
        // puffs roll out from the base and rise a little as the building comes down
        v.set(b.at.x + Math.cos(ang) * r, b.at.y + 1 + s2 * Math.min(b.h, 30) * 0.35 * Math.sqrt(t), b.at.z + Math.sin(ang) * r);
        const k = (1.5 + 3.5 * s3) * (0.4 + 1.2 * t) * Math.min(1.6, b.w / 18);
        m4.compose(v, q, sc.set(k, k * 0.8, k));
        b.mesh.setMatrixAt(i, m4);
      }
      b.mesh.instanceMatrix.needsUpdate = true;
      b.mat.opacity = 0.7 * (1 - t) * Math.min(1, t * 6);
      return true;
    });
  });
  useEffect(() => () => geo.dispose(), [geo]);
  return <group ref={group} name="edit-dust" />;
});
