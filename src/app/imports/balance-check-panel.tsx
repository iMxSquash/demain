"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useState, useTransition } from "react";

import { TextWithAmounts } from "../../components/amount";
import { Button } from "../../components/button";
import { WRAPPING_LABEL_CLASS } from "../../components/button-class";
import { currencySymbol } from "../../domain/money";
import { SideSegments } from "../balance-side-field";
import {
  CONTROL_CLASS,
  FIELD_ERROR_CLASS,
  FIELD_LABEL_CLASS,
  FIELD_SIGN_CLASS,
  FieldErrorContent,
} from "../form-field";
import { formatCalendarDate } from "../../i18n/dates";
import { checkBatchBalanceAction, recordBatchBalanceAssertionAction } from "./checks-actions";
import type { BalanceCheckState } from "./import-form-data";

const SIDE_FIELD = "side";

/** The side is posted by the radios of the form; a missing one reads as credit on the server. */
function sideOf(form: HTMLFormElement | null): string {
  if (form === null) return "";
  const side = new FormData(form).get(SIDE_FIELD);
  return typeof side === "string" ? side : "";
}

/** Asks for the real balance at the end of a recorded file and tells the gap in text. */
export function BalanceCheckPanel({
  batchId,
  endDate,
  currency,
}: {
  batchId: number;
  endDate: string;
  /** The currency of the file. */
  currency: string;
}) {
  const t = useTranslations("imports.staged.balanceCheck");
  const common = useTranslations("common");
  const locale = useLocale();
  const headingId = useId();
  const inputId = useId();
  const hintId = useId();
  const resultId = useId();
  const [text, setText] = useState("");
  const [result, setResult] = useState<BalanceCheckState | null>(null);
  const [isPending, startTransition] = useTransition();
  const [pendingKey, setPendingKey] = useState<"checking" | "recording">("checking");

  function run(
    action: typeof checkBatchBalanceAction,
    form: HTMLFormElement | null,
    progress: "checking" | "recording",
    failure: "failed" | "recordFailed",
  ) {
    setPendingKey(progress);
    startTransition(async () => {
      try {
        setResult(await action(batchId, text, sideOf(form)));
      } catch (error) {
        console.error("Balance check failed", error);
        setResult({ status: "error", message: t(failure) });
      }
    });
  }

  const isError = result?.status === "error";

  return (
    <section aria-labelledby={headingId} className="flex flex-col items-start gap-4">
      <h3 id={headingId} className="text-title">
        {t("heading")}
      </h3>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          run(checkBatchBalanceAction, event.currentTarget, "checking", "failed");
        }}
        className="group/balance flex w-full flex-col items-start gap-4"
      >
        <div className="flex w-full flex-col gap-1.5">
          <label htmlFor={inputId} className={FIELD_LABEL_CLASS}>
            {t("label", { date: formatCalendarDate(endDate, locale) })}
          </label>
          <p id={hintId} className="max-w-[72ch] text-caption text-text-muted">
            {t("hint")}
          </p>
          <div className="flex flex-wrap items-center gap-3 @max-[520px]:flex-col @max-[520px]:items-start">
            <div className="relative w-full max-w-70">
              <input
                id={inputId}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={text}
                onChange={(event) => setText(event.currentTarget.value)}
                aria-invalid={isError}
                aria-describedby={isError ? `${hintId} ${resultId}` : hintId}
                className={`${CONTROL_CLASS} pr-11! pl-10!`}
              />
              <span
                aria-hidden="true"
                className={`${FIELD_SIGN_CLASS} flex text-positive group-has-[[value=debit]:checked]/balance:hidden`}
              >
                +
              </span>
              <span
                aria-hidden="true"
                className={`${FIELD_SIGN_CLASS} hidden group-has-[[value=debit]:checked]/balance:flex`}
              >
                {"\u2212"}
              </span>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 right-4 flex h-12 items-center text-text-muted"
              >
                {currencySymbol(currency, locale)}
              </span>
            </div>
            <fieldset>
              <legend className="sr-only">{common("balanceSide.legend")}</legend>
              <SideSegments
                name={SIDE_FIELD}
                inputProps={(side) => ({ defaultChecked: side === "credit" })}
              />
            </fieldset>
          </div>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button
            type="submit"
            variant="secondary"
            pending={isPending}
            className={WRAPPING_LABEL_CLASS}
          >
            {t("submit")}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className={WRAPPING_LABEL_CLASS}
            disabled={text.trim() === ""}
            pending={isPending}
            onClick={(event) =>
              run(
                recordBatchBalanceAssertionAction,
                event.currentTarget.form,
                "recording",
                "recordFailed",
              )
            }
          >
            {t("record")}
          </Button>
        </div>
      </form>
      <div role="status" className="max-w-[72ch] empty:-mt-4">
        {isPending ? <p className="text-caption text-text-muted">{t(pendingKey)}</p> : null}
        {result === null || isPending ? null : (
          <p id={resultId} className={isError ? FIELD_ERROR_CLASS : undefined}>
            {isError ? (
              <FieldErrorContent message={result.message} />
            ) : (
              <TextWithAmounts text={result.message} currency={currency} />
            )}
          </p>
        )}
      </div>
    </section>
  );
}
