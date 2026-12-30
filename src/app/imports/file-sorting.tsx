"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useId, useState, type ReactNode } from "react";

import { Button } from "../../components/button";
import { WRAPPING_LABEL_CLASS } from "../../components/button-class";
import { DataTable } from "../../components/data-display";
import { Disclosure } from "../../components/disclosure";
import { Notice } from "../../components/notice";
import { PageSection } from "../../components/page-section";
import { Select } from "../../components/select";
import {
  choiceOf,
  distinctNames,
  groupFiles,
  importSteps,
  NO_NUMBER,
  type GroupChoice,
} from "./file-groups";
import type { ImportView } from "./import-form-data";
import { NothingToReview } from "./nothing-to-review";
import { useReviewSession, type LedgerSnapshot } from "./review-session";
import { useOpenReview } from "./use-open-review";

/** Groups dropped files by bank account so the user confirms each destination before reviewing. */
export function FileSorting({
  accounts,
  addAccount,
  ...ledger
}: Pick<ImportView, "accounts"> & LedgerSnapshot & { addAccount: ReactNode }) {
  const t = useTranslations("imports.sort");
  const imports = useTranslations("imports");
  const staged = useTranslations("imports.staged");
  const router = useRouter();
  const headingId = useId();
  const blockerId = useId();
  const { sorting, setQueue, setSorting } = useReviewSession();
  const { staging, openReview, dropReading } = useOpenReview(ledger);

  // Next.js keeps this page mounted while hidden: a new drop starts with no choice of its own.
  const [seenSorting, setSeenSorting] = useState(sorting);
  const [choices, setChoices] = useState<ReadonlyMap<string, GroupChoice>>(new Map());
  if (seenSorting !== sorting) {
    setSeenSorting(sorting);
    setChoices(new Map());
  }

  if (sorting === null) return <NothingToReview />;

  const groups = groupFiles(sorting.files, accounts, ledger.knownAccounts);
  const steps = importSteps(groups, choices, accounts);
  const groupNames = distinctNames(
    groups.map(({ key, title }) => title ?? (key === NO_NUMBER ? t("noNumber") : t("unnamed"))),
  );
  const unreadable = sorting.files.filter(({ status }) => status === "failed");
  const isReading = staging !== null;

  const hasUnchosen = groups.some((group) => choiceOf(group, choices) === null);
  const blocker = hasUnchosen ? t("toChoose") : steps.length === 0 ? t("nothing") : null;
  // With nothing to check the button is held, and still needs a name.
  const firstAccount = accounts.find(({ id }) => id === steps[0]?.accountId) ?? accounts[0];
  const account = firstAccount?.name ?? "";

  function choose(key: string, value: string) {
    if (value === "") return;
    const choice: GroupChoice = value === "none" ? "none" : Number(value);
    setChoices((previous) => new Map(previous).set(key, choice));
  }

  function start() {
    if (sorting === null) return;
    const queueSteps = steps.map(({ accountId, files }) => ({
      accountId,
      sources: files.flatMap((index) => {
        const source = sorting.sources[index];
        return source === undefined ? [] : [source];
      }),
    }));
    const first = queueSteps[0];
    if (first === undefined) return;
    void openReview({ ...first, queue: { steps: queueSteps, position: 0 } });
  }

  function cancel() {
    dropReading();
    setQueue(null);
    setSorting(null);
    router.push("/imports");
  }

  return (
    <PageSection id={headingId} heading={t("caption")} card>
      <DataTable stacks hideCaption caption={t("caption")}>
        <thead>
          <tr role="row">
            <th role="columnheader" scope="col">
              {t("columnFound")}
            </th>
            <th role="columnheader" scope="col" className="w-68">
              {t("columnAccount")}
            </th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group, index) => {
            const name = groupNames[index] ?? "";
            const choice = choiceOf(group, choices);

            return (
              // No hover fill: the row does nothing by itself.
              <tr key={group.key} role="row" className="bg-transparent!">
                <th
                  role="rowheader"
                  scope="row"
                  className="h-auto! py-3 align-top text-body whitespace-normal! wrap-anywhere"
                >
                  <p>{name}</p>
                  <FileList
                    lines={group.files.map((position) => sorting.files[position]?.fileName ?? "")}
                  />
                </th>
                <td role="cell" className="h-auto! py-3 align-top @min-[561px]:w-68">
                  <Select
                    aria-label={t("accountFor", { group: name })}
                    value={choice ?? ""}
                    disabled={isReading}
                    onChange={(event) => choose(group.key, event.currentTarget.value)}
                  >
                    {choice === null ? <option value="">{imports("chooseAccount")}</option> : null}
                    {accounts.map((account) => (
                      <option key={account.id} value={account.id}>
                        {account.name}
                      </option>
                    ))}
                    <option value="none">{t("skip")}</option>
                  </Select>
                </td>
              </tr>
            );
          })}
        </tbody>
      </DataTable>

      <div className="self-start">{addAccount}</div>

      {unreadable.length === 0 ? null : (
        <div className="flex flex-col gap-2">
          <Notice>{t("unreadable", { count: unreadable.length })}</Notice>
          <FileList
            lines={unreadable.map(({ fileName, message }) =>
              staged("summary.failed", { name: fileName, message }),
            )}
          />
        </div>
      )}

      <div id={blockerId} aria-live="polite" className="empty:-mb-5">
        {blocker === null ? null : <Notice>{blocker}</Notice>}
      </div>

      <p role="status" className="text-caption text-text-muted empty:-mb-5">
        {staging === null ? null : staged("reading", { ...staging })}
      </p>

      <div className="@container flex flex-wrap gap-3">
        <Button
          type="button"
          onClick={start}
          blocked={blocker !== null}
          pending={isReading}
          aria-describedby={blockerId}
          className={WRAPPING_LABEL_CLASS}
        >
          {steps.length > 1
            ? t("startOf", { account, total: steps.length })
            : t("start", { account })}
        </Button>
        <Button type="button" variant="secondary" onClick={cancel}>
          {staged("cancel")}
        </Button>
      </div>
    </PageSection>
  );
}

/** The number of files, which opens on one line per file. */
function FileList({ lines }: { lines: readonly string[] }) {
  const t = useTranslations("imports.sort");

  return (
    <div className="w-fit max-w-full">
      <Disclosure
        edges="none"
        summary={
          <span className="text-caption text-text-muted">
            {t("files", { count: lines.length })}
          </span>
        }
      >
        <ul className="flex flex-col gap-1 text-caption text-text-muted wrap-anywhere">
          {lines.map((line, position) => (
            <li key={position}>{line}</li>
          ))}
        </ul>
      </Disclosure>
    </div>
  );
}
