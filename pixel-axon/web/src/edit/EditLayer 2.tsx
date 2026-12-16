// Seam (Phase 0): knock down and rebuild inside the 3D scene (workstream D): proposal massings, cleared lots, street
// edits. Mounted by ModelTools; draws nothing yet. Buildings are taken down through model/featureState.ts.
import type { LoadedModel } from "../model/load";

export function EditLayer(_: { model: LoadedModel; size: number }) {
  return null;
}
