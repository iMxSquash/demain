import { Archive, PencilSimple, Trash, Tray } from "@phosphor-icons/react/ssr";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";

import { CategoryDot } from "../../components/category-dot";
import { DataTable, Pill } from "../../components/data-display";
import { Icon } from "../../components/icon";
import { RowActionLink, RowActions } from "../../components/row-actions";
import { SkeletonBlock } from "../../components/skeleton";
import { formatDayHeading, formatRowDate } from "../../i18n/dates";
import { ConfirmActionButton } from "../confirm-action-button";
import { deleteTransactionAction } from "./actions";
import { TransactionAmount } from "./transaction-amount";
import styles from "./transaction-list.module.css";
import { groupByDay, type TransactionRow } from "./transaction-list-view";

const BATCH_SKELETON_ROWS = [0, 1, 2];

const editHref = (row: TransactionRow) => `/transactions/${row.id}/edit`;

/** The dot of the category, or its empty place. */
function RowDot({ row }: { row: TransactionRow }) {
  return row.category === null ? (
    <span className="size-2 flex-none" />
  ) : (
    <CategoryDot colorKey={row.category.color} />
  );
}

function useAccountText() {
  const t = useTranslations("transactions.list");

  return (row: TransactionRow) =>
    row.targetName === null
      ? row.accountName
      : t("transferAccounts", { from: row.accountName, to: row.targetName });
}

function DeleteButton({ row }: { row: TransactionRow }) {
  const t = useTranslations("transactions");
  const isTransfer = row.kind === "transfer";

  return (
    <ConfirmActionButton
      action={deleteTransactionAction.bind(null, row.id)}
      label={isTransfer ? t("deleteTransfer") : t("delete")}
      icon={<Icon icon={Trash} />}
      subject={row.label}
      title={t("deleteTitle", { label: row.label })}
      message={isTransfer ? t("deleteTransferMessage") : t("deleteMessage")}
      confirmLabel={t("deleteConfirm")}
    />
  );
}

interface TransactionRowsProps {
  rows: readonly TransactionRow[];
  today: string;
  /** Draws the skeleton of the next rows. */
  isLoading?: boolean;
}

/** The rows in the two layouts of the list: its style sheet shows the one the column has room for. */
export function TransactionRows({ rows, today, isLoading = false }: TransactionRowsProps) {
  return (
    <div aria-busy={isLoading} className={styles.list}>
      <TransactionTable rows={rows} today={today} isLoading={isLoading} />
      <TransactionDays rows={rows} today={today} isLoading={isLoading} />
    </div>
  );
}

/** From a 1088 px page column. */
function TransactionTable({ rows, today, isLoading }: TransactionRowsProps) {
  const t = useTranslations("transactions");
  const common = useTranslations("common");
  const locale = useLocale();
  const accountText = useAccountText();

  return (
    <div className={styles.table}>
      <DataTable caption={t("caption")} hideCaption>
        <thead>
          <tr>
            <th scope="col" className="w-22">
              {t("columns.date")}
            </th>
            <th scope="col">{t("columns.label")}</th>
            <th scope="col" className="w-50">
              {t("columns.account")}
            </th>
            <th scope="col" className="w-24">
              {t("columns.type")}
            </th>
            <th scope="col" className="w-42">
              {t("columns.category")}
            </th>
            <th scope="col" className="w-28">
              {t("columns.paymentMode")}
            </th>
            <th scope="col" className="w-32 text-right">
              {t("columns.amount")}
            </th>
            <th scope="col" className="w-26">
              <span className="sr-only">{common("actions")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="text-text-muted">
                <time dateTime={row.date}>{formatRowDate(row.date, today, locale)}</time>
              </td>
              <th scope="row">
                <span className="flex items-center gap-3 whitespace-normal">
                  <RowDot row={row} />
                  <span className="min-w-0 wrap-anywhere">{row.label}</span>
                </span>
              </th>
              <td>
                <span className="whitespace-normal">{accountText(row)}</span>
              </td>
              <td>{t(`kinds.${row.kind}`)}</td>
              <td>
                {row.category !== null ? (
                  <span className="whitespace-normal">{row.category.name}</span>
                ) : row.kind === "transfer" ? null : (
                  <Pill icon={Tray}>{t("toCategorize")}</Pill>
                )}
              </td>
              <td className="text-text-muted">
                {row.paymentMode === null ? null : t(`paymentModes.${row.paymentMode}`)}
              </td>
              <td className="text-right">
                <TransactionAmount
                  kind={row.kind}
                  amount={row.amount}
                  currency={row.currency}
                  locale={locale}
                />
              </td>
              <td>
                {row.isArchived ? (
                  <Pill tone="muted" icon={Archive}>
                    {t("archivedAccount")}
                  </Pill>
                ) : (
                  <RowActions>
                    {row.kind === "transfer" ? null : (
                      <RowActionLink
                        href={editHref(row)}
                        icon={PencilSimple}
                        label={t("edit")}
                        subject={row.label}
                      />
                    )}
                    <DeleteButton row={row} />
                  </RowActions>
                )}
              </td>
            </tr>
          ))}
        </tbody>
        {isLoading ? (
          <tbody aria-hidden="true">
            {BATCH_SKELETON_ROWS.map((row) => (
              <tr key={row}>
                {["w-12", "w-2/5", "w-30", "w-14", "w-22", "w-12"].map((width, column) => (
                  <td key={column}>
                    <SkeletonBlock className={`h-3 rounded-pill ${width}`} />
                  </td>
                ))}
                <td>
                  <SkeletonBlock className="ml-auto h-5 w-20 rounded-pill" />
                </td>
                <td />
              </tr>
            ))}
          </tbody>
        ) : null}
      </DataTable>
    </div>
  );
}

/** Under a 1088 px page column: the rows of each day, the whole row leading to the edit page. */
function TransactionDays({ rows, today, isLoading }: TransactionRowsProps) {
  const t = useTranslations("transactions.list");
  const locale = useLocale();

  return (
    <div className={styles.days}>
      {groupByDay(rows).map((day) => (
        <div key={day.date} className={styles.day}>
          <h3 id={`day-${day.date}`} className="flex gap-2 pb-1 text-caption text-text-muted">
            {day.date === today ? <span className="text-text">{t("today")}</span> : null}
            <time dateTime={day.date}>{formatDayHeading(day.date, today, locale)}</time>
          </h3>
          <ul role="list" aria-labelledby={`day-${day.date}`}>
            {day.rows.map((row) => (
              <li key={row.id}>
                <DayRow row={row} today={today} />
              </li>
            ))}
          </ul>
        </div>
      ))}
      {isLoading ? (
        <div aria-hidden="true" className="divide-y divide-divider border-t border-divider">
          {BATCH_SKELETON_ROWS.map((row) => (
            <div key={row} className="flex min-h-16 items-center gap-4 pl-6">
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <SkeletonBlock className="h-3 w-1/2 rounded-pill" />
                <SkeletonBlock className="h-3 w-1/3 rounded-pill" />
              </div>
              <SkeletonBlock className="h-5 w-20 rounded-pill" />
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function DayRow({ row, today }: { row: TransactionRow; today: string }) {
  const t = useTranslations("transactions");
  const locale = useLocale();
  const accountText = useAccountText();
  const isTransfer = row.kind === "transfer";

  const content = (
    <>
      <RowDot row={row} />
      <div className="min-w-0">
        <p className="truncate leading-5">{row.label}</p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-text-muted">
          {isTransfer ? null : (
            <>
              {row.category === null ? (
                <span className="inline-flex items-center gap-1 text-text">
                  <Icon icon={Tray} size={15} />
                  {t("toCategorize")}
                </span>
              ) : (
                <span>{row.category.name}</span>
              )}
              <span aria-hidden="true">·</span>
            </>
          )}
          <span>{accountText(row)}</span>
          {row.isArchived ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{t("archivedAccount")}</span>
            </>
          ) : null}
        </p>
      </div>
      <TransactionAmount
        kind={row.kind}
        amount={row.amount}
        currency={row.currency}
        locale={locale}
      />
    </>
  );

  if (row.isArchived) return <div className={styles.row}>{content}</div>;
  if (isTransfer) {
    return (
      <div className={`${styles.row} ${styles.withAction}`}>
        {content}
        <RowActions>
          <DeleteButton row={row} />
        </RowActions>
      </div>
    );
  }
  return (
    <Link href={editHref(row)} className={styles.row}>
      {content}
      {/* The rest of the name, as text and not as an `aria-label`: Hide amounts still applies. */}
      <span className="sr-only">
        {formatRowDate(row.date, today, locale)}, {t(`kinds.${row.kind}`)}. {t("edit")}
      </span>
    </Link>
  );
}
