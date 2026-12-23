"use client";

import { useLocale } from "next-intl";
import { createContext, useContext, type ReactNode } from "react";

import { splitAmountsInText } from "../domain/money";

// Shown by default: a render without the provider (tests, isolated views) shows the amounts.
const AmountsHiddenContext = createContext(false);

/** Holds the Hide amounts state the root layout reads from the `amounts` cookie. */
export function AmountsProvider({ hidden, children }: { hidden: boolean; children: ReactNode }) {
  return <AmountsHiddenContext value={hidden}>{children}</AmountsHiddenContext>;
}

export function useAmountsHidden(): boolean {
  return useContext(AmountsHiddenContext);
}

/**
 * Every amount rendered as text goes through this component (DESIGN.md section 22, "Hide
 * amounts"). Hidden, it is blurred by globals.css and taken out of the accessibility tree.
 */
export function Amount({ children }: { children: ReactNode }) {
  const hidden = useAmountsHidden();
  return (
    <span
      data-amount=""
      className={hidden ? "amount-hidden" : undefined}
      aria-hidden={hidden || undefined}
    >
      {children}
    </span>
  );
}

/** A sentence already written with its amounts, such as one from the server: each goes through `Amount`, with a true minus sign (U+2212). */
export function TextWithAmounts({
  text,
  currency,
}: {
  text: string;
  /** Several for a sentence that can hold any currency of the accounts. */
  currency: string | readonly string[];
}) {
  const locale = useLocale();
  return splitAmountsInText(text, currency, locale).map((run, index) =>
    run.isAmount ? (
      // A line never breaks between the minus sign and the figure.
      <span key={index} className="whitespace-nowrap">
        <Amount>{run.text.replace("-", "\u2212")}</Amount>
      </span>
    ) : (
      run.text
    ),
  );
}
