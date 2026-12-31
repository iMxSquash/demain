import { Check } from "@phosphor-icons/react/ssr";
import { getLocale, getTimeZone, getTranslations } from "next-intl/server";

import { EmptyState } from "../../components/data-display";
import { FocusKeeper } from "../../components/focus-keeper";
import type { Account } from "../../ledger/accounts";
import type { Category } from "../../ledger/categories";
import type { Transaction } from "../../ledger/transactions";
import { formatRowDate, todayIn } from "../../i18n/dates";
import { TransactionAmount } from "../transactions/transaction-amount";
import { categorizeTransactionAction } from "./actions";
import styles from "./categories.module.css";
import { CategorizeForm } from "./categorize-form";
import { categorySelectId } from "./queue-row";
import {
  QueueSelectionBar,
  QueueSelectionProvider,
  SelectTransaction,
} from "./queue-selection-bar";

interface ToCategorizeQueueProps {
  /** The rows a search left, or all of them. */
  queue: readonly Transaction[];
  /** Nothing is left to categorize, whatever the search. */
  isDone: boolean;
  /** Every account, archived ones included: the queue holds their history too. */
  accounts: Account[];
  /** Active categories the user may pick. */
  categories: Category[];
  headingId: string;
}

const rowPrefix = (id: number) => `queue-${id}`;

export async function ToCategorizeQueue({
  queue,
  isDone,
  accounts,
  categories,
  headingId,
}: ToCategorizeQueueProps) {
  const [t, locale, timeZone] = await Promise.all([
    getTranslations("categories"),
    getLocale(),
    getTimeZone(),
  ]);
  const today = todayIn(timeZone, new Date());
  const options = categories.map(({ id, name }) => ({ id, name }));
  const accountById = new Map(accounts.map((account) => [account.id, account]));

  return (
    <FocusKeeper
      ids={queue.map((row) => categorySelectId(rowPrefix(row.id)))}
      headingId={headingId}
      toNextRow
    >
      {isDone ? (
        <EmptyState icon={Check}>{t("queueEmpty")}</EmptyState>
      ) : queue.length === 0 ? null : (
        <QueueSelectionProvider ids={queue.map((row) => row.id)}>
          <div className={styles.queueArea}>
            <QueueSelectionBar categories={options} />
            {/* `role`: Safari drops the list role of a list without bullets. */}
            <ul role="list" aria-label={t("queueCaption")} className={styles.queue}>
              {queue.map((row) => {
                const account = accountById.get(row.accountId);
                if (account === undefined) {
                  throw new Error(
                    `Transaction ${row.id} points to unknown account ${row.accountId}`,
                  );
                }
                return (
                  <li key={row.id}>
                    <SelectTransaction id={row.id} label={row.label} />
                    <CategorizeForm
                      action={categorizeTransactionAction.bind(null, row.id)}
                      transactionLabel={row.label}
                      idPrefix={rowPrefix(row.id)}
                      categories={options}
                    >
                      <div className={styles.what}>
                        <p className="wrap-anywhere">{row.label}</p>
                        <p className="text-caption text-text-muted">
                          <time dateTime={row.date}>{formatRowDate(row.date, today, locale)}</time>{" "}
                          · {account.name}
                        </p>
                      </div>
                      <p className={styles.amount}>
                        <TransactionAmount
                          kind={row.kind}
                          amount={row.amount}
                          currency={account.currency}
                          locale={locale}
                        />
                      </p>
                    </CategorizeForm>
                  </li>
                );
              })}
            </ul>
          </div>
        </QueueSelectionProvider>
      )}
    </FocusKeeper>
  );
}
