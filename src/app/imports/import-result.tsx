"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useId, useState, type Ref } from "react";

import { TextWithAmounts } from "../../components/amount";
import { Button } from "../../components/button";
import { buttonClass, WRAPPING_LABEL_CLASS } from "../../components/button-class";
import { Disclosure } from "../../components/disclosure";
import { Notice } from "../../components/notice";
import { PageSection } from "../../components/page-section";
import type { EndedStatement } from "../../domain/bank-balance";
import { BalanceCheckPanel } from "./balance-check-panel";
import { BankBalanceCheck } from "./bank-balance-check";
import type { NextAccount } from "./review-session";
import type { Outcome, ReviewFile } from "./review-state";

interface RecordedFile extends ReviewFile {
  outcome: Outcome & { batchId: number; endDate: string };
}

export function isRecordedFile(file: ReviewFile): file is RecordedFile {
  const { phase, outcome } = file;
  return phase === "done" && outcome !== null && outcome.batchId !== null;
}

const saysItsEnd = (balances: ReviewFile["balances"]): balances is EndedStatement =>
  balances.closing !== null;

/** The file that ends last with a balance written by the bank: its balance covers the others. */
function lastStatement(files: readonly RecordedFile[]) {
  return files.reduce<{ batchId: number; statement: EndedStatement } | null>(
    (last, { balances, outcome }) =>
      !saysItsEnd(balances) ||
      (last !== null && last.statement.closing.date >= balances.closing.date)
        ? last
        : { batchId: outcome.batchId, statement: balances },
    null,
  );
}

/** What the import recorded, whether the account agrees with the bank, and where to go next. */
export function ImportResult({
  files,
  currency,
  isLast,
  isBusy,
  next,
  onLeave,
  headingRef,
}: {
  /** The files settled by an import, those that held nothing new included. */
  files: readonly ReviewFile[];
  currency: string;
  /** No file is left to import: the next step is offered. */
  isLast: boolean;
  /** Files are being read, those of the next account included. */
  isBusy: boolean;
  /** The account to review after this one; null at the last one. */
  next: NextAccount | null;
  onLeave: () => void;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const t = useTranslations("imports.staged");
  const headingId = useId();
  const [isAlignable, setIsAlignable] = useState(false);
  const recorded = files.filter(isRecordedFile);
  const count = recorded.reduce((sum, { outcome }) => sum + outcome.importedCount, 0);
  const rows = recorded.flatMap((file) => file.rows);
  const linkedCount = rows.filter(({ linkedTo }) => linkedTo !== null).length;
  const toClassify = rows.filter(
    ({ isDuplicate, details, linkedTo }) =>
      !isDuplicate &&
      linkedTo === null &&
      details.type !== "savings" &&
      details.categoryId === null,
  ).length;
  const warnings = files.flatMap(({ outcome }) => outcome?.warnings ?? []);
  const bank = lastStatement(recorded);
  const last = recorded.reduce<RecordedFile | null>(
    (latest, file) =>
      latest !== null && latest.outcome.endDate >= file.outcome.endDate ? latest : file,
    null,
  );

  return (
    <PageSection
      id={headingId}
      heading={t("result.heading", { count })}
      headingRef={headingRef}
      card
    >
      {linkedCount === 0 ? null : <p>{t("transfers.linked", { count: linkedCount })}</p>}
      {/* A file left to import would make the account look wrong. */}
      {bank === null || !isLast ? null : (
        <BankBalanceCheck
          key={bank.batchId}
          batchId={bank.batchId}
          statement={bank.statement}
          currency={currency}
          onAlignable={setIsAlignable}
        />
      )}
      {warnings.length === 0 ? null : (
        <ul className="flex flex-col gap-3">
          {warnings.map((warning, position) => (
            <li key={position}>
              <Notice>
                <TextWithAmounts text={warning} currency={currency} />
              </Notice>
            </li>
          ))}
        </ul>
      )}
      {bank !== null || last === null ? null : (
        <Disclosure summary={t("balanceCheck.heading")}>
          <BalanceCheckPanel
            batchId={last.outcome.batchId}
            endDate={last.outcome.endDate}
            currency={currency}
          />
        </Disclosure>
      )}
      {isLast ? (
        <div className="@container flex flex-wrap gap-3">
          {next === null ? null : (
            <Button
              type="button"
              variant={isAlignable ? "secondary" : "primary"}
              pending={isBusy}
              onClick={next.onOpen}
              className={WRAPPING_LABEL_CLASS}
            >
              {t("queue.next", { account: next.name, position: next.position, total: next.total })}
            </Button>
          )}
          <Link
            href="/transactions"
            className={buttonClass(isAlignable || next !== null ? "secondary" : "primary")}
          >
            {t("result.transactions")}
          </Link>
          {toClassify === 0 ? null : (
            <Link href="/categories" className={buttonClass("secondary")}>
              {t("result.classify", { count: toClassify })}
            </Link>
          )}
          {next === null ? (
            <Button type="button" variant="secondary" onClick={onLeave}>
              {t("result.another")}
            </Button>
          ) : null}
        </div>
      ) : null}
    </PageSection>
  );
}
