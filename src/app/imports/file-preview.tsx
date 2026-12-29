"use client";

import { useIsPresent } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useEffectEvent, useMemo, useState } from "react";

import { Amount, TextWithAmounts } from "../../components/amount";
import { CheckLine } from "../../components/check-line";
import { DataTable, Pill } from "../../components/data-display";
import { DefinitionList } from "../../components/definition-list";
import { Notice } from "../../components/notice";
import {
  placeholders,
  SkeletonDataTable,
  SkeletonLine,
  SkeletonRegion,
} from "../../components/skeleton";
import { formatAmount, formatDisplayAmount } from "../../domain/money";
import { formatCalendarDate } from "../../i18n/dates";
import { filePreviewData, type FilePreviewData } from "./file-preview-data";
import type { StagedFile } from "./import-form-data";
import { useStaging } from "./use-staging";

// The date or the amount of an unreadable row can be any text of the file, of any length.
const UNREAD_TEXT_CLASS = "inline-block max-w-[20ch] whitespace-normal wrap-anywhere";

function PreviewTableHead() {
  const t = useTranslations("imports.preview");

  return (
    <thead>
      <tr role="row">
        <th role="columnheader" scope="col">
          {t("date")}
        </th>
        <th role="columnheader" scope="col">
          {t("label")}
        </th>
        <th role="columnheader" scope="col" className="text-right">
          {t("amount")}
        </th>
      </tr>
    </thead>
  );
}

function PreviewSkeleton({ label }: { label: string }) {
  const t = useTranslations("imports.preview");

  return (
    <SkeletonRegion label={label} className="skeleton-card flex flex-col gap-5">
      <div aria-hidden="true" className="divide-y divide-divider">
        {placeholders(4).map((row) => (
          <div key={row} className="flex justify-between gap-4 py-4 first:pt-0 last:pb-0">
            <SkeletonLine width="1/2" className="flex-1" />
            <SkeletonLine width="1/3" align="end" className="flex-1" />
          </div>
        ))}
      </div>
      <div data-card="">
        <SkeletonDataTable
          caption={t("caption")}
          stacks
          head={<PreviewTableHead />}
          columns={["start", "start", "end"]}
          rows={5}
        />
      </div>
    </SkeletonRegion>
  );
}

function PreviewSummary({
  data,
  currency,
  locale,
}: {
  data: FilePreviewData;
  currency: string;
  locale: string;
}) {
  const t = useTranslations("imports.preview");
  const imports = useTranslations("imports");
  const balance = (amount: number) => (
    <span className="whitespace-nowrap">
      <Amount>{formatDisplayAmount(amount, currency, locale)}</Amount>
    </span>
  );

  const rows = [
    ...(data.period === null
      ? []
      : [{ term: t("period"), value: imports("staged.file.period", data.period) }]),
    { term: t("movements"), value: new Intl.NumberFormat(locale).format(data.count) },
    ...(data.opening === null
      ? []
      : [
          {
            term: t("opening", { date: formatCalendarDate(data.opening.date, locale) }),
            value: balance(data.opening.amount),
          },
        ]),
    ...(data.closing === null
      ? []
      : [
          {
            term: t("closing", { date: formatCalendarDate(data.closing.date, locale) }),
            value: balance(data.closing.amount),
          },
        ]),
  ];

  return (
    <>
      <DefinitionList rows={rows} />
      {data.gap === 0 ? <CheckLine>{t("complete")}</CheckLine> : null}
      {data.gap !== null && data.gap !== 0 ? (
        <Notice>
          <TextWithAmounts
            text={t("gap", { amount: formatAmount(Math.abs(data.gap), currency, locale) })}
            currency={currency}
          />
        </Notice>
      ) : null}
    </>
  );
}

function PreviewTable({ rows }: { rows: FilePreviewData["rows"] }) {
  const t = useTranslations("imports.preview");
  const imports = useTranslations("imports");

  return (
    <div data-card="">
      <DataTable caption={t("caption")} stacks>
        <PreviewTableHead />
        <tbody>
          {rows.map((row, index) => (
            <tr key={`${row.line}-${index}`} role="row">
              <td role="cell">
                <span className={row.isRead ? undefined : UNREAD_TEXT_CLASS}>{row.date}</span>
              </td>
              <th role="rowheader" scope="row" className="py-2">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="min-w-0 whitespace-normal wrap-anywhere">{row.label}</span>
                  {row.isRead ? null : <Pill tone="warning">{imports("staged.file.toCheck")}</Pill>}
                </span>
              </th>
              <td role="cell" data-cell="figure" className="text-right">
                <span className={row.isRead ? "whitespace-nowrap" : UNREAD_TEXT_CLASS}>
                  <Amount>{row.amount}</Amount>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </div>
  );
}

/** Reads one chosen file without recording anything and shows its summary and rows. */
export function FilePreview({ file, accountText }: { file: File; accountText: string }) {
  const t = useTranslations("imports.preview");
  const imports = useTranslations("imports");
  const locale = useLocale();
  const { stageOne } = useStaging();
  const [staged, setStaged] = useState<StagedFile | null>(null);
  // False while the closed dialog leaves: an answer that comes then must not be announced.
  const isPresent = useIsPresent();

  const readFile = useEffectEvent((target: File, account: string) => stageOne(target, account, {}));

  useEffect(() => {
    if (!isPresent) return;
    let isCurrent = true;
    void readFile(file, accountText).then((result) => {
      if (isCurrent) setStaged(result);
    });
    return () => {
      isCurrent = false;
    };
  }, [file, accountText, isPresent]);

  const data = useMemo(
    () => (staged?.status === "ready" ? filePreviewData(staged, locale) : null),
    [staged, locale],
  );

  return (
    <div className="flex flex-col gap-5">
      {staged === null ? <PreviewSkeleton label={imports("previewSubmitPending")} /> : null}
      {staged?.status === "failed" ? <Notice tone="error">{staged.message}</Notice> : null}
      <div aria-live="polite" className="flex flex-col gap-5 empty:-mt-5">
        {data === null || staged === null ? null : (
          <PreviewSummary data={data} currency={staged.currency} locale={locale} />
        )}
      </div>
      {data !== null && data.rows.length > 0 ? <PreviewTable rows={data.rows} /> : null}
      {data !== null && data.count > data.rows.length ? (
        <p className="text-caption text-text-muted">
          {t("more", { count: data.count - data.rows.length })}
        </p>
      ) : null}
    </div>
  );
}
