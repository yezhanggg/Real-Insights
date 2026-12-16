// The analysis tools inside the 3D scene: each owns its file. Mounted by ModelScene. MobilityLayer (traffic, mobility/),
// EditLayer (knock down and rebuild, edit/) and StreetLayer (street furniture, realism/) live in their own folders.
import { EditLayer } from "../../edit/EditLayer";
import { MobilityLayer } from "../../mobility/MobilityLayer";
import { StreetLayer } from "../../realism/StreetLayer";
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
      <MobilityLayer model={model} size={size} />
      <EditLayer model={model} size={size} />
      <StreetLayer model={model} size={size} />
    </>
  );
}
