import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { MOTION, overlayMotion, resolveMotion, stepTransition } from "../../src/app/motion";

const TOKENS_CSS = readFileSync("src/app/tokens.css", "utf8");
const MS_PER_SECOND = 1000;

function readToken(name: string): string {
  const match = new RegExp(`--${name}:\\s*([^;]+);`).exec(TOKENS_CSS);
  const value = match?.[1];
  if (value === undefined) throw new Error(`Token --${name} not found in tokens.css`);
  return value.trim();
}

// Reads the leading number of a token: 120ms gives 120, 8px gives 8.
function readNumber(name: string): number {
  return Number.parseFloat(readToken(name));
}

function readBezier(name: string): number[] {
  const match = /cubic-bezier\(([^)]+)\)/.exec(readToken(name));
  const curve = match?.[1];
  if (curve === undefined) throw new Error(`Token --${name} is not a cubic-bezier`);
  return curve.split(",").map((value) => Number.parseFloat(value));
}

describe("motion values", () => {
  it("mirror the duration tokens of tokens.css, in seconds", () => {
    expect(MOTION.duration).toEqual({
      state: readNumber("motion-duration-state") / MS_PER_SECOND,
      exit: readNumber("motion-duration-exit") / MS_PER_SECOND,
      enter: readNumber("motion-duration-enter") / MS_PER_SECOND,
      step: readNumber("motion-duration-step") / MS_PER_SECOND,
      draw: readNumber("motion-duration-draw") / MS_PER_SECOND,
      fade: readNumber("motion-duration-fade") / MS_PER_SECOND,
      blur: readNumber("motion-duration-blur") / MS_PER_SECOND,
      zoom: readNumber("motion-duration-zoom") / MS_PER_SECOND,
    });
  });

  it("mirror the easing tokens of tokens.css", () => {
    expect(MOTION.ease).toEqual({
      enter: readBezier("motion-ease-enter"),
      exit: readBezier("motion-ease-exit"),
      move: readBezier("motion-ease-move"),
      slide: readBezier("motion-ease-slide"),
      zoom: readBezier("motion-ease-zoom"),
    });
  });

  it("mirror the offset tokens of tokens.css, in pixels", () => {
    expect(MOTION.offset).toEqual({
      rise: readNumber("motion-offset"),
      step: readNumber("motion-offset-step"),
    });
  });

  it("keep every duration at or under the draw duration", () => {
    expect(Math.max(...Object.values(MOTION.duration))).toBe(MOTION.duration.draw);
  });
});

describe("reduced motion in tokens.css", () => {
  it("sets every duration token to 0, the Brume fade and blur included", () => {
    const reduced =
      /prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/.exec(TOKENS_CSS)?.[1] ?? "";
    const declared = [...TOKENS_CSS.matchAll(/--(motion-duration-[a-z]+):/g)].map(
      (match) => match[1],
    );

    for (const name of new Set(declared)) {
      expect(reduced).toMatch(new RegExp(`--${name}:\\s*0ms;`));
    }
  });
});

describe("resolveMotion", () => {
  it("returns the tokens when the user accepts motion", () => {
    expect(resolveMotion(false)).toEqual(MOTION);
  });

  it("returns 0 for every duration when motion is reduced, fades included", () => {
    const { duration } = resolveMotion(true);

    expect(Object.values(duration)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it("returns 0 for every offset when motion is reduced", () => {
    const { offset } = resolveMotion(true);

    expect(Object.values(offset)).toEqual([0, 0]);
  });

  it("keeps the easings when motion is reduced, since a zero duration ignores them", () => {
    expect(resolveMotion(true).ease).toEqual(MOTION.ease);
  });
});

describe("overlayMotion", () => {
  it("settles in with the enter tokens and leaves with the exit tokens", () => {
    expect(overlayMotion(MOTION)).toEqual({
      animate: {
        opacity: 1,
        y: 0,
        transition: { duration: MOTION.duration.enter, ease: MOTION.ease.enter },
      },
      exit: {
        opacity: 0,
        transition: { duration: MOTION.duration.exit, ease: MOTION.ease.exit },
      },
    });
  });

  it("takes no time when motion is reduced", () => {
    const { animate, exit } = overlayMotion(resolveMotion(true));

    expect([animate.transition.duration, exit.transition.duration]).toEqual([0, 0]);
  });
});

describe("stepTransition (DESIGN section 27, flow motion)", () => {
  it("slides and fades a flow step in 200 ms on the curve of the segmented pill", () => {
    expect(MOTION.offset.step).toBe(12);
    expect(stepTransition(MOTION)).toEqual({
      opacity: { duration: 0.2, ease: [0.23, 1, 0.32, 1] },
      x: { duration: 0.2, ease: [0.23, 1, 0.32, 1] },
    });
  });

  it("keeps the 200 ms fade without movement when motion is reduced", () => {
    const reduced = resolveMotion(true);

    expect(reduced.offset.step).toBe(0);
    expect(stepTransition(reduced)).toEqual({
      opacity: { duration: 0.2, ease: [0.23, 1, 0.32, 1] },
      x: { duration: 0, ease: [0.23, 1, 0.32, 1] },
    });
  });
});
