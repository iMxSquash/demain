/**
 * Keeps the classes, shadows and gradient that the identity removed out of `src/`
 * (DESIGN.md sections 16, 22 and 25).
 * Tailwind drops an unknown class without any error, so a class of the old palette
 * would build and leave its element unstyled.
 */

const PALETTE =
  "white|black|slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";

const FORBIDDEN_CLASSES: readonly RegExp[] = [
  // Default palette colours: `bg-blue-800`, `text-white`, `backdrop:bg-black/40`, `stroke-neutral-300`
  new RegExp(
    `^(bg|text|border(-[xytrblse])?|fill|stroke|ring|ring-offset|inset-ring|outline|divide|decoration|placeholder|accent|caret|from|via|to|shadow)-(${PALETTE})(-\\d+)?(/\\d+)?$`,
  ),
  // The other namespaces that globals.css resets: their named steps no longer compile.
  /^rounded(-[trblse]{1,2})?(-(xs|sm|md|lg|xl|\dxl))?$/,
  /^font-(thin|extralight|normal|semibold|bold|extrabold|black)$/,
  /^text-(xs|sm|base|lg|xl|\dxl)$/,
  /^leading-(tight|snug|normal|relaxed|loose)$/,
  /^tracking-(tighter|tight|normal|wide|wider|widest)$/,
  /^ease-(in|out|in-out)$/,
  /^animate-(spin|ping|pulse|bounce)$/,
  // Tailwind does not read durations from the theme, so `duration-*` still compiles;
  // transitions take the motion tokens through their defaults (DESIGN.md section 6).
  /^duration-/,
  // The old identity: its holographic utility, its shadows and its tokens
  /^holo$/,
  /^((drop|inset)-)?shadow(-(?!none$).+)?$/,
  /-(surface-sunken|(on-)?accent|(accent|positive|negative|warning)-tint)(\/\d+)?$/,
  /^rounded(-[trblse]{1,2})?-tile$/,
];

// No shadow in Brume: depth comes from the surfaces and the glass (DESIGN.md section 22).
const SHADOW = /(?:box|drop)-shadow/g;
const HOLO_GRADIENT = /--gradient-holo/g;

// A colour is a token of tokens.css, never a value written in a component. The
// lookahead keeps in-page anchors such as `#add-row` out.
const HEX_COLOUR = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi;

const STRING_LITERAL = /"[^"\n]*"|'[^'\n]*'|`[^`]*`/g;

function baseClass(token: string): string {
  return (token.split(":").pop() ?? "").replace(/^!|!$/g, "");
}

function findForbiddenClasses(source: string): string[] {
  // Quotes and braces also split, for the classes picked inside a template literal.
  const tokens = (source.match(STRING_LITERAL) ?? []).flatMap((literal) =>
    literal.split(/[\s"'`${}]+/),
  );
  return tokens.filter((token) => {
    const base = baseClass(token);
    return FORBIDDEN_CLASSES.some((pattern) => pattern.test(base));
  });
}

/** Every class, colour, shadow or holographic gradient of `source` that the identity refuses. */
export function findIdentityViolations(source: string, fileName: string): string[] {
  const isStylesheet = fileName.endsWith(".css");
  return [
    ...(isStylesheet ? [] : findForbiddenClasses(source)),
    ...(fileName.endsWith(".tsx") ? (source.match(HEX_COLOUR) ?? []) : []),
    ...(isStylesheet ? (source.match(SHADOW) ?? []) : []),
    ...(source.match(HOLO_GRADIENT) ?? []),
  ];
}
