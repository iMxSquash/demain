"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Button } from "../../components/button";
import { WRAPPING_LINK_CLASS } from "../../components/button-class";
import { ExternalLink } from "../../components/external-link";
import { Notice } from "../../components/notice";
import { PasteAddressForm } from "./paste-address-form";
import { setupStepPath } from "./setup/setup-steps";
import { startBank, type BankStartOutcome } from "./start-bank";

/** Leaves for the bank. On `localhost`, prepares its address, then takes the one of the return. */
export function ConnectButton({
  bankKey,
  bankName,
  isLocalhost,
}: {
  bankKey: string;
  bankName: string;
  isLocalhost: boolean;
}) {
  const t = useTranslations("bank.consent");
  const [start, setStart] = useState<BankStartOutcome | { kind: "starting" } | null>(null);
  /** The start the page waits for: an answer to an older one is dropped. */
  const awaited = useRef<symbol>(null);
  const linkRef = useRef<HTMLAnchorElement>(null);
  const isOpen = start?.kind === "open";

  // The link takes the place of the button that had the focus.
  useEffect(() => {
    if (isOpen) linkRef.current?.focus();
  }, [isOpen]);

  // A start serves once: a page shown again, by Next or by the Back button, begins anew.
  useEffect(() => {
    const reset = () => {
      awaited.current = null;
      setStart(null);
    };
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) reset();
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
      reset();
    };
  }, []);

  // Not a transition: it would hold back every link of the page until Enable Banking answers.
  async function handleClick() {
    const current = Symbol();
    awaited.current = current;
    setStart({ kind: "starting" });
    let outcome: BankStartOutcome;
    try {
      outcome = await startBank(bankKey, isLocalhost);
    } catch {
      // A redirect, to the login page: Next opens it by itself.
      return;
    }
    // The user left the page meanwhile: do not take them to the bank.
    if (awaited.current !== current) return;
    setStart(outcome);
    if (outcome.kind === "leave") window.location.assign(outcome.url);
  }

  if (start?.kind === "open") {
    return (
      <>
        <div className="flex">
          <ExternalLink ref={linkRef} href={start.url} variant="primary">
            {t("continue", { bank: bankName })}
          </ExternalLink>
        </div>
        <PasteAddressForm />
      </>
    );
  }

  return (
    <>
      {start?.kind === "failed" ? (
        <Notice tone="error">
          {start.message ?? t("failed")}
          {start.setupStep === null ? null : (
            <>
              {" "}
              <Link href={setupStepPath(start.setupStep)} className={WRAPPING_LINK_CLASS}>
                {t("fix", { step: start.setupStep })}
              </Link>
            </>
          )}
        </Notice>
      ) : null}
      <Button
        type="button"
        className="self-start"
        // Until the page is gone, not only until the address is known.
        pending={start?.kind === "starting" || start?.kind === "leave"}
        pendingLabel={t("leaving", { bank: bankName })}
        onClick={handleClick}
      >
        {t("continue", { bank: bankName })}
      </Button>
    </>
  );
}
