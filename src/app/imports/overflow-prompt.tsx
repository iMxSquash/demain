"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useRef, useState, type FormEvent } from "react";

import { Button } from "../../components/button";
import {
  overflowTargetChoices,
  type OverflowDemand,
  type OverflowTarget,
} from "../../domain/import-overflow";
import { formatAmount } from "../../domain/money";
import { CONTROL_CLASS, FIELD_LABEL_CLASS, FieldError } from "../form-field";
import type { ImportAccountOption } from "./import-form-data";
import { Select, type SelectHandle } from "../../components/select";

interface DemandCardProps {
  demand: OverflowDemand;
  accounts: readonly ImportAccountOption[];
  receivingAccountId: number;
  isBusy: boolean;
  /** Called with the choice and the message that announces it; nothing is saved at this point. */
  onChosen: (target: OverflowTarget, notice: string) => void;
}

/**
 * The accessibility wiring shared by the fields of a card: the hint first, then
 * the error, and the error paragraph the screen reader announces.
 */
function useFieldError(hintId: string, error: string | null) {
  const errorId = useId();
  return {
    fieldProps: {
      "aria-invalid": error === null ? undefined : true,
      "aria-describedby": error === null ? hintId : `${hintId} ${errorId}`,
    },
    errorParagraph: error === null ? null : <FieldError id={errorId} message={error} />,
  };
}

function DemandCard({ demand, accounts, receivingAccountId, isBusy, onChosen }: DemandCardProps) {
  const t = useTranslations("imports.staged.overflow");
  const tImports = useTranslations("imports");
  const locale = useLocale();
  const headingId = useId();
  const selectId = useId();
  const hintId = useId();
  const nameId = useId();
  const nameHintId = useId();
  const selectRef = useRef<SelectHandle>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [chosen, setChosen] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const selectError = useFieldError(hintId, error);
  const nameError = useFieldError(nameHintId, createError);

  const account = accounts.find(({ id }) => id === demand.accountId);
  const currency = account?.currency ?? "";
  const accountName = account?.name ?? "";
  // The account that receives the file cannot take the surplus back: the transfer would go to itself.
  const targetIds = new Set(
    overflowTargetChoices(accounts, demand.accountId, receivingAccountId, currency),
  );
  const options = accounts.filter(({ id }) => targetIds.has(id));

  function announce(overflowName: string) {
    return t("chosen", { account: accountName, overflow: overflowName });
  }

  function choose() {
    const selected = options.find(({ id }) => String(id) === chosen);
    if (selected === undefined) {
      setError(t("chooseRequired"));
      selectRef.current?.focus();
      return;
    }
    onChosen({ kind: "existing", id: selected.id }, announce(selected.name));
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed === "") {
      setCreateError(t("nameRequired"));
      nameRef.current?.focus();
      return;
    }
    onChosen({ kind: "new", name: trimmed }, announce(trimmed));
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 rounded-control border border-border-control p-4"
    >
      <h2 id={headingId} className="text-title font-medium">
        {t("heading", { account: accountName })}
      </h2>
      <p>
        {t("shortfall", {
          amount: formatAmount(demand.amount, currency, locale),
          account: accountName,
          rows: demand.rows,
        })}
      </p>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={selectId} className={FIELD_LABEL_CLASS}>
          {t("selectLabel", { account: accountName })}
        </label>
        <Select
          id={selectId}
          ref={selectRef}
          value={chosen}
          disabled={isBusy}
          {...selectError.fieldProps}
          onChange={(event) => {
            setChosen(event.currentTarget.value);
            setError(null);
          }}
        >
          <option value="">{tImports("chooseAccount")}</option>
          {options.map(({ id, name: optionName }) => (
            <option key={id} value={id}>
              {optionName}
            </option>
          ))}
        </Select>
        <p id={hintId} className="text-caption text-text-muted">
          {t("permanent", { account: accountName })}
        </p>
        {selectError.errorParagraph}
      </div>
      <Button
        type="button"
        variant="secondary"
        pending={isBusy}
        onClick={choose}
        className="self-start"
      >
        {t("choose")}
      </Button>
      <form onSubmit={create} className="flex flex-col gap-2">
        <fieldset className="flex flex-col gap-1.5">
          <legend className="font-medium">{t("createLegend")}</legend>
          <label htmlFor={nameId} className={FIELD_LABEL_CLASS}>
            {t("nameLabel")}
          </label>
          <input
            id={nameId}
            ref={nameRef}
            value={name}
            disabled={isBusy}
            {...nameError.fieldProps}
            onChange={(event) => {
              setName(event.currentTarget.value);
              setCreateError(null);
            }}
            className={CONTROL_CLASS}
          />
          <p id={nameHintId} className="text-caption text-text-muted">
            {t("createHint", { currency })}
          </p>
          {nameError.errorParagraph}
          <Button type="submit" variant="secondary" pending={isBusy} className="self-start">
            {t("create")}
          </Button>
        </fieldset>
      </form>
    </section>
  );
}

interface OverflowPromptProps {
  demands: readonly OverflowDemand[];
  accounts: readonly ImportAccountOption[];
  receivingAccountId: number;
  isBusy: boolean;
  onChosen: (accountId: number, target: OverflowTarget) => void;
}

/**
 * Asks, for each savings account with a ceiling and no overflow account that a
 * row exceeds, which account takes the surplus. The choice is only remembered:
 * it is saved, for good, together with the first file that is imported.
 */
export function OverflowPrompt({
  demands,
  accounts,
  receivingAccountId,
  isBusy,
  onChosen,
}: OverflowPromptProps) {
  const noticeRef = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <>
      {/* Always in the page: the card that held the focus is gone once its choice is made, so the focus comes here. */}
      <div ref={noticeRef} role="status" tabIndex={-1}>
        {notice === null ? null : <p className="font-medium">{notice}</p>}
      </div>
      {demands.map((demand) => (
        <DemandCard
          key={demand.accountId}
          demand={demand}
          accounts={accounts}
          receivingAccountId={receivingAccountId}
          isBusy={isBusy}
          onChosen={(target, chosenNotice) => {
            setNotice(chosenNotice);
            onChosen(demand.accountId, target);
            noticeRef.current?.focus();
          }}
        />
      ))}
    </>
  );
}
