import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import frMessages from "../../messages/fr.json";
import messages from "../../messages/en.json";

describe("the four forms use the shared choice controls", () => {
  const FORMS = [
    "src/app/imports/import-form.tsx",
    "src/app/categories/categorize-form.tsx",
    "src/app/backup/restore-form.tsx",
    "src/app/balances/summary/summary-balances-form.tsx",
  ];

  it.each(FORMS)("%s has no bare checkbox, file input or details", (file) => {
    const source = readFileSync(path.join(process.cwd(), file), "utf8");

    expect(source).not.toContain('type="checkbox"');
    expect(source).not.toContain('type="file"');
    expect(source).not.toContain("<details");
  });

  it.each([
    "src/app/imports/staged-file-card.tsx",
    "src/app/imports/staged-file-tools.tsx",
    "src/app/imports/staged-row-editor.tsx",
    "src/app/imports/rule-proposals-panel.tsx",
  ])("%s has no bare checkbox or details", (file) => {
    const source = readFileSync(path.join(process.cwd(), file), "utf8");

    expect(source).not.toContain('type="checkbox"');
    expect(source).not.toContain("<details");
  });
});

describe("warnings use the Notice", () => {
  it.each([
    "src/app/backup/page.tsx",
    "src/app/balances/summary/summary-balances-form.tsx",
    "src/app/imports/staged-file-card.tsx",
    "src/app/imports/rule-proposals-panel.tsx",
  ])("%s writes its warnings through Notice", (file) => {
    const source = readFileSync(path.join(process.cwd(), file), "utf8");

    expect(source).toContain("<Notice");
  });

  it.each([
    ["en", "Warning:", messages],
    ["fr", "Attention :", frMessages],
  ])("no %s message that a Notice shows starts with the word itself", (_locale, word, tree) => {
    const text = JSON.stringify(tree);

    expect(text).not.toMatch(new RegExp(`"(?:shadowed|jsonWarning|restoreWarning)": "${word}`));
  });
});

describe("plain action buttons use the shared classes (DESIGN.md section 25)", () => {
  // Raw buttons kept on purpose: custom widgets, or controls that a later screen issue redraws.
  const KEPT: Record<string, string> = {
    "src/components/button.tsx": "the shared Button itself",
    "src/components/select.tsx": "the trigger and options of the Select widget",
    "src/components/date-picker.tsx": "the trigger field and the day cells of the calendar grid",
    "src/charts/month-zoom.tsx": "the zoom controls of the chart",
    "src/app/simulations/settings/estimation-forms.tsx": "a hidden submit that lets Enter save",
    "src/app/transactions/add-transaction-keypad.tsx": "the 52 px keys of the keypad widget",
    "src/app/transactions/add-transaction-form.tsx":
      "the label suggestions and the new-category tile, drawn with the chip classes (section 27)",
  };
  // Every raw button of these files is a shared round button.
  const ROUND = [
    "src/app/amounts/amounts-toggle.tsx",
    "src/app/categories/page.tsx",
    "src/app/confirm-action-button.tsx",
    "src/app/feedback/toast-provider.tsx",
    "src/app/password-input.tsx",
    "src/app/simulations/scenario-controls.tsx",
    "src/app/theme/theme-toggle.tsx",
    "src/app/transactions/add-transaction-dialog.tsx",
  ];

  function sourcesWithButtons(dir: string): string[] {
    return readdirSync(path.join(process.cwd(), dir), { recursive: true, encoding: "utf8" })
      .filter((file) => file.endsWith(".tsx"))
      .map((file) => path.join(dir, file))
      .filter((file) => readFileSync(path.join(process.cwd(), file), "utf8").includes("<button"));
  }

  it("keeps a raw button only in a listed widget or as a shared round button", () => {
    const found = sourcesWithButtons("src").sort();

    expect(found).toEqual([...Object.keys(KEPT), ...ROUND].sort());
  });

  it.each(ROUND)("%s draws each raw button with roundButtonClass", (file) => {
    const source = readFileSync(path.join(process.cwd(), file), "utf8");
    const tags = source.match(/<button\b[\s\S]*?className=\{[^\n]*/g) ?? [];

    expect(tags.length).toBe(source.split("<button").length - 1);
    for (const tag of tags) expect(tag).toMatch(/roundButtonClass\(|BUTTON_CLASS/);
  });

  it.each(["src/app/theme/theme-switcher.tsx", "src/app/locale/locale-switcher.tsx"])(
    "%s submits with the shared Button",
    (file) => {
      expect(readFileSync(path.join(process.cwd(), file), "utf8")).toContain(
        '<Button type="submit" variant="secondary">',
      );
    },
  );
});
