import { describe, expect, it } from "vitest";

import {
  canZoomIn,
  fullWindow,
  isZoomed,
  panWindow,
  showMonth,
  zoomWindow,
} from "../../src/charts/month-window";

// 30 months, as the references: 5 real months, today, then 24 simulated.
const COUNT = 30;

describe("month window", () => {
  it("shows every month at first", () => {
    expect(fullWindow(COUNT)).toEqual({ first: 0, last: 29 });
    expect(isZoomed(fullWindow(COUNT), COUNT)).toBe(false);
  });

  it("zooms in 1.6 times around the middle", () => {
    // 29 intervals / 1.6 = 18.1, so 18 intervals, around the middle 14.5.
    expect(zoomWindow(fullWindow(COUNT), COUNT, "in")).toEqual({ first: 6, last: 24 });
  });

  it("zooms around the given month, which keeps its place", () => {
    const window = zoomWindow(fullWindow(COUNT), COUNT, "in", 0);
    expect(window).toEqual({ first: 0, last: 18 });
  });

  it("never shows fewer than 6 months", () => {
    let window = fullWindow(COUNT);
    for (let step = 0; step < 10; step += 1) window = zoomWindow(window, COUNT, "in", 12);
    expect(window.last - window.first + 1).toBe(6);
    expect(canZoomIn(window)).toBe(false);
    expect(window.first).toBeLessThanOrEqual(12);
    expect(window.last).toBeGreaterThanOrEqual(12);
  });

  it("cannot zoom in on fewer than 7 months", () => {
    expect(canZoomIn(fullWindow(6))).toBe(false);
    expect(zoomWindow(fullWindow(6), 6, "in")).toEqual({ first: 0, last: 5 });
    expect(canZoomIn(fullWindow(7))).toBe(true);
  });

  it("zooms out back to every month, kept inside the range", () => {
    const zoomed = { first: 20, last: 25 };
    const out = zoomWindow(zoomed, COUNT, "out");
    expect(out.last - out.first).toBe(8);
    expect(out.last).toBeLessThanOrEqual(29);
    let window = out;
    for (let step = 0; step < 10; step += 1) window = zoomWindow(window, COUNT, "out");
    expect(window).toEqual(fullWindow(COUNT));
  });

  it("pans a zoomed view by whole months without leaving the range", () => {
    const window = { first: 4, last: 10 };
    expect(panWindow(window, COUNT, 3)).toEqual({ first: 7, last: 13 });
    expect(panWindow(window, COUNT, -10)).toEqual({ first: 0, last: 6 });
    expect(panWindow(window, COUNT, 40)).toEqual({ first: 23, last: 29 });
  });

  it("moves the view so that the month read stays in it", () => {
    const window = { first: 4, last: 10 };
    expect(showMonth(window, 7)).toBe(window);
    expect(showMonth(window, 11)).toEqual({ first: 5, last: 11 });
    expect(showMonth(window, 1)).toEqual({ first: 1, last: 7 });
  });
});
