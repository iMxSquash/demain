"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "../../components/button";
import { WRAPPING_LABEL_CLASS } from "../../components/button-class";
import { FIELD_LABEL_CLASS } from "../form-field";
import { Disclosure } from "../../components/disclosure";
import { MOVEMENT_TYPES } from "../../domain/import-columns";
import {
  bulkPatch,
  DEFAULT_SAVINGS_CHOICE,
  NO_CATEGORY_CHOICE,
  type BulkChoice,
} from "./review-state";
import { NO_COLUMN_CHOICE, type ColumnChoiceFields, type StagedColumns } from "./import-form-data";
import { columnChoicesOf } from "./reread-file";
import type { RowLookups } from "./staged-row-editor";
import type { RowDetails } from "../../domain/import-draft";
import { Select, type SelectHandle } from "../../components/select";

const COLUMN_ROLES = [
  { role: "typeColumn", label: "columnRoleType" },
  { role: "paymentModeColumn", label: "columnRolePaymentMode" },
  { role: "categoryColumn", label: "columnRoleCategory" },
  { role: "descriptionColumn", label: "columnRoleDescription" },
] as const;

type RoleField = (typeof COLUMN_ROLES)[number]["role"];

interface ColumnRolesProps {
  columns: StagedColumns;
  /** The file is being read again: the choices wait. */
  isBusy: boolean;
  /** Fields to send to read the file again: every role, so that the others do not move. */
  onChange: (choices: ColumnChoiceFields) => void;
}

/**
 * Which column of the file holds the type, the payment mode, the category and
 * the description. A column is offered to one role at a time: to move it, the
 * role that holds it is set to "No column" first.
 */
export function ColumnRoles({ columns, isBusy, onChange }: ColumnRolesProps) {
  const t = useTranslations("imports.staged");
  const hintId = useId();
  const refs = useRef(new Map<RoleField, SelectHandle>());
  // Reading again disables the selects, which drops the focus: it is given back afterwards.
  const focusRole = useRef<RoleField | null>(null);

  useEffect(() => {
    if (isBusy || focusRole.current === null) return;
    refs.current.get(focusRole.current)?.focus();
    focusRole.current = null;
  }, [isBusy]);

  const current = (role: RoleField): string => {
    const column = columns.roles[role];
    return column === null ? NO_COLUMN_CHOICE : String(column);
  };

  return (
    <Disclosure summary={t("columnsHeading")} edges="top">
      <p id={hintId} className="max-w-[72ch] pb-5 text-text-muted">
        {t("columnsHint")}
      </p>
      <div className="grid items-end gap-x-6 gap-y-5 @min-[520px]:grid-cols-2 @min-[960px]:grid-cols-4">
        {COLUMN_ROLES.map(({ role, label }) => {
          const takenByOthers = COLUMN_ROLES.filter((other) => other.role !== role).map(
            (other) => columns.roles[other.role],
          );
          const id = `${hintId}-${role}`;
          return (
            <div key={role} className="flex flex-col gap-1.5">
              <label htmlFor={id} className={FIELD_LABEL_CLASS}>
                {t(label)}
              </label>
              <Select
                id={id}
                ref={(node) => {
                  if (node === null) refs.current.delete(role);
                  else refs.current.set(role, node);
                }}
                value={current(role)}
                disabled={isBusy}
                aria-describedby={hintId}
                onChange={(event) => {
                  focusRole.current = role;
                  onChange({
                    ...columnChoicesOf(columns),
                    [role]: event.currentTarget.value,
                  });
                }}
              >
                <option value={NO_COLUMN_CHOICE}>{t("noColumn")}</option>
                {columns.available
                  .filter(({ column }) => !takenByOthers.includes(column))
                  .map(({ column, header }) => (
                    <option key={column} value={column}>
                      {header === ""
                        ? t("columnOptionNoHeader", { number: column + 1 })
                        : t("columnOption", { number: column + 1, header })}
                    </option>
                  ))}
              </Select>
            </div>
          );
        })}
      </div>
    </Disclosure>
  );
}

const KEEP = "";
const NO_CHOICE: BulkChoice = { type: KEEP, category: KEEP, savingsAccount: KEEP };

interface BulkEditProps {
  lookups: RowLookups;
  /** Rows the change would reach: selected and shown. */
  selectedCount: number;
  isBusy: boolean;
  onApply: (patch: Partial<RowDetails>) => void;
}

/** Changes the type, the category or the savings account of the selected rows in one go. */
export function BulkEdit({ lookups, selectedCount, isBusy, onApply }: BulkEditProps) {
  const t = useTranslations("imports.staged");
  const id = useId();
  const hintId = `${id}-hint`;
  const firstSelectRef = useRef<SelectHandle>(null);
  const [choice, setChoice] = useState<BulkChoice>(NO_CHOICE);
  const patch = bulkPatch(choice);
  const isChosen = Object.keys(patch).length > 0;
  const canApply = selectedCount > 0 && isChosen && !isBusy;
  const set = (field: keyof BulkChoice) => (value: string) =>
    setChoice((previous) => ({ ...previous, [field]: value }));

  return (
    <fieldset>
      <legend className={`mb-2 ${FIELD_LABEL_CLASS}`}>{t("bulkHeading")}</legend>
      <p id={hintId} className="mb-3 max-w-[72ch] text-caption text-text-muted">
        {t("bulkHint")}
      </p>
      <div className="grid items-end gap-x-4 gap-y-3 @min-[760px]:grid-cols-[repeat(3,minmax(0,1fr))_auto]">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-type`} className={FIELD_LABEL_CLASS}>
            {t("columnType")}
          </label>
          <Select
            id={`${id}-type`}
            ref={firstSelectRef}
            value={choice.type}
            aria-describedby={hintId}
            onChange={(event) => set("type")(event.currentTarget.value)}
          >
            <option value={KEEP}>{t("keepAsIs")}</option>
            {MOVEMENT_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`types.${type}`)}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-category`} className={FIELD_LABEL_CLASS}>
            {t("columnCategory")}
          </label>
          <Select
            id={`${id}-category`}
            value={choice.category}
            aria-describedby={hintId}
            onChange={(event) => set("category")(event.currentTarget.value)}
          >
            <option value={KEEP}>{t("keepAsIs")}</option>
            <option value={NO_CATEGORY_CHOICE}>{t("noCategory")}</option>
            {lookups.categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-savings`} className={FIELD_LABEL_CLASS}>
            {t("columnSavingsAccount")}
          </label>
          <Select
            id={`${id}-savings`}
            value={choice.savingsAccount}
            aria-describedby={hintId}
            onChange={(event) => set("savingsAccount")(event.currentTarget.value)}
          >
            <option value={KEEP}>{t("keepAsIs")}</option>
            <option value={DEFAULT_SAVINGS_CHOICE}>
              {lookups.defaultSavingsName === null
                ? t("chooseSavingsAccount")
                : t("sameAsFile", { name: lookups.defaultSavingsName })}
            </option>
            {lookups.savingsAccounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </Select>
        </div>
        <Button
          type="button"
          variant="secondary"
          disabled={!canApply}
          className={`justify-self-start ${WRAPPING_LABEL_CLASS}`}
          onClick={() => {
            onApply(patch);
            setChoice(NO_CHOICE);
            // The button is disabled once the form is cleared: the focus must not fall with it.
            firstSelectRef.current?.focus();
          }}
        >
          {t("bulkApply")}
        </Button>
      </div>
    </fieldset>
  );
}
