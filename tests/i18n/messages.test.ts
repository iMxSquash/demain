import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { createTranslator } from "next-intl";
import { describe, expect, it } from "vitest";

const MESSAGES_DIR = path.join(process.cwd(), "messages");
const REFERENCE_LOCALE = "en";

type Tree = { [key: string]: string | Tree };

function load(locale: string): Tree {
  return JSON.parse(readFileSync(path.join(MESSAGES_DIR, `${locale}.json`), "utf8")) as Tree;
}

function flatten(tree: Tree, prefix = ""): Record<string, string> {
  return Object.entries(tree).reduce<Record<string, string>>(
    (flat, [key, value]) =>
      typeof value === "string"
        ? { ...flat, [`${prefix}${key}`]: value }
        : { ...flat, ...flatten(value, `${prefix}${key}.`) },
    {},
  );
}

// `{name}` and the argument of `{name, plural, ...}`.
function valuesOf(text: string): string[] {
  return [...new Set([...text.matchAll(/\{(\w+)(?:\}|,)/g)].map((m) => m[1] ?? ""))];
}

function pluralsOf(text: string): string[] {
  return [...text.matchAll(/\{(\w+),\s*(?:plural|selectordinal),/g)].map((m) => m[1] ?? "");
}

// A plural argument needs a number; any other value is shown as `[name]`.
const PLURAL_SAMPLE = 2;

function tagsOf(text: string): string[] {
  return [...new Set([...text.matchAll(/<(\w+)>/g)].map((m) => m[1] ?? ""))];
}

// Names of the {values} and <tags> a message expects.
function placeholdersOf(text: string): string[] {
  return [...valuesOf(text), ...tagsOf(text).map((tag) => `<${tag}>`)].sort();
}

const LOCALES = readdirSync(MESSAGES_DIR)
  .filter((file) => file.endsWith(".json"))
  .map((file) => file.slice(0, -".json".length));
const REFERENCE = flatten(load(REFERENCE_LOCALE));

describe("translation files", () => {
  it.each(LOCALES)("%s is a valid BCP 47 language tag", (locale) => {
    expect(() => Intl.getCanonicalLocales(locale)).not.toThrow();
  });

  it.each(LOCALES)("%s has exactly the keys of the reference file", (locale) => {
    expect(Object.keys(flatten(load(locale))).sort()).toEqual(Object.keys(REFERENCE).sort());
  });

  it.each(LOCALES)("%s has no empty message", (locale) => {
    const empty = Object.entries(flatten(load(locale))).filter(([, text]) => text.trim() === "");
    expect(empty).toEqual([]);
  });

  it.each(LOCALES)("%s keeps the placeholders of the reference", (locale) => {
    const translated = flatten(load(locale));
    for (const [key, reference] of Object.entries(REFERENCE)) {
      const text = translated[key];
      if (text === undefined) continue;
      expect(placeholdersOf(text), key).toEqual(placeholdersOf(reference));
    }
  });

  it.each(LOCALES)("%s formats every message with its values", (locale) => {
    const messages = load(locale);
    const t = createTranslator({
      locale,
      messages,
      onError: (error) => {
        throw error;
      },
    });

    for (const [key, text] of Object.entries(flatten(messages))) {
      const plurals = pluralsOf(text);
      const sampleOf = (name: string) => (plurals.includes(name) ? PLURAL_SAMPLE : `[${name}]`);
      const values = Object.fromEntries(valuesOf(text).map((name) => [name, sampleOf(name)]));
      // A tag is rendered as its content.
      const tags = Object.fromEntries(
        tagsOf(text).map((name) => [name, (chunks: unknown) => String(chunks)]),
      );
      // The keys are dynamic here, which the typed translator cannot express.
      const output = String(
        (t.rich as (key: string, values: object) => unknown)(key, {
          ...values,
          ...tags,
        }),
      );

      // An apostrophe before a brace would silently swallow a value.
      for (const name of valuesOf(text)) {
        // A plural without "#" only chooses its words: its number is not in the text.
        if (plurals.includes(name) && !text.includes("#")) continue;
        expect(output, key).toContain(String(sampleOf(name)));
      }
    }
  });
});

describe("title of the current month on Home", () => {
  type Messages = { home: { monthTitle: string } };
  const title = (locale: string, month: string, day: number) =>
    createTranslator({ locale, messages: load(locale) as unknown as Messages, namespace: "home" })(
      "monthTitle",
      {
        month,
        day,
      },
    );

  it.each([
    [1, "December, to the 1st"],
    [2, "December, to the 2nd"],
    [3, "December, to the 3rd"],
    [11, "December, to the 11th"],
    [21, "December, to the 21st"],
  ])("writes the English ordinal of %i", (day, expected) => {
    expect(title("en", "December", day)).toBe(expected);
  });

  it.each([
    [1, "Décembre, au 1er"],
    [2, "Décembre, au 2"],
  ])("writes the French day %i", (day, expected) => {
    expect(title("fr", "Décembre", day)).toBe(expected);
  });
});
