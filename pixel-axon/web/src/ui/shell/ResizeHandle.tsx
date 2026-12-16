// The drag handle on the right panel's left edge (desktop and laptop): a thin line with a grip in the middle. Drag it,
// or focus it and use the arrow keys (16 px a step; Home and End for the narrowest and widest), to make the panel
// wider or narrower. A double-click goes back to the default. The width is remembered. Only the panel re-lays out
// while dragging: the canvas never resizes, and the camera's padding (stagePad) follows when the drag ends.
import { type KeyboardEvent, type PointerEvent, useRef } from "react";
import { clampRight, RIGHT_DEFAULT, RIGHT_MIN, RIGHT_STEP, rightMax, saveRightWidth, usePanelWidth, useRightWidth, useViewport } from "./layout";

export function ResizeHandle() {
  const { vw } = useViewport();
  const w = useRightWidth(vw);
  const setWant = usePanelWidth((s) => s.setWant);
  const setDragging = usePanelWidth((s) => s.setDragging);
  const drag = useRef<{ x: number; w: number; next: number; raf: number } | null>(null);

  const commit = (next: number) => {
    const v = clampRight(next, innerWidth);
    setWant(v);
    saveRightWidth(v);
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, w, next: w, raf: 0 };
    setDragging(true);
    document.documentElement.classList.add("clm-resizing");
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    // the handle is on the left edge: moving left makes the panel wider
    d.next = clampRight(d.w + (d.x - e.clientX), innerWidth);
    if (!d.raf)
      d.raf = requestAnimationFrame(() => {
        d.raf = 0;
        setWant(d.next);
      });
  };
  const up = () => {
    const d = drag.current;
    if (!d) return;
    if (d.raf) cancelAnimationFrame(d.raf);
    drag.current = null;
    document.documentElement.classList.remove("clm-resizing");
    if (d.next !== d.w) commit(d.next);
    setDragging(false);
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const by: Record<string, number> = { ArrowLeft: RIGHT_STEP, ArrowRight: -RIGHT_STEP };
    if (e.key in by) commit(w + by[e.key]);
    else if (e.key === "Home") commit(RIGHT_MIN);
    else if (e.key === "End") commit(rightMax(innerWidth));
    else return;
    e.preventDefault();
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize the details panel"
      aria-valuenow={w}
      aria-valuemin={RIGHT_MIN}
      aria-valuemax={rightMax(vw)}
      tabIndex={0}
      title="Drag to resize. Double-click for the default width."
      className="rz"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onDoubleClick={() => commit(RIGHT_DEFAULT)}
      onKeyDown={key}
      data-resize-grip
    >
      <span className="rz-line" aria-hidden="true" />
      <span className="rz-grip" aria-hidden="true" />
    </div>
  );
}
