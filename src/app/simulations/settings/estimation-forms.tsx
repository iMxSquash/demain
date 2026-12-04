"use client";

import { WarningCircle } from "@phosphor-icons/react/ssr";
import { useLocale, useTranslations } from "next-intl";
import { useActionState, useEffect, useMemo, useState } from "react";
import { useFormStatus } from "react-dom";

import chartStyles from "../../../charts/simulation-chart.module.css";
import { Button } from "../../../components/button";
import { ChoiceChips, type ChipOption } from "../../../components/choice-chips";
import { EmptyState, Pill } from "../../../components/data-display";
import { Icon } from "../../../components/icon";
import { currencySymbol } from "../../../domain/money";
import { ESTIMATION_WINDOWS, type EstimationWindow } from "../../../domain/variable-estimate";
import { AmountInput } from "../../amount-input";
import { CONTROL_CLASS } from "../../form-field";
import { useFocusFirstError } from "../../use-focus-first-error";
import {
  removeEstimateOverrideAction,
  setEstimateOverrideAction,
  setEstimationWindowAction,
} from "./actions";
import type { EstimateRowText } from "./estimate-rows";

const CARD_CLASS = "rounded-card bg-surface p-4 @min-[640px]:p-6";
const TH_CLASS = "px-2 pb-2 text-label font-medium uppercase text-text-muted";
// A cell of the wide table; under 640 px the cells are stacked blocks.
const TD_CLASS = "@min-[640px]:table-cell @min-[640px]:h-16 @min-[640px]:px-2";
const ESTIMATE_PILL_CLASS = `${chartStyles.estimate ?? ""} ${chartStyles.estimateInline ?? ""}`;

// A save or a reset remounts the form with the stored values, which drops the focus to the page:
// set on submit, it sends the focus back to "Save overrides" once the new form is mounted.
let refocusAfterSubmit = false;
const SAVE_ID = "save-overrides";

const WINDOW_OPTIONS: readonly ChipOption[] = ESTIMATION_WINDOWS.map((choice) => ({
  value: String(choice),
  label: String(choice),
}));

function SaveWindowButton({ label }: { label: string }) {
  const common = useTranslations("common");
  const { pending } = useFormStatus();

  return (
    <Button
      type="submit"
      variant="secondary"
      pending={pending}
      pendingLabel={common("pending")}
      className="self-start"
    >
      {label}
    </Button>
  );
}

/**
 * Shared estimation window (DESIGN section 19). The parent keys it on the stored value so a save
 * remounts it with the new choice; the chips are native radios and post without JavaScript.
 */
export function EstimationWindowForm({ stored }: { stored: EstimationWindow }) {
  const t = useTranslations("simulations.settings");
  const [chosen, setChosen] = useState<string>(String(stored));

  return (
    <form
      action={setEstimationWindowAction}
      aria-label={t("windowFormLabel")}
      className={`${CARD_CLASS} flex flex-col gap-4`}
    >
      <div>
        <ChoiceChips
          id="estimation-window"
          legend={t("windowLegend")}
          name="window"
          value={chosen}
          onChange={setChosen}
          options={WINDOW_OPTIONS}
          layout="row"
        />
        <p className="mt-2 text-caption text-text-muted">{t("windowHint")}</p>
      </div>
      <SaveWindowButton label={t("saveWindow")} />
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

export interface EstimateLinesTotal {
  /** Signed monthly total in the reference currency, already formatted ("-€1,002.00" or "€0.00"). */
  formatted: string;
  missingCurrencies: readonly string[];
}

export interface EstimateLinesFormProps {
  rows: readonly EstimateRowText[];
  total: EstimateLinesTotal;
}

/**
 * Estimate total on the holographic blur and the single form of all override fields (DESIGN
 * section 19). One table reflows into stacked blocks under 640 px so every override input and
 * every Reset button exists once in the DOM and posts cleanly with or without JavaScript.
 */
export function EstimateLinesForm({ rows, total }: EstimateLinesFormProps) {
  const t = useTranslations("simulations.settings");
  const common = useTranslations("common");
  const locale = useLocale();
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
      aria-labelledby="estimate-lines-heading"
      className={CARD_CLASS}
    >
      <h2 id="estimate-lines-heading" className="mb-4 text-title font-medium">
        {t("linesHeading")}
      </h2>

      {/* The one element on the blur: non-interactive, ink text only (DESIGN sections 12 and 19). */}
      <div
        role="group"
        aria-label={t("estimateGroupLabel")}
        className="holo mb-4 rounded-control p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <p className="font-medium">{t("estimateLabel")}</p>
          <span className={ESTIMATE_PILL_CLASS}>{t("estimatePill")}</span>
        </div>
        <p className="mt-2 mb-1 text-body tabular-nums">
          {t.rich("totalPerMonth", {
            amount: total.formatted,
            value: (chunks) => <span className="text-amount whitespace-nowrap">{chunks}</span>,
            unit: (chunks) => <span className="whitespace-nowrap">{chunks}</span>,
          })}
        </p>
        <p className="text-caption">{t("estimateNote")}</p>
        {total.missingCurrencies.length > 0 ? (
          <p className="mt-1 text-caption">
            {t("missingCurrencies", {
              currencies: new Intl.ListFormat(locale, { type: "conjunction" }).format(
                total.missingCurrencies,
              ),
            })}
          </p>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <EmptyState>{t("empty")}</EmptyState>
      ) : (
        <>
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
                  <th scope="col" className={TH_CLASS}>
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
                  const describedBy = [hintId, error ? errorId : undefined]
                    .filter(Boolean)
                    .join(" ");
                  const estimateMuted = row.notEnoughHistory && !row.overridden;
                  const symbol = currencySymbol(row.currency, locale);
                  const paddingRight = symbol.length > 2 ? "pr-14" : "pr-9";

                  return (
                    <tr
                      key={row.key}
                      className="block border-t border-divider py-3 first:border-t-0 first:pt-0 @min-[640px]:table-row @min-[640px]:border-t @min-[640px]:py-0 @min-[640px]:transition-colors @min-[640px]:first:border-t @min-[640px]:hover:bg-surface-sunken"
                    >
                      <td className={`block ${TD_CLASS}`}>
                        <span className="hidden @min-[640px]:inline">{row.account}</span>
                        <div className="@min-[640px]:hidden">
                          <p className="font-medium">
                            {t("phoneLineTitle", {
                              category: row.category,
                              account: row.account,
                            })}
                          </p>
                          <p className="text-caption text-text-muted">
                            {row.notEnoughHistory
                              ? t("phoneNotEnoughHistory", { monthsUsed: row.monthsUsed })
                              : t("phoneAverage", {
                                  monthsUsed: row.monthsUsed,
                                  average: row.average,
                                })}
                          </p>
                        </div>
                      </td>

                      <td className={`hidden ${TD_CLASS}`}>{row.category}</td>

                      <td className={`hidden ${TD_CLASS}`}>{row.monthsUsed}</td>

                      <td
                        className={`hidden text-right tabular-nums ${TD_CLASS} ${
                          row.notEnoughHistory
                            ? "text-text-muted"
                            : "@min-[640px]:whitespace-nowrap"
                        }`}
                      >
                        {row.average}
                      </td>

                      <td
                        className={`mt-2 mb-3 flex items-center justify-between gap-3 @min-[640px]:my-0 ${TD_CLASS} @min-[640px]:text-right @min-[640px]:whitespace-nowrap`}
                      >
                        <span className="@min-[640px]:hidden">{t("columns.estimate")}</span>
                        <span
                          className={`inline-flex items-center gap-2 tabular-nums ${
                            estimateMuted ? "text-text-muted" : ""
                          }`}
                        >
                          {row.overridden ? <Pill>{t("overridePill")}</Pill> : null}
                          <span>{row.estimate}</span>
                        </span>
                      </td>

                      <td className={`block ${TD_CLASS} @min-[640px]:py-2`}>
                        <div className="flex flex-col gap-1 @min-[640px]:w-34">
                          <label
                            htmlFor={inputId}
                            className="text-caption font-medium text-text @min-[640px]:sr-only"
                          >
                            <span className="hidden @min-[640px]:inline">
                              {t("overrideFieldLabel", {
                                account: row.account,
                                category: row.category,
                              })}
                            </span>
                            <span className="@min-[640px]:hidden">
                              {t("overrideFieldPhoneLabel")}{" "}
                              <span className="font-regular text-text-muted">
                                {common("optional")}
                              </span>
                              <span className="sr-only">
                                , {row.account}, {row.category}
                              </span>
                            </span>
                          </label>
                          <p
                            id={hintId}
                            className="text-caption text-text-muted @min-[640px]:hidden"
                          >
                            {t("overrideHint")}
                          </p>
                          <div className="relative">
                            <AmountInput
                              id={inputId}
                              name={row.fieldName}
                              defaultValue={value}
                              aria-describedby={describedBy}
                              aria-invalid={error ? true : undefined}
                              className={`${CONTROL_CLASS} ${paddingRight} text-right tabular-nums`}
                            />
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute top-0 right-3.5 flex h-12 items-center text-text-muted"
                            >
                              {symbol}
                            </span>
                          </div>
                          {error ? (
                            <p
                              id={errorId}
                              role="alert"
                              className="flex items-start gap-2 text-caption font-medium text-negative"
                            >
                              <Icon icon={WarningCircle} />
                              <span>{common("error", { message: error })}</span>
                            </p>
                          ) : null}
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

          <div className="mt-4">
            <Button
              id={SAVE_ID}
              type="submit"
              pending={isPending}
              pendingLabel={common("pending")}
              className="min-h-13 w-full @min-[640px]:w-auto"
            >
              {t("saveOverrides")}
            </Button>
          </div>
        </>
      )}
    </form>
  );
}
