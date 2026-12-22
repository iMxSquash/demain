import { Link as LinkIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";

import { Amount } from "../../components/amount";
import { buttonClass } from "../../components/button-class";
import { Pill } from "../../components/data-display";
import { Icon } from "../../components/icon";
import type { CategoryColor } from "../../domain/category";
import { formatAmount, formatDisplayAmount, formatEditableAmount } from "../../domain/money";
import { formatCalendarDate } from "../../i18n/dates";
import type { CalendarEntry } from "../../ledger/calendar";
import { linkHref, type CalendarBackView } from "../planned/link-params";
import { markPaidKindOf, type MarkPaidKind } from "../planned/mark-paid-kind";
import { TransactionAmount } from "../transactions/transaction-amount";
import styles from "./calendar-entry.module.css";
import { OccurrenceChangeButton } from "./occurrence-change-button";
import { OccurrenceMarkPaidButton } from "./occurrence-mark-paid-button";

// One entry of the calendar, as the line view and the details of a day both draw it.

/** The colour of each category, by its id. */
export type CategoryColors = Readonly<Record<number, CategoryColor>>;

export interface CalendarEntryText {
  kinds: { real: string; planned: string };
  statuses: Record<"planned" | "partial" | "confirmed" | "overdue" | "cancelled", string>;
  unplacedSurplus: (amount: string, account: string) => string;
  routingInvalid: string;
  transferTo: (from: string, to: string) => string;
  /** The button that skips, moves or restores one planned occurrence, and the title of its dialog. */
  change: string;
  changeTitle: (name: string, date: string) => string;
  /** The button of each type, its pending label, and the way to the "Link a transaction" page. */
  actions: Record<MarkPaidKind | `${MarkPaidKind}Pending` | "link", string>;
}

export interface EntryView {
  isCancelled: boolean;
  isPlanned: boolean;
  account: string;
  kind: string;
  status: { label: string; tone: "neutral" | "muted" | "warning" } | null;
  color: CategoryColor | undefined;
  /** A sentence that states an amount is hidden whole with the amounts. */
  notes: { text: string; hasAmount: boolean }[];
}

/** The sentence of a planned transfer whose surplus fits nowhere, or null. */
export function surplusSentence(
  { unplacedSurplus, currency }: CalendarEntry,
  nameOf: (accountId: number) => string,
  { locale, text }: { locale: string; text: Pick<CalendarEntryText, "unplacedSurplus"> },
): string | null {
  return unplacedSurplus === null
    ? null
    : text.unplacedSurplus(
        formatAmount(unplacedSurplus.amount, currency, locale),
        nameOf(unplacedSurplus.accountId),
      );
}

export function entryViewOf(
  entry: CalendarEntry,
  nameOf: (accountId: number) => string,
  colors: CategoryColors,
  context: { locale: string; text: CalendarEntryText },
): EntryView {
  const { text } = context;
  const surplus = surplusSentence(entry, nameOf, context);
  return {
    isCancelled: entry.status === "cancelled",
    isPlanned: entry.kind === "planned",
    account:
      entry.destinationAccountId === null
        ? nameOf(entry.accountId)
        : text.transferTo(nameOf(entry.accountId), nameOf(entry.destinationAccountId)),
    kind: text.kinds[entry.kind],
    status:
      entry.status === null
        ? null
        : {
            label: text.statuses[entry.status],
            tone:
              entry.status === "overdue"
                ? "warning"
                : entry.status === "cancelled"
                  ? "muted"
                  : "neutral",
          },
    color: entry.categoryId === null ? undefined : colors[entry.categoryId],
    notes: [
      ...(surplus === null ? [] : [{ text: surplus, hasAmount: true }]),
      ...(entry.routingInvalid ? [{ text: text.routingInvalid, hasAmount: false }] : []),
    ],
  };
}

/** A planned entry in a list: a dashed rule and muted text (DESIGN.md section 26). */
export const PLANNED_ITEM_CLASS = "border-dashed border-border-control text-text-muted";

/** Uncoloured, with its sign; a move says "X to Y" and has arrows: a sign would claim a direction. */
export function EntryAmount({ entry, locale }: { entry: CalendarEntry; locale: string }) {
  const { amount, currency } = entry;
  if (entry.destinationAccountId !== null) {
    return (
      <TransactionAmount kind="transfer" amount={amount} currency={currency} locale={locale} />
    );
  }
  return (
    <span className="whitespace-nowrap">
      <Amount>{formatDisplayAmount(amount, currency, locale, "exceptZero")}</Amount>
    </span>
  );
}

export function StatusPill({ status }: { status: EntryView["status"] }) {
  return status === null ? null : <Pill tone={status.tone}>{status.label}</Pill>;
}

export function EntryNotes({ notes }: { notes: EntryView["notes"] }) {
  return notes.map(({ text, hasAmount }) => (
    <span key={text} className="block text-caption whitespace-normal text-warning">
      {hasAmount ? <Amount>{text}</Amount> : text}
    </span>
  ));
}

export function BelowZero({ label, className = "" }: { label: string; className?: string }) {
  return <span className={`text-caption text-negative ${className}`}>{label}</span>;
}

interface ActionsProps {
  entry: CalendarEntry;
  locale: string;
  text: CalendarEntryText;
  /** The view the "Link a transaction" page goes back to. */
  backView: CalendarBackView;
}

/**
 * Mark as paid, "Link a transaction" and "Change" of one occurrence, as icon buttons. The first
 * records the planned date and amount at once (owner, 25 Nov 2026): the "To pay" page is where they
 * are corrected first. A planned transfer is never linked by hand, so it has no link. A settled
 * occurrence has no action, a cancelled one only the button that restores it (DESIGN section 26).
 */
export function OccurrenceActions({ entry, locale, text, backView }: ActionsProps) {
  const { plannedItemId, nominalDate, plannedKind, override } = entry;
  if (plannedItemId === null || nominalDate === null) return null;
  if (!entry.canSettle && !entry.isEditable) return null;
  const date = formatCalendarDate(nominalDate, locale);
  const subject = `${entry.label}, ${date}`;
  const kind = plannedKind === null ? null : markPaidKindOf(plannedKind);

  return (
    <div className={styles.actions}>
      {entry.canSettle && kind !== null ? (
        <>
          <OccurrenceMarkPaidButton
            itemId={plannedItemId}
            nominalDate={nominalDate}
            text={{
              label: text.actions[kind],
              ariaLabel: `${text.actions[kind]}, ${subject}`,
              pendingLabel: text.actions[`${kind}Pending`],
            }}
            // Unsigned: the type of the item gives the direction.
            values={{
              date: entry.date,
              amount: formatEditableAmount(Math.abs(entry.amount), entry.currency),
            }}
          />
          {kind === "transfer" ? null : (
            <Link
              href={linkHref({ plannedItemId, nominalDate }, backView)}
              aria-label={`${text.actions.link}, ${subject}`}
              data-tip={text.actions.link}
              className={buttonClass("icon")}
            >
              <Icon icon={LinkIcon} />
            </Link>
          )}
        </>
      ) : null}
      {/* A linked occurrence keeps what its transaction settled: it is unlinked first (owner decision
          Q1 of issue 174). Nor does an occurrence of an archived account change. */}
      {entry.isEditable ? (
        <OccurrenceChangeButton
          itemId={plannedItemId}
          nominalDate={nominalDate}
          label={text.change}
          subject={subject}
          title={text.changeTitle(entry.label, date)}
          hasOverride={override !== null}
          isSkipped={override?.status === "cancelled"}
          initialValues={{
            overrideDate: override?.overrideDate ?? "",
            // Unsigned in the form: the kind of the item gives the direction.
            overrideAmount:
              override === null || override.overrideAmount === null
                ? ""
                : formatEditableAmount(Math.abs(override.overrideAmount), entry.currency),
          }}
        />
      ) : null}
    </div>
  );
}
