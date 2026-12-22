"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId, useState } from "react";

import { Checkbox } from "../../components/checkbox";
import { DatePicker } from "../../components/date-picker";
import { Select } from "../../components/select";
import { useIsHydrated } from "../../components/use-is-hydrated";
import { CONTROL_CLASS, FORM_CLASS, FormField, FormFooter, FormRow } from "../form-field";
import { KindSegments } from "../transactions/kind-segments";
import { useFocusFirstError } from "../use-focus-first-error";
import { MatchingFields, ProvisionMatchingNote } from "./matching-fields";
import { PlannedAmountFields } from "./planned-amount-fields";
import {
  DEFAULT_FORM_KIND,
  ONCE,
  PLANNED_ITEM_FORM_KINDS,
  PROVISION_CHECKED,
  REPETITION_CHOICES,
  repetitionChoiceOf,
  TRANSFER_KIND,
  type PlannedItemFormField,
  type PlannedItemFormState,
  type PlannedItemFormValues,
} from "./planned-item-form-data";
import { BusinessDayField, RepetitionFields } from "./schedule-fields";

export interface PlannedOption {
  id: number;
  name: string;
}

interface PlannedAccountOption extends PlannedOption {
  currency: string;
}

interface PlannedItemFormProps {
  action: (
    previous: PlannedItemFormState | null,
    formData: FormData,
  ) => Promise<PlannedItemFormState | null>;
  initialValues: PlannedItemFormValues;
  /** Active accounts only: archived ones are never offered. */
  accounts: PlannedAccountOption[];
  /** Active categories only. */
  categories: PlannedOption[];
}

type FormKind = (typeof PLANNED_ITEM_FORM_KINDS)[number];

const MATCHING_FIELDS: readonly PlannedItemFormField[] = [
  "matchWindowDays",
  "matchTolerancePercent",
];

interface MatchingSettings {
  windowDays: string;
  tolerancePercent: string;
}

const matchingOf = (values: PlannedItemFormValues): MatchingSettings => ({
  windowDays: values.matchWindowDays,
  tolerancePercent: values.matchTolerancePercent,
});

// A control that is not in the form (the matching settings while the note replaces them) keeps its
// previous value.
function matchingOfForm(formData: FormData, previous: MatchingSettings): MatchingSettings {
  const windowDays = formData.get("matchWindowDays");
  const tolerancePercent = formData.get("matchTolerancePercent");
  return {
    windowDays: typeof windowDays === "string" ? windowDays : previous.windowDays,
    tolerancePercent:
      typeof tolerancePercent === "string" ? tolerancePercent : previous.tolerancePercent,
  };
}

// The server is the authority on what a kind or a repetition means: an unknown value coming back
// from it falls back to the default instead of being refused here.
function formKindOf(value: string): FormKind {
  return PLANNED_ITEM_FORM_KINDS.find((kind) => kind === value) ?? DEFAULT_FORM_KIND;
}

/**
 * The create form (DESIGN section 17). The kind and the repetition decide which other fields apply,
 * so they are the two controlled values. Before the page is interactive every field is in the form
 * and the server drops those that do not apply.
 */
export function PlannedItemForm({
  action,
  initialValues,
  accounts,
  categories,
}: PlannedItemFormProps) {
  const t = useTranslations("planned.form");
  const common = useTranslations("common");
  const isHydrated = useIsHydrated();
  const [kind, setKind] = useState(() => formKindOf(initialValues.kind));
  const [repetition, setRepetition] = useState(() => repetitionChoiceOf(initialValues.repetition));
  const [amountMode, setAmountMode] = useState(initialValues.amountMode);
  const [averageWindow, setAverageWindow] = useState(initialValues.averageWindow);
  const [isProvision, setIsProvision] = useState(
    initialValues.acceptsMultipleTransactions === PROVISION_CHECKED,
  );
  // The matching settings are not posted by their own controls while the provision note replaces
  // them: they are kept here so that the server still validates them and unchecking restores them.
  const [matching, setMatching] = useState(() => matchingOf(initialValues));
  // The automatic form reset after an action sends the native controls back to their first state and
  // React does not re-apply an unchanged value: the key remounts the controlled ones after each result.
  // The values it sent back are kept with the key: the action state reaches the page later, and the
  // remounted controls would start from the values before it.
  const [{ resultCount, returned }, setResult] = useState<{
    resultCount: number;
    returned: PlannedItemFormValues | undefined;
  }>({ resultCount: 0, returned: undefined });
  const [state, formAction, isPending] = useActionState(
    async (previous: PlannedItemFormState | null, formData: FormData) => {
      const result = await action(previous, formData);
      const values = result?.values ?? initialValues;
      setKind(formKindOf(values.kind));
      setRepetition(repetitionChoiceOf(values.repetition));
      setAmountMode(values.amountMode);
      setAverageWindow(values.averageWindow);
      setIsProvision(values.acceptsMultipleTransactions === PROVISION_CHECKED);
      setMatching(matchingOf(values));
      setResult((last) => ({ resultCount: last.resultCount + 1, returned: result?.values }));
      return result;
    },
    null,
  );
  const formRef = useFocusFirstError(state);
  const values = returned ?? initialValues;

  // Unique ids: a page left behind stays in the document, with its own `name` or `categoryId` field.
  const id = useId();
  const errorOf = (field: PlannedItemFormField) =>
    state?.field === field ? state.message : undefined;
  const shared = { id, values, errorOf, resultCount };
  const fieldProps = (field: PlannedItemFormField, label: string) => ({
    id: `${id}${field}`,
    label,
    error: errorOf(field),
  });
  const controlProps = (field: PlannedItemFormField) => ({
    id: `${id}${field}`,
    name: field,
    defaultValue: values[field],
  });

  const isTransfer = kind === TRANSFER_KIND;
  const accountOptions = accounts.map((account) => (
    <option key={account.id} value={account.id}>
      {account.name} ({account.currency})
    </option>
  ));
  // A transfer is never a provision: the box and its filter go with JavaScript, and the domain
  // refuses them without it. The state keeps the box so that switching back restores it.
  const isProvisionOffered = !isTransfer || !isHydrated;
  const isProvisionShown = isProvision && !isTransfer;
  const isMatchingHidden = isProvisionShown && isHydrated;
  const hasOwnControl =
    state?.field !== undefined &&
    state.field !== "kind" &&
    !(isMatchingHidden && MATCHING_FIELDS.includes(state.field));

  return (
    <form ref={formRef} action={formAction} noValidate className={FORM_CLASS}>
      <FormField {...fieldProps("name", t("name"))} hint={t("nameHint")}>
        <input
          {...controlProps("name")}
          className={CONTROL_CLASS}
          type="text"
          required
          autoComplete="off"
        />
      </FormField>

      <KindSegments
        key={`kind-${resultCount}`}
        name="kind"
        legend={t("type")}
        options={PLANNED_ITEM_FORM_KINDS}
        value={kind}
        onChange={setKind}
        labelOf={(option) => t(`kindLabels.${option}`)}
      />

      <FormRow>
        <FormField {...fieldProps("accountId", t("account"))}>
          <Select key={`account-${resultCount}`} {...controlProps("accountId")}>
            {accountOptions}
          </Select>
        </FormField>

        {isTransfer || !isHydrated ? (
          <FormField
            {...fieldProps("destinationAccountId", t("destination"))}
            hint={isHydrated ? undefined : t("destinationHint")}
          >
            <Select key={`destination-${resultCount}`} {...controlProps("destinationAccountId")}>
              {accountOptions}
            </Select>
          </FormField>
        ) : null}

        {isTransfer && isHydrated ? null : (
          <FormField {...fieldProps("categoryId", t("category"))} optional>
            <Select key={`category-${resultCount}`} {...controlProps("categoryId")}>
              <option value="">{common("none")}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </FormField>
        )}
      </FormRow>

      <FormRow>
        <FormField {...fieldProps("startDate", t("startDate"))} hint={t("startDateHint")}>
          <DatePicker {...controlProps("startDate")} required />
        </FormField>

        <RepetitionFields
          {...shared}
          choices={REPETITION_CHOICES}
          repetition={repetition}
          onRepetitionChange={setRepetition}
        />

        {repetition !== ONCE || !isHydrated ? (
          <FormField {...fieldProps("endDate", t("endDate"))} optional hint={t("endDateHint")}>
            <DatePicker {...controlProps("endDate")} />
          </FormField>
        ) : null}

        <BusinessDayField {...shared} />
      </FormRow>

      <PlannedAmountFields
        {...shared}
        mode={amountMode}
        onModeChange={setAmountMode}
        averageWindow={averageWindow}
        onAverageWindowChange={setAverageWindow}
      />

      {/* Mounted again after a switch back from a transfer: the state, not the last result, says
            whether the box was checked. */}
      {isProvisionOffered ? (
        <Checkbox
          key={`provision-${resultCount}`}
          name="acceptsMultipleTransactions"
          value={PROVISION_CHECKED}
          defaultChecked={isProvision}
          onChange={(event) => {
            const { form } = event.target;
            if (form !== null) {
              setMatching((current) => matchingOfForm(new FormData(form), current));
            }
            setIsProvision(event.target.checked);
          }}
          label={t("provision")}
        />
      ) : null}

      {isProvisionShown || !isHydrated ? (
        <FormField
          {...fieldProps("provisionLabelFilter", t("provisionLabelFilter"))}
          optional
          hint={t("provisionLabelFilterHint")}
        >
          <input
            {...controlProps("provisionLabelFilter")}
            className={CONTROL_CLASS}
            type="text"
            autoComplete="off"
          />
        </FormField>
      ) : null}

      {isMatchingHidden ? (
        <ProvisionMatchingNote
          windowDays={matching.windowDays}
          tolerancePercent={matching.tolerancePercent}
        />
      ) : (
        <MatchingFields
          windowDays={matching.windowDays}
          tolerancePercent={matching.tolerancePercent}
          windowError={errorOf("matchWindowDays")}
          toleranceError={errorOf("matchTolerancePercent")}
        />
      )}

      <FormFooter error={hasOwnControl ? undefined : state?.message} isPending={isPending}>
        {t(`submit.${kind}`)}
      </FormFooter>
    </form>
  );
}
