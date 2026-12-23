import { Archive, Trash } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";

import { Amount } from "../../components/amount";
import { DataTable, Pill } from "../../components/data-display";
import { Icon } from "../../components/icon";
import { RowActions } from "../../components/row-actions";
import { SkeletonDataTable, SkeletonRegion } from "../../components/skeleton";
import { gapDirection } from "../../domain/balance-assertion";
import { formatDisplayAmount } from "../../domain/money";
import type { AccountBalanceAssertion } from "../../ledger/balance-assertions";
import { ConfirmActionButton } from "../confirm-action-button";
import { deleteBalanceAssertionAction } from "../accounts/[id]/balances/actions";

const GAP_SENTENCE_KEY = {
  realAbove: "gapBankHigher",
  realBelow: "gapDemainHigher",
} as const;

interface BalanceAssertionsTableProps {
  assertions: readonly AccountBalanceAssertion[];
  caption: string;
  /** Adds the account column: the table then lists several accounts. */
  showAccount: boolean;
}

/** The same `thead` for the loaded table and for its skeleton. */
function BalanceAssertionsHead({ showAccount }: { showAccount: boolean }) {
  const t = useTranslations("balances");

  return (
    <thead>
      <tr role="row">
        <th role="columnheader" scope="col">
          {t("columns.date")}
        </th>
        {showAccount ? (
          <th role="columnheader" scope="col">
            {t("accountColumn")}
          </th>
        ) : null}
        <th role="columnheader" scope="col" className="text-right">
          {t("columns.asserted")}
        </th>
        <th role="columnheader" scope="col" className="text-right">
          {t("columns.computed")}
        </th>
        <th role="columnheader" scope="col">
          {t("columns.gap")}
        </th>
        <th role="columnheader" scope="col">
          {t("columns.note")}
        </th>
        <th role="columnheader" scope="col" className="text-right">
          {t("columns.actions")}
        </th>
      </tr>
    </thead>
  );
}

/** The skeleton of the table that lists every account. */
export function BalanceAssertionsTableLoading() {
  const t = useTranslations("balances");
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("table")}>
      <SkeletonDataTable
        caption={t("allCaption")}
        regionLabel={t("regionLabel")}
        stacks
        head={<BalanceAssertionsHead showAccount />}
        columns={["start", "start", "end", "end", "start", "start", "end"]}
        rows={3}
      />
    </SkeletonRegion>
  );
}

/**
 * The recorded balances with their gap. The gap is a sentence and a signed
 * amount, never a color, and an archived account has no delete button.
 */
export async function BalanceAssertionsTable({
  assertions,
  caption,
  showAccount,
}: BalanceAssertionsTableProps) {
  const [t, locale] = await Promise.all([getTranslations("balances"), getLocale()]);

  return (
    <DataTable caption={caption} regionLabel={t("regionLabel")} stacks>
      <BalanceAssertionsHead showAccount={showAccount} />
      <tbody>
        {assertions.map((assertion) => {
          const money = (minorUnits: number) => (
            <Amount>{formatDisplayAmount(minorUnits, assertion.accountCurrency, locale)}</Amount>
          );
          const direction = gapDirection(assertion.computedBalance, assertion.amount);
          return (
            <tr key={assertion.id} role="row">
              <th role="rowheader" scope="row">
                <time dateTime={assertion.date}>{assertion.date}</time>
              </th>
              {showAccount ? (
                <td role="cell" data-label={t("accountColumn")}>
                  <span className="inline-flex flex-wrap items-center gap-2">
                    {assertion.accountName}
                    {assertion.accountArchived ? (
                      <Pill tone="muted" icon={Archive}>
                        {t("archivedAccount")}
                      </Pill>
                    ) : null}
                  </span>
                </td>
              ) : null}
              <td role="cell" data-cell="figure" className="text-right">
                {money(assertion.amount)}
              </td>
              <td role="cell" data-label={t("columns.computed")} className="text-right">
                {money(assertion.computedBalance)}
              </td>
              <td role="cell" data-label={t("columns.gap")}>
                {direction === "equal" ? (
                  t("gapNone")
                ) : (
                  <span>
                    {money(assertion.gap)} ({t(GAP_SENTENCE_KEY[direction])})
                  </span>
                )}
              </td>
              {/* Stacked, an empty note has no line. */}
              <td role="cell" data-label={assertion.note ? t("columns.note") : undefined}>
                {assertion.note}
              </td>
              <td role="cell" data-cell="actions">
                {assertion.accountArchived ? null : (
                  <RowActions>
                    <ConfirmActionButton
                      action={deleteBalanceAssertionAction.bind(
                        null,
                        assertion.accountId,
                        assertion.id,
                      )}
                      label={t("delete")}
                      icon={<Icon icon={Trash} />}
                      subject={
                        showAccount ? `${assertion.accountName} ${assertion.date}` : assertion.date
                      }
                      title={t("deleteTitle", { date: assertion.date })}
                      message={t("deleteMessage")}
                      confirmLabel={t("deleteConfirm")}
                    />
                  </RowActions>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </DataTable>
  );
}
