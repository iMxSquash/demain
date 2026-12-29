"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";

import { TextWithAmounts } from "../../components/amount";
import { Checkbox } from "../../components/checkbox";
import { Disclosure } from "../../components/disclosure";
import { CARD_INTRO_CLASS, PageSection } from "../../components/page-section";
import { Radio } from "../../components/radio";
import { readImportDraft } from "../../domain/import-draft";
import { formatDisplayAmount } from "../../domain/money";
import { formatCalendarDate } from "../../i18n/dates";
import type { TransferCandidate } from "../../ledger/transfer-links";
import type { ReviewFile, ReviewRow } from "./review-state";
import {
  groupTransfers,
  linkAll,
  takenCandidates,
  type ReviewTransfer,
  type TransferChoice,
} from "./transfer-links";

const DO_NOT_LINK = "none";

interface TransferLinksPanelProps {
  /** The files as they will be recorded. */
  files: readonly ReviewFile[];
  transfers: readonly ReviewTransfer[];
  receivingAccountId: number;
  accountNames: ReadonlyMap<number, string>;
  currency: string;
  isBusy: boolean;
  onChoose: (choices: readonly TransferChoice[]) => void;
}

interface TransferItemProps {
  transfer: ReviewTransfer;
  row: ReviewRow;
  receivingAccountId: number;
  accountNames: ReadonlyMap<number, string>;
  currency: string;
  taken: ReadonlySet<number>;
  isBusy: boolean;
  describedBy?: string;
  onChoose: (choices: readonly TransferChoice[]) => void;
}

function describeRow(
  row: ReviewRow,
  currency: string,
  locale: string,
): { label: string; date: string; amount: string } {
  const reading = readImportDraft(row.draft, currency);
  return {
    label: row.draft.label,
    date: reading.ok ? formatCalendarDate(reading.row.date, locale) : row.draft.date,
    amount: reading.ok
      ? formatDisplayAmount(reading.row.amount, currency, locale, "exceptZero")
      : row.draft.amount,
  };
}

function routeOf(
  candidate: TransferCandidate,
  receivingAccountId: number,
  accountNames: ReadonlyMap<number, string>,
): { from: string; to: string } {
  const receiving = accountNames.get(receivingAccountId) ?? "";
  const other = accountNames.get(candidate.accountId) ?? "";
  // The row and its counterpart carry opposite signs.
  return candidate.amount > 0 ? { from: receiving, to: other } : { from: other, to: receiving };
}

function TransferCheckbox({
  transfer,
  row,
  receivingAccountId,
  accountNames,
  currency,
  taken,
  isBusy,
  describedBy,
  showOther = false,
  onChoose,
}: TransferItemProps & { showOther?: boolean }) {
  const t = useTranslations("imports.staged.transfers");
  const locale = useLocale();
  const candidate = transfer.match.candidates[0];
  if (candidate === undefined) return null;
  const isTakenElsewhere = taken.has(candidate.id) && transfer.chosenId !== candidate.id;

  return (
    <Checkbox
      checked={transfer.chosenId !== null}
      disabled={isBusy || isTakenElsewhere}
      aria-describedby={describedBy}
      onChange={(event) =>
        onChoose([{ transfer, candidateId: event.currentTarget.checked ? candidate.id : null }])
      }
      label={
        <span className="flex flex-col gap-1 wrap-anywhere">
          <span>
            <TextWithAmounts
              text={t("row", describeRow(row, currency, locale))}
              currency={currency}
            />
          </span>
          <span className="text-caption text-text-muted">
            {t("route", routeOf(candidate, receivingAccountId, accountNames))}
          </span>
          {showOther ? (
            <span className="text-caption text-text-muted">
              {t("other", {
                account: accountNames.get(candidate.accountId) ?? "",
                label: candidate.label,
                date: formatCalendarDate(candidate.date, locale),
              })}
            </span>
          ) : null}
        </span>
      }
    />
  );
}

function TransferOptions({
  transfer,
  row,
  receivingAccountId,
  accountNames,
  currency,
  taken,
  isBusy,
  describedBy,
  onChoose,
}: TransferItemProps) {
  const t = useTranslations("imports.staged.transfers");
  const locale = useLocale();
  const radioName = useId();

  return (
    <fieldset
      aria-describedby={describedBy}
      className="flex max-w-[72ch] min-w-0 flex-col gap-1 wrap-anywhere"
    >
      <legend className="mb-1">
        <TextWithAmounts text={t("row", describeRow(row, currency, locale))} currency={currency} />
      </legend>
      {transfer.match.candidates.map((candidate) => {
        const isTakenElsewhere = taken.has(candidate.id) && transfer.chosenId !== candidate.id;
        return (
          <Radio
            key={candidate.id}
            name={radioName}
            value={String(candidate.id)}
            checked={transfer.chosenId === candidate.id}
            disabled={isBusy || isTakenElsewhere}
            onChange={() => onChoose([{ transfer, candidateId: candidate.id }])}
            label={
              <span className="flex flex-col gap-1 wrap-anywhere">
                <span>
                  {t("other", {
                    account: accountNames.get(candidate.accountId) ?? "",
                    label: candidate.label,
                    date: formatCalendarDate(candidate.date, locale),
                  })}
                </span>
                <span className="text-caption text-text-muted">
                  {t("route", routeOf(candidate, receivingAccountId, accountNames))}
                </span>
              </span>
            }
          />
        );
      })}
      <Radio
        name={radioName}
        value={DO_NOT_LINK}
        checked={transfer.chosenId === null}
        disabled={isBusy}
        onChange={() => onChoose([{ transfer, candidateId: null }])}
        label={t("doNotLink")}
      />
    </fieldset>
  );
}

/** The rows that are the other side of a movement of another account: linked, or left as they are. */
export function TransferLinksPanel({
  files,
  transfers,
  receivingAccountId,
  accountNames,
  currency,
  isBusy,
  onChoose,
}: TransferLinksPanelProps) {
  const t = useTranslations("imports.staged.transfers");
  const headingId = useId();
  const toConfirmIntroId = useId();
  const groups = groupTransfers(files, transfers);

  if (
    groups.proven.length === 0 &&
    groups.provenSeveral.length === 0 &&
    groups.toConfirm.length === 0
  ) {
    return null;
  }

  const taken = takenCandidates(transfers);
  const all = groups.proven.length > 0 ? linkAll(groups.proven, taken) : null;
  const shared = { receivingAccountId, accountNames, currency, taken, isBusy, onChoose };

  return (
    <PageSection id={headingId} heading={t("heading")} card>
      <p className={CARD_INTRO_CLASS}>{t("intro")}</p>

      {all === null ? null : (
        <div className="flex flex-col gap-1">
          <Checkbox
            ref={(node) => {
              if (node !== null) node.indeterminate = all.checked === "mixed";
            }}
            checked={all.checked === true}
            disabled={isBusy || all.count === 0}
            onChange={() => onChoose(all.toggled)}
            label={t("linkAll", { count: all.count })}
          />
          <Disclosure summary={t("see")}>
            <ul className="flex flex-col gap-1">
              {groups.proven.map((transfer) => {
                const row = files[transfer.file]?.rows[transfer.row];
                if (row === undefined) return null;
                return (
                  <li key={`${transfer.file}-${transfer.row}`}>
                    <TransferCheckbox transfer={transfer} row={row} {...shared} />
                  </li>
                );
              })}
            </ul>
          </Disclosure>
        </div>
      )}

      {groups.provenSeveral.map((transfer) => {
        const row = files[transfer.file]?.rows[transfer.row];
        if (row === undefined) return null;
        return (
          <TransferOptions
            key={`${transfer.file}-${transfer.row}`}
            transfer={transfer}
            row={row}
            {...shared}
          />
        );
      })}

      {groups.toConfirm.length === 0 ? null : (
        <div className="flex flex-col gap-2">
          <h3 className="text-title">{t("toConfirm")}</h3>
          <p id={toConfirmIntroId} className="max-w-[72ch] text-text-muted">
            {t("toConfirmIntro")}
          </p>
          {groups.toConfirm.map((transfer) => {
            const row = files[transfer.file]?.rows[transfer.row];
            if (row === undefined) return null;
            const key = `${transfer.file}-${transfer.row}`;
            return transfer.match.candidates.length === 1 ? (
              <TransferCheckbox
                key={key}
                transfer={transfer}
                row={row}
                describedBy={toConfirmIntroId}
                showOther
                {...shared}
              />
            ) : (
              <TransferOptions
                key={key}
                transfer={transfer}
                row={row}
                describedBy={toConfirmIntroId}
                {...shared}
              />
            );
          })}
        </div>
      )}
    </PageSection>
  );
}
