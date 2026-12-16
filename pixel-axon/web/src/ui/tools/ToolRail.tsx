// The tool rail (model mode): Sun, Snow, Flood, Traffic, Edit. One tool at a time; the chosen tool's panel opens
// beneath it, and a second click turns it off. Traffic (mobility/) and Edit (edit/) bring their own panels. Clicking
// the ground drops the probe circle, whose card reads every tool at that spot.
import { CloudSnow, Hammer, Sun, TrafficCone, Waves } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { ReactElement } from "react";
import { EditPanel } from "../../edit/ui/EditPanel";
import { TrafficPanel } from "../../mobility/ui/TrafficPanel";
import type { ModelInfo } from "../../model/info";
import { type Tool, useStore } from "../../state";
import { spring, SPRING_FOLD } from "../shell/springs";
import { FloodPanel } from "./FloodPanel";
import { SnowPanel } from "./SnowPanel";
import { SunPanel } from "./SunPanel";

export function setTool(tool: Tool) {
  useStore.getState().set({ tool });
  const url = new URL(location.href);
  if (tool === "none") url.searchParams.delete("tool");
  else url.searchParams.set("tool", tool);
  history.replaceState(null, "", url);
}

const TOOLS: { id: Exclude<Tool, "none">; label: string; title: string; icon: ReactElement }[] = [
  { id: "sun", label: "Sun", title: "Sun and shadow: any day and hour, and hours of sun", icon: <Sun /> },
  { id: "snow", label: "Snow", title: "Snow: where it lies, and how long it stays in the shade", icon: <CloudSnow /> },
  { id: "flood", label: "Flood", title: "Flood: FEMA flood zones, and water at any level", icon: <Waves /> },
  { id: "traffic", label: "Traffic", title: "Traffic: counted and modelled flows on the streets", icon: <TrafficCone /> },
  { id: "edit", label: "Edit", title: "Knock down and rebuild: try a proposal", icon: <Hammer /> },
];

/** time: false when the Time card shows the clock (the sun tool then leaves it out). */
export function ToolRail({ info, time = true }: { info: ModelInfo; time?: boolean }) {
  const tool = useStore((s) => s.tool);
  return (
    <div className="tool-rail-wrap">
      <div className="tool-rail" role="group" aria-label="Analysis tools">
        {TOOLS.map((t) => {
          const on = tool === t.id;
          return (
            <button key={t.id} type="button" className="tool-btn" aria-pressed={on} title={on ? `${t.title} (click to turn off)` : t.title} onClick={() => setTool(on ? "none" : t.id)}>
              {on && <motion.span layoutId="tool-pill" className="tool-pill" transition={spring({ type: "spring", stiffness: 520, damping: 34, mass: 0.7 })} />}
              <span className="tool-ico" aria-hidden="true">
                {t.icon}
              </span>
              <span className="tool-lbl">{t.label}</span>
            </button>
          );
        })}
      </div>
      <p className="tool-hint">{tool === "none" ? "Pick a tool. Click the ground to probe a spot." : "Click the ground to probe a spot."}</p>
      <AnimatePresence initial={false} mode="wait">
        {tool !== "none" && (
          <motion.div key={tool} className="tool-body" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={spring(SPRING_FOLD)}>
            {tool === "sun" && <SunPanel info={info} time={time} />}
            {tool === "snow" && <SnowPanel info={info} />}
            {tool === "flood" && <FloodPanel info={info} />}
            {tool === "traffic" && <TrafficPanel />}
            {tool === "edit" && <EditPanel />}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
