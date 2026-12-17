import { expect } from "vitest";

/** What is read on screen: no tag, and the no-break spaces as plain ones. */
const textOf = (html: string) =>
  html
    .replace(/<[^>]+>/g, "|")
    .replace(/&#x27;/g, "'")
    .replace(/[  ]/g, " ")
    .replace(/\|+/g, "|");
export const flat = (html: string) => textOf(html).replace(/\|/g, "");
export const headings = (html: string, level: 1 | 2 | 3) =>
  [...html.matchAll(new RegExp(`<h${level}[^>]*>(.*?)</h${level}>`, "g"))].map((match) =>
    flat(match[1]!),
  );
/** From the title of a block to the end of its section. */
export const block = (html: string, title: string) => {
  const start = html.indexOf(`>${title}</h2>`);
  expect(start).toBeGreaterThan(-1);
  return html.slice(start, html.indexOf("</section>", start));
};

/** Amount holds no tag but the runs of the balance, so its spans are removed innermost first. */
export const withoutHiddenAmounts = (html: string) =>
  html
    .replace(/<span class="[^"]*minor[^"]*">([^<]*)<\/span>/gi, "$1")
    .replace(/<span data-amount=""[^>]*aria-hidden="true"[^>]*>[^<]*<\/span>/g, "");
