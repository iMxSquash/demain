"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState, useTransition } from "react";

import { TextWithAmounts } from "../../components/amount";
import { formatAmount } from "../../domain/money";
import type { MatchPair } from "../../domain/planned-matching";
import { formatCalendarDate } from "../../i18n/dates";
import { Button } from "../../components/button";
import { WRAPPING_LABEL_CLASS } from "../../components/button-class";
import { SURFACE_CARD_CLASS } from "../../components/card-class";
import { Notice } from "../../components/notice";
import { Radio } from "../../components/radio";
import { confirmMatchAction, listBatchMatchesAction, undoMatchAction } from "./match-actions";
import type {
  BatchMatchedItem,
  ProposedMatchGroup,
  ProposedMatchOption,
} from "../../ledger/planned-matching";
import type { BatchMatchesState, MatchActionState } from "./import-form-data";

const LEAVE_UNMATCHED = "";

const SUBHEADING_CLASS = "text-caption font-regular text-text-muted";

const NO_MATCHES = { matched: [], groups: [] } as const;

function pairKey({ transactionId, plannedItemId, nominalDate }: MatchPair): string {
  return `${transactionId}:${plannedItemId}:${nominalDate}`;
}

/** The options name the group: a group keeps them while the owner decides, so the key is stable. */
function groupKey(group: ProposedMatchGroup): string {
  return group.options.map((option) => pairKey(option.pair)).join("|");
}

async function loadMatches(batchId: number, failedMessage: string): Promise<BatchMatchesState> {
  try {
    return await listBatchMatchesAction(batchId);
  } catch (error) {
    console.error("Planned matches failed", error);
    return { status: "error", message: failedMessage };
  }
}

interface ProposedGroupProps {
  group: ProposedMatchGroup;
  number: number;
  currency: string;
  isPending: boolean;
  /** Receives the chosen option, or null when the owner leaves the group unmatched. */
  onConfirm: (option: ProposedMatchOption | null) => void;
}

/** One group of competing options: native radios, nothing is applied until one is confirmed. */
function ProposedGroup({ group, number, currency, isPending, onConfirm }: ProposedGroupProps) {
  const t = useTranslations("imports.staged.plannedMatches");
  const locale = useLocale();
  const radioName = useId();
  const noteId = useId();
  const [chosen, setChosen] = useState(LEAVE_UNMATCHED);
  const chosenOption = group.options.find((option) => pairKey(option.pair) === chosen);
  const noteIds = chosenOption?.givesCategory ? noteId : undefined;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onConfirm(chosenOption ?? null);
      }}
      className="flex flex-col items-start gap-4"
    >
      <fieldset
        aria-describedby={noteIds}
        className="flex max-w-[72ch] min-w-0 flex-col gap-1 wrap-anywhere"
      >
        <legend className="mb-1">{t("groupLegend", { number })}</legend>
        {group.options.map((option) => {
          const key = pairKey(option.pair);
          return (
            <Radio
              key={key}
              name={radioName}
              value={key}
              checked={chosen === key}
              aria-describedby={chosen === key ? noteIds : undefined}
              onChange={() => setChosen(key)}
              label={
                <TextWithAmounts
                  text={t("option", {
                    item: option.plannedItemName,
                    nominalDate: formatCalendarDate(option.nominalDate, locale),
                    label: option.transactionLabel,
                    date: formatCalendarDate(option.transactionDate, locale),
                    amount: formatAmount(option.transactionAmount, currency, locale),
                  })}
                  currency={currency}
                />
              }
            />
          );
        })}
        <Radio
          name={radioName}
          value={LEAVE_UNMATCHED}
          checked={chosen === LEAVE_UNMATCHED}
          onChange={() => setChosen(LEAVE_UNMATCHED)}
          label={t("leaveUnmatched")}
        />
      </fieldset>
      {chosenOption?.givesCategory ? (
        <Notice id={noteId} className="max-w-[72ch]">
          {t("categoryNote")}
        </Notice>
      ) : null}
      <Button
        type="submit"
        variant="secondary"
        pending={isPending}
        pendingLabel={t("confirmPending")}
        className={WRAPPING_LABEL_CLASS}
      >
        {t("confirm")}
      </Button>
    </form>
  );
}

interface MatchedListProps {
  matched: readonly BatchMatchedItem[];
  currency: string;
  isPending: boolean;
  onUndo: (transactionId: number) => void;
}

/** The automatic matches of the file, each with a button to undo it. */
function MatchedList({ matched, currency, isPending, onUndo }: MatchedListProps) {
  const t = useTranslations("imports.staged.plannedMatches");
  const locale = useLocale();

  return (
    <div className="flex w-full flex-col gap-2">
      <h3 className={SUBHEADING_CLASS}>{t("matchedHeading")}</h3>
      <ul>
        {matched.map((match) => (
          <li
            key={match.transactionId}
            className="flex min-h-16 items-center justify-between gap-x-4 gap-y-2 border-divider py-2.5 not-first:border-t @max-[600px]:flex-col @max-[600px]:items-start"
          >
            <span className="min-w-0 wrap-anywhere">
              <TextWithAmounts
                text={t("matched", {
                  label: match.label,
                  date: formatCalendarDate(match.date, locale),
                  amount: formatAmount(match.amount, currency, locale),
                  item: match.plannedItemName,
                  nominalDate: formatCalendarDate(match.nominalDate, locale),
                })}
                currency={currency}
              />
            </span>
            <Button
              type="button"
              variant="secondary"
              aria-label={t("undoLabel", { label: match.label })}
              pending={isPending}
              pendingLabel={t("undoPending")}
              onClick={() => onUndo(match.transactionId)}
            >
              {t("undo")}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * What the matching did on a recorded file: the automatic matches the owner can undo, and the
 * ambiguous ones the owner can confirm one by one. A match is only created by an explicit choice.
 */
export function PlannedMatchesPanel({
  batchId,
  currency,
}: {
  batchId: number;
  /** The currency of the file: the matches carry amounts in its minor units. */
  currency: string;
}) {
  const t = useTranslations("imports.staged.plannedMatches");
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [matches, setMatches] = useState<BatchMatchesState | null>(null);
  const [result, setResult] = useState<MatchActionState | null>(null);
  const [isPending, startTransition] = useTransition();
  const failedMessage = t("failed");

  useEffect(() => {
    let isCurrent = true;
    loadMatches(batchId, failedMessage).then((state) => {
      if (isCurrent) setMatches(state);
    });
    return () => {
      isCurrent = false;
    };
  }, [batchId, failedMessage]);

  function run(action: () => Promise<MatchActionState>) {
    startTransition(async () => {
      try {
        setResult(await action());
      } catch (error) {
        console.error("Planned match action failed", error);
        setResult({ status: "error", message: failedMessage });
      }
      setMatches(await loadMatches(batchId, failedMessage));
      headingRef.current?.focus();
    });
  }

  function confirmOption(option: ProposedMatchOption | null) {
    if (option !== null) {
      run(() => confirmMatchAction(batchId, option.pair));
      return;
    }
    setResult({ status: "done", message: t("nothingChosen") });
    headingRef.current?.focus();
  }

  function undo(transactionId: number) {
    run(() => undoMatchAction(batchId, transactionId));
  }

  const { matched, groups } = matches?.status === "ready" ? matches : NO_MATCHES;

  // Most files match nothing: the card shows once there is something to say, and stays after that.
  if (matches === null) return null;
  if (matches.status === "ready" && matched.length + groups.length === 0 && result === null) {
    return null;
  }

  return (
    <section
      aria-labelledby={headingId}
      className={`@container flex flex-col items-start gap-4 ${SURFACE_CARD_CLASS}`}
    >
      <h2 id={headingId} ref={headingRef} tabIndex={-1} className="text-title outline-none">
        {t("heading")}
      </h2>
      {matches.status === "error" ? <p>{matches.message}</p> : null}
      {matched.length > 0 ? (
        <MatchedList matched={matched} currency={currency} isPending={isPending} onUndo={undo} />
      ) : null}
      {groups.length > 0 ? (
        <div className="flex flex-col gap-4">
          <h3 className={SUBHEADING_CLASS}>{t("toConfirmHeading")}</h3>
          <p className="max-w-[72ch] text-text-muted">{t("toConfirmIntro")}</p>
          {groups.map((group, index) => (
            <ProposedGroup
              key={groupKey(group)}
              group={group}
              number={index + 1}
              currency={currency}
              isPending={isPending}
              onConfirm={confirmOption}
            />
          ))}
        </div>
      ) : null}
      <div role="status" className="max-w-[72ch] empty:-mt-4">
        {isPending ? <p className="text-caption text-text-muted">{t("working")}</p> : null}
        {result === null || isPending ? null : <p>{result.message}</p>}
      </div>
    </section>
  );
}
