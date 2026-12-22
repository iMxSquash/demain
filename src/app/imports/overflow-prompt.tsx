"use client";

import { CheckCircle } from "@phosphor-icons/react/ssr";
import { useLocale, useTranslations } from "next-intl";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";

import { EntitySelect } from "../entity-select";
import { TextWithAmounts } from "../../components/amount";
import { Button } from "../../components/button";
import { WRAPPING_LABEL_CLASS } from "../../components/button-class";
import { Icon } from "../../components/icon";
import { PageSection } from "../../components/page-section";
import {
  overflowTargetChoices,
  type OverflowDemand,
  type OverflowTarget,
} from "../../domain/import-overflow";
import { formatAmount } from "../../domain/money";
import { CONTROL_CLASS, FIELD_LABEL_CLASS, FieldError } from "../form-field";
import type { ImportAccountOption } from "./import-form-data";
import { type SelectHandle } from "../../components/select";

/** A field and its button on one line, the button under the field in a narrow card. */
const INLINE_FORM_CLASS =
  "grid items-end justify-items-start gap-3 @min-[520px]:grid-cols-[minmax(0,1fr)_auto]";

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
    <PageSection id={headingId} heading={t("heading", { account: accountName })} card>
      <p className="max-w-[72ch]">
        <TextWithAmounts
          text={t("shortfall", {
            amount: formatAmount(demand.amount, currency, locale),
            account: accountName,
            rows: demand.rows,
          })}
          currency={currency}
        />
      </p>
      <div className="@container flex flex-col gap-2">
        <div className={INLINE_FORM_CLASS}>
          <div className="flex w-full min-w-0 flex-col gap-1.5">
            <label htmlFor={selectId} className={FIELD_LABEL_CLASS}>
              {t("selectLabel", { account: accountName })}
            </label>
            <EntitySelect
              id={selectId}
              ref={selectRef}
              value={chosen}
              disabled={isBusy}
              {...selectError.fieldProps}
              onChange={(event) => {
                setChosen(event.currentTarget.value);
                setError(null);
              }}
              options={options}
              placeholder={tImports("chooseAccount")}
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            pending={isBusy}
            onClick={choose}
            className={WRAPPING_LABEL_CLASS}
          >
            {t("choose")}
          </Button>
        </div>
        {selectError.errorParagraph}
        <p id={hintId} className="max-w-[72ch] text-caption text-text-muted">
          {t("permanent", { account: accountName })}
        </p>
      </div>
      <form onSubmit={create} className="@container border-t border-divider pt-5">
        <fieldset className="flex flex-col gap-2">
          <legend className={`mb-5 ${FIELD_LABEL_CLASS}`}>{t("createLegend")}</legend>
          <div className={INLINE_FORM_CLASS}>
            <div className="flex w-full min-w-0 flex-col gap-1.5">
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
            </div>
            <Button
              type="submit"
              variant="secondary"
              pending={isBusy}
              className={WRAPPING_LABEL_CLASS}
            >
              {t("create")}
            </Button>
          </div>
          {nameError.errorParagraph}
          <p id={nameHintId} className="max-w-[72ch] text-caption text-text-muted">
            {t("createHint", { currency })}
          </p>
        </fieldset>
      </form>
    </PageSection>
  );
}

interface OverflowPromptProps {
  demands: readonly OverflowDemand[];
  accounts: readonly ImportAccountOption[];
  receivingAccountId: number;
  isBusy: boolean;
  onChosen: (accountId: number, target: OverflowTarget) => void;
  /** The card of the order of the files, beside the demands when the column has the room; null without one. */
  children: ReactNode;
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
  children,
}: OverflowPromptProps) {
  const noticeRef = useRef<HTMLDivElement>(null);
  const [notice, setNotice] = useState<string | null>(null);

  return (
    <>
      {children === null && demands.length === 0 ? null : (
        <div className="mt-6 grid items-start gap-6 *:only:col-span-full max-[761px]:mt-4 max-[761px]:gap-4 @min-[1088px]:grid-cols-2">
          {children}
          {demands.length === 0 ? null : (
            <div className="flex min-w-0 flex-col gap-4">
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
            </div>
          )}
        </div>
      )}
      {/* Always in the page: the card that held the focus is gone once its choice is made, so the focus comes here. */}
      <div
        ref={noticeRef}
        role="status"
        tabIndex={-1}
        className="rounded-control not-empty:mt-6 max-[761px]:not-empty:mt-4"
      >
        {notice === null ? null : (
          <p className="flex items-start gap-3 rounded-control bg-control px-4 py-3.5">
            <span className="mt-px shrink-0">
              <Icon icon={CheckCircle} />
            </span>
            {notice}
          </p>
        )}
      </div>
    </>
  );
}
