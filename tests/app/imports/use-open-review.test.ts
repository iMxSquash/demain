import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ImportQueue, LedgerSnapshot, Review } from "../../../src/app/imports/review-session";
import { failedStagedFile, type StagedFile } from "../../../src/app/imports/import-form-data";
import { useOpenReview } from "../../../src/app/imports/use-open-review";

// The hook runs once, on the server: its state is held here, and its effects never run.
const page = vi.hoisted(() => ({
  review: null as unknown,
  queue: undefined as unknown,
  sorting: undefined as unknown,
  pushed: [] as string[],
  staged: [] as StagedFile[],
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: (path: string) => page.pushed.push(path) }),
}));
vi.mock("../../../src/app/imports/review-session", () => ({
  useReviewSession: () => ({
    setReview: (update: null | ((current: unknown) => unknown)) =>
      (page.review = update === null ? null : update(page.review)),
    setQueue: (queue: unknown) => (page.queue = queue),
    setSorting: (sorting: unknown) => (page.sorting = sorting),
  }),
}));
vi.mock("../../../src/app/imports/use-staging", () => ({
  useStaging: () => ({
    staging: null,
    stageFiles: async () => page.staged,
    identifyFiles: async (files: File[]) => files,
  }),
}));

const LEDGER: LedgerSnapshot = {
  overflowAccounts: [],
  assertionSnapshot: { accounts: [], assertions: [], transactions: [] },
  enteredPayments: [],
  transferCandidates: [],
  emptyAccounts: [{ id: 2, openingBalance: 0, openingDate: "2026-01-01" }],
  accountsWithImports: [],
  knownAccounts: [],
};
const FILE = new File(["Date;Label"], "march.csv");
const QUEUE: ImportQueue = { steps: [{ accountId: 2, sources: [FILE] }], position: 0 };

function openedPage() {
  let hook: ReturnType<typeof useOpenReview> | undefined;
  function Page() {
    hook = useOpenReview(LEDGER);
    return null;
  }
  renderToStaticMarkup(createElement(Page));
  return hook!;
}

describe("useOpenReview", () => {
  beforeEach(() => {
    Object.assign(page, {
      review: null,
      queue: undefined,
      sorting: undefined,
      pushed: [],
      staged: [failedStagedFile("march.csv", "unreadable")],
    });
  });

  it("opens a review of its own, which ends any queue and any sorting", async () => {
    const request = { accountId: 2, sources: [FILE], queue: null };

    expect(await openedPage().openReview(request)).toBe(true);
    expect(page.review).toMatchObject({
      session: 1,
      accountId: 2,
      settledAccountId: null,
      sources: [FILE],
      files: page.staged,
      emptyAccounts: LEDGER.emptyAccounts,
    } satisfies Partial<Review>);
    expect(page).toMatchObject({ queue: null, sorting: null, pushed: ["/imports/review"] });
  });

  it("opens a step of a queue as a new review, in the account the user settled", async () => {
    page.review = { session: 4 };

    await openedPage().openReview({ ...QUEUE.steps[0]!, queue: QUEUE });

    expect(page.review).toMatchObject({ session: 5, accountId: 2, settledAccountId: 2 });
    expect(page.queue).toBe(QUEUE);
    expect(page.sorting).toBeUndefined();
  });

  it("opens nothing for a lone CSV file to map by hand, except in a queue, which goes on", async () => {
    page.staged = [failedStagedFile("march.csv", "columns?", { needsMapping: true })];

    expect(await openedPage().openReview({ accountId: 2, sources: [FILE], queue: null })).toBe(
      false,
    );
    expect(page).toMatchObject({ review: null, pushed: [] });
    expect(await openedPage().openReview({ ...QUEUE.steps[0]!, queue: QUEUE })).toBe(true);
    expect(page.pushed).toEqual(["/imports/review"]);
  });

  it("opens nothing once the user left while the files were read", async () => {
    const { openReview, dropReading } = openedPage();

    const opening = openReview({ ...QUEUE.steps[0]!, queue: QUEUE });
    dropReading();
    await opening;

    expect(page).toMatchObject({ review: null, queue: undefined, pushed: [] });
  });

  it("opens the latest of two readings only", async () => {
    const { openReview } = openedPage();

    await Promise.all([
      openReview({ accountId: 1, sources: [FILE], queue: null }),
      openReview({ accountId: 2, sources: [FILE], queue: null }),
    ]);

    expect(page.review).toMatchObject({ session: 1, accountId: 2 });
    expect(page.pushed).toEqual(["/imports/review"]);
  });

  it("gives no account to files that were left while they were identified", async () => {
    const { identifyFiles, dropReading } = openedPage();

    expect(await identifyFiles([FILE])).toEqual([FILE]);
    const reading = identifyFiles([FILE]);
    dropReading();
    expect(await reading).toBeNull();
  });

  it("drops the review, the queue and the sorting when the user cancels", () => {
    page.review = { session: 4 };

    openedPage().leaveReview();

    expect(page).toMatchObject({ review: null, queue: null, sorting: null, pushed: ["/imports"] });
  });
});
