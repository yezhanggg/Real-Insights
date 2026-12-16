// The analysis tools inside the 3D scene: each owns its file. Mounted by ModelScene.
import type { LoadedModel } from "../load";
import { FloodTool } from "./FloodTool";
import { Probe } from "./Probe";
import { SnowTool } from "./SnowTool";
import { SunTool } from "./SunTool";

export function ModelTools({ model, size }: { model: LoadedModel; size: number }) {
  return (
    <>
      <SunTool model={model} size={size} />
      <SnowTool model={model} size={size} />
      <FloodTool model={model} size={size} />
      <Probe model={model} size={size} />
    </>
  );
}
