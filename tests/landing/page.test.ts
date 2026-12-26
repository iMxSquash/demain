import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const landing = new URL("../../landing/", import.meta.url);
const page = readFileSync(new URL("index.html", landing), "utf8");

const NAMED_ENTITIES: Record<string, string> = { "&nbsp;": " ", "&amp;": "&" };
// Text between the tags of our own page: an extraction for comparison, not a sanitizer.
const visibleText = (markup: string) =>
  markup
    .split(/<[^>]*>/)
    .join("")
    .replace(/&\w+;/g, (entity) => NAMED_ENTITIES[entity] ?? entity)
    .replace(/\s+/g, " ")
    .trim();

describe("landing page", () => {
  it("has one main title", () => {
    expect(page.match(/<h1[\s>]/g)).toHaveLength(1);
  });

  it("describes in the JSON-LD the questions it shows, word for word", () => {
    const [, json = ""] =
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(page) ?? [];
    const graph: { "@type": string; mainEntity?: unknown }[] = JSON.parse(json)["@graph"];
    const shown = [...page.matchAll(/<h3>([^<]*)<\/h3>\s*<\/summary>\s*<p>([\s\S]*?)<\/p>/g)];

    expect(shown.length).toBeGreaterThan(0);
    expect(graph.find((node) => node["@type"] === "FAQPage")?.mainEntity).toEqual(
      shown.map(([, question = "", answer = ""]) => ({
        "@type": "Question",
        name: visibleText(question),
        acceptedAnswer: { "@type": "Answer", text: visibleText(answer) },
      })),
    );
  });

  it("only refers to files that exist, and loads none from another site", () => {
    const loaded = [...page.matchAll(/<(?:img|source|script|link)\b[^>]*>/gi)]
      .map(([tag]) => tag)
      .filter((tag) => !tag.includes('rel="canonical"'))
      .flatMap((tag) => [...tag.matchAll(/\b(?:src|srcset|href)="([^"]+)"/g)])
      .flatMap(([, value = ""]) =>
        value.split(",").map((candidate) => candidate.trim().replace(/ .*/, "")),
      );

    expect(loaded.length).toBeGreaterThan(0);
    expect(loaded.filter((path) => !existsSync(new URL(path, landing)))).toEqual([]);
    expect(loaded.filter((path) => new URL(path, landing).protocol !== "file:")).toEqual([]);
  });
});
