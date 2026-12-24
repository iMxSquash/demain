import { expect, it } from "vitest";

import { scripts } from "../package.json";

// Next.js sends anonymous telemetry unless told otherwise: nothing leaves the server by default.
it.each(["dev", "build", "start"] as const)(
  "npm run %s turns the Next.js telemetry off",
  (name) => {
    expect(scripts[name]).toBe(`NEXT_TELEMETRY_DISABLED=1 next ${name}`);
  },
);
