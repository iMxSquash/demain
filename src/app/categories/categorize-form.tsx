"use client";

import { Check, CircleNotch } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import { useActionState, type ReactNode } from "react";

import { Button } from "../../components/button";
import { Checkbox } from "../../components/checkbox";
import { Icon } from "../../components/icon";
import { RULE_OPERATORS } from "../../domain/categorization-rule";
import { CONTROL_CLASS, FieldError, FormField } from "../form-field";
import { useFocusFirstError } from "../use-focus-first-error";
import styles from "./categories.module.css";
import { categorySelectId } from "./queue-row";
import type { CategorizeState } from "./category-form-data";
import { Select } from "../../components/select";

interface CategorizeFormProps {
  action: (previous: CategorizeState | null, formData: FormData) => Promise<CategorizeState | null>;
  /** Label of the transaction, to name the controls for screen readers. */
  transactionLabel: string;
  /** Unique per row: the queue shows many of these forms on one page. */
  idPrefix: string;
  categories: { id: number; name: string }[];
  /** What the row is about: the label with its detail, then the amount. */
  children: ReactNode;
}

export function CategorizeForm({
  action,
  transactionLabel,
  idPrefix,
  categories,
  children,
}: CategorizeFormProps) {
  const t = useTranslations("categories");
  const rules = useTranslations("rules");
  const [state, formAction, isPending] = useActionState(action, null);
  const formRef = useFocusFirstError(state);
  const selectId = categorySelectId(idPrefix);
  const errorId = `${idPrefix}-error`;
  const operatorId = `${idPrefix}-rule-operator`;
  const fieldsId = `${idPrefix}-rule`;
  const valueId = `${idPrefix}-rule-value`;

  return (
    <form ref={formRef} action={formAction} className={styles.row}>
      {children}
      <div className={styles.select}>
        <label htmlFor={selectId} className="sr-only">
          {t("categoryFor", { transaction: transactionLabel })}
        </label>
        <Select
          // React ignores a new defaultValue on a mounted select: remount to restore the choice.
          key={state?.values?.categoryId ?? ""}
          id={selectId}
          name="categoryId"
          defaultValue={state?.values?.categoryId ?? ""}
          aria-invalid={state?.field === "category" ? true : undefined}
          aria-describedby={state?.field === "category" ? errorId : undefined}
        >
          <option value="">{t("choose")}</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </Select>
      </div>
      <div className={`row-actions ${styles.go}`}>
        <Button type="submit" variant="icon" pending={isPending} data-tip={t("categorize")}>
          <Icon icon={isPending ? CircleNotch : Check} />
          <span className="sr-only">
            {isPending ? t("categorizePending") : `${t("categorize")} ${transactionLabel}`}
          </span>
        </Button>
      </div>
      <div className={styles.rule}>
        <Checkbox
          name="createRule"
          defaultChecked={state?.values?.createRule ?? false}
          aria-controls={fieldsId}
          label={t("ruleCreate")}
        />
      </div>
      <div id={fieldsId} className={styles.fields}>
        <FormField id={operatorId} label={rules("operator")}>
          <Select
            id={operatorId}
            name="ruleOperator"
            defaultValue={state?.values?.ruleOperator ?? "contains"}
          >
            {RULE_OPERATORS.map((operator) => (
              <option key={operator} value={operator}>
                {rules(`operators.${operator}`)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField id={valueId} label={rules("value")}>
          <input
            id={valueId}
            name="ruleValue"
            defaultValue={state?.values?.ruleValue ?? transactionLabel}
            className={CONTROL_CLASS}
            aria-invalid={state?.field === "rule" ? true : undefined}
            aria-describedby={state?.field === "rule" ? errorId : undefined}
          />
        </FormField>
      </div>
      {state ? (
        <div className={styles.error}>
          <FieldError id={errorId} message={state.message} />
        </div>
      ) : null}
    </form>
  );
}
