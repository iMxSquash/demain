import { describe, expect, it } from "vitest";

import { describeBankAnswer, type ProbedAccount } from "../../src/domain/bank-probe-report";
import type { BankTransaction } from "../../src/domain/bank-source";
import type { ImportedRow } from "../../src/domain/import-row";

const TODAY = "2027-01-31";

const transaction = (values: Partial<BankTransaction> = {}): BankTransaction => ({
  bookingDate: "2027-01-10",
  amountText: "12.50",
  currency: "EUR",
  direction: "debit",
  isBooked: true,
  reference: null,
  labels: [],
  counterparty: null,
  ...values,
});

const row = (values: Partial<ImportedRow> = {}): ImportedRow => ({
  date: "2027-01-10",
  amount: -1250,
  label: "Shop",
  externalId: null,
  ...values,
});

const account = (values: Partial<ProbedAccount> = {}): ProbedAccount => ({
  hasFingerprint: true,
  currency: "EUR",
  label: "Current",
  transactions: [],
  balance: null,
  statement: null,
  ...values,
});

const report = (...accounts: ProbedAccount[]) =>
  describeBankAnswer(accounts, TODAY).map((line) => line.trim());

describe("describeBankAnswer", () => {
  it("counts what the bank fills in", () => {
    const transactions = [
      transaction({
        bookingDate: "2027-01-01",
        reference: "A1",
        labels: ["CARTE X1234 05/01 SHOP"],
        counterparty: "Shop",
      }),
      transaction({ reference: "A1", labels: ["PRELEVEMENT", "unknown layout"] }),
      transaction({ reference: "0", labels: ["Something else"] }),
      transaction({ reference: "0", labels: ["CARTE without the expected layout"] }),
      transaction({ bookingDate: null, labels: [" "] }),
      transaction({
        bookingDate: null,
        isBooked: false,
        reference: "A1",
        labels: ["VIR", "a", "b"],
      }),
    ];

    expect(report(account({ transactions }))).toEqual([
      "Account 1",
      "Account number fingerprint: yes",
      "Currency: EUR",
      "Label length: 7",
      "Transactions: 5 booked, 1 not booked",
      "Days between the oldest and today: 30",
      "Booked with a booking date: 4 of 5",
      "Booked with a reference: 4 of 5",
      'Booked with the reference "0": 2 of 5',
      'Booked with a reference used twice, "0" aside: 2 of 5',
      "Booked with a label: 4 of 5",
      "Booked with a counterparty: 1 of 5",
      "Texts per label: 1 to 2",
      "Longest label text: 33",
      "First words of labels: CARTE 2, PRELEVEMENT 1, other 1",
      "Labels Demain recognises: 1 of 4",
      "Amounts Demain cannot read: 0 of 5",
      "Balance: none",
    ]);
  });

  it("describes the balance by its shape", () => {
    const balance = { amountText: "-3.20", currency: "EUR", date: "2027-01-30" };

    expect(report(account({ balance })).at(-1)).toBe(
      "Balance: found, with a date, with a minus sign",
    );
    expect(
      report(account({ balance: { ...balance, amountText: "3.20", date: null } })).at(-1),
    ).toBe("Balance: found, without a date, without a minus sign");
  });

  it("keeps the number of an account that failed, and says why", () => {
    const lines = report(
      account({ transactions: "rateLimited", balance: "bankUnavailable" }),
      account({ hasFingerprint: false, currency: null, label: null }),
    );

    expect(lines).toContain("Transactions: failed (rateLimited)");
    expect(lines).toContain("Balance: failed (bankUnavailable)");
    expect(lines.slice(lines.indexOf("Account 2"))).toEqual(
      expect.arrayContaining([
        "Account number fingerprint: no",
        "Currency: none",
        "Label length: none",
        "Transactions: 0 booked, 0 not booked",
        "Days between the oldest and today: none",
        "Texts per label: none",
        "First words of labels: none",
      ]),
    );
  });

  it("holds none of the values it receives", () => {
    const personal = {
      label: "Zanzibar-7f3a",
      amount: "987654.32",
      name: "Ophelia Quarles",
      reference: "REF-55512",
      date: "2027-01-17",
    };
    const text = report(
      account({
        currency: personal.name,
        label: personal.label,
        transactions: [
          transaction({
            bookingDate: personal.date,
            amountText: personal.amount,
            currency: "EUR",
            direction: "credit",
            reference: personal.reference,
            labels: [personal.label, personal.name],
            counterparty: personal.name,
          }),
          transaction({ amountText: "1.987654", labels: [`CARTE ${personal.label}`] }),
        ],
        balance: { amountText: personal.amount, currency: "EUR", date: personal.date },
        statement: [
          row({
            date: personal.date,
            amount: 98765432,
            label: `${personal.label} ${personal.name}`,
            externalId: personal.reference,
          }),
        ],
      }),
    ).join("\n");

    expect(text).toContain("Same label: 1 of 1");
    expect(text).toContain("Currency: unexpected format");
    expect(text).toContain("Amounts Demain cannot read: 1 of 2");
    for (const value of [...Object.values(personal), "Zanzibar", "Ophelia", "987654", "98765432"]) {
      expect(text).not.toContain(value);
    }
  });
});

describe("the comparison with a statement", () => {
  const compare = (transactions: BankTransaction[], statement: ImportedRow[]) => {
    const lines = report(account({ transactions, statement }));
    return lines.slice(
      lines.findIndex((line) => line.startsWith("Statement:")),
      -1,
    );
  };

  it("finds the same day, one day apart and no match", () => {
    const transactions = [
      transaction({ bookingDate: "2027-01-10", labels: ["  SHOP "], reference: "F1" }),
      transaction({ bookingDate: "2027-01-13", amountText: "7.00", direction: "credit" }),
      // Same amount as a movement of the file, in the other direction.
      transaction({ bookingDate: "2027-01-20", amountText: "5.00", direction: "credit" }),
      // Not booked: never compared.
      transaction({ bookingDate: "2027-01-20", amountText: "5.00", isBooked: false }),
    ];
    const statement = [
      row({ externalId: "F1" }),
      row({ date: "2027-01-12", amount: 700, label: "Refund", externalId: "F2" }),
      row({ date: "2027-01-20", amount: -500 }),
      row({ date: "2026-12-01" }),
    ];

    expect(compare(transactions, statement)).toEqual([
      "Statement: 4 movements, 3 since the oldest movement of the bank",
      "One bank movement with the same amount, same day: 1 of 3",
      "One bank movement with the same amount, 1 day apart: 1 of 3",
      "One bank movement with the same amount, 2 days apart: 0 of 3",
      "One bank movement with the same amount, 3 days apart: 0 of 3",
      "Several bank movements possible: 0 of 3",
      "No bank movement found: 1 of 3",
      "Same label: 1 of 2",
      "FITID equal to the reference: 1 of 2",
    ]);
  });

  it("counts apart the movements that have several possible ones, and pairs each one once", () => {
    const twice = [transaction(), transaction()];
    expect(compare(twice, [row(), row()])).toContain("Several bank movements possible: 2 of 2");

    const once = compare([transaction()], [row(), row()]);
    expect(once).toContain("One bank movement with the same amount, same day: 1 of 2");
    expect(once).toContain("No bank movement found: 1 of 2");
  });

  it("gives a bank movement to the closest one of the file, whatever their order", () => {
    const lines = compare(
      [transaction({ bookingDate: "2027-01-08" }), transaction({ bookingDate: "2027-01-11" })],
      [row({ date: "2027-01-10" }), row({ date: "2027-01-11" })],
    );

    expect(lines).toContain("One bank movement with the same amount, same day: 1 of 2");
    expect(lines).toContain("One bank movement with the same amount, 2 days apart: 1 of 2");
  });
});
