import { readFileSync } from "node:fs";
import path from "node:path";

import { compile } from "tailwindcss";
import { describe, expect, it } from "vitest";

import { readSourceFiles } from "../source-files";
import { findIdentityViolations } from "./identity-guard";

const SOURCE_FILES = readSourceFiles("src", /\.(tsx?|css)$/).map(({ relative, text }) => ({
  file: relative,
  source: text,
}));

describe("identity guard", () => {
  it("scans the components of src", () => {
    expect(SOURCE_FILES.map(({ file }) => file)).toContain(path.join("src", "app", "layout.tsx"));
  });

  it("scans the stylesheets of src", () => {
    const files = SOURCE_FILES.map(({ file }) => file);

    expect(files).toContain(path.join("src", "app", "globals.css"));
    expect(files).toContain(path.join("src", "app", "home", "home.module.css"));
  });

  it("finds no refused class or colour in src", () => {
    const violations = SOURCE_FILES.flatMap(({ file, source }) =>
      findIdentityViolations(source, file).map((violation) => `${file}: ${violation}`),
    );

    expect(violations).toEqual([]);
  });

  it("rejects the old blue button fill", () => {
    const source = `<button className="min-h-11 bg-blue-800 px-4">Save</button>`;

    expect(findIdentityViolations(source, "button.tsx")).toEqual(["bg-blue-800"]);
  });

  it("rejects a class chosen inside a template literal", () => {
    const source = 'className={`border-2 ${isError ? "border-red-800" : "border-green-800"}`}';

    expect(findIdentityViolations(source, "toast.tsx")).toEqual([
      "border-red-800",
      "border-green-800",
    ]);
  });

  it("rejects a duration class, with or without a variant", () => {
    const source = `const CLASS = "transition-colors duration-200 hover:duration-75";`;

    expect(findIdentityViolations(source, "chip.ts")).toEqual([
      "duration-200",
      "hover:duration-75",
    ]);
  });

  it("rejects a hex colour in a component", () => {
    const source = `<rect fill="#1d4ed8" stroke="#fff" />`;

    expect(findIdentityViolations(source, "mark.tsx")).toEqual(["#1d4ed8", "#fff"]);
  });

  it("rejects the other default theme values that no longer compile", () => {
    const source = `const CLASS = "rounded-lg rounded-t leading-tight tracking-wide ease-in-out animate-spin border-t-neutral-300 ring-offset-white inset-ring-red-800";`;

    expect(findIdentityViolations(source, "card.ts")).toEqual([
      "rounded-lg",
      "rounded-t",
      "leading-tight",
      "tracking-wide",
      "ease-in-out",
      "animate-spin",
      "border-t-neutral-300",
      "ring-offset-white",
      "inset-ring-red-800",
    ]);
  });

  it("rejects the holo class in a component", () => {
    const source = `<section className="rounded-card holo p-6">Estimate</section>`;

    expect(findIdentityViolations(source, "card.tsx")).toEqual(["holo"]);
  });

  it("rejects the classes of the tokens the old identity took away", () => {
    const classes =
      "shadow-overlay shadow-raised drop-shadow-md shadow-[0_1px_2px_black] bg-surface-sunken text-accent text-on-accent hover:bg-accent-tint bg-warning-tint rounded-tile";

    expect(findIdentityViolations(`const CLASS = "${classes}";`, "card.ts")).toEqual(
      classes.split(" "),
    );
  });

  it.each([
    ["box-shadow", ".card { box-shadow: 0 1px 2px black; }"],
    ["drop-shadow", ".line { filter: drop-shadow(0 0 5px currentColor); }"],
  ])("rejects %s in a stylesheet", (violation, source) => {
    expect(findIdentityViolations(source, "card.module.css")).toEqual([violation]);
  });

  it.each(["tokens.css", "card.module.css", "card.tsx", "card.ts"])(
    "rejects the holographic gradient in %s",
    (fileName) => {
      const source = "background: var(--gradient-holo);";

      expect(findIdentityViolations(source, fileName)).toEqual(["--gradient-holo"]);
    },
  );

  it("accepts the colour stops of the logo", () => {
    const source = ".sky { stop-color: var(--holo-sky); }";

    expect(findIdentityViolations(source, "logo.module.css")).toEqual([]);
  });

  it("accepts the static utilities that still compile", () => {
    const source = `const CLASS = "rounded-full rounded-none leading-none leading-6 ease-linear animate-none border-t-divider";`;

    expect(findIdentityViolations(source, "card.ts")).toEqual([]);
  });

  it("accepts the identity utilities and in-page anchors", () => {
    const source = `<a href="#content" className="bg-surface text-text-muted border-border-control bg-control text-label rounded-pill font-medium tabular-nums font-mono stroke-divider fill-text">Skip</a>`;

    expect(findIdentityViolations(source, "link.tsx")).toEqual([]);
  });

  it("accepts the Brume utilities", () => {
    const source = `<span className="bg-cat-peach rounded-capsule rounded-card-compact text-text-dim border-border-glass bg-glass-hover bg-surface-glass bg-selection text-on-selection">Courses</span>`;

    expect(findIdentityViolations(source, "chip.tsx")).toEqual([]);
  });

  it("accepts the light weight of the text face", () => {
    expect(findIdentityViolations(`<p className="font-light">1 296</p>`, "amount.tsx")).toEqual([]);
  });

  it("rejects the bold weight, above the axis of the text face", () => {
    expect(findIdentityViolations(`<p className="font-bold">1 296</p>`, "amount.tsx")).toEqual([
      "font-bold",
    ]);
  });
});

// Builds the app stylesheet with Tailwind itself: a utility the theme does not map compiles to
// nothing, which the pattern guard above cannot see.
async function buildUtilities(candidates: string[]): Promise<string> {
  const read = (file: string) => readFileSync(file, "utf8");
  const compiler = await compile(read("src/app/globals.css"), {
    base: "src/app",
    loadStylesheet: async (id, base) => {
      const file =
        id === "tailwindcss" ? "node_modules/tailwindcss/index.css" : path.join(base, id);
      return { path: file, base: path.dirname(file), content: read(file) };
    },
  });
  return compiler.build(candidates);
}

describe("Brume theme mapping", () => {
  it.each([
    ["bg-cat-peach", "background-color: var(--color-cat-peach)"],
    ["rounded-capsule", "border-radius: var(--radius-capsule)"],
    ["rounded-card-compact", "border-radius: var(--radius-card-compact)"],
    ["rounded-option", "border-radius: var(--radius-option)"],
    ["rounded-checkbox", "border-radius: var(--radius-checkbox)"],
    ["bg-surface-float", "background-color: var(--color-surface-float)"],
    ["text-text-dim", "color: var(--color-text-dim)"],
    ["border-border-glass", "border-color: var(--color-border-glass)"],
    ["bg-glass-hover", "background-color: var(--color-glass-hover)"],
    ["bg-surface-glass", "background-color: var(--color-surface-glass)"],
    ["bg-selection", "background-color: var(--color-selection)"],
    ["text-on-selection", "color: var(--color-on-selection)"],
  ])("compiles %s", async (candidate, declaration) => {
    expect(await buildUtilities([candidate])).toContain(declaration);
  });
});
