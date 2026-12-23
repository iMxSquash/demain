// Mirrors the motion tokens of tokens.css (DESIGN.md, Motion). Motion takes seconds, the CSS tokens
// are in milliseconds: tests/design/motion.test.ts keeps the two in step.
export const MOTION = {
  duration: {
    state: 0.12,
    exit: 0.14,
    enter: 0.2,
    step: 0.2,
    draw: 0.6,
    fade: 0.16,
    blur: 0.18,
    zoom: 0.24,
  },
  ease: {
    enter: [0.2, 0, 0, 1],
    exit: [0.4, 0, 1, 1],
    move: [0.4, 0, 0.2, 1],
    slide: [0.23, 1, 0.32, 1],
    zoom: [0.77, 0, 0.175, 1],
  },
  offset: { rise: 8, step: 12 },
} as const;

// A cubic bezier tuple, the shape Motion accepts for `ease` (a plain `readonly number[]` is refused).
type Bezier = readonly [number, number, number, number];

export type MotionValues = {
  duration: { [Name in keyof typeof MOTION.duration]: number };
  ease: { [Name in keyof typeof MOTION.ease]: Bezier };
  offset: { [Name in keyof typeof MOTION.offset]: number };
};

const REDUCED_MOTION: MotionValues = {
  duration: { state: 0, exit: 0, enter: 0, step: 0, draw: 0, fade: 0, blur: 0, zoom: 0 },
  // Easings stay: a zero duration ignores them, and a component needs a curve to read.
  ease: MOTION.ease,
  offset: { rise: 0, step: 0 },
};

// Zeroing the values here is what removes the fades too: Motion's own reducedMotion="user" setting
// only drops transforms and keeps opacity animations.
export function resolveMotion(prefersReducedMotion: boolean): MotionValues {
  return prefersReducedMotion ? REDUCED_MOTION : MOTION;
}

/** How a layer above the page (list, calendar, dialog, toast) settles in and leaves. */
export function overlayMotion({ duration, ease }: MotionValues) {
  return {
    animate: { opacity: 1, y: 0, transition: { duration: duration.enter, ease: ease.enter } },
    exit: { opacity: 0, transition: { duration: duration.exit, ease: ease.exit } },
  };
}

/**
 * How a step of the add-transaction flow comes in (DESIGN.md section 27, "Motion"): it slides by
 * `offset.step` on the curve of the segmented pill and fades. Under reduced motion it keeps the
 * fade, without moving: section 27 wins over the rule of section 6 for this flow.
 */
export function stepTransition({ duration, ease }: MotionValues) {
  return {
    opacity: { duration: MOTION.duration.step, ease: ease.slide },
    x: { duration: duration.step, ease: ease.slide },
  };
}
