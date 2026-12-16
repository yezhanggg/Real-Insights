// The right panel (desktop: a column; laptop: a drawer over the drawing). Header (eyebrow, title, sub; Link and
// Hide), the tabs with their gliding pill, then the body, which scrolls inside, never the page. Its left edge drags
// to resize (ResizeHandle). The inside is memoised, so a drag only re-lays out the panel and re-renders nothing in it.
import { PanelRightClose } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { memo, type ReactNode, useEffect, useMemo, useRef } from "react";
import type { Details } from "./Details";
import { LinkButton } from "./Details";
import { useRightWidth, useViewport } from "./layout";
import { ResizeHandle } from "./ResizeHandle";
import { spring, SPRING_PANEL } from "./springs";
import { Tabs } from "./Tabs";

/** Header, tabs and body: the same in the right panel and the bottom sheet. */
export const DetailsView = memo(function DetailsView({ dt, actions, layoutId, compact }: { dt: Details; actions?: ReactNode; layoutId: string; compact?: boolean }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [dt.key, dt.tab]);
  const panelId = `${layoutId}-panel`;
  return (
    <>
      <div className={"dp-head" + (compact ? " compact" : "")}>
        <div className="dp-titles bcard">
          {dt.eyebrow && <p className="dp-eyebrow">{dt.eyebrow}</p>}
          <h2 className="dp-title">{dt.title}</h2>
          {dt.sub && <p className="dp-sub">{dt.sub}</p>}
        </div>
        <div className="dp-actions">
          <LinkButton id={dt.building?.b?.id} />
          {actions}
        </div>
      </div>
      {dt.tabs.length > 1 && <Tabs tabs={dt.tabs} value={dt.tab} onChange={dt.setTab} label="Details" layoutId={layoutId} panelId={panelId} />}
      <div className="dp-body" id={panelId} role="tabpanel" aria-labelledby={`${panelId}-tab-${dt.tab}`} ref={bodyRef} tabIndex={0}>
        <AnimatePresence initial={false} mode="popLayout">
          <motion.div key={`${dt.key}|${dt.tab}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={spring({ duration: 0.18 })}>
            {dt.body}
          </motion.div>
        </AnimatePresence>
      </div>
    </>
  );
});

export function RightPanel({ dt, drawer, onHide }: { dt: Details; drawer: boolean; onHide: () => void }) {
  // the width follows the handle here, not in the shell, so a drag re-renders this wrapper and nothing inside it
  const { vw } = useViewport();
  const width = useRightWidth(vw);
  const actions = useMemo(
    () => (
      <button type="button" className="icon-btn" onClick={onHide} aria-label="Hide the details" title="Hide the details">
        <PanelRightClose aria-hidden="true" />
      </button>
    ),
    [onHide],
  );
  return (
    <motion.div
      className={"rp" + (drawer ? " drawer" : "")}
      style={{ width }}
      initial={{ x: "108%" }}
      animate={{ x: 0 }}
      exit={{ x: "108%" }}
      transition={spring(SPRING_PANEL)}
    >
      <ResizeHandle />
      <aside className="panel rp-panel" aria-label="Details">
        <DetailsView dt={dt} layoutId="rp-tab" actions={actions} />
      </aside>
    </motion.div>
  );
}
