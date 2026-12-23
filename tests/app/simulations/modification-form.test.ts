import { readFileSync } from "node:fs";

import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import en from "../../../messages/en.json";
import fr from "../../../messages/fr.json";
import { AmountsProvider } from "../../../src/components/amount";
import {
  LoanFields,
  ModificationForm,
  SavingsGoalFields,
} from "../../../src/app/simulations/[id]/modification-form";
import { AddModificationMenu } from "../../../src/app/simulations/[id]/modification-list";
import {
  formOf,
  type FieldsProps,
  type FormValues,
  type GoalPreview,
} from "../../../src/app/simulations/[id]/modification-registry";
import {
  addMenuItems,
  type EditorTranslate,
} from "../../../src/app/simulations/[id]/scenario-view";
import { MODIFICATION_TYPES } from "../../../src/domain/modification";
import { flat, withoutHiddenAmounts } from "../page-text";

vi.mock("../../../src/app/simulations/[id]/modification-actions", () => ({}));

const TODAY = "2026-11-29";
const MESSAGES = { en, fr };

function render(node: ReactNode, locale: "en" | "fr" = "en"): string {
  type ProviderProps = ComponentProps<typeof NextIntlClientProvider>;
  const provider = { locale, messages: MESSAGES[locale] } as ProviderProps;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, provider, node));
}

const account = { currency: "EUR", archived: false } as const;
const lookups: FieldsProps["lookups"] = {
  accounts: [
    { ...account, id: 1, name: "Current account", kind: "checking" },
    { ...account, id: 2, name: "Livret A", kind: "savings" },
  ],
  categories: [],
  targets: [],
};

function form(
  type: "savings_goal" | "loan",
  values: FormValues,
  goalPreview?: GoalPreview,
): ReactNode {
  const Fields = type === "loan" ? LoanFields : SavingsGoalFields;
  type FormProps = ComponentProps<typeof ModificationForm>;
  const frame: Omit<FormProps, "children"> = {
    action: async () => null,
    initialValues: { ...formOf(type)!.emptyValues(lookups, TODAY), ...values },
    submitLabel: "Add",
    pendingLabel: "Adding…",
    cancelHref: "/",
  };
  const props = { lookups, today: TODAY, ...(goalPreview ? { goalPreview } : {}) };
  return createElement(ModificationForm, frame as FormProps, createElement(Fields, props));
}

const reached: GoalPreview = {
  kind: "result",
  status: "reached",
  monthlyAmount: 25_715,
  transferCount: 7,
  firstDate: "2026-12-15",
  lastDate: "2027-06-15",
  unplacedTotal: 1_000,
  currency: "EUR",
  savingsCurrency: "EUR",
  sourceName: "Current account",
  savingsName: "Livret A",
  targetAmount: 180_000,
};
const TARGET = { mode: "target" };

/** The estimate signal of a form: from its opening tag to the end of the live region. */
function estimateBlock(html: string): string {
  const [block] = /<div role="group"[^>]*data-estimate="".*?<\/div>/s.exec(html) ?? [];
  if (block === undefined) throw new Error("No estimate signal");
  return block;
}

describe("the type picker", () => {
  it.each(["en", "fr"] as const)(
    "offers each type of the registry with its label: %s",
    (locale) => {
      const translator = createTranslator({
        locale,
        messages: MESSAGES[locale],
        namespace: "simulations.editor",
      });
      const t: EditorTranslate = (key, values) => translator(key as "metaTitle", values);
      const html = render(
        createElement(AddModificationMenu, { items: addMenuItems(4, t) }),
        locale,
      );

      const options = [...html.matchAll(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/gs)];
      expect(options.map(([, href]) => href)).toEqual(
        MODIFICATION_TYPES.map((type) => `/simulations/4/modifications/new?type=${type}`),
      );
      const { types } = MESSAGES[locale].simulations.editor;
      for (const [index, type] of MODIFICATION_TYPES.entries()) {
        expect(flat(options[index]![2]!)).toBe(`${types[type].name}${types[type].description}`);
      }
    },
  );
});

describe("the estimate signal of the savings goal", () => {
  it("is a dashed outline without a fill, whose title says the word to assistive technology only", () => {
    const block = estimateBlock(render(form("savings_goal", TARGET, reached)));

    expect(block).toMatch(/class="[^"]*border-dashed border-border-control[^"]*"/);
    expect(block).not.toMatch(/bg-|holo/);
    expect(block).toContain('Monthly amount needed<span class="sr-only">, estimate</span>');
    // The word is nowhere on screen.
    expect(flat(block.replace(/<span class="sr-only">.*?<\/span>/g, ""))).not.toMatch(
      /estimate\b/i,
    );
  });

  it("marks every amount, uncoloured, so that Hide amounts covers them", () => {
    const node = form("savings_goal", TARGET, reached);
    const shown = estimateBlock(render(node));
    expect(shown).toContain('<span data-amount="">€257.15</span>');
    expect(shown).toContain('<span data-amount="">€10.00</span>');
    expect(shown).not.toMatch(/text-(negative|positive)/);

    const hidden = render(
      // eslint-disable-next-line react/no-children-prop -- the provider's props type requires `children`
      createElement(AmountsProvider, { hidden: true, children: node }),
    );
    expect(withoutHiddenAmounts(estimateBlock(hidden))).not.toContain("€");
  });

  it("gives no figure when the goal is already reached", () => {
    const already = { ...reached, status: "alreadyReached", unplacedTotal: 0 } as GoalPreview;
    const block = estimateBlock(render(form("savings_goal", TARGET, already)));

    expect(block).toContain("Already reached: no transfer is needed.");
    expect(block).not.toContain("data-amount");
  });
});

it("the regular payment of a loan is no estimate, and its amounts follow Hide amounts", () => {
  const html = render(
    form("loan", { principal: "12000", months: "48", annualRate: "4.9", receivedOn: "2027-01-15" }),
  );

  expect(html).not.toContain("data-estimate");
  expect(html).toContain('<span data-amount="">€275.81</span>');
  expect(html.match(/data-amount/g)).toHaveLength(3);
});

it("two copies of a form share no id, since Next.js keeps the page left behind in the document", () => {
  for (const type of ["loan", "savings_goal"] as const) {
    const html = render(createElement("div", null, form(type, {}), form(type, {})));
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
    expect(ids.length, type).toBeGreaterThan(0);
    expect(new Set(ids).size, type).toBe(ids.length);
  }
});

it("no holographic blur is left on the modification forms and the settings", () => {
  const files = [
    "[id]/modification-form.tsx",
    "[id]/modification-page.tsx",
    "[id]/modifications/new/page.tsx",
    "[id]/modifications/[modificationId]/edit/page.tsx",
    "settings/page.tsx",
    "settings/estimation-forms.tsx",
  ];
  for (const file of files) {
    const source = readFileSync(`src/app/simulations/${file}`, "utf8");
    expect(source, file).not.toMatch(/holo/i);
    expect(source, file).not.toContain("text-negative");
  }
});
