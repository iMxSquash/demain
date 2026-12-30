"use client";

import { UploadSimple } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { buttonClass } from "../../components/button-class";
import { SURFACE_CARD_CLASS } from "../../components/card-class";
import { EmptyState } from "../../components/data-display";
import type { KnownStatementAccount } from "../../domain/account-match";
import { withOverflowChoice, type OverflowTarget } from "../../domain/import-overflow";
import type { AssertionLinkSnapshot } from "../../domain/import-assertions";
import type { EmptyAccount } from "../../ledger/accounts";
import type { EnteredPaymentEntry } from "../../ledger/planned-matching";
import type { TransferCandidate } from "../../ledger/transfer-links";
import { failedStagedFile, type ColumnChoiceFields, type ImportView } from "./import-form-data";
import { useReviewSession } from "./review-session";
import { StagedImportReview } from "./staged-import-review";
import { useStaging } from "./use-staging";

const IMPORT_PATH = "/imports";

/** The review of the files chosen on the import, which `ReviewSessionProvider` keeps. */
export function ImportReview({
  accounts,
  categories,
  overflowAccounts,
  assertionSnapshot,
  enteredPayments,
  transferCandidates,
  emptyAccounts,
  accountsWithImports,
  knownAccounts,
}: ImportView & {
  assertionSnapshot: AssertionLinkSnapshot;
  enteredPayments: EnteredPaymentEntry[];
  transferCandidates: TransferCandidate[];
  emptyAccounts: EmptyAccount[];
  accountsWithImports: number[];
  knownAccounts: KnownStatementAccount[];
}) {
  const t = useTranslations("imports");
  const router = useRouter();
  const { review, setReview, finishReview } = useReviewSession();
  const { staging, stageOne, stageFiles } = useStaging();

  if (review === null) {
    return (
      <div className={SURFACE_CARD_CLASS}>
        <EmptyState
          icon={UploadSimple}
          action={
            <Link href={IMPORT_PATH} className={buttonClass("secondary")}>
              {t("staged.backToImport")}
            </Link>
          }
        >
          {t("staged.nothingToReview")}
        </EmptyState>
      </div>
    );
  }

  // The duplicates and the currency depend on the account: the files are read again for the new one.
  async function changeReviewAccount(accountId: number) {
    if (review === null) return;
    const { sources, columnChoices, mappings } = review;
    setReview({ ...review, accountId });
    const files = await stageFiles(sources, String(accountId), {
      columns: columnChoices,
      mappings,
    });
    // Left while the files were read: it stays dropped.
    setReview((current) =>
      current === null
        ? null
        : {
            ...current,
            files,
            overflowAccounts,
            storedOverflowAccounts: overflowAccounts,
            assertionSnapshot,
            enteredPayments,
            transferCandidates,
            emptyAccounts,
            accountsWithImports,
            knownAccounts,
            // The balances are back to the stored ones: the choices go with them.
            overflowChoices: [],
            batch: current.batch + 1,
          },
    );
  }

  // The choice is only remembered: the plan of the review follows it, and it is
  // saved with the first file imported (an account to create is referred to by `pendingAccountRef`).
  function chooseOverflow(accountId: number, target: OverflowTarget) {
    setReview((current) => {
      if (current === null) return null;
      const choice = { accountId, target };
      return {
        ...current,
        overflowAccounts: withOverflowChoice(current.overflowAccounts, choice),
        overflowChoices: [...current.overflowChoices, choice],
      };
    });
  }

  // One file again, with the columns the user chose: the others are left as they are.
  async function restageSource(sourceIndex: number, choices: ColumnChoiceFields) {
    const source = review?.sources[sourceIndex];
    if (review === null || source === undefined) {
      return failedStagedFile("", t("staged.readFailed"));
    }
    const staged = await stageOne(source, String(review.accountId), {
      columns: choices,
      mapping: review.mappings[sourceIndex],
    });
    // Remembered only when the reading worked: a failed one leaves the earlier choices in force.
    if (staged.status !== "failed") {
      setReview((current) =>
        current === null
          ? null
          : { ...current, columnChoices: { ...current.columnChoices, [sourceIndex]: choices } },
      );
    }
    return staged;
  }

  function leave() {
    setReview(null);
    router.push(IMPORT_PATH);
  }

  return (
    <StagedImportReview
      // The page stays mounted while hidden: without a key, new files would show the earlier review.
      key={review.session}
      batch={review.batch}
      files={review.files}
      accountId={review.accountId}
      accounts={accounts}
      categories={categories}
      overflowAccounts={review.overflowAccounts}
      storedOverflowAccounts={review.storedOverflowAccounts}
      assertionSnapshot={review.assertionSnapshot}
      enteredPayments={review.enteredPayments}
      transferCandidates={review.transferCandidates}
      emptyAccounts={review.emptyAccounts}
      accountsWithImports={review.accountsWithImports}
      knownAccounts={review.knownAccounts}
      overflowChoices={review.overflowChoices}
      readingText={staging === null ? null : t("staged.reading", { ...staging })}
      onAccountChange={changeReviewAccount}
      onOverflowChosen={chooseOverflow}
      onRestage={restageSource}
      onLeave={leave}
      onFinished={finishReview}
    />
  );
}
