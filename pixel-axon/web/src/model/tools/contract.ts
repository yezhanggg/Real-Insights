// The contract between the model scene and the analysis tools (sun and shadow, snow, flood) and the probe circle.
// The scene (ModelScene.tsx) asks getSunLight() each frame for the light; the probe card asks each tool for its rows
// at the clicked spot. Every value a tool shows keeps its source and says when it is modelled (plan.md, rules 1, 2, 6).
import type * as THREE from "three";
import type { ProbePoint } from "../../state";

/** The sun when the sun tool drives it. dir: toward the sun, model frame (+X east, +Y up, -Z north). intensity:
 *  0..1 of full sun (0 at night). night: 0 by day, 1 once it is dark (the lights in the buildings on). null: the
 *  default light (the photo's own sun in the real look). */
export type SunLight = { dir: THREE.Vector3; intensity: number; night: number };

/** One line of the probe card: label, value, and where it comes from or how it was modelled. */
export type ProbeRow = { label: string; value: string; note?: string; modelled?: boolean };
export type ProbeSection = { title: string; rows: ProbeRow[]; source?: string };

export type { ProbePoint };
