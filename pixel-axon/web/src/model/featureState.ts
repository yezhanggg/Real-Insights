// Per-building state for edits (knock down and rebuild, edit/): one RGBA8 texel per building in the model's
// uFeatState buffer (materials.ts; the shaders read it packed into uFeatA's alpha, packStateTexel): r = gone (0 standing .. 1 taken down: it sinks into its footprint, then leaves
// the drawing, the shadows and the picking), g = ghost (0 solid .. 1 mostly see-through, in the drawing and the real
// look; a ghost still casts its shadow and can be picked). All zero: the model as built.
import type { LoadedModel } from "./load";
import { packStateTexel } from "./materials";
import { invalidateShadows } from "./ModelScene";

export type FeatureState = { gone: number; ghost: number };

const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);

/** Set a building's state (index into buildings.json); a value left out stays as it is. */
export function setFeatureState(model: LoadedModel, index: number, state: Partial<FeatureState>) {
  const tex = model.feature.uFeatState.value;
  const d = tex.image.data as Uint8Array;
  const o = index * 4;
  if (!Number.isInteger(index) || index < 0 || o + 3 >= d.length) return;
  if (state.gone !== undefined) d[o] = byte(state.gone);
  if (state.ghost !== undefined) d[o + 1] = byte(state.ghost);
  packStateTexel(model.feature, index);
  syncGhost(model);
  invalidateShadows();
}

/** A building's state, 0..1 each. */
export function getFeatureState(model: LoadedModel, index: number): FeatureState {
  const d = model.feature.uFeatState.value.image.data as Uint8Array;
  const o = index * 4;
  return o >= 0 && o + 3 < d.length ? { gone: d[o] / 255, ghost: d[o + 1] / 255 } : { gone: 0, ghost: 0 };
}

/** Every building back as built. */
export function clearFeatureState(model: LoadedModel) {
  const tex = model.feature.uFeatState.value;
  (tex.image.data as Uint8Array).fill(0);
  packStateTexel(model.feature);
  syncGhost(model);
  invalidateShadows();
}

/** The see-through shader variant is compiled in only while some building is ghosted (materials.ts ghosting). */
function syncGhost(model: LoadedModel) {
  const tex = model.feature.uFeatState.value;
  const d = tex.image.data as Uint8Array;
  let any = false;
  for (let i = 1; i < d.length; i += 4)
    if (d[i] > 0) {
      any = true;
      break;
    }
  if (any === (tex.userData.ghost === true)) return;
  tex.userData.ghost = any;
  for (const m of (tex.userData.mats as Set<{ needsUpdate: boolean }> | undefined) ?? []) m.needsUpdate = true;
}
