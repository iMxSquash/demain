import { describe, expect, it } from "vitest";

import type { StagedFile } from "../../../src/app/imports/import-form-data";
import {
  initReview,
  NOTHING_RECORDED,
  type ReviewFile,
} from "../../../src/app/imports/review-state";
import {
  groupTransfers,
  linkAll,
  reviewTransfers,
  transferChoiceKey,
  withLinkedRows,
  withTransferChoices,
  type ReviewTransfer,
  type TransferChoices,
} from "../../../src/app/imports/transfer-links";
import { NO_BALANCES } from "../../../src/domain/bank-balance";
import { detailsFromSign, type RowDetails } from "../../../src/domain/import-draft";
import type { TransferCertainty } from "../../../src/domain/transfer-matching";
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
    account: null,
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
const choose = (
  line: number,
  candidates: TransferCandidate[],
  id: number | null,
  certainty: TransferCertainty = "certain",
) => new Map([[0, new Map([[transferChoiceKey(line, { certainty, candidates }), id]])]]);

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
    expect(
      read(possible, [candidate()], choose(2, [candidate()], 10, "possible"))[0]?.chosenId,
    ).toBe(10);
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
    const key = transferChoiceKey(2, { certainty: "possible", candidates: [candidate()] });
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

  it("does not link a match that lost its reference on the choice made when it had one", () => {
    const files = review(file("a.csv", [{ amount: "200,00", label: "M. JEAN EXEMPLE" }]));

    expect(read(files, [certain], choose(2, [certain], 10))[0]?.chosenId).toBeNull();
  });

  it("keeps what an imported file linked, whatever the files after it hold", () => {
    const [first, second] = review(
      file("a.csv", [{ amount: "200,00", label: RECEIVED }]),
      file("b.csv", [{ amount: "200,00", label: `${RECEIVED} BIS` }]),
    );
    const links = read([first!], [certain]);
    const imported: ReviewFile = {
      ...first!,
      phase: "done",
      outcome: { ...NOTHING_RECORDED, transfers: links },
    };

    expect(links).toMatchObject([{ chosenId: 10 }]);
    expect(read([imported, second!], [certain])).toEqual(links);
    expect(
      read([{ ...imported, phase: "cancelled", outcome: NOTHING_RECORDED }, second!], [certain]),
    ).toMatchObject([{ file: 1, chosenId: 10 }]);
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
  const linked = withLinkedRows(
    files,
    read(files, [certain, back], choose(3, [back], 11, "possible")),
    NAMES,
  );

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
    const twin = { label: "TWIN", id: 12 };
    const [open, importing, done] = review(
      file("a.csv", [
        { amount: "200,00", label: RECEIVED },
        { amount: "30,00", label: "ONE" },
        { amount: "40,00", label: "TWO" },
        { amount: "60,00", label: RECEIVED },
        { amount: "60,00", label: `${RECEIVED} BIS` },
        { amount: "70,00", label: RECEIVED },
      ]),
      file("b.csv", [{ amount: "50,00", label: "RUNNING" }]),
      file("c.csv", [{ amount: "80,00", label: "LATER" }]),
    );
    const files: ReviewFile[] = [
      open!,
      { ...importing!, phase: "importing" },
      { ...done!, phase: "cancelled" },
    ];
    const transfers = read(files, [
      certain,
      candidate({ id: 13, amount: -3_000 }),
      candidate({ id: 14, amount: -4_000 }),
      candidate({ ...twin, amount: -4_000 }),
      candidate({ id: 15, amount: -5_000 }),
      candidate({ id: 16, amount: -6_000, reference: REFERENCE }),
      candidate({ id: 17, amount: -7_000, reference: REFERENCE }),
      candidate({ id: 18, amount: -7_000, reference: REFERENCE }),
      candidate({ id: 19, amount: -8_000 }),
    ]);
    const placesOf = (list: ReviewTransfer[]) => list.map((entry) => [entry.file, entry.row]);
    const groups = groupTransfers(files, transfers);

    expect(placesOf(groups.proven)).toEqual([[0, 0]]);
    // Two rows for one movement, then two movements for one row.
    expect(placesOf(groups.toChoose)).toEqual([
      [0, 3],
      [0, 4],
      [0, 5],
    ]);
    expect(placesOf(groups.toConfirm)).toEqual([
      [0, 1],
      [0, 2],
      [1, 0],
    ]);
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
  const stateOf = (choices: TransferChoices) => linkAll(read(files, candidates, choices));
  /** The review after a press on the checkbox. */
  const press = (choices: TransferChoices) =>
    withTransferChoices(choices, files, stateOf(choices).toggled);

  it("goes from checked to unchecked, and from mixed to checked", () => {
    const mixed = choose(2, [certain], null);

    expect(stateOf(NO_CHOICE).checked).toBe(true);
    expect(stateOf(press(NO_CHOICE)).checked).toBe(false);
    expect(stateOf(press(press(NO_CHOICE))).checked).toBe(true);
    expect(stateOf(mixed).checked).toBe("mixed");
    expect(stateOf(press(mixed)).checked).toBe(true);
  });
});

describe("withTransferChoices", () => {
  it("gives a movement to the last row that takes it, even over a file left out", () => {
    const [first, second] = review(
      file("a.csv", [{ amount: "200,00", label: "FIRST" }]),
      file("b.csv", [{ amount: "200,00", label: "SECOND" }]),
    );
    const leftOut: ReviewFile = { ...first!, phase: "cancelled" };
    const take = (files: ReviewFile[], choices: TransferChoices) =>
      withTransferChoices(choices, files, [
        { transfer: read(files, [candidate()], choices)[0]!, candidateId: 10 },
      ]);
    const choices = take([leftOut, second!], take([first!], NO_CHOICE));

    expect(read([first!, second!], [candidate()], choices)).toMatchObject([
      { file: 0, chosenId: null },
      { file: 1, chosenId: 10 },
    ]);
  });
});
