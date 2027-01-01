"use client";

import { useTranslations } from "next-intl";
import { useActionState, useId, useRef, useState } from "react";

import { TwoLines } from "../../../components/two-lines";
import { EntitySelect } from "../../entity-select";
import { FORM_CLASS, FormField, FormFooter } from "../../form-field";
import { useEarlyChange } from "../../use-early-change";
import { useFocusFirstError } from "../../use-focus-first-error";
import { saveBankLinksAction } from "../actions";
import { IGNORE_CHOICE, linkFieldName, type LinkField } from "./link-form-data";

export function LinkForm({ fields, isLinked }: { fields: LinkField[]; isLinked: boolean }) {
  const t = useTranslations("bank.link");
  const [state, formAction, isPending] = useActionState(saveBankLinksAction, null);
  const formRef = useFocusFirstError(state);

  return (
    <form ref={formRef} action={formAction} className={FORM_CLASS} noValidate>
      <ul className="divide-y divide-divider">
        {fields.map((field) => {
          const name = linkFieldName(field.bankAccountId);
          const sent = state?.values[name] ?? field.value;
          const isOffered =
            sent === IGNORE_CHOICE || field.options.some((option) => String(option.id) === sent);
          const value = isOffered ? sent : "";
          return (
            // React ignores a new defaultValue on a mounted select: remount to restore the choice.
            <LinkItem
              key={`${name}:${value}`}
              field={field}
              value={value}
              error={state?.errors[name]}
            />
          );
        })}
      </ul>
      <FormFooter error={state?.message} isPending={isPending}>
        {isLinked ? t("save") : t("start")}
      </FormFooter>
    </form>
  );
}

function LinkItem({
  field: { bankAccountId, name, digits, currency, options },
  value,
  error,
}: {
  field: LinkField;
  value: string;
  error: string | undefined;
}) {
  const t = useTranslations("bank.link");
  const accounts = useTranslations("bank.accounts");
  const id = useId();
  const fromId = `${id}-from`;
  // The select stays uncontrolled: React resets the form after an action. This only mirrors it.
  const [chosen, setChosen] = useState(value);
  const itemRef = useRef<HTMLLIElement>(null);
  useEarlyChange(
    () => itemRef.current?.querySelector<HTMLOptionElement>("option:checked")?.value,
    chosen,
    setChosen,
  );

  const title = digits === null ? name : accounts("numbered", { name, digits });
  const from = options.find((option) => String(option.id) === chosen)?.from;

  return (
    <li ref={itemRef} className="flex flex-col gap-3 py-5 first:pt-0 last:pb-0">
      {currency === null ? (
        <span className="wrap-anywhere">{title}</span>
      ) : (
        <TwoLines title={title} facts={currency} />
      )}
      <FormField id={id} label={t("field")} error={error}>
        <EntitySelect
          id={id}
          name={linkFieldName(bankAccountId)}
          defaultValue={value}
          onChange={(event) => setChosen(event.target.value)}
          aria-label={
            digits === null ? t("fieldFor", { name }) : t("fieldForNumbered", { name, digits })
          }
          aria-describedby={from === undefined ? undefined : fromId}
          options={[...options, { id: IGNORE_CHOICE, name: t("ignore") }]}
          placeholder={t("choose")}
        />
      </FormField>
      {from === undefined ? null : (
        <p id={fromId} className="text-caption text-text-muted">
          {t("from", { date: from })}
        </p>
      )}
    </li>
  );
}
