/**
 * The account a bank statement is about, from what the bank writes above the table of movements.
 * The rows are never read: they hold the numbers of other people. Pure functions: no database, no
 * clock.
 */

/** The account a statement is about, as the bank writes it. The number never leaves the server. */
export interface WrittenAccount {
  /** Canonical form. */
  number: string;
  title: string | null;
}

const IBAN = /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/;
/** Bank, branch, account and key. */
const RIB = /^\d{10}[A-Z0-9]{11}\d{2}$/;
/**
 * A number as banks print it: an IBAN in one word or in groups of four, a RIB with or without its
 * gaps. No other split is read: "du 14 février 2026" has the letters and digits of an IBAN, and one
 * text in 97 passes its check.
 */
const PRINTED_NUMBER =
  /(?<![\p{L}\p{N}])(?:[A-Z]{2}\d{2}(?:[A-Z0-9]{11,30}|(?:\s+[A-Z0-9]{4}){2,7}(?:\s+[A-Z0-9]{1,4})?)|\d{5}[\s-]*\d{5}[\s-]*[A-Z0-9]{11}[\s-]*\d{2})(?![\p{L}\p{N}])/gu;
/** The account part of a RIB, which exports often give alone. */
const ACCOUNT_PART = /^\d{11}$/;

const MAX_TITLE_LENGTH = 60;
/** Digits in groups count as one run. */
const LONG_DIGIT_RUN = /\d(?:[\s.-]*\d){4}/;
/** A title goes to the browser: a number, however it is written, must not go with it. */
const MAX_TITLE_DIGITS = 4;

/** A number without its spaces, in upper case: how a number that is not French is kept. */
export function compactAccountNumber(text: string): string {
  return text.replace(/\s/g, "").toUpperCase();
}

function isIban(number: string): boolean {
  if (!IBAN.test(number)) return false;
  const moved = number.slice(4) + number.slice(0, 4);
  // Letters count as two digits, from A = 10. The whole number is too long for a division.
  const rest = [...moved].reduce((left, character) => {
    const value = Number.parseInt(character, 36);
    return (left * (value > 9 ? 100 : 10) + value) % 97;
  }, 0);
  return rest === 1;
}

/** The digit a letter of a RIB stands for: A to I, J to R, then S to Z, which starts at 2. */
function ribDigit(letter: string): string {
  const position = letter.charCodeAt(0) - "A".charCodeAt(0);
  return String((position < 18 ? position % 9 : position - 17) + 1);
}

/** The account part of a French RIB; null when its key is wrong. */
function accountOfRib(rib: string): string | null {
  if (!RIB.test(rib)) return null;
  const account = rib.slice(10, 21);
  const sum =
    89 * Number(rib.slice(0, 5)) +
    15 * Number(rib.slice(5, 10)) +
    3 * Number(account.replace(/[A-Z]/g, ribDigit));
  return Number(rib.slice(21)) === 97 - (sum % 97) ? account : null;
}

/**
 * The canonical form of an IBAN or a French RIB; null when its check digits are wrong. A French
 * IBAN and a RIB give the 11 characters of their account part, any other IBAN is kept whole.
 */
export function canonicalAccountNumber(text: string): string | null {
  const number = compactAccountNumber(text);
  if (!isIban(number)) return accountOfRib(number);
  // After its country and its check digits, a French IBAN is a RIB.
  return number.startsWith("FR") ? accountOfRib(number.slice(4)) : number;
}

/** The numbers printed in a text. */
function numbersIn(text: string): string[] {
  return [...text.toUpperCase().matchAll(PRINTED_NUMBER)].flatMap(([printed]) => {
    const groups = printed.split(/[\s-]+/);
    // A short word after an IBAN looks like its last group.
    for (let count = groups.length; count > 0; count -= 1) {
      const number = canonicalAccountNumber(groups.slice(0, count).join(""));
      if (number !== null) return [number];
    }
    return [];
  });
}

/** Several different numbers give none: which one the file is about would be a guess. */
function onlyAccount(found: readonly WrittenAccount[]): WrittenAccount | null {
  const [first] = found;
  if (first === undefined || found.some(({ number }) => number !== first.number)) return null;
  return found.find(({ title }) => title !== null) ?? first;
}

/** The name of an account, as "LIVRET A - en euros"; null for a line that is something else. */
function titleOf(line: string | undefined): string | null {
  if (line === undefined || line.length > MAX_TITLE_LENGTH || LONG_DIGIT_RUN.test(line)) {
    return null;
  }
  const title = line.split(" - ")[0]?.trim() ?? "";
  const digits = title.replace(/\D/g, "");
  return /\p{L}/u.test(title) && digits.length <= MAX_TITLE_DIGITS ? title : null;
}

/** From the lines a PDF prints above its table: the name is on the line above the number. */
export function accountInHeading(lines: readonly string[]): WrittenAccount | null {
  return onlyAccount(
    lines.flatMap((line, index) =>
      numbersIn(line).map((number) => ({ number, title: titleOf(lines[index - 1]) })),
    ),
  );
}

/** From the rows a CSV or Excel file holds above its table. They give no name. */
export function accountAboveTable(
  rowsAbove: readonly (readonly string[])[],
): WrittenAccount | null {
  return onlyAccount(
    rowsAbove
      .flat()
      .flatMap((cell) => (ACCOUNT_PART.test(cell.trim()) ? [cell.trim()] : numbersIn(cell)))
      .map((number) => ({ number, title: null })),
  );
}
