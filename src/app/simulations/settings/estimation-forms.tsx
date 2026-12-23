"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useMemo } from "react";
import { useFormStatus } from "react-dom";

import { TextWithAmounts } from "../../../components/amount";
import { Button } from "../../../components/button";
import { ChoiceChips, type ChipOption } from "../../../components/choice-chips";
import { Pill } from "../../../components/data-display";
import { ESTIMATION_WINDOWS, type EstimationWindow } from "../../../domain/variable-estimate";
import { CurrencyAmountInput } from "../../amount-input";
import { FIELD_LABEL_CLASS, FieldError } from "../../form-field";
import { SavedChoice } from "../../saved-choice";
import { useFocusFirstError } from "../../use-focus-first-error";
import {
  removeEstimateOverrideAction,
  saveEstimationWindowAction,
  setEstimateOverrideAction,
  setEstimationWindowAction,
} from "./actions";
import type { EstimateRowText } from "./estimate-rows";

const TH_CLASS = "h-10 px-2 text-caption font-regular text-text-muted first:pl-0 last:pr-0";
// A cell of the wide table; under 640 px the cells are stacked blocks.
const TD_CLASS =
  "@min-[640px]:table-cell @min-[640px]:h-16 @min-[640px]:px-2 @min-[640px]:first:pl-0 @min-[640px]:last:pr-0";

// A save or a reset remounts the form with the stored values, which drops the focus to the page:
// set on submit, it sends the focus back to "Save overrides" once the new form is mounted.
let refocusAfterSubmit = false;
const SAVE_ID = "save-overrides";

const WINDOW_OPTIONS: readonly ChipOption[] = ESTIMATION_WINDOWS.map((choice) => ({
  value: String(choice),
  label: String(choice),
}));

/**
 * Shared estimation window, saved as soon as it is chosen. The form keeps an action for a browser
 * that submits it on Enter.
 */
export function EstimationWindowForm({ stored }: { stored: EstimationWindow }) {
  const t = useTranslations("simulations.settings");

  return (
    <form action={setEstimationWindowAction} aria-label={t("windowFormLabel")}>
      <SavedChoice
        stored={String(stored)}
        save={saveEstimationWindowAction}
        savedText={(value) => t("windowSaved", { count: Number(value) })}
        errorText={t("windowError")}
      >
        {(chosen, choose) => (
          <ChoiceChips
            id="estimation-window"
            legend={t("windowLegend")}
            name="window"
            value={chosen}
            onChange={choose}
            options={WINDOW_OPTIONS}
            layout="row"
            hint={t("windowHint")}
          />
        )}
      </SavedChoice>
    </form>
  );
}

function ResetOverrideButton({
  rowKey,
  label,
  ariaLabel,
}: {
  rowKey: string;
  label: string;
  ariaLabel: string;
}) {
  const { pending, action } = useFormStatus();
  const reset = useMemo(() => removeEstimateOverrideAction.bind(null, rowKey), [rowKey]);

  return (
    <Button
      type="submit"
      variant="link"
      formAction={reset}
      aria-label={ariaLabel}
      pending={pending && action === reset}
      className="-ml-2 @min-[640px]:ml-0"
    >
      {label}
    </Button>
  );
}

/**
 * The single form of all override fields (DESIGN sections 19 and 29). One table reflows into stacked
 * blocks under 640 px so every override input and every Reset button exists once in the DOM and
 * posts cleanly with or without JavaScript.
 */
export function EstimateLinesForm({ rows }: { rows: readonly EstimateRowText[] }) {
  const t = useTranslations("simulations.settings");
  const common = useTranslations("common");
  const [state, formAction, isPending] = useActionState(setEstimateOverrideAction, null);
  const formRef = useFocusFirstError(state);

  useEffect(() => {
    // A refused save keeps the focus on its first invalid field (`useFocusFirstError`).
    if (refocusAfterSubmit && state === null) document.getElementById(SAVE_ID)?.focus();
    refocusAfterSubmit = false;
  }, [state]);

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={() => {
        refocusAfterSubmit = true;
      }}
      noValidate
      className="@container"
    >
      {/* Enter in a field submits the first submit button of the form: this one saves, not a Reset. */}
      <button type="submit" tabIndex={-1} aria-hidden="true" className="sr-only" />
      <div
        role="region"
        aria-label={t("tableCaption")}
        tabIndex={0}
        className="relative @min-[640px]:overflow-x-auto"
      >
        <table className="block w-full border-collapse text-left @min-[640px]:table">
          <caption className="sr-only">{t("tableCaption")}</caption>
          <thead className="hidden @min-[640px]:table-header-group">
            <tr>
              <th scope="col" className={TH_CLASS}>
                {t("columns.account")}
              </th>
              <th scope="col" className={TH_CLASS}>
                {t("columns.category")}
              </th>
              <th scope="col" className={TH_CLASS}>
                {t("columns.monthsUsed")}
              </th>
              <th scope="col" className={`${TH_CLASS} text-right`}>
                {t("columns.average")}
              </th>
              <th scope="col" className={`${TH_CLASS} text-right`}>
                {t("columns.estimate")}
              </th>
              <th scope="col" className={`${TH_CLASS} text-right`}>
                {t("columns.override")}
              </th>
              <th scope="col" className={TH_CLASS}>
                <span className="sr-only">{t("columns.reset")}</span>
              </th>
            </tr>
          </thead>
          <tbody className="block @min-[640px]:table-row-group">
            {rows.map((row) => {
              const inputId = `estimate-override-${row.key}`;
              const hintId = `${inputId}-hint`;
              const errorId = `${inputId}-error`;
              const value = state?.values[row.fieldName] ?? row.overrideValue;
              const error = state?.fields[row.fieldName];
              const describedBy = [hintId, error ? errorId : undefined].filter(Boolean).join(" ");
              const estimateMuted = row.notEnoughHistory && !row.overridden;

              return (
                <tr
                  key={row.key}
                  className="block border-t border-divider py-3 first:border-t-0 first:pt-0 @min-[640px]:table-row @min-[640px]:border-t @min-[640px]:py-0 @min-[640px]:first:border-t @min-[640px]:hover-fine:bg-control-hover"
                >
                  <td className={`block ${TD_CLASS}`}>
                    <span className="hidden @min-[640px]:inline">{row.account}</span>
                    <div className="@min-[640px]:hidden">
                      <p>
                        {t("phoneLineTitle", {
                          category: row.category,
                          account: row.account,
                        })}
                      </p>
                      <p className="text-caption text-text-muted">
                        {row.notEnoughHistory ? (
                          t("phoneNotEnoughHistory", { monthsUsed: row.monthsUsed })
                        ) : (
                          <TextWithAmounts
                            text={t("phoneAverage", {
                              monthsUsed: row.monthsUsed,
                              average: row.average,
                            })}
                            currency={row.currency}
                          />
                        )}
                      </p>
                    </div>
                  </td>

                  <td className={`hidden ${TD_CLASS}`}>{row.category}</td>

                  <td className={`hidden ${TD_CLASS}`}>{row.monthsUsed}</td>

                  <td
                    className={`hidden text-right tabular-nums ${TD_CLASS} ${
                      row.notEnoughHistory ? "text-text-muted" : "@min-[640px]:whitespace-nowrap"
                    }`}
                  >
                    <TextWithAmounts text={row.average} currency={row.currency} />
                  </td>

                  <td
                    className={`mt-2 mb-3 flex items-center justify-between gap-3 @min-[640px]:my-0 ${TD_CLASS} @min-[640px]:text-right @min-[640px]:whitespace-nowrap`}
                  >
                    <span className="text-caption text-text-muted @min-[640px]:hidden">
                      {t("columns.estimate")}
                    </span>
                    <span
                      className={`inline-flex items-center gap-2 tabular-nums ${
                        estimateMuted ? "text-text-muted" : ""
                      }`}
                    >
                      {row.overridden ? <Pill>{t("overridePill")}</Pill> : null}
                      <span>
                        <TextWithAmounts text={row.estimate} currency={row.currency} />
                      </span>
                    </span>
                  </td>

                  <td className={`block ${TD_CLASS} @min-[640px]:py-2`}>
                    <div className="flex flex-col gap-1.5 @min-[640px]:ml-auto @min-[640px]:w-34">
                      <label
                        htmlFor={inputId}
                        className={`${FIELD_LABEL_CLASS} @min-[640px]:sr-only`}
                      >
                        <span className="hidden @min-[640px]:inline">
                          {t("overrideFieldLabel", {
                            account: row.account,
                            category: row.category,
                          })}
                        </span>
                        <span className="@min-[640px]:hidden">
                          {t("overrideFieldPhoneLabel")}{" "}
                          <span className="text-text-muted">{common("optional")}</span>
                          <span className="sr-only">
                            , {row.account}, {row.category}
                          </span>
                        </span>
                      </label>
                      <p id={hintId} className="text-caption text-text-muted @min-[640px]:hidden">
                        {t("overrideHint")}
                      </p>
                      <CurrencyAmountInput
                        id={inputId}
                        name={row.fieldName}
                        currency={row.currency}
                        defaultValue={value}
                        aria-describedby={describedBy}
                        aria-invalid={error ? true : undefined}
                      />
                      {error ? <FieldError id={errorId} message={error} /> : null}
                    </div>
                  </td>

                  <td
                    className={
                      row.overridden
                        ? `mt-1 block @min-[640px]:mt-0 ${TD_CLASS} @min-[640px]:whitespace-nowrap`
                        : `hidden ${TD_CLASS}`
                    }
                  >
                    {row.overridden ? (
                      <ResetOverrideButton
                        rowKey={row.key}
                        label={t("reset")}
                        ariaLabel={t("resetLabel", {
                          account: row.account,
                          category: row.category,
                        })}
                      />
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-5">
        <Button
          id={SAVE_ID}
          type="submit"
          pending={isPending}
          pendingLabel={common("pending")}
          className="w-full @min-[520px]:w-auto"
        >
          {t("saveOverrides")}
        </Button>
      </div>
    </form>
  );
}
