"use client";

import { Plus, Wallet } from "@phosphor-icons/react/ssr";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { Button } from "../../components/button";
import { EmptyState } from "../../components/data-display";
import { Icon } from "../../components/icon";
import { focusContentIfLost } from "../content-focus";
import { focusFirstField } from "../modal";

/**
 * What the add-transaction flow shows while there is no account: the account form takes the place of
 * the message, since a dialog never opens over another one here. Once the account is saved, the
 * refreshed page shows the transaction form instead.
 */
export function AccountFirst({
  message,
  addLabel,
  children,
}: {
  message: string;
  addLabel: string;
  /** The add form of an account. */
  children: ReactNode;
}) {
  const [isAdding, setIsAdding] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isAdding) return;
    if (formRef.current !== null) focusFirstField(formRef.current);
    return focusContentIfLost;
  }, [isAdding]);

  if (isAdding) {
    return (
      <div ref={formRef} className="flex flex-col gap-5">
        <h3 className="text-body">{addLabel}</h3>
        {children}
      </div>
    );
  }
  return (
    <EmptyState
      icon={Wallet}
      action={
        <Button type="button" variant="secondary" onClick={() => setIsAdding(true)}>
          <Icon icon={Plus} />
          {addLabel}
        </Button>
      }
    >
      {message}
    </EmptyState>
  );
}
