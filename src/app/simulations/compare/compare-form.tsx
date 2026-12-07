"use client";

import { WarningCircle } from "@phosphor-icons/react/ssr";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { LineSample } from "../../../charts/simulation-chart";
import { Button } from "../../../components/button";
import { Checkbox } from "../../../components/checkbox";
import { ChoiceChips } from "../../../components/choice-chips";
import { Pill } from "../../../components/data-display";
import { DatePicker } from "../../../components/date-picker";
import { Icon } from "../../../components/icon";
import { useIsHydrated } from "../../../components/use-is-hydrated";
import { customEndBounds, horizonRange, parseHorizon } from "../../../domain/horizon";
import { MAX_COMPARED_SCENARIOS } from "../../../domain/simulation-comparison";
import { formatCalendarDate } from "../../../i18n/dates";
import { FormField } from "../../form-field";
import type { CompareErrorField, CompareFormValues } from "./query";

export const COMPARE_PATH = "/simulations/compare";
const HORIZONS = ["6", "12", "24", "custom"] as const;
const DRAFTS_HINT_ID = "compare-drafts-hint";
const DRAFTS_ERROR_ID = "compare-drafts-error";

export interface CompareFormProps {
  /** Today in the time zone of the app: the horizons count from it (D12). */
  today: string;
  /** Every draft, newest first. */
  drafts: { id: number; name: string }[];
  values: CompareFormValues;
  /** The text after "Error:" of each refused field, already in the language of the request. */
  errors: Partial<Record<CompareErrorField, string>>;
}

function FieldError({ id, message }: { id: string; message: string }) {
  const common = useTranslations("common");
  return (
    <p
      id={id}
      role="alert"
      className="flex items-start gap-2 text-caption font-medium text-negative"
    >
      <Icon icon={WarningCircle} />
      <span>{common("error", { message })}</span>
    </p>
  );
}

/**
 * "What to compare" (DESIGN.md section 20): a GET form, so it works without JavaScript, can be
 * bookmarked and comes back with the back button. Changes apply on "Update comparison" only. The
 * server checks every value with the same rules (`parseCompareQuery`), so the browser never blocks
 * a submit (`noValidate`): a refusal comes back in text, on its field.
 */
export function CompareForm({ today, drafts, values, errors }: CompareFormProps) {
  const t = useTranslations("simulations.compare.form");
  const locale = useLocale();
  const isEnhanced = useIsHydrated();
  const [ticked, setTicked] = useState(values.scenarioIds);
  const [horizon, setHorizon] = useState(values.h);
  const [end, setEnd] = useState(values.end);

  const date = (value: string) => formatCalendarDate(value, locale);
  const endBounds = customEndBounds(today);
  const parsed = parseHorizon({ h: horizon, end: end === "" ? undefined : end }, today);
  const range = parsed.ok ? horizonRange(parsed.choice, today) : null;
  const isFull = ticked.length >= MAX_COMPARED_SCENARIOS;
  // Ticked drafts take the positions after the reference, in the order of the list.
  const positionOf = (id: number) =>
    drafts.filter((d) => ticked.includes(d.id)).findIndex((d) => d.id === id) + 1;
  const toggle = (id: number, isChecked: boolean) =>
    setTicked((current) =>
      isChecked ? [...current, id] : current.filter((value) => value !== id),
    );

  return (
    <form
      method="get"
      action={COMPARE_PATH}
      noValidate
      aria-labelledby="compare-form-heading"
      className="flex flex-col gap-4"
    >
      <h2 id="compare-form-heading" className="text-title font-medium">
        {t("heading")}
      </h2>
      <div className="grid gap-6 @min-[640px]:grid-cols-2 @min-[640px]:gap-4">
        <fieldset className="flex min-w-0 flex-col">
          <legend className="mb-1 text-caption font-medium text-text">{t("drafts")}</legend>
          <p id={DRAFTS_HINT_ID} className="text-caption text-text-muted">
            {isEnhanced && isFull ? t("draftsFull") : t("draftsHint")}
          </p>
          <p className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1">
            <LineSample position={0} />
            <span className="font-medium">{t("reference")}</span>
            <Pill>{t("referencePill")}</Pill>
          </p>
          {drafts.map((draft) => {
            const isChecked = ticked.includes(draft.id);
            return (
              <Checkbox
                key={draft.id}
                name="s"
                value={draft.id}
                checked={isChecked}
                onChange={(event) => toggle(draft.id, event.target.checked)}
                // Only once interactive: without JavaScript a box could not be enabled again, and
                // the server refuses more than three anyway.
                disabled={isEnhanced && isFull && !isChecked}
                aria-describedby={
                  errors.scenarios ? `${DRAFTS_HINT_ID} ${DRAFTS_ERROR_ID}` : DRAFTS_HINT_ID
                }
                aria-invalid={errors.scenarios ? true : undefined}
                label={
                  <span className="inline-flex flex-wrap items-center gap-x-3">
                    {isChecked ? <LineSample position={positionOf(draft.id)} /> : null}
                    <span className="break-words">{draft.name}</span>
                  </span>
                }
              />
            );
          })}
          {errors.scenarios ? <FieldError id={DRAFTS_ERROR_ID} message={errors.scenarios} /> : null}
        </fieldset>

        <div className="group/horizon flex min-w-0 flex-col gap-4">
          <div className="flex flex-col gap-1">
            <ChoiceChips
              id="compare-horizon"
              legend={t("horizon")}
              name="h"
              value={horizon}
              onChange={setHorizon}
              layout="row"
              options={HORIZONS.map((value) => ({
                value,
                label: value === "custom" ? t("custom") : t(`months${value}`),
              }))}
              error={errors.horizon}
            />
            <p className="text-caption text-text-muted">{t("horizonHint")}</p>
          </div>
          {/* Always in the page, so it works without JavaScript: shown while "Custom" is checked. */}
          <div className="hidden group-has-[input[name=h][value=custom]:checked]/horizon:block">
            <FormField
              id="compare-end"
              label={t("endsOn")}
              hint={t("endsOnHint", { min: date(endBounds.min), max: date(endBounds.max) })}
              error={errors.end}
            >
              <DatePicker
                id="compare-end"
                name="end"
                defaultValue={values.end}
                min={endBounds.min}
                max={endBounds.max}
                onChange={(event) => setEnd(event.target.value)}
              />
            </FormField>
          </div>
          <FormField
            id="compare-at"
            label={t("savingsAt")}
            hint={
              range === null
                ? t("savingsAtHintOpen")
                : t("savingsAtHint", { from: date(range.from), to: date(range.to) })
            }
            error={errors.at}
          >
            <DatePicker
              id="compare-at"
              name="at"
              defaultValue={values.at}
              min={range?.from}
              max={range?.to}
            />
          </FormField>
        </div>
      </div>
      <Button
        type="submit"
        variant="secondary"
        className="w-full @min-[640px]:w-auto @min-[640px]:self-start"
      >
        {t("submit")}
      </Button>
    </form>
  );
}
