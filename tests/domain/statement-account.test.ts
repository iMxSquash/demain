import { describe, expect, it } from "vitest";

import {
  accountAboveTable,
  accountInHeading,
  canonicalAccountNumber,
} from "../../src/domain/statement-account";

// Invented numbers whose check digits are right.
const FIRST_RIB = "12345 67890 00011122233 10";
const FIRST_IBAN = "FR76 1234 5678 9000 0111 2223 310";
const FIRST = "00011122233";
const SECOND_RIB = "12345 67890 00044455566 27";
const SECOND = "00044455566";
// The example IBAN of the ISO 13616 registry.
const GERMAN_IBAN = "DE89 3704 0044 0532 0130 00";
// The example of the same registry for Belgium, whose last group is full.
const BELGIAN_IBAN = "BE68 5390 0754 7034";

describe("canonicalAccountNumber", () => {
  it.each([
    ["a RIB with spaces", FIRST_RIB, FIRST],
    ["a RIB without spaces", FIRST_RIB.replaceAll(" ", ""), FIRST],
    ["a French IBAN", FIRST_IBAN, FIRST],
    ["a French IBAN in lower case", FIRST_IBAN.toLowerCase(), FIRST],
    ["another RIB", SECOND_RIB, SECOND],
    // S counts as 2 and Z as 9: the key is the one of 00011122229.
    ["a RIB with letters", "12345 67890 000111222SZ 22", "000111222SZ"],
    ["another IBAN, kept whole", GERMAN_IBAN.toLowerCase(), "DE89370400440532013000"],
  ])("reads %s", (_name, text, expected) => {
    expect(canonicalAccountNumber(text)).toBe(expected);
  });

  it.each([
    ["a RIB with a wrong key", "12345 67890 00011122233 11"],
    ["a French IBAN with a wrong key", "FR77 1234 5678 9000 0111 2223 310"],
    ["another IBAN with a wrong key", "DE88 3704 0044 0532 0130 00"],
    // Its check digits are right, its length is not.
    ["a French IBAN cut short", "FR83 1234 5678 9000 0111"],
    ["the account part alone", FIRST],
    ["a number made of zeros", "00000 00000 00000000000 00"],
    ["nothing", ""],
  ])("refuses %s", (_name, text) => {
    expect(canonicalAccountNumber(text)).toBeNull();
  });
});

describe("accountInHeading", () => {
  it("reads the number and the name on the line above it", () => {
    expect(accountInHeading(["Example Bank", "LIVRET A - en euros", `n° ${FIRST_RIB}`])).toEqual({
      number: FIRST,
      title: "LIVRET A",
    });
  });

  it.each([
    ["an IBAN followed by the code of the bank", `IBAN : ${FIRST_IBAN} BIC : EXMPFRPP`, FIRST],
    ["a RIB glued to its sign", `N°${FIRST_RIB}`, FIRST],
    ["a RIB with dashes", FIRST_RIB.replaceAll(" ", "-"), FIRST],
    ["a foreign IBAN", `IBAN ${GERMAN_IBAN}`, "DE89370400440532013000"],
    ["a foreign IBAN in one word", GERMAN_IBAN.replaceAll(" ", ""), "DE89370400440532013000"],
    ["an IBAN of full groups before another word", `${BELGIAN_IBAN} BIC`, "BE68539007547034"],
    ["a RIB after a word with an accent", "Numéro 12345 67890 00011122263 17", "00011122263"],
  ])("finds %s in its line", (_name, line, number) => {
    expect(accountInHeading([line])).toEqual({ number, title: null });
  });

  it("gives a number written twice, with the name found beside one of them", () => {
    expect(
      accountInHeading(["30/06/2026", FIRST_IBAN, "Compte de dépôt", `RIB ${FIRST_RIB}`]),
    ).toEqual({ number: FIRST, title: "Compte de dépôt" });
  });

  it("gives nothing for two different numbers, or none", () => {
    expect(accountInHeading([FIRST_RIB, SECOND_RIB])).toBeNull();
    expect(accountInHeading([`${FIRST_RIB} ${SECOND_RIB}`])).toBeNull();
    expect(accountInHeading(["LIVRET A", "n° 12345 67890 00011122233 11"])).toBeNull();
    expect(accountInHeading([])).toBeNull();
  });

  // Their letters and digits happen to pass the check of an IBAN.
  it.each(["Relevé du 05/01/2026 au 28/01/2026", "DU 14 FEVRIER 2026"])(
    "does not take the period %s for a number",
    (line) => {
      expect(accountInHeading([line, "LIVRET A - en euros", FIRST_RIB])).toEqual({
        number: FIRST,
        title: "LIVRET A",
      });
    },
  );

  it.each([
    ["a date", "30/06/2026"],
    ["an address", "75001 PARIS"],
    ["a long sentence", `Livret A${" et suite".repeat(7)}`],
    ["a number in groups", "Compte 1234 5678"],
    ["a number in spaced groups", "Compte  0001  1122  233"],
    ["a number cut by dashes", "Compte 0001 - 1122 - 233"],
    ["a number cut by slashes", "Compte 0001/1122/233"],
    ["a number cut by letters", "Compte 0001A1122B233"],
    ["only what follows a name", " - en euros"],
    ["digits before what follows a name", "1234 - en euros"],
  ])("gives no name when the line above is %s", (_name, line) => {
    expect(accountInHeading([line, FIRST_RIB])).toEqual({ number: FIRST, title: null });
  });

  // The title goes to the browser, the number never does.
  it("never takes another writing of the number for the name", () => {
    expect(accountInHeading([`IBAN ${FIRST_IBAN}`, `RIB ${FIRST_RIB}`])).toEqual({
      number: FIRST,
      title: null,
    });
  });
});

describe("accountAboveTable", () => {
  it("reads a cell that holds the account part alone, a RIB or an IBAN", () => {
    const expected = { number: FIRST, title: null };

    expect(accountAboveTable([[FIRST, "2026-06-01", "4", "1240.55"]])).toEqual(expected);
    expect(accountAboveTable([["Compte", ` ${FIRST} `]])).toEqual(expected);
    expect(accountAboveTable([["Livret A"], [`RIB : ${FIRST_RIB}`]])).toEqual(expected);
    expect(accountAboveTable([[FIRST], [FIRST_IBAN]])).toEqual(expected);
  });

  it.each([
    ["a date", "2026-06-01"],
    ["an amount", "1 234 567,89 EUR"],
    ["12 digits", "000111222334"],
    ["11 digits among other words", `Compte ${FIRST}`],
  ])("does not take %s for a number", (_name, cell) => {
    expect(accountAboveTable([[cell]])).toBeNull();
  });

  it("gives nothing for two different numbers", () => {
    expect(accountAboveTable([[FIRST], [SECOND]])).toBeNull();
  });

  // A hostile file is held to its size: the server reads it in one go.
  it("stays quick on a very long line", () => {
    const start = performance.now();

    expect(accountAboveTable([["AB12 CD34 1 2 ".repeat(200_000)]])).toBeNull();
    expect(performance.now() - start).toBeLessThan(250);
  });
});
