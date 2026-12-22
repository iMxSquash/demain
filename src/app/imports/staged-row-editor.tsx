"use client";

import { Warning } from "@phosphor-icons/react/ssr";
import { useLocale, useTranslations } from "next-intl";
import { memo, useId, useState, type ActionDispatch, type ChangeEvent } from "react";

import { TextWithAmounts } from "../../components/amount";
import { Checkbox } from "../../components/checkbox";
import { Pill } from "../../components/data-display";
import { Icon } from "../../components/icon";
import { isCalendarDate } from "../../domain/account";
import {
  composeSignedAmountText,
  containsTypedSign,
  splitSignedAmountText,
  type BalanceSide,
} from "../../domain/amount-syntax";
import type { RowProblem } from "../../domain/import-draft";
import { MOVEMENT_TYPES } from "../../domain/import-columns";
import type { RowDetails } from "../../domain/import-draft";
import { PAYMENT_MODES } from "../../domain/transaction";
import { formatCalendarDate } from "../../i18n/dates";
import { SideSegments } from "../balance-side-field";
import {
  AMOUNT_CONTROL_CLASS,
  CONTROL_CLASS,
  FIELD_ERROR_CLASS,
  FieldErrorContent,
} from "../form-field";
import type { ImportCategoryOption } from "./import-form-data";
import { describeConfirmReasons } from "./review-text";
import {
  parseOptionalId,
  type EditableField,
  type ReviewAction,
  type ReviewRow,
} from "./review-state";
import { DatePicker } from "../../components/date-picker";
import { Select } from "../../components/select";
import styles from "./staged-rows.module.css";

type InvalidField = EditableField | "type" | "savingsAccountId";

const FIELD_OF_PROBLEM: Record<RowProblem, InvalidField> = {
  dateInvalid: "date",
  labelRequired: "label",
  amountInvalid: "amount",
  amountZero: "amount",
  savingsAccountRequired: "savingsAccountId",
};

interface SavingsAccountOption {
  id: number;
  name: string;
}

/** What the selects of every row offer: one stable object, so that the rows stay memoized. */
export interface RowLookups {
  categories: readonly ImportCategoryOption[];
  /** The accounts a savings row may name. */
  savingsAccounts: readonly SavingsAccountOption[];
  /** Name of the savings account of the file, which a savings row that names none uses. */
  defaultSavingsName: string | null;
}

export type ReviewDispatch = ActionDispatch<[ReviewAction]>;

interface RowEditorProps {
  row: ReviewRow;
  fileIndex: number;
  rowIndex: number;
  /** The currency of the file. */
  currency: string;
  /** The split of a savings row, already written; null for any other row. */
  splitText: string | null;
  isSelected: boolean;
  /** Stable, so that choosing one row does not render the others again. */
  onSelect: (rowIndex: number, isSelected: boolean) => void;
  lookups: RowLookups;
  dispatch: ReviewDispatch;
}

// Memoized: typing in one cell re-renders that row only, not the hundreds of others.
export const RowEditor = memo(function RowEditor({
  row,
  fileIndex,
  rowIndex,
  currency,
  splitText,
  isSelected,
  onSelect,
  lookups,
  dispatch,
}: RowEditorProps) {
  const t = useTranslations("imports.staged");
  const imports = useTranslations("imports");
  const modes = useTranslations("transactions.paymentModes");
  const feedback = useTranslations("feedback");
  const locale = useLocale();
  const problemId = useId();
  const signNoticeId = useId();
  const [isSignRefused, setIsSignRefused] = useState(false);
  const { problem, details } = row;
  const invalidField = problem === null ? null : FIELD_OF_PROBLEM[problem];

  const problemText =
    problem === "dateInvalid" && row.rawDate !== null && row.draft.date === ""
      ? t("problems.dateInvalidRaw", { raw: row.rawDate })
      : problem === null
        ? null
        : t(`problems.${problem}`);

  const control = (field: InvalidField, column: string) => ({
    "aria-label": t("cellLabel", { column, line: row.line }),
    "aria-invalid": invalidField === field,
    "aria-describedby": invalidField === field ? problemId : undefined,
  });
  const editDraft = (field: EditableField) => (event: ChangeEvent<HTMLInputElement>) =>
    dispatch({
      type: "edit",
      file: fileIndex,
      row: rowIndex,
      field,
      value: event.currentTarget.value,
    });
  const textCell = (field: EditableField, column: string) => ({
    ...control(field, column),
    value: row.draft[field],
    className: CONTROL_CLASS,
    onChange: editDraft(field),
  });

  const setDetails = (patch: Partial<RowDetails>) =>
    dispatch({ type: "setDetails", file: fileIndex, row: rowIndex, details: patch });
  const isSavings = details.type === "savings";
  // The amount is typed without a sign. An expense or an income takes its direction from the
  // Type; a savings row (deposit or withdrawal) from its own Credit or Debit choice.
  const { magnitude, side: shownSide } = splitSignedAmountText(row.draft.amount);
  const amountSide: BalanceSide = isSavings
    ? shownSide
    : details.type === "expense"
      ? "debit"
      : "credit";
  const editAmount = (text: string, side: BalanceSide) =>
    dispatch({
      type: "edit",
      file: fileIndex,
      row: rowIndex,
      field: "amount",
      value: composeSignedAmountText(text, side),
    });
  const sameAsFile =
    lookups.defaultSavingsName === null
      ? t("chooseSavingsAccount")
      : t("sameAsFile", { name: lookups.defaultSavingsName });

  const dateCell = t("cellLabel", { column: imports("columns.date"), line: row.line });
  // The button shows the date: its name must hold it too (WCAG 2.5.3).
  const dateLabel = isCalendarDate(row.draft.date)
    ? `${dateCell}, ${formatCalendarDate(row.draft.date, locale)}`
    : dateCell;

  return (
    <div role="row" className={styles.row}>
      <div role="cell" className={styles.select}>
        <Checkbox
          checked={isSelected}
          aria-label={t("selectRow", { line: row.line })}
          onChange={(event) => onSelect(rowIndex, event.currentTarget.checked)}
        />
      </div>
      <div role="rowheader" className={styles.line}>
        <span className={styles.stacked}>{t("row")} </span>
        {row.line}
      </div>
      <div role="cell" className={styles.date} data-label={imports("columns.date")}>
        <DatePicker
          {...control("date", imports("columns.date"))}
          aria-label={dateLabel}
          value={row.draft.date}
          onChange={editDraft("date")}
        />
      </div>
      <div role="cell" className={styles.label} data-label={imports("columns.label")}>
        <input type="text" {...textCell("label", imports("columns.label"))} />
      </div>
      <div role="cell" className={styles.amount} data-label={imports("columns.amount")}>
        <input
          type="text"
          inputMode="decimal"
          {...control("amount", imports("columns.amount"))}
          aria-describedby={
            [invalidField === "amount" ? problemId : null, isSignRefused ? signNoticeId : null]
              .filter((id) => id !== null)
              .join(" ") || undefined
          }
          value={magnitude}
          onChange={(event) => {
            const text = event.currentTarget.value;
            // A sign typed by hand is refused: the side gives it.
            const hasSign = containsTypedSign(text);
            setIsSignRefused(hasSign);
            if (!hasSign) editAmount(text, amountSide);
          }}
          onBlur={() => {
            setIsSignRefused(false);
            dispatch({ type: "settleAmount", file: fileIndex, row: rowIndex });
          }}
          className={AMOUNT_CONTROL_CLASS}
        />
        {isSignRefused ? (
          <p id={signNoticeId} role="status" className="mt-1.5 text-caption">
            {feedback("amountUnsigned")}
          </p>
        ) : null}
        {isSavings ? (
          <fieldset className="mt-1.5">
            <legend className="sr-only">{t("amountSide", { line: row.line })}</legend>
            <SideSegments
              name={`amount-side-${fileIndex}-${rowIndex}`}
              className={styles.sign}
              inputProps={(side) => ({
                checked: side === amountSide,
                onChange: () => editAmount(magnitude, side),
              })}
            />
          </fieldset>
        ) : null}
      </div>
      <div role="cell" className={styles.type} data-label={t("columnType")}>
        <Select
          {...control("type", t("columnType"))}
          value={details.type}
          onChange={(event) => {
            const type = MOVEMENT_TYPES.find(
              (candidate) => candidate === event.currentTarget.value,
            );
            if (type !== undefined) setDetails({ type });
          }}
        >
          {MOVEMENT_TYPES.map((type) => (
            <option key={type} value={type}>
              {t(`types.${type}`)}
            </option>
          ))}
        </Select>
      </div>
      <div
        role="cell"
        className={styles.category}
        data-label={isSavings ? undefined : t("columnCategory")}
      >
        {isSavings ? (
          <span className={styles.notApplicable}>{t("notApplicable")}</span>
        ) : (
          <Select
            aria-label={t("cellLabel", {
              column: t("columnCategory"),
              line: row.line,
            })}
            value={details.categoryId ?? ""}
            onChange={(event) =>
              setDetails({ categoryId: parseOptionalId(event.currentTarget.value) })
            }
          >
            <option value="">{t("noCategory")}</option>
            {lookups.categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        )}
      </div>
      <div role="cell" className={styles.mode} data-label={t("columnPaymentMode")}>
        <Select
          aria-label={t("cellLabel", {
            column: t("columnPaymentMode"),
            line: row.line,
          })}
          value={details.paymentMode ?? ""}
          onChange={(event) =>
            setDetails({
              paymentMode: PAYMENT_MODES.find((mode) => mode === event.currentTarget.value) ?? null,
            })
          }
        >
          <option value="">{t("noPaymentMode")}</option>
          {PAYMENT_MODES.map((mode) => (
            <option key={mode} value={mode}>
              {modes(mode)}
            </option>
          ))}
        </Select>
      </div>
      <div
        role="cell"
        className={styles.savings}
        data-label={isSavings ? t("columnSavingsAccount") : undefined}
      >
        {isSavings ? (
          <Select
            {...control("savingsAccountId", t("columnSavingsAccount"))}
            value={details.savingsAccountId ?? ""}
            onChange={(event) =>
              setDetails({
                savingsAccountId: parseOptionalId(event.currentTarget.value),
              })
            }
          >
            <option value="">{sameAsFile}</option>
            {lookups.savingsAccounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </Select>
        ) : (
          <span className={styles.notApplicable}>{t("notApplicable")}</span>
        )}
      </div>
      <div role="cell" className={`flex flex-col items-start gap-1.5 text-caption ${styles.state}`}>
        {problemText === null ? (
          <Pill tone={row.isDuplicate ? "muted" : "neutral"}>
            {row.isDuplicate ? t("stateDuplicate") : t("stateNew")}
          </Pill>
        ) : (
          <p id={problemId} className={FIELD_ERROR_CLASS}>
            <FieldErrorContent message={problemText} />
          </p>
        )}
        {row.needsConfirmation ? (
          <p className="flex items-start gap-1.5 text-text-muted">
            <span className="mt-px shrink-0 text-warning">
              <Icon icon={Warning} size={16} />
            </span>
            <span className="min-w-0">
              {t.rich("toConfirm", {
                reasons: describeConfirmReasons(row.confirmReasons, t),
                strong: (chunks) => <strong className="font-medium text-warning">{chunks}</strong>,
              })}
            </span>
          </p>
        ) : null}
        {splitText === null ? null : (
          <p className="text-text-muted">
            <TextWithAmounts text={t("splitLabel", { parts: splitText })} currency={currency} />
          </p>
        )}
      </div>
    </div>
  );
});
