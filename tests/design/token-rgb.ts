import { readFileSync } from "node:fs";

import type { Rgb } from "../../e2e/colors";

const TOKENS_CSS = readFileSync("src/app/tokens.css", "utf8");

/** What tokens.css declares for a token, without its two dashes. */
function declaration(token: string): string {
  const start = TOKENS_CSS.indexOf(`--${token}: `);
  if (start === -1) throw new Error(`Token --${token} not found in tokens.css`);
  return TOKENS_CSS.slice(start + token.length + 4, TOKENS_CSS.indexOf(";", start));
}

/** The oklch value a token takes in a theme, as sRGB (the CSS Color 4 matrices). */
export function tokenRgb(token: string, theme: "light" | "dark"): Rgb {
  const value = declaration(token);
  const alias = /^var\(--([\w-]+)\)$/.exec(value)?.[1];
  if (alias !== undefined) return tokenRgb(alias, theme);
  const [l = 0, c = 0, hue = 0] = [...value.matchAll(/oklch\(([^)]*)\)/g)]
    [theme === "light" ? 0 : 1]![1]!.split(" ")
    .map(Number);
  const a = c * Math.cos((hue * Math.PI) / 180);
  const b = c * Math.sin((hue * Math.PI) / 180);
  const long = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const medium = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const short = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const channel = (linear: number) =>
    255 * (linear <= 0.0031308 ? 12.92 * linear : 1.055 * linear ** (1 / 2.4) - 0.055);
  return {
    r: channel(4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short),
    g: channel(-1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short),
    b: channel(-0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short),
  };
}
