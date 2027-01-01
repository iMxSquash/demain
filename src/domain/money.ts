/**
 * Money core: amounts are integers in the currency's minor unit (cents for EUR).
 * Pure functions, no floating-point step anywhere. See DOMAIN invariant 1 and ADR-007.
 */

import { messageRef, type MessageRef } from "./message.ts";

/** How the currency is written: "€1,143.88" (symbol) or "EUR 1,143.88" (code, which a screen reader spells out). */
type CurrencyDisplay = "symbol" | "code";

/** Whether a positive amount is written with its "+" (a move of money) or not (a balance). */
type SignDisplay = "auto" | "exceptZero";

const formatters = new Map<string, Intl.NumberFormat>();

// Building an Intl.NumberFormat is far more expensive than using it, and imports
// format or parse thousands of amounts with the same few currencies.
function getCurrencyFormatter(
  locale: string,
  currency: string,
  currencyDisplay: CurrencyDisplay = "symbol",
  signDisplay: SignDisplay = "auto",
): Intl.NumberFormat {
  const key = `${locale}|${currency}|${currencyDisplay}|${signDisplay}`;
  let formatter = formatters.get(key);
  if (formatter === undefined) {
    formatter = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      currencyDisplay,
      signDisplay,
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

/**
 * Divides two integers and rounds to the nearest integer, ties away from zero.
 * This is the single rounding step for averages, percentages and interest.
 */
export function divideRound(numerator: number, denominator: number): number {
  if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator)) {
    throw new RangeError(`divideRound expects safe integers, got ${numerator} and ${denominator}`);
  }
  if (denominator === 0) {
    throw new RangeError("divideRound cannot divide by zero");
  }

  const remainder = numerator % denominator;
  // The difference is a multiple of the denominator, so this division is exact.
  const truncated = (numerator - remainder) / denominator;
  const isNegative = numerator < 0 !== denominator < 0;
  const absRemainder = Math.abs(remainder);
  const absDenominator = Math.abs(denominator);
  // Compares against the complement rather than doubling, which could leave the safe range.
  const isAtLeastHalf = absRemainder >= absDenominator - absRemainder;
  const rounded = isAtLeastHalf ? truncated + (isNegative ? -1 : 1) : truncated;

  // Normalizes negative zero, produced by a zero numerator over a negative denominator.
  return rounded === 0 ? 0 : rounded;
}

/** `divideRound` for products that leave the safe integer range, with the same rounding. */
export function divideRoundBig(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) throw new RangeError("divideRoundBig cannot divide by zero");
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  const absRemainder = remainder < 0n ? -remainder : remainder;
  const absDenominator = denominator < 0n ? -denominator : denominator;
  if (absRemainder * 2n < absDenominator) return quotient;
  return numerator < 0n !== denominator < 0n ? quotient - 1n : quotient + 1n;
}

/**
 * Whole percentages of non-negative integers that add up to 100 (largest remainder): each value
 * gets its floor, then the points left go to the largest remainders, the earlier value on a tie.
 * Empty, or all zero, gives zeros.
 */
export function percentShares(values: readonly number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total === 0) return values.map(() => 0);
  const shares = values.map((value) => Math.floor((value * 100) / total));
  const left = 100 - shares.reduce((sum, share) => sum + share, 0);
  values
    .map((value, index) => ({ index, remainder: (value * 100) % total }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index)
    .slice(0, left)
    .forEach(({ index }) => shares[index]!++);
  return shares;
}

/** The symbol of a currency as `locale` writes it ("€"), or its code when it has none. */
export function currencySymbol(currency: string, locale: string): string {
  const parts = getCurrencyFormatter(locale, currency).formatToParts(0);
  return parts.find((part) => part.type === "currency")?.value ?? currency;
}

export function currencyDecimals(currency: string): number {
  // Intl carries the ISO 4217 minor units, which avoids maintaining our own table.
  const { maximumFractionDigits } = getCurrencyFormatter("en", currency).resolvedOptions();
  if (maximumFractionDigits === undefined) {
    throw new RangeError(`No minor unit known for currency ${currency}`);
  }
  return maximumFractionDigits;
}

export class MoneyParseError extends Error {
  readonly ref: MessageRef;

  /** `message`: English text for logs and tests, users read the translation of `ref`. */
  constructor(message: string, ref: MessageRef) {
    super(message);
    this.name = "MoneyParseError";
    this.ref = ref;
  }
}

function invalidAmount(text: string, reason: string, ref: MessageRef): MoneyParseError {
  return new MoneyParseError(`Invalid amount "${text}": ${reason}`, ref);
}

// Sign and currency token may each sit on either side of the digits ("-12 €",
// "€ -12", "-€12.50"). The body must start with a digit, so letters alone are
// never mistaken for a currency code.
const AMOUNT_PATTERN =
  /^(?<signBefore>[+\-−])?\s*(?<leadToken>\p{Sc}|[A-Za-z]{3})?\s*(?<signAfter>[+\-−])?\s*(?<body>\d[\d\s.,]*?)\s*(?<trailToken>\p{Sc}|[A-Za-z]{3})?$/u;

/** The character that separates the units from the decimals, as a file writes it. */
export type DecimalMark = "," | ".";

// Plain digits, or groups of three joined by one consistent separator.
const GROUPED_INTEGER = /^(?:\d+|\d{1,3}([.,])\d{3}(?:\1\d{3})*)$/;

// With the decimal mark known, the other mark is the only group separator allowed.
const GROUPED_INTEGER_BY_MARK: Record<DecimalMark, RegExp> = {
  ",": /^(?:\d+|\d{1,3}(?:\.\d{3})+)$/,
  ".": /^(?:\d+|\d{1,3}(?:,\d{3})+)$/,
};

function splitSignAndBody(text: string, currency: string): { isNegative: boolean; body: string } {
  const groups = AMOUNT_PATTERN.exec(text.trim())?.groups;
  const body = groups?.["body"];
  if (groups === undefined || body === undefined) {
    throw invalidAmount(
      text,
      "expected digits with optional separators",
      messageRef("amountExpectedDigits", { text }),
    );
  }

  if (groups["signBefore"] !== undefined && groups["signAfter"] !== undefined) {
    throw invalidAmount(text, "more than one sign", messageRef("amountMoreThanOneSign", { text }));
  }
  const sign = groups["signBefore"] ?? groups["signAfter"];

  if (groups["leadToken"] !== undefined && groups["trailToken"] !== undefined) {
    throw invalidAmount(
      text,
      "more than one currency symbol or code",
      messageRef("amountMoreThanOneCurrency", { text }),
    );
  }
  const token = groups["leadToken"] ?? groups["trailToken"];
  // A symbol is not checked because it is ambiguous ("$"); an ISO code must match.
  const isCode = token !== undefined && /^[A-Za-z]/.test(token);
  if (isCode && token.toUpperCase() !== currency.toUpperCase()) {
    throw invalidAmount(
      text,
      `amount is in ${token.toUpperCase()}, expected ${currency}`,
      messageRef("amountWrongCurrency", {
        text,
        found: token.toUpperCase(),
        expected: currency,
      }),
    );
  }

  return {
    isNegative: sign === "-" || sign === "−",
    body: body.replace(/\s/g, ""),
  };
}

/**
 * Splits at the decimal separator, if any. Without a known mark, the last
 * separator is the decimal one when it is the only separator of its kind or
 * when the other kind is also present ("1.143,88"); otherwise every separator
 * is a group separator. With a known mark, only its last occurrence is decimal.
 */
function splitDecimal(
  body: string,
  decimalMark: DecimalMark | undefined,
): {
  integerPart: string;
  fractionPart: string;
  hasDecimalSeparator: boolean;
} {
  const lastIndex =
    decimalMark === undefined
      ? Math.max(body.lastIndexOf("."), body.lastIndexOf(","))
      : body.lastIndexOf(decimalMark);
  const separator = body[lastIndex];
  const otherKind = separator === "." ? "," : ".";
  const isDecimal =
    separator !== undefined &&
    (decimalMark !== undefined ||
      body.indexOf(separator) === lastIndex ||
      body.includes(otherKind));

  if (!isDecimal) {
    return { integerPart: body, fractionPart: "", hasDecimalSeparator: false };
  }
  return {
    integerPart: body.slice(0, lastIndex),
    fractionPart: body.slice(lastIndex + 1),
    hasDecimalSeparator: true,
  };
}

/**
 * Parses a text amount ("1 143,88 €", "1,143.88", "-12.5") to integer minor
 * units by string handling only: no floating-point number is involved.
 * `decimalMark` is the one the whole file uses: it settles "1,234" (1234 with
 * the point, 1.234 with the comma) and rejects the other mark as a decimal one.
 */
export function parseAmount(text: string, currency: string, decimalMark?: DecimalMark): number {
  const decimals = currencyDecimals(currency);
  const { isNegative, body } = splitSignAndBody(text, currency);
  const { integerPart, fractionPart, hasDecimalSeparator } = splitDecimal(body, decimalMark);
  const groupedInteger =
    decimalMark === undefined ? GROUPED_INTEGER : GROUPED_INTEGER_BY_MARK[decimalMark];

  if (!groupedInteger.test(integerPart)) {
    throw invalidAmount(
      text,
      "misplaced separator",
      messageRef("amountMisplacedSeparator", { text }),
    );
  }
  if (hasDecimalSeparator && fractionPart.length === 0) {
    throw invalidAmount(
      text,
      "missing digits after the decimal separator",
      messageRef("amountMissingDecimals", { text }),
    );
  }
  if (fractionPart.length > decimals) {
    throw invalidAmount(
      text,
      `${currency} has ${decimals} decimal digits at most`,
      messageRef("amountTooManyDecimals", { text, currency, decimals }),
    );
  }

  const digits = integerPart.replace(/[.,]/g, "") + fractionPart.padEnd(decimals, "0");
  const value = BigInt(digits);
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw invalidAmount(text, "amount is too large", messageRef("amountTooLarge", { text }));
  }

  // BigInt has no negative zero, so "-0,00" comes out as a plain 0.
  return Number(isNegative ? -value : value);
}

// What tells the mark of one amount: a cell with both marks, a mark repeated,
// or a lone mark followed by other than three digits. "1,234" is no clue, as
// it is 1.234 in one convention and 1234 in the other.
function markClue(body: string): DecimalMark | null {
  const lastIndex = Math.max(body.lastIndexOf("."), body.lastIndexOf(","));
  const last = body[lastIndex];
  if (last !== "." && last !== ",") return null;

  const other = last === "." ? "," : ".";
  if (body.includes(other)) return last;
  if (body.indexOf(last) !== lastIndex) return other;
  return body.length - lastIndex - 1 === 3 ? null : last;
}

export interface DecimalMarkDetection {
  mark: DecimalMark;
  /** The cells disagree (or tie): this is the likeliest mark, to confirm. */
  isAmbiguous: boolean;
}

/**
 * The decimal mark a file uses, from its amount cells: the mark most cells
 * point to, the comma on a tie. Null when no cell tells (only whole amounts,
 * or "1,234" cells). Cells that are not amounts are ignored.
 */
export function detectDecimalMark(texts: readonly string[]): DecimalMarkDetection | null {
  const votes = { ",": 0, ".": 0 };
  for (const text of texts) {
    const body = AMOUNT_PATTERN.exec(text.trim())?.groups?.["body"];
    const clue = body === undefined ? null : markClue(body.replace(/\s/g, ""));
    if (clue !== null) votes[clue] += 1;
  }

  if (votes[","] === 0 && votes["."] === 0) return null;
  return {
    mark: votes["."] > votes[","] ? "." : ",",
    isAmbiguous: votes[","] > 0 && votes["."] > 0,
  };
}

// "114388E-2" is the exact decimal 1143.88: the exponent form lets Intl place the decimal point
// instead of us dividing or slicing digits.
function toExactDecimal(minorUnits: number, currency: string): `${number}` {
  if (!Number.isSafeInteger(minorUnits)) {
    throw new RangeError(`An amount is a safe integer of minor units, got ${minorUnits}`);
  }
  return `${minorUnits}E-${currencyDecimals(currency)}` as `${number}`;
}

/**
 * Formats integer minor units for display or export. The amount is handed to
 * Intl as an exact decimal string, so no division by a power of ten happens.
 */
export function formatAmount(
  minorUnits: number,
  currency: string,
  locale: string,
  currencyDisplay: CurrencyDisplay = "symbol",
): string {
  return getCurrencyFormatter(locale, currency, currencyDisplay).format(
    toExactDecimal(minorUnits, currency),
  );
}

export interface AmountPart {
  text: string;
  /** The decimals and the currency, which a big figure writes in a quieter tone. */
  isMinor: boolean;
}

/** The text of an amount in runs of units and of decimals or currency, with a true minus sign (U+2212). */
export function splitAmount(
  minorUnits: number,
  currency: string,
  locale: string,
  signDisplay: SignDisplay = "auto",
): AmountPart[] {
  const runs: AmountPart[] = [];
  const formatter = getCurrencyFormatter(locale, currency, "symbol", signDisplay);
  for (const { type, value } of formatter.formatToParts(toExactDecimal(minorUnits, currency))) {
    const isMinor = ["decimal", "fraction", "currency", "literal"].includes(type);
    const text = type === "minusSign" ? "\u2212" : value;
    const last = runs.at(-1);
    if (last?.isMinor === isMinor) last.text += text;
    else runs.push({ text, isMinor });
  }
  return runs;
}

/** `splitAmount` in one string: the amounts of the Brume screens. */
export function formatDisplayAmount(...args: Parameters<typeof splitAmount>): string {
  return splitAmount(...args)
    .map(({ text }) => text)
    .join("");
}

// A private use character stands for each symbol, which varies with the currency and the locale.
const FIRST_SYMBOL_MARK = 0xe000;
const SYMBOL_MARKS = /[\uE000-\uF8FF]/g;
const MARKED_AMOUNT_PATTERN =
  /([+\-−]?[\uE000-\uF8FF]\s?[+\-−]?\d+(?:[\s.,’]\d+)*|[+\-−]?\d+(?:[\s.,’]\d+)*\s?[\uE000-\uF8FF])/;

/**
 * Cuts a sentence that already holds formatted amounts ("€100.00 to Savings") into runs of amount
 * and of other text. An amount is a figure with the symbol of `currency`, or of one of them, next to it.
 */
export function splitAmountsInText(
  text: string,
  currency: string | readonly string[],
  locale: string,
): { text: string; isAmount: boolean }[] {
  const currencies = typeof currency === "string" ? [currency] : currency;
  // The longest first: "CA$" holds "$".
  const symbols = currencies
    .map((code) => currencySymbol(code, locale))
    .sort((a, b) => b.length - a.length);
  const marked = symbols.reduce(
    (marking, symbol, index) =>
      marking.replaceAll(symbol, String.fromCharCode(FIRST_SYMBOL_MARK + index)),
    text,
  );
  // With one capturing group, `split` puts the matches at the odd places.
  return marked
    .split(MARKED_AMOUNT_PATTERN)
    .map((run, index) => ({
      text: run.replace(
        SYMBOL_MARKS,
        (mark) => symbols[mark.charCodeAt(0) - FIRST_SYMBOL_MARK] ?? mark,
      ),
      isAmount: index % 2 === 1,
    }))
    .filter((run) => run.text !== "");
}

/** Whether a cell of a file reads as an amount, whatever its currency and its decimal mark. */
export function isAmountText(text: string): boolean {
  const body = AMOUNT_PATTERN.exec(text.trim())?.groups?.["body"];
  if (body === undefined) return false;
  try {
    // The dinar has three decimals: what fits a currency with fewer fits it too.
    parseAmount(body, "KWD");
    return true;
  } catch {
    return false;
  }
}

/**
 * Writes integer minor units as a plain decimal string ("-1143.88", "1234" for
 * JPY) meant to pre-fill an input. Unlike `formatAmount` it has no symbol and no
 * grouping, so `parseAmount` reads it back unchanged in every currency.
 */
export function formatEditableAmount(minorUnits: number, currency: string): string {
  if (!Number.isSafeInteger(minorUnits)) {
    throw new RangeError(`formatEditableAmount expects a safe integer, got ${minorUnits}`);
  }

  const decimals = currencyDecimals(currency);
  const sign = minorUnits < 0 ? "-" : "";
  const digits = String(Math.abs(minorUnits)).padStart(decimals + 1, "0");
  if (decimals === 0) return `${sign}${digits}`;

  const split = digits.length - decimals;
  return `${sign}${digits.slice(0, split)}.${digits.slice(split)}`;
}
