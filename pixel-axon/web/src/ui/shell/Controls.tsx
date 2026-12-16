// The left panel's contents: the place and the drawing at the top, then fold cards, each remembered:
//   View      camera presets, the model's look, the real-look renders
//   Layers    the model's (or the voxels') layers
//   Time      the one clock (date, time of day, play), shared by the sun, the night lights and traffic
//   Tools     the rail (Sun, Snow, Flood, Traffic, Edit) with the chosen tool's panel beneath
//   Display   Colour by, the Cut, Explode (voxels: colour and shape)
// Existing components are re-housed here, not rewritten.
import { Clock, Eye, Layers as LayersIcon, SlidersHorizontal, Wrench } from "lucide-react";
import type { Data, Site } from "../../data";
import type { BuildingStats } from "../../model/colors";
import type { ModelRef } from "../../model/info";
import type { Mode } from "../../state";
import { ColourCut, LookSwitch, ModeSwitch, ModelLayers } from "../ModelPanel";
import { Explode, Layers, SiteSwitch, Views, VoxelDisplay } from "../Panel";
import { RealCard } from "../RealStage";
import { TimeControls } from "../tools/SunPanel";
import { ToolRail } from "../tools/ToolRail";
import { FoldCard } from "./FoldCard";

export type ControlsProps = {
  data: Data;
  sites: Site[];
  siteValue: string;
  siteBusy: boolean;
  onSite: (id: string) => void;
  onPeekSite: (id: string) => void;
  modelRef: ModelRef | null;
  modelOn: boolean;
  modelLoaded: boolean;
  stats: BuildingStats | null;
  mode: Mode;
  modeBusy: boolean;
  onMode: (m: Mode) => void;
  onPeekMode: (m: Mode) => void;
  onAbout: () => void;
};

export function Controls(p: ControlsProps) {
  const info = p.modelOn ? p.modelRef!.info : null;
  return (
    <div className="controls">
      <SiteSwitch sites={p.sites} value={p.siteValue} busy={p.siteBusy} onChange={p.onSite} onPeek={p.onPeekSite} />
      {p.modelRef && <ModeSwitch value={p.mode} busy={p.modeBusy} onChange={p.onMode} onPeek={p.onPeekMode} />}
      <FoldCard title="View" storageKey="view" icon={<Eye />}>
        <Views />
        {info && <LookSwitch info={info} />}
        {info && <RealCard model={p.modelRef!} hold={!p.modelLoaded} />}
      </FoldCard>
      <FoldCard title="Layers" storageKey="layers" icon={<LayersIcon />}>
        {info ? <ModelLayers key="layers-m" info={info} /> : <Layers key="layers-v" data={p.data} />}
      </FoldCard>
      {info && (
        <FoldCard title="Time" storageKey="time" icon={<Clock />}>
          <TimeControls info={info} />
        </FoldCard>
      )}
      {info && (
        <FoldCard title="Tools" storageKey="tools" icon={<Wrench />}>
          <ToolRail info={info} time={false} />
        </FoldCard>
      )}
      <FoldCard title="Display" storageKey="display" icon={<SlidersHorizontal />} defaultOpen={!info}>
        {info ? <ColourCut info={info} stats={p.stats} /> : <VoxelDisplay />}
        <Explode />
      </FoldCard>
      <button type="button" className="about-link" onClick={p.onAbout}>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="10" cy="10" r="7.25" />
          <path d="M10 9v4.5M10 6.4v.1" />
        </svg>
        {info ? "How the model was made" : "How the pixels were made"}
      </button>
    </div>
  );
}
