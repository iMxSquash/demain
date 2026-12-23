"use client";

import { CheckCircle } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";

import { TextWithAmounts } from "../../components/amount";
import { Button } from "../../components/button";
import { WRAPPING_LABEL_CLASS } from "../../components/button-class";
import { Icon } from "../../components/icon";
import { Notice } from "../../components/notice";
import type { BankBalance } from "../../domain/bank-balance";
import { checkBankBalanceAction, keepBankBalanceAction } from "./checks-actions";
import type { BalanceCheckState, BankBalanceState } from "./import-form-data";

/**
 * Compares the account with the balance the bank wrote in the file, without asking anything, and
 * offers the one thing to do about it: keep the balance, or start the account from it.
 */
export function BankBalanceCheck({
  batchId,
  balance: { date, amount },
  currency,
  onAlignable,
}: {
  batchId: number;
  balance: BankBalance;
  currency: string;
  /** Whether starting the account from the balance is the next thing to do: its button leads then. */
  onAlignable: (isAlignable: boolean) => void;
}) {
  const t = useTranslations("imports.staged.balanceCheck");
  const [check, setCheck] = useState<BankBalanceState | null>(null);
  const [kept, setKept] = useState<BalanceCheckState | null>(null);
  const [isPending, startTransition] = useTransition();
  const statusRef = useRef<HTMLDivElement>(null);
  const failedMessage = t("failed");
  const isKept = kept?.status === "recorded";

  useEffect(() => {
    let isCurrent = true;
    checkBankBalanceAction(batchId, { date, amount })
      .catch((error: unknown): BankBalanceState => {
        console.error("Bank balance check failed", error);
        return { status: "error", message: failedMessage };
      })
      .then((state) => {
        if (!isCurrent) return;
        setCheck(state);
        onAlignable(state.status !== "error" && state.canAlign);
      });
    return () => {
      isCurrent = false;
    };
  }, [batchId, date, amount, failedMessage, onAlignable]);

  // The button leaves once the balance is kept.
  useEffect(() => {
    if (isKept) statusRef.current?.focus();
  }, [isKept]);

  function keep(how: "record" | "align") {
    startTransition(async () => {
      try {
        const state = await keepBankBalanceAction(batchId, { date, amount }, how);
        setKept(state);
        if (state.status === "recorded") onAlignable(false);
      } catch (error) {
        console.error("Keeping the bank balance failed", error);
        setKept({ status: "error", message: t("recordFailed") });
      }
    });
  }

  const canAlign = check !== null && check.status !== "error" && check.canAlign;
  const matches = check?.status === "match" || isKept;

  return (
    <div className="flex flex-col items-start gap-4">
      <div ref={statusRef} role="status" tabIndex={-1} className="max-w-[72ch] outline-none">
        {check === null ? <p className="text-text-muted">{t("checking")}</p> : null}
        {check !== null && matches ? (
          <p className="flex items-start gap-3">
            <span className="mt-px shrink-0">
              <Icon icon={CheckCircle} />
            </span>
            <span className="min-w-0">
              <TextWithAmounts text={isKept ? kept.message : check.message} currency={currency} />
            </span>
          </p>
        ) : null}
        {check === null || matches ? null : canAlign ? (
          <p>
            <TextWithAmounts text={`${check.message} ${t("alignHint")}`} currency={currency} />
          </p>
        ) : (
          <Notice>
            <TextWithAmounts text={check.message} currency={currency} />
          </Notice>
        )}
      </div>
      {kept?.status === "error" ? <Notice tone="error">{kept.message}</Notice> : null}
      {check === null || check.status === "error" || isKept ? null : (
        <Button
          type="button"
          variant={canAlign ? "primary" : "secondary"}
          pending={isPending}
          onClick={() => keep(canAlign ? "align" : "record")}
          className={WRAPPING_LABEL_CLASS}
        >
          {t(canAlign ? "align" : "recordBank")}
        </Button>
      )}
    </div>
  );
}
