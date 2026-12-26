// The motions CSS cannot run alone. The rest is in styles.css, section Motion.

/** Durations and curves stay in tokens.css, which sets every duration to 0 under reduced motion. */
export const motion = (duration, ease) => {
  const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return {
    duration: Number.parseFloat(token(`--motion-duration-${duration}`)),
    easing: token(`--motion-ease-${ease}`),
  };
};

/** An answer replaced by another comes out of the blur, like the amounts the app shows again. */
export const clear = (node) =>
  node.animate({ opacity: [0, 1], filter: ["blur(8px)", "blur(0)"] }, motion("blur", "enter"));

const NUMBER = /-?\d+(?:\.\d+)?(?:e-?\d+)?/g;

/** The text on the way between two others that differ only by their numbers. */
export function between(from, to, ratio) {
  const starts = from.match(NUMBER);
  let index = 0;
  return to.replace(NUMBER, (end) => {
    const start = Number(starts[index++]);
    return start + (Number(end) - start) * ratio;
  });
}

/**
 * Moves the shapes of a plot from where the previous plot left them, even halfway. By attributes
 * and not in CSS: Safari reads the `d` property and ignores it. A shape the previous plot did not
 * have, such as the lowest point on another day, appears once the line has nearly reached it.
 */
export function glide(past, node, timing) {
  const moves = [];
  for (const shape of node.querySelectorAll("[data-glide]")) {
    const before = past.querySelector(`[data-glide="${shape.dataset.glide}"]`);
    const name = shape.tagName === "path" ? "d" : "transform";
    if (before) {
      moves.push({ shape, name, from: before.getAttribute(name), to: shape.getAttribute(name) });
    } else {
      shape.animate({ opacity: [0, 0, 1] }, timing);
    }
  }
  const clock = node.animate([], timing).effect;
  const step = () => {
    const { progress } = clock.getComputedTiming();
    for (const { shape, name, from, to } of moves) {
      shape.setAttribute(name, progress === null ? to : between(from, to, progress));
    }
    if (progress !== null && node.isConnected) requestAnimationFrame(step);
  };
  step();
}
