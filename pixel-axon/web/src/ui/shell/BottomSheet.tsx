// Tablet and phone: the details as one bottom sheet. It peeks (the title and the tabs, 136 px) and opens to
// min(62% of the height, 640 px) on a tap of its grip, a drag up, or when something new is picked; a drag down
// lets it peek again. It moves by transform only, so the drawing under it never re-lays out.
import { X } from "lucide-react";
import { type DragControls, motion, type PanInfo, useDragControls, useReducedMotion } from "motion/react";
import { useMemo } from "react";
import type { Details } from "./Details";
import { GUTTER, SHEET_PEEK, sheetOpenHeight, useSides } from "./layout";
import { DetailsView } from "./RightPanel";
import { spring, SPRING_PANEL } from "./springs";

/** When a drag last ended: the click that follows a drag is not a tap. */
let draggedAt = 0;

export function BottomSheet({ dt, vh, maxWidth, onClose }: { dt: Details; vh: number; maxWidth?: number; onClose: () => void }) {
  const open = useSides((s) => s.sheet);
  const setSide = useSides((s) => s.setSide);
  const reduce = useReducedMotion();
  const controls = useDragControls();
  const h = sheetOpenHeight(vh);
  const down = h - SHEET_PEEK;
  const end = (_: unknown, info: PanInfo) => {
    const flick = Math.abs(info.velocity.y) > 400 ? Math.sign(info.velocity.y) : 0;
    const next = flick ? flick < 0 : open ? info.offset.y < down / 3 : info.offset.y < -down / 3;
    if (Math.abs(info.offset.y) < 4) return; // a tap: the grip's click toggles
    draggedAt = performance.now();
    setSide({ sheet: next });
  };
  const actions = useMemo(
    () => (
      <button type="button" className="icon-btn" onClick={onClose} aria-label="Close the details" title="Close">
        <X aria-hidden="true" />
      </button>
    ),
    [onClose],
  );
  return (
    <motion.section
      className="sheet-panel panel"
      aria-label="Details"
      style={{
        height: h,
        left: maxWidth ? `max(${GUTTER}px, calc(50% - ${maxWidth / 2}px))` : 0,
        right: maxWidth ? `max(${GUTTER}px, calc(50% - ${maxWidth / 2}px))` : 0,
      }}
      initial={{ y: h }}
      animate={{ y: open ? 0 : down }}
      exit={{ y: h }}
      transition={reduce ? { duration: 0 } : spring(SPRING_PANEL)}
      drag="y"
      dragConstraints={{ top: 0, bottom: down }}
      dragControls={controls}
      dragElastic={0.08}
      dragMomentum={false}
      dragListener={false}
      onDragEnd={end}
    >
      <SheetGrip open={open} controls={controls} onToggle={() => setSide({ sheet: !open })} />
      <DetailsView dt={dt} layoutId="sheet-tab" actions={actions} compact />
    </motion.section>
  );
}

/** The grip: a tap opens or lets the sheet peek; dragging it moves the sheet (motion's drag starts from here only). */
function SheetGrip({ open, controls, onToggle }: { open: boolean; controls: DragControls; onToggle: () => void }) {
  return (
    <button type="button" className="sheet-grip" onPointerDown={(e) => controls.start(e)} onClick={() => performance.now() - draggedAt > 300 && onToggle()} aria-label={open ? "Let the details peek" : "Open the details"} aria-expanded={open}>
      <span />
    </button>
  );
}
