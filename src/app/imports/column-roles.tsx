"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useRef } from "react";

import { FIELD_LABEL_CLASS } from "../form-field";
import { Disclosure } from "../../components/disclosure";
import { NO_COLUMN_CHOICE, type ColumnChoiceFields, type StagedColumns } from "./import-form-data";
import { columnChoicesOf } from "./reread-file";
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
