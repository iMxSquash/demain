import { describe, expect, it } from "vitest";

import type { StagedFile } from "../../../src/app/imports/import-form-data";
import { initReview, type ReviewFile } from "../../../src/app/imports/review-state";
import {
  groupTransfers,
  linkAll,
  reviewTransfers,
  takenCandidates,
  transferChoiceKey,
  withLinkedRows,
  withTransferChoices,
  type ReviewTransfer,
  type TransferChoices,
} from "../../../src/app/imports/transfer-links";
import { NO_BALANCES } from "../../../src/domain/bank-balance";
import { detailsFromSign, type RowDetails } from "../../../src/domain/import-draft";
import type { TransferCandidate } from "../../../src/ledger/transfer-links";

const SAVINGS = { accountId: 2, currency: "EUR" };
const NAMES = new Map([
  [1, "Main"],
  [2, "Savings"],
]);
const REFERENCE = "1234567890123";
const RECEIVED = `VIR RECU ${REFERENCE} DE: M. JEAN EXEMPLE MOTIF: EPARGNE`;

interface Row {
  amount: string;
  label?: string;
  date?: string;
  line?: number;
  details?: Partial<RowDetails>;
  isDuplicate?: boolean;
}

function file(fileName: string, rows: Row[]): StagedFile {
  return {
    fileName,
    status: "ready",
    message: "",
    format: "csv",
    mapping: null,
    currency: "EUR",
    firstDate: "2026-03-02",
    needsMapping: false,
    columns: null,
    balances: NO_BALANCES,
    statementGap: null,
    rows: rows.map((row, index) => ({
      line: row.line ?? index + 2,
      rawDate: null,
      draft: {
        date: row.date ?? "2026-03-02",
        label: row.label ?? `ROW ${index}`,
        amount: row.amount,
        externalId: null,
      },
      details: { ...detailsFromSign(row.amount.startsWith("-") ? -1 : 1), ...row.details },
      guess: null,
      isDuplicate: row.isDuplicate ?? false,
    })),
  };
}

const review = (...files: StagedFile[]) => initReview(files, null).files;

const candidate = (overrides: Partial<TransferCandidate> = {}): TransferCandidate => ({
  id: 10,
  accountId: 1,
  accountName: "Main",
  currency: "EUR",
  date: "2026-03-02",
  amount: -20_000,
  label: "M. JEAN EXEMPLE",
  reference: null,
  paymentMode: "transfer",
  ...overrides,
});
const certain = candidate({ reference: REFERENCE });

const NO_CHOICE: TransferChoices = new Map();
const read = (
  files: readonly ReviewFile[],
  candidates: readonly TransferCandidate[],
  choices = NO_CHOICE,
) => reviewTransfers(files, SAVINGS, candidates, choices);

/** The choice of the user on one line of the first file. */
const choose = (line: number, candidates: TransferCandidate[], id: number | null) =>
  new Map([[0, new Map([[transferChoiceKey(line, { candidates }), id]])]]);

describe("reviewTransfers", () => {
  it("links a certain match without a choice, never a possible one", () => {
    const [proven] = read(review(file("a.csv", [{ amount: "200,00", label: RECEIVED }])), [
      certain,
    ]);
    const [possible] = read(review(file("a.csv", [{ amount: "200,00" }])), [candidate()]);

    expect(proven).toMatchObject({ file: 0, row: 0, chosenId: 10 });
    expect(proven?.match.certainty).toBe("certain");
    expect(possible).toMatchObject({ chosenId: null });
    expect(possible?.match.certainty).toBe("possible");
  });

  it("reads the reference in the operation text before the label", () => {
    const files = review(
      file("a.csv", [
        { amount: "200,00", label: "M. JEAN EXEMPLE", details: { description: RECEIVED } },
      ]),
    );

    expect(read(files, [certain])[0]?.match.certainty).toBe("certain");
  });

  it("unlinks a certain match and links a possible one on the choice of the user", () => {
    const proven = review(file("a.csv", [{ amount: "200,00", label: RECEIVED }]));
    const possible = review(file("a.csv", [{ amount: "200,00" }]));

    expect(read(proven, [certain], choose(2, [certain], null))[0]?.chosenId).toBeNull();
    expect(read(possible, [candidate()], choose(2, [candidate()], 10))[0]?.chosenId).toBe(10);
  });

  it("keeps a choice on its line when the rows move after a new reading", () => {
    const files = review(
      file("a.csv", [
        { amount: "-3,00", line: 4 },
        { amount: "200,00", label: RECEIVED, line: 2 },
      ]),
    );

    expect(read(files, [certain], choose(2, [certain], null))).toMatchObject([
      { row: 1, chosenId: null },
    ]);
  });

  it("links one candidate once, over two files", () => {
    const files = review(
      file("a.csv", [{ amount: "200,00", label: "FIRST" }]),
      file("b.csv", [{ amount: "200,00", label: "SECOND" }]),
    );
    const key = transferChoiceKey(2, { candidates: [candidate()] });
    const both = new Map([0, 1].map((index) => [index, new Map([[key, 10]])]));

    expect(read(files, [candidate()], both)).toMatchObject([
      { file: 0, chosenId: 10 },
      { file: 1, chosenId: null },
    ]);
  });

  it("links neither of two rows that one certain candidate fits", () => {
    const files = review(
      file("a.csv", [{ amount: "200,00", label: RECEIVED }]),
      file("b.csv", [{ amount: "200,00", label: `${RECEIVED} BIS` }]),
    );

    expect(read(files, [certain]).map(({ chosenId }) => chosenId)).toEqual([null, null]);
  });

  it("gives no match to a duplicate, an unreadable row or a file left out", () => {
    const files = review(
      file("a.csv", [
        { amount: "200,00", isDuplicate: true },
        { amount: "200,00", label: " " },
        { amount: "n/a" },
      ]),
      file("b.csv", [{ amount: "200,00", label: "LEFT OUT" }]),
    ).map((entry, index) => (index === 1 ? { ...entry, phase: "cancelled" as const } : entry));

    expect(read(files, [candidate()])).toEqual([]);
  });

  it("matches a savings row that waits for its savings account", () => {
    const files = review(
      file("a.csv", [{ amount: "200,00", label: RECEIVED, details: { type: "savings" } }]),
    );

    expect(files[0]?.rows[0]?.problem).toBe("savingsAccountRequired");
    expect(read(files, [certain])).toMatchObject([{ chosenId: 10 }]);
  });
});

describe("withLinkedRows", () => {
  const files = review(
    file("a.csv", [
      {
        amount: "200,00",
        label: RECEIVED,
        details: { type: "savings", description: "EPARGNE" },
      },
      { amount: "-200,00", label: "SENT", details: { categoryId: 4 } },
      { amount: "-7,00", label: "SHOP", details: { categoryId: 4 } },
    ]),
    file("b.csv", [{ amount: "-9,00", label: "OTHER" }]),
  );
  const back = candidate({ id: 11, amount: 20_000 });
  const linked = withLinkedRows(files, read(files, [certain, back], choose(3, [back], 11)), NAMES);

  it("records a linked row by the sign of its amount, with nothing left to settle", () => {
    const plain = { categoryId: null, savingsAccountId: null, paymentMode: "transfer" };
    const settled = {
      problem: null,
      needsConfirmation: false,
      confirmReasons: [],
      linkedTo: "Main",
    };

    expect(linked[0]?.rows[0]).toMatchObject({
      ...settled,
      details: { ...plain, type: "income", description: "EPARGNE" },
    });
    expect(linked[0]?.rows[1]).toMatchObject({
      ...settled,
      details: { ...plain, type: "expense" },
    });
  });

  it("leaves the other rows and files as they are", () => {
    expect(linked[0]?.rows[2]).toBe(files[0]?.rows[2]);
    expect(linked[0]?.rows[2]?.linkedTo).toBeNull();
    expect(linked[1]).toBe(files[1]);
  });
});

describe("groupTransfers", () => {
  it("sorts what the panel asks by what proves it, for the files still to import", () => {
    const other = candidate({ id: 12, label: "OTHER" });
    const files = review(
      file("a.csv", [
        { amount: "200,00", label: RECEIVED },
        { amount: "30,00", label: "ONE" },
        { amount: "40,00", label: "TWO" },
      ]),
      file("b.csv", [{ amount: "50,00", label: "DONE" }]),
    ).map((entry, index) => (index === 1 ? { ...entry, phase: "done" as const } : entry));
    const transfers = read(files, [
      certain,
      candidate({ id: 13, amount: -3_000 }),
      candidate({ id: 14, amount: -4_000 }),
      { ...other, amount: -4_000 },
      candidate({ id: 15, amount: -5_000 }),
    ]);
    const rowsOf = (list: { row: number }[]) => list.map(({ row }) => row);
    const groups = groupTransfers(files, transfers);

    expect(transfers).toHaveLength(4);
    expect(rowsOf(groups.proven)).toEqual([0]);
    expect(rowsOf(groups.provenSeveral)).toEqual([]);
    expect(rowsOf(groups.toConfirm)).toEqual([1, 2]);
  });
});

describe("linkAll", () => {
  const second = candidate({ id: 20, amount: -30_000, reference: REFERENCE });
  const candidates = [certain, second];
  const files = review(
    file("a.csv", [
      { amount: "200,00", label: RECEIVED },
      { amount: "300,00", label: RECEIVED },
    ]),
  );
  const stateOf = (transfers: ReviewTransfer[]) => linkAll(transfers, takenCandidates(transfers));
  /** The review after a press on the checkbox. */
  const press = (of: ReviewFile[], offered: TransferCandidate[], choices: TransferChoices) =>
    withTransferChoices(choices, of, stateOf(read(of, offered, choices)).toggled);

  it("goes from checked to unchecked, and from mixed to checked", () => {
    const none = press(files, candidates, NO_CHOICE);
    const mixed = choose(2, [certain], null);

    expect(stateOf(read(files, candidates))).toMatchObject({ count: 2, checked: true });
    expect(stateOf(read(files, candidates, none))).toMatchObject({ count: 2, checked: false });
    expect(stateOf(read(files, candidates, mixed))).toMatchObject({ count: 2, checked: "mixed" });
    expect(stateOf(read(files, candidates, press(files, candidates, mixed))).checked).toBe(true);
  });

  it("links one of two rows that share a movement, and none once it is pressed again", () => {
    const twins = review(
      file("a.csv", [
        { amount: "200,00", label: RECEIVED },
        { amount: "200,00", label: `${RECEIVED} BIS` },
      ]),
    );
    const once = press(twins, [certain], NO_CHOICE);

    expect(stateOf(read(twins, [certain]))).toMatchObject({ count: 1, checked: false });
    expect(read(twins, [certain], once).map(({ chosenId }) => chosenId)).toEqual([10, null]);
    expect(stateOf(read(twins, [certain], once))).toMatchObject({ count: 1, checked: true });

    const twice = press(twins, [certain], once);
    expect(read(twins, [certain], twice).map(({ chosenId }) => chosenId)).toEqual([null, null]);
  });
});
