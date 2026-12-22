"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId, useMemo } from "react";

import { Amount, TextWithAmounts } from "../../components/amount";
import { DataTable } from "../../components/data-display";
import type { AssertionLinks } from "../../domain/import-assertions";
import { describeAssertionLinks } from "./assertion-link-text";

/**
 * Tells whether the file leaves the balances the user wrote down: for each
 * balance assertion within the dates of the file, the real balance, the balance
 * once the file is recorded and the gap, written in words. Zero tolerance.
 */
export function AssertionLinkPanel({
  links,
  fileName,
  currency,
  accountNames,
}: {
  links: AssertionLinks;
  fileName: string;
  currency: string;
  accountNames: ReadonlyMap<number, string>;
}) {
  const t = useTranslations("imports.staged.assertionLinks");
  const staged = useTranslations("imports.staged");
  const locale = useLocale();
  const headingId = useId();

  const { summary, rows } = useMemo(
    () =>
      describeAssertionLinks(links, {
        t,
        currency,
        locale,
        nameOf: (id) => accountNames.get(id) ?? staged("unknownAccount"),
      }),
    [links, currency, locale, accountNames, t, staged],
  );

  return (
    <section aria-labelledby={headingId} className="flex min-w-0 flex-col gap-4">
      <h3 id={headingId} className="text-title">
        {t("heading")}
      </h3>
      <p aria-live="polite" className="max-w-[72ch]">
        {summary ?? t("empty")}
      </p>
      {rows.length === 0 ? null : (
        <DataTable
          caption={t("caption", { name: fileName })}
          regionLabel={t("regionLabel", { name: fileName })}
          stacks
        >
          <thead>
            <tr role="row">
              <th role="columnheader" scope="col">
                {t("columnAccount")}
              </th>
              <th role="columnheader" scope="col">
                {t("columnDate")}
              </th>
              <th role="columnheader" scope="col" className="text-right">
                {t("columnReal")}
              </th>
              <th role="columnheader" scope="col" className="text-right">
                {t("columnComputed")}
              </th>
              <th role="columnheader" scope="col">
                {t("columnGap")}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} role="row">
                <th role="rowheader" scope="row">
                  {row.accountName}
                </th>
                <td role="cell" data-label={t("columnDate")}>
                  {row.date}
                </td>
                <td role="cell" data-label={t("columnReal")} className="text-right">
                  <Amount>{row.realBalance}</Amount>
                </td>
                <td role="cell" data-label={t("columnComputed")} className="text-right">
                  <Amount>{row.computedBalance}</Amount>
                </td>
                <td role="cell" data-label={t("columnGap")}>
                  {/* One item: the stacked cell is a flex row, which would split the sentence. */}
                  <span>
                    <TextWithAmounts text={row.gap} currency={currency} />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </section>
  );
}
