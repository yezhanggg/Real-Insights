// The Tools card (model mode): pick one analysis tool (sun and shadow, snow, flood); its own panel shows below.
// Clicking the ground drops the probe circle, whose card reads every tool at that spot.
import type { ModelInfo } from "../../model/info";
import { type Tool, useStore } from "../../state";
import { Seg } from "../Seg";
import { FloodPanel } from "./FloodPanel";
import { SnowPanel } from "./SnowPanel";
import { SunPanel } from "./SunPanel";

function setTool(tool: Tool) {
  useStore.getState().set({ tool });
  const url = new URL(location.href);
  if (tool === "none") url.searchParams.delete("tool");
  else url.searchParams.set("tool", tool);
  history.replaceState(null, "", url);
}

export function ToolsCard({ info }: { info: ModelInfo }) {
  const tool = useStore((s) => s.tool);
  return (
    <section className="card enter tools-card" aria-labelledby="h-tools">
      <div className="card-head">
        <div className="head-l">
          <h2 id="h-tools">Tools</h2>
        </div>
        <span className="hint">Click the ground to probe a spot</span>
      </div>
      <Seg<Tool>
        id="tool"
        className="tools"
        label="Analysis tool"
        value={tool}
        options={[
          { value: "none", label: "Off", title: "No analysis" },
          { value: "sun", label: "Sun", title: "Sun and shadow: any day and hour, and hours of sun" },
          { value: "snow", label: "Snow", title: "Snow: where it lies, and how long it stays in the shade" },
          { value: "flood", label: "Flood", title: "Flood: FEMA flood zones, and water at any level" },
        ]}
        onChange={setTool}
      />
      {tool === "sun" && <SunPanel info={info} />}
      {tool === "snow" && <SnowPanel info={info} />}
      {tool === "flood" && <FloodPanel info={info} />}
    </section>
  );
}
