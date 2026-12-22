"use client";

import { Link } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";

import { Amount, useAmountsHidden } from "../../../components/amount";
import { SURFACE_CARD_CLASS } from "../../../components/card-class";
import { DataTable } from "../../../components/data-display";
import { IconSubmit } from "../../../components/icon-submit";
import { Notice } from "../../../components/notice";
import { linkTransactionToOccurrenceAction } from "../actions";
import type { CalendarBackView } from "../link-params";

/** One unlinked transaction, its text already formatted on the server. */
export interface LinkRow {
  id: number;
  date: string;
  /** For the stacked list: the year only when it is not the current one. */
  shortDate: string;
  label: string;
  account: string;
  amount: string;
  /** "Link, Pharmacy, 21 Nov 2026, -€18.50, to Internet due 20 Nov 2026". */
  buttonLabel: string;
  /** The same without the amount, while Hide amounts is on. */
  buttonLabelAmountHidden: string;
}

export interface LinkTransactionListProps {
  itemId: number;
  nominalDate: string;
  back: CalendarBackView;
  /** YYYY-MM: the month the calendar opens on once linked. */
  month: string;
  caption: string;
  rows: readonly LinkRow[];
}

// The 640 px threshold of DESIGN section 18: the table and the stacked list swap at it.
const TABLE_CLASS = "hidden @min-[640px]:block";
const LIST_CLASS = `${SURFACE_CARD_CLASS} @min-[640px]:hidden`;

type Hidden = Pick<LinkTransactionListProps, "itemId" | "nominalDate" | "back" | "month">;

interface LinkButtonProps {
  row: LinkRow;
  hidden: Hidden;
  formAction: (formData: FormData) => void;
  isPending: boolean;
  /** Only the button that was pressed says it is linking; every button holds while it runs. */
  isChosen: boolean;
  onChoose: () => void;
}

function LinkButton({ row, hidden, formAction, isPending, isChosen, onChoose }: LinkButtonProps) {
  const t = useTranslations("planned.link");
  const isAmountHidden = useAmountsHidden();

  return (
    <form action={formAction}>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <input type="hidden" name="transactionId" value={row.id} />
      <IconSubmit
        icon={Link}
        label={t("link")}
        accessibleName={isAmountHidden ? row.buttonLabelAmountHidden : row.buttonLabel}
        pending={isPending}
        pendingLabel={isChosen ? t("linkPending") : undefined}
        onClick={onChoose}
      />
    </form>
  );
}

/**
 * The transactions of the "Link a transaction" page, each with its Link button. A link sends the
 * user back to the calendar with a toast; a refusal stays here, one line above the list.
 */
export function LinkTransactionList({
  itemId,
  nominalDate,
  back,
  month,
  caption,
  rows,
}: LinkTransactionListProps) {
  const t = useTranslations("planned.link");
  const [error, formAction, isPending] = useActionState(linkTransactionToOccurrenceAction, null);
  const [chosenId, setChosenId] = useState<number | null>(null);
  const buttonOf = (row: LinkRow) => (
    <LinkButton
      row={row}
      hidden={{ itemId, nominalDate, back, month }}
      formAction={formAction}
      isPending={isPending}
      isChosen={chosenId === row.id}
      onChoose={() => setChosenId(row.id)}
    />
  );

  return (
    <div className="flex flex-col gap-3">
      {error === null ? null : <Notice tone="error">{error}</Notice>}
      <div className={TABLE_CLASS}>
        <DataTable caption={caption} hideCaption>
          <thead>
            <tr>
              <th scope="col">{t("columns.date")}</th>
              <th scope="col">{t("columns.description")}</th>
              <th scope="col">{t("columns.account")}</th>
              <th scope="col" className="text-right">
                {t("columns.amount")}
              </th>
              <th scope="col" className="text-right">
                <span className="sr-only">{t("columns.action")}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.date}</td>
                <th scope="row" className="whitespace-normal!">
                  {row.label}
                </th>
                <td>{row.account}</td>
                <td className="text-right">
                  <Amount>{row.amount}</Amount>
                </td>
                <td>{buttonOf(row)}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </div>
      <div className={LIST_CLASS}>
        <h2 className="sr-only">{caption}</h2>
        <ul>
          {rows.map((row) => (
            <li
              key={row.id}
              className="grid grid-cols-[72px_minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 border-t border-divider py-3 first:border-t-0 first:pt-0 last:pb-0"
            >
              <span className="row-span-2 text-caption text-text-muted">{row.shortDate}</span>
              <span className="wrap-anywhere">{row.label}</span>
              <Amount>{row.amount}</Amount>
              <span className="col-start-2 text-caption text-text-muted">{row.account}</span>
              <div className="col-span-full mt-2">{buttonOf(row)}</div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
