// The comparison left the holographic blur (DESIGN.md section 29): its charts sit on the card and on
// the band of the estimates, their tooltip is the glass one, and every colour is a token.
import { readFileSync } from "node:fs";

import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ReadingTip } from "../../src/charts/month-zoom";

const FILES = [
  "simulation-chart.tsx",
  "simulation-chart.module.css",
  "bar-chart.tsx",
  "category-bars.tsx",
  "line-sample.tsx",
  "month-zoom.tsx",
].map((name) => ({ name, source: readFileSync(`src/charts/${name}`, "utf8") }));

describe("the diagrams of the comparison", () => {
  it.each(FILES)("$name has no blur, no shadow and no raw colour", ({ source }) => {
    expect(source).not.toMatch(/holo/i);
    expect(source).not.toMatch(/shadow-overlay|drop-shadow|box-shadow/);
    expect(source).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|oklch\(/i);
  });

  it("reads a month on the glass surface, with the line of each simulation", () => {
    const reading = {
      month: "January 2027",
      kind: "Estimate",
      rows: [
        { label: "Constant pace", value: "€1.00" },
        { label: "Buy a sofa", value: "€2.00" },
      ],
    };
    const tip = (positions: number[]) =>
      renderToString(createElement(ReadingTip, { reading, positions, from: 0, to: 0, width: 600 }));

    expect(tip([0, 1])).toMatch(/^<div class="glass /);
    expect(tip([0, 1]).match(/<svg/g)).toHaveLength(2);
    expect(tip([0, 1])).toContain('stroke-dasharray="6 5"');
    // A month every simulation shares has no line of its own.
    expect(tip([])).not.toContain("<svg");
  });
});
