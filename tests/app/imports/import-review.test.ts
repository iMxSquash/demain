import {
  createElement,
  type ComponentProps,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";

import { NO_BALANCES } from "../../../src/domain/bank-balance";
import type { ImportAccountOption, StagedFile } from "../../../src/app/imports/import-form-data";
import { ImportReview } from "../../../src/app/imports/import-review";
import type { EnteredPaymentEntry } from "../../../src/ledger/planned-matching";
import { ReviewHeading } from "../../../src/app/imports/review/review-heading";
import { ReviewSessionProvider, type Review } from "../../../src/app/imports/review-session";
import { loadMessages } from "../../../src/i18n/message-files";
import { flat } from "../page-text";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined, replace: () => undefined }),
}));

// Synthetic data only: one account, one file, two made-up movements.
const FILE: StagedFile = {
  fileName: "march-synthetic.csv",
  status: "ready",
  message: "",
  format: "csv",
  mapping: null,
  currency: "EUR",
  firstDate: "2026-03-02",
  needsMapping: false,
  balances: NO_BALANCES,
  statementGap: null,
  account: null,
  columns: null,
  rows: [
    {
      line: 2,
      rawDate: null,
      draft: { date: "2026-03-02", label: "SYNTHETIC SHOP", amount: "-12,50", externalId: null },
      details: {
        type: "expense",
        categoryId: null,
        paymentMode: "card",
        description: null,
        savingsAccountId: null,
      },
      guess: null,
      isDuplicate: false,
    },
    {
      line: 3,
      rawDate: null,
      draft: { date: "2026-03-03", label: "SYNTHETIC SALARY", amount: "1000,00", externalId: null },
      details: {
        type: "income",
        categoryId: null,
        paymentMode: "transfer",
        description: null,
        savingsAccountId: null,
      },
      guess: null,
      isDuplicate: false,
    },
  ],
};

const PAID_ENTRY: EnteredPaymentEntry = {
  id: 9,
  accountId: 1,
  categoryId: null,
  date: "2026-03-02",
  label: "Synthetic shop",
  kind: "expense",
  amount: -1_250,
  plannedItemId: 4,
  plannedItemName: "Synthetic shop",
  nominalDate: "2026-03-01",
  windowDays: 5,
  toleranceBasisPoints: 500,
  movements: [{ accountId: 1, date: "2026-03-02", amount: -1_250 }],
};

// The mapping of a headerless file, set by hand in the mapping form.
const HAND_MAPPING = {
  delimiter: ";",
  hasHeader: false,
  dateColumn: 0,
  dateFormat: "dmy",
  labelColumn: 1,
  amount: { kind: "single", column: 2 },
} as const;

const ACCOUNTS: ImportAccountOption[] = [
  {
    id: 1,
    name: "Synthetic current",
    kind: "checking",
    archived: false,
    currency: "EUR",
    overflowAccountId: null,
  },
];

const REVIEW: Review = {
  accountId: 1,
  settledAccountId: null,
  sources: [],
  files: [FILE],
  overflowAccounts: [],
  storedOverflowAccounts: [],
  assertionSnapshot: { accounts: [], assertions: [], transactions: [] },
  enteredPayments: [],
  transferCandidates: [],
  emptyAccounts: [],
  accountsWithImports: [],
  knownAccounts: [],
  overflowChoices: [],
  columnChoices: {},
  mappings: {},
  session: 1,
  batch: 1,
};

// The providers take their children as an argument (the lint rule), which their types do not see.
const IntlProvider = NextIntlClientProvider as ComponentType<
  Omit<ComponentProps<typeof NextIntlClientProvider>, "children"> & { children?: ReactNode }
>;
const SessionProvider = ReviewSessionProvider as ComponentType<{
  initialReview: Review | null;
  children?: ReactNode;
}>;

function renderWithIntl(child: ReactElement): string {
  return renderToStaticMarkup(
    createElement(IntlProvider, { locale: "en", messages: loadMessages("en") }, child),
  );
}

function render(initialReview: Review | null, accounts = ACCOUNTS): string {
  const review = createElement(ImportReview, {
    accounts,
    categories: [],
    overflowAccounts: [],
    assertionSnapshot: REVIEW.assertionSnapshot,
    enteredPayments: initialReview?.enteredPayments ?? [],
    transferCandidates: initialReview?.transferCandidates ?? [],
    emptyAccounts: initialReview?.emptyAccounts ?? [],
    accountsWithImports: initialReview?.accountsWithImports ?? [],
    knownAccounts: initialReview?.knownAccounts ?? [],
  });
  return renderWithIntl(createElement(SessionProvider, { initialReview }, review));
}

describe("ImportReview", () => {
  it("sums the files up before their rows, with a single button that imports them all", () => {
    const markup = render(REVIEW);

    expect(flat(markup)).toContain("2 movements to import");
    expect(flat(markup)).toContain("Import 2 movements");
    expect(markup).toContain("SYNTHETIC SHOP");
    expect(markup).toContain("SYNTHETIC SALARY");
    expect(markup).toContain(">Cancel</button>");
    expect(markup.indexOf("Import 2 movements")).toBeLessThan(
      markup.indexOf("march-synthetic.csv"),
    );
  });

  it("lists the labels to classify, whatever the number of rows that carry them", () => {
    const twice = { ...FILE, rows: [...FILE.rows, { ...FILE.rows[0]!, line: 4 }] };

    expect(render({ ...REVIEW, files: [twice] }).match(/SYNTHETIC SALARY/g)?.length).toBe(
      render(REVIEW).match(/SYNTHETIC SALARY/g)?.length,
    );
  });

  it("counts a movement that two files hold once", () => {
    const second = { ...FILE, fileName: "march-synthetic.xls" };
    const markup = render({ ...REVIEW, files: [FILE, second] });

    expect(flat(markup)).toContain("Import 2 movements");
    expect(flat(markup)).toContain("2 duplicates will be ignored");
  });

  describe("the starting balance of the first statement", () => {
    const statement = {
      ...FILE,
      balances: { ...NO_BALANCES, opening: { date: "2026-03-01", amount: 50_000 } },
    };
    const empty = { id: 1, openingBalance: 0, openingDate: "2026-01-01" };
    const line = "Starting balance: €500.00 on Mar 1, 2026, read in march-synthetic.csv.";

    it("is offered, checked, for an account without a movement", () => {
      const markup = render({ ...REVIEW, files: [statement], emptyAccounts: [empty] });

      expect(flat(markup)).toContain(line);
      expect(flat(markup)).not.toContain("It replaces the opening balance");
    });

    it("says which opening balance it replaces", () => {
      const emptyAccounts = [{ ...empty, openingBalance: -1_200 }];
      const markup = render({ ...REVIEW, files: [statement], emptyAccounts });

      expect(flat(markup)).toContain("It replaces the opening balance of the account, −€12.00.");
    });

    it("is not offered for an account with a movement", () => {
      expect(flat(render({ ...REVIEW, files: [statement] }))).not.toContain("Starting balance");
    });
  });

  describe("a file of another account", () => {
    const SAVINGS: ImportAccountOption = {
      id: 2,
      name: "Synthetic savings",
      kind: "savings",
      archived: false,
      currency: "EUR",
      overflowAccountId: null,
    };
    const accounts = [...ACCOUNTS, SAVINGS];
    const HELD = /<button[^>]*aria-disabled="true"[^>]*>(?:(?!<\/button>).)*Import 2 movements/;
    const reason = "Some files belong to another account";
    const ofSavings = {
      ...FILE,
      account: { fingerprint: "a".repeat(64), title: "SYNTHETIC SAVINGS" },
    };

    it("holds the import, with the account it belongs to and a way to confirm", () => {
      const markup = render({ ...REVIEW, files: [ofSavings] }, accounts);

      expect(flat(markup)).toContain(
        "march-synthetic.csv is a statement of Synthetic savings, not of Synthetic current.",
      );
      expect(markup).toContain(">Import into Synthetic savings</button>");
      expect(markup).toContain("Import into Synthetic current anyway");
      expect(markup).toContain(reason);
      expect(markup).toMatch(HELD);
    });

    it("is not told so in the account it was given to on the sorting page, only in another one", () => {
      const settled = { ...REVIEW, files: [ofSavings], settledAccountId: 1 };

      expect(render(settled, accounts)).not.toContain(reason);
      expect(render({ ...settled, settledAccountId: SAVINGS.id }, accounts)).toMatch(HELD);
    });

    it("is recognized by its number once an import taught it", () => {
      const file = { ...FILE, account: { fingerprint: "a".repeat(64), title: null } };
      const knownAccounts = [{ fingerprint: "a".repeat(64), accountId: SAVINGS.id }];

      expect(render({ ...REVIEW, files: [file], knownAccounts }, accounts)).toMatch(HELD);
      expect(render({ ...REVIEW, files: [file] }, accounts)).not.toContain(reason);
    });

    it("can only be left out when another file of the review stays", () => {
      const other = { ...FILE, fileName: "april-synthetic.csv", rows: [] };
      const markup = render({ ...REVIEW, files: [ofSavings, other] }, accounts);

      expect(markup).not.toContain("Import into Synthetic savings");
      expect(markup).toContain(">Leave this file out</button>");
    });

    it("can only be left out when no account is known for its number", () => {
      const knownAccounts = [{ fingerprint: "b".repeat(64), accountId: 1 }];
      const files = [{ ...FILE, account: { fingerprint: "a".repeat(64), title: null } }];
      const markup = render({ ...REVIEW, files, knownAccounts }, accounts);

      expect(flat(markup)).toContain(
        "march-synthetic.csv has an account number that is not the one of Synthetic current.",
      );
      expect(markup).toContain(">Leave this file out</button>");
      expect(markup).toMatch(HELD);
    });
  });

  it("holds the import and says why while a row is to fix", () => {
    const broken = { ...FILE.rows[0]!, line: 4, draft: { ...FILE.rows[0]!.draft, amount: "abc" } };
    const markup = render({ ...REVIEW, files: [{ ...FILE, rows: [...FILE.rows, broken] }] });

    expect(markup).toMatch(/<button[^>]*aria-disabled="true"[^>]*>(?:(?!<\/button>).)*Import/);
  });

  it("flags a row that matches an entry marked as paid, with Replace chosen in advance", () => {
    const markup = render({
      ...REVIEW,
      enteredPayments: [PAID_ENTRY],
    });

    expect(markup).toContain("Entries already marked as paid");
    expect(markup).toContain("You marked Synthetic shop of");
    expect(markup).toMatch(
      /checked=""[^>]*\/><span class="py-2.5">Replace my entry with this bank row/,
    );
    expect(markup).toContain("Keep both");
    expect(markup).toContain("a replaced entry does not come back");
  });

  it("flags such a row in a file whose columns were mapped by hand", () => {
    const markup = render({
      ...REVIEW,
      files: [{ ...FILE, mapping: HAND_MAPPING, columns: null }],
      mappings: { 0: HAND_MAPPING },
      enteredPayments: [PAID_ENTRY],
    });

    expect(markup).toContain("You marked Synthetic shop of");
    expect(markup).toMatch(
      /checked=""[^>]*\/><span class="py-2.5">Replace my entry with this bank row/,
    );
  });

  it("flags a savings row that matches a planned transfer marked as transferred, worded as a transfer", () => {
    const savingsRow = {
      line: 4,
      rawDate: null,
      draft: {
        date: "2026-03-05",
        label: "SYNTHETIC SAVINGS",
        amount: "-300,00",
        externalId: null,
      },
      details: {
        type: "savings" as const,
        categoryId: null,
        paymentMode: "transfer" as const,
        description: null,
        savingsAccountId: 4,
      },
      guess: null,
      isDuplicate: false,
    };
    const transferEntry: EnteredPaymentEntry = {
      ...PAID_ENTRY,
      id: 11,
      date: "2026-03-05",
      label: "Synthetic saving",
      kind: "transfer",
      amount: -30_000,
      plannedItemId: 5,
      plannedItemName: "Synthetic saving",
      nominalDate: "2026-03-05",
      movements: [
        { accountId: 1, date: "2026-03-05", amount: -30_000 },
        { accountId: 4, date: "2026-03-05", amount: 30_000 },
      ],
    };

    const markup = render({
      ...REVIEW,
      files: [{ ...FILE, rows: [...FILE.rows, savingsRow] }],
      enteredPayments: [PAID_ENTRY, transferEntry],
    });

    expect(markup).toContain("Entries already marked as paid or transferred");
    expect(flat(markup)).toContain(
      "You marked Synthetic saving of Mar 5, 2026 as transferred on Mar 5, 2026 (€300.00).",
    );
    expect(markup).toContain("Replacing a transfer deletes every leg you entered for it");
    expect(markup).toContain("The bank row takes the occurrence of the entry");
  });

  it("flags a savings row that matches two planned transfers marked as transferred, without pre-selecting Replace", () => {
    const savingsRow = {
      line: 4,
      rawDate: null,
      draft: {
        date: "2026-03-05",
        label: "SYNTHETIC SAVINGS",
        amount: "-300,00",
        externalId: null,
      },
      details: {
        type: "savings" as const,
        categoryId: null,
        paymentMode: "transfer" as const,
        description: null,
        savingsAccountId: 4,
      },
      guess: null,
      isDuplicate: false,
    };
    const firstTransfer: EnteredPaymentEntry = {
      ...PAID_ENTRY,
      id: 11,
      date: "2026-03-05",
      label: "Synthetic saving A",
      kind: "transfer",
      amount: -30_000,
      plannedItemId: 5,
      plannedItemName: "Synthetic saving A",
      nominalDate: "2026-03-05",
      movements: [
        { accountId: 1, date: "2026-03-05", amount: -30_000 },
        { accountId: 4, date: "2026-03-05", amount: 30_000 },
      ],
    };
    const secondTransfer: EnteredPaymentEntry = {
      ...firstTransfer,
      id: 12,
      label: "Synthetic saving B",
      plannedItemId: 6,
      plannedItemName: "Synthetic saving B",
    };

    const markup = render({
      ...REVIEW,
      files: [{ ...FILE, rows: [...FILE.rows, savingsRow] }],
      enteredPayments: [firstTransfer, secondTransfer],
    });

    expect(markup).toContain(
      "This row may be one of 2 transfers marked as transferred. Choose the one to replace, or keep both.",
    );
    expect(flat(markup)).toContain(
      "Replace my transfer Synthetic saving A of Mar 5, 2026, transferred on Mar 5, 2026 (€300.00)",
    );
    expect(flat(markup)).toContain(
      "Replace my transfer Synthetic saving B of Mar 5, 2026, transferred on Mar 5, 2026 (€300.00)",
    );
    expect(markup).toContain(
      "march-synthetic.csv: choose what to do with the movement that looks like an entry you recorded by hand.",
    );
    expect(markup).not.toMatch(/checked=""[^>]*\/><span class="py-2.5">Replace/);
  });

  it("puts each amount of a panel in its marker, and the old look is gone", () => {
    const markup = render({ ...REVIEW, enteredPayments: [PAID_ENTRY] });
    const panel = /<h2[^>]*>Entries already.*?<\/section>/s.exec(markup)?.[0] ?? "";

    expect(panel).toMatch(/^<h2[^>]*class="text-title[^>]*>Entries already marked as paid<\/h2>/);
    expect(panel).toMatch(/<span data-amount="">[^<]*12\.50<\/span>/);
    expect(flat(panel.replace(/<span data-amount="">[^<]*<\/span>/g, ""))).not.toContain("€");
    expect(panel).not.toMatch(
      /font-medium|rounded-control border border-border-control|max-w-prose/,
    );
  });

  it("says there is nothing to review when no file was chosen, with a way back", () => {
    const markup = render(null);

    expect(markup).not.toContain("march-synthetic.csv");
    expect(markup).toContain('href="/imports"');
  });
});

describe("ReviewHeading", () => {
  it("is the page heading and can take the focus", () => {
    const markup = renderWithIntl(
      createElement(
        SessionProvider,
        { initialReview: null },
        createElement(ReviewHeading, { title: "Check and import", back: "Back to the import" }),
      ),
    );

    expect(markup.match(/<h1/g)).toHaveLength(1);
    expect(markup).toContain('tabindex="-1"');
    expect(markup).toContain("Check and import");
  });
});
