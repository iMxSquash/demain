import { describe, expect, it } from "vitest";

import { readSourceFiles } from "./source-files";

// ADR-011 and Module boundaries: the real views never reach the estimation or the simulations.
// Only direct imports are checked.
const SIMULATION_MODULE = /variable-estimate|simulation|modification|scenario/;
// The specifier of a static, side-effect or dynamic import, or of a re-export, also on the last
// line of an import that Prettier splits.
const IMPORT_SPECIFIER = /(?:^import|\bfrom|\bimport\s*\()\s*["']([^"']+)["']/;

const REAL_VIEW_FILES = [
  ...readSourceFiles("src/ledger").filter(({ relative }) =>
    /^src\/ledger\/(?:projection|calendar|synthesis)\.ts$/.test(relative),
  ),
  // The data loader of the real chart is included with its components.
  ...readSourceFiles("src/app").filter(({ relative }) =>
    /^src\/app\/(?:real-chart[^/]*|calendar\/.*|synthesis\/.*)$/.test(relative),
  ),
];

describe("source boundaries", () => {
  it("the real views do not import the simulation modules", () => {
    expect(REAL_VIEW_FILES.map(({ relative }) => relative)).toEqual(
      expect.arrayContaining([
        "src/ledger/projection.ts",
        "src/ledger/calendar.ts",
        "src/ledger/synthesis.ts",
        "src/app/real-chart.tsx",
        "src/app/real-chart-data.ts",
        "src/app/calendar/page.tsx",
        "src/app/synthesis/page.tsx",
      ]),
    );

    const offenders = REAL_VIEW_FILES.flatMap(({ relative, codeLines }) =>
      codeLines
        .filter(({ text }) => SIMULATION_MODULE.test(IMPORT_SPECIFIER.exec(text)?.[1] ?? ""))
        .map(({ line, text }) => `${relative}:${line}: ${text}`),
    );
    expect(offenders).toEqual([]);
  });
});
