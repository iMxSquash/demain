// The simulations of a comparison take the colours of DESIGN.md section 29. A line, a marker or a bar
// needs 3:1 against what it is drawn on (WCAG 1.4.11): the card, and the band that starts at Today.
import { describe, expect, it } from "vitest";

import { contrast } from "../../e2e/colors";
import { tokenRgb } from "./token-rgb";

const SERIES = ["series-1", "series-2", "series-3", "series-4"];
const GROUNDS = { surface: "color-surface", band: "color-control" };

describe.each(["light", "dark"] as const)("series colours, %s theme", (theme) => {
  const ratio = (a: string, b: string) => contrast(tokenRgb(a, theme), tokenRgb(b, theme));

  it.each(SERIES)("%s reads at 3:1 or more on the card and on the band", (series) => {
    for (const [name, ground] of Object.entries(GROUNDS)) {
      expect(ratio(series, ground), `${series} on the ${name}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("gives each position a colour of its own", () => {
    const colours = SERIES.map((series) => JSON.stringify(tokenRgb(series, theme)));

    expect(new Set(colours).size).toBe(SERIES.length);
  });
});
