// The reference's springs (MUSA components/primitives.tsx), shared by every panel. Reduced motion: an instant cut.
import { prefersReducedMotion } from "../../state";

/** Panels growing out of their corner: quick, with a little give at the end. */
export const SPRING_PANEL = { type: "spring", stiffness: 360, damping: 30, mass: 0.85 } as const;
/** Small things (tabs, buttons): snappier. */
export const SPRING_TAB = { type: "spring", stiffness: 520, damping: 34, mass: 0.7 } as const;
/** Heights opening and closing: settles without overshooting. */
export const SPRING_FOLD = { type: "spring", stiffness: 380, damping: 38, mass: 0.9 } as const;

export const INSTANT = { duration: 0 } as const;
/** The spring, or a cut when the system asks for less motion. */
export const spring = <T>(s: T) => (prefersReducedMotion ? INSTANT : s);
