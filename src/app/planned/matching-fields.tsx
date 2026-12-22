"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";

import { Disclosure } from "../../components/disclosure";
import { isWholeNumberDraft } from "../../domain/amount-syntax";
import { isTolerancePercentDraft } from "../../domain/planned-item";
import { DraftTextInput } from "../draft-text-input";
import { CONTROL_CLASS, FIELD_LABEL_CLASS, FormField, FormRow } from "../form-field";

interface MatchingFieldsProps {
  windowDays: string;
  tolerancePercent: string;
  windowError: string | undefined;
  toleranceError: string | undefined;
}

/**
 * The matching window and tolerance, closed by default since the defaults suit most items. A
 * refusal opens it: focus does not land inside a closed `details`.
 */
export function MatchingFields({
  windowDays,
  tolerancePercent,
  windowError,
  toleranceError,
}: MatchingFieldsProps) {
  const t = useTranslations("planned.form");
  const id = useId();
  const hasError = windowError !== undefined || toleranceError !== undefined;

  return (
    <Disclosure summary={t("matching")} open={hasError || undefined}>
      <FormRow>
        <FormField
          id={`${id}matchWindowDays`}
          label={t("windowDays")}
          hint={t("windowDaysHint")}
          error={windowError}
        >
          <DraftTextInput
            id={`${id}matchWindowDays`}
            name="matchWindowDays"
            inputMode="numeric"
            isDraft={isWholeNumberDraft}
            refusalMessage="wholeNumberCharacterRefused"
            defaultValue={windowDays}
            className={CONTROL_CLASS}
          />
        </FormField>
        <FormField
          id={`${id}matchTolerancePercent`}
          label={t("tolerance")}
          hint={t("toleranceHint")}
          error={toleranceError}
        >
          <DraftTextInput
            id={`${id}matchTolerancePercent`}
            name="matchTolerancePercent"
            inputMode="decimal"
            isDraft={isTolerancePercentDraft}
            refusalMessage="percentCharacterRefused"
            defaultValue={tolerancePercent}
            className={CONTROL_CLASS}
          />
        </FormField>
      </FormRow>
    </Disclosure>
  );
}

/**
 * What replaces the matching settings of a provision: they do not apply to it, so the ones it has
 * are sent back unchanged.
 */
export function ProvisionMatchingNote({
  windowDays,
  tolerancePercent,
}: Pick<MatchingFieldsProps, "windowDays" | "tolerancePercent">) {
  const t = useTranslations("planned.form");

  return (
    <div className="flex flex-col gap-1.5">
      <p className={FIELD_LABEL_CLASS}>{t("matching")}</p>
      <p className="text-caption text-text-muted">{t("provisionMatchingNote")}</p>
      <input type="hidden" name="matchWindowDays" value={windowDays} />
      <input type="hidden" name="matchTolerancePercent" value={tolerancePercent} />
    </div>
  );
}
