"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useState, useTransition } from "react";

import { Button } from "../../components/button";
import { WRAPPING_LABEL_CLASS } from "../../components/button-class";
import { Checkbox } from "../../components/checkbox";
import { Notice } from "../../components/notice";
import { FIELD_LABEL_CLASS } from "../form-field";
import { listRuleProposalsAction, saveRuleProposalsAction } from "./checks-actions";
import type { RuleProposalsSaveState, RuleProposalsState } from "./import-form-data";

/** Offers the rules suggested by a recorded file as unchecked boxes; only the checked ones are created. */
export function RuleProposalsPanel({ batchId }: { batchId: number }) {
  const t = useTranslations("imports.staged.ruleProposals");
  const headingId = useId();
  const warningIdPrefix = useId();
  const [proposals, setProposals] = useState<RuleProposalsState | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [result, setResult] = useState<RuleProposalsSaveState | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let isCurrent = true;
    listRuleProposalsAction(batchId)
      .then((state) => {
        if (isCurrent) setProposals(state);
      })
      .catch((error: unknown) => {
        console.error("Rule proposals failed", error);
        if (isCurrent) setProposals({ status: "error", message: t("failed") });
      });
    return () => {
      isCurrent = false;
    };
  }, [batchId, t]);

  function toggle(key: string, isChecked: boolean) {
    const next = new Set(selected);
    if (isChecked) next.add(key);
    else next.delete(key);
    setSelected(next);
  }

  function save() {
    startTransition(async () => {
      try {
        const saved = await saveRuleProposalsAction(batchId, [...selected]);
        setResult(saved);
        if (saved.status !== "saved") return;
        setSelected(new Set());
        setProposals(await listRuleProposalsAction(batchId));
      } catch (error) {
        console.error("Saving rule proposals failed", error);
        setResult({ status: "error", message: t("failed") });
      }
    });
  }

  const list = proposals?.status === "ready" ? proposals.proposals : [];

  return (
    <section aria-labelledby={headingId} className="flex flex-col items-start gap-4">
      <h3 id={headingId} className="text-title">
        {t("heading")}
      </h3>
      {proposals === null ? (
        <p role="status" className="text-caption text-text-muted">
          {t("loading")}
        </p>
      ) : null}
      {proposals?.status === "error" ? <p role="status">{proposals.message}</p> : null}
      {proposals?.status === "ready" && list.length === 0 ? (
        <p className="max-w-[72ch] text-text-muted">
          {proposals.hasCategorizedRow ? t("empty") : t("noCategorizedRow")}
        </p>
      ) : null}
      {list.length > 0 ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
          className="flex flex-col items-start gap-4"
        >
          <p className="max-w-[72ch] text-text-muted">{t("intro")}</p>
          <fieldset className="flex max-w-[72ch] min-w-0 flex-col gap-1 wrap-anywhere">
            <legend className={FIELD_LABEL_CLASS}>{t("legend")}</legend>
            {list.map((proposal) => {
              const warningId = `${warningIdPrefix}-${proposal.key}`;
              return (
                <div key={proposal.key} className="flex flex-col gap-1">
                  <Checkbox
                    checked={selected.has(proposal.key)}
                    aria-describedby={
                      proposal.shadowingCategoryName === null ? undefined : warningId
                    }
                    onChange={(event) => toggle(proposal.key, event.currentTarget.checked)}
                    label={t("option", { label: proposal.label, category: proposal.categoryName })}
                  />
                  {proposal.shadowingCategoryName === null ? null : (
                    <Notice id={warningId} className="ml-8">
                      {t("shadowed", { category: proposal.shadowingCategoryName })}
                    </Notice>
                  )}
                </div>
              );
            })}
          </fieldset>
          <Button
            type="submit"
            variant="secondary"
            pending={isPending}
            pendingLabel={t("submitPending")}
            className={WRAPPING_LABEL_CLASS}
          >
            {t("submit")}
          </Button>
        </form>
      ) : null}
      <div role="status" className="max-w-[72ch] empty:-mt-4">
        {isPending ? <p className="text-caption text-text-muted">{t("saving")}</p> : null}
        {result === null || isPending ? null : <p>{result.message}</p>}
      </div>
    </section>
  );
}
