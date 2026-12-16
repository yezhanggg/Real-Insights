// Functions other workstreams own, reached only if their files exist (so the edit tool builds and works without
// them): the camera's flyTo (scene/camera.ts, smoothness work) and the traffic layer's applyNetworkPatch
// (mobility/api.ts). Vite resolves the globs at build time: a missing file is simply an empty match.
import type { StreetOp } from "./ops";

type Mod = Record<string, unknown>;
const cameraMod = import.meta.glob<Mod>("../scene/camera.ts");
const mobilityMod = import.meta.glob<Mod>("../mobility/api.ts");

async function fn(mods: Record<string, () => Promise<Mod>>, name: string): Promise<((...a: unknown[]) => unknown) | null> {
  const load = Object.values(mods)[0];
  if (!load) return null;
  try {
    const m = await load();
    const f = m[name];
    return typeof f === "function" ? (f as (...a: unknown[]) => unknown) : null;
  } catch {
    return null;
  }
}

/** Whether the traffic layer can take street edits (its api.ts is in this build). */
export const trafficAvailable = () => Object.keys(mobilityMod).length > 0;

/** Glide the camera to a target (a THREE.Box3 in the model frame, or a building index), if the camera module offers
 *  flyTo (scene/camera.ts). Returns whether it moved. */
export async function flyTo(target: unknown, opts: Record<string, unknown> = { ifHidden: true }): Promise<boolean> {
  const f = await fn(cameraMod, "flyTo");
  if (!f) return false;
  try {
    return f(target, opts) === true;
  } catch {
    return false;
  }
}

/** The street edits as one patch for the traffic layer: links closed (closures and plazas), lanes changed, bike lanes. */
export function networkPatch(streets: StreetOp[]) {
  const closed: number[] = [];
  const bike: number[] = [];
  const lanes: Record<number, number> = {};
  for (const s of streets) {
    if (s.src !== "mobility") continue; // City centreline segments are not traffic links
    for (const l of s.links) {
      if (s.change === "close" || s.change === "plaza") closed.push(l);
      else if (s.change === "bike") bike.push(l);
      else if (s.change === "lanes" && s.lanes != null) lanes[l] = s.lanes;
    }
  }
  return { closed, lanes, bike };
}

let lastPatch = "";
/** Send the street edits to the traffic layer. Returns "sent", "unchanged" or "none" (no traffic layer yet). */
export async function applyNetworkPatch(streets: StreetOp[]): Promise<"sent" | "unchanged" | "none"> {
  const patch = networkPatch(streets);
  const key = JSON.stringify(patch);
  const f = await fn(mobilityMod, "applyNetworkPatch");
  if (!f) return "none";
  if (key === lastPatch) return "unchanged";
  lastPatch = key;
  try {
    await f(patch);
    return "sent";
  } catch {
    lastPatch = "";
    return "none";
  }
}
