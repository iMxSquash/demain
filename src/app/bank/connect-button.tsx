"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";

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
  const [outcome, setOutcome] = useState<BankStartOutcome | null>(null);
  const [isStarting, startTransition] = useTransition();
  const linkRef = useRef<HTMLAnchorElement>(null);
  const isOpen = outcome?.kind === "open";

  // The link takes the place of the button that had the focus.
  useEffect(() => {
    if (isOpen) linkRef.current?.focus();
  }, [isOpen]);

  // A start serves once: a page shown again, by Next or by the Back button, begins anew.
  useEffect(() => {
    const reset = () => setOutcome(null);
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted) reset();
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      window.removeEventListener("pageshow", handlePageShow);
      reset();
    };
  }, []);

  function handleClick() {
    setOutcome(null);
    startTransition(async () => {
      const next = await startBank(bankKey, isLocalhost);
      setOutcome(next);
      if (next.kind === "leave") window.location.assign(next.url);
    });
  }

  if (outcome?.kind === "open") {
    return (
      <>
        <div className="flex">
          <ExternalLink ref={linkRef} href={outcome.url} variant="primary">
            {t("continue", { bank: bankName })}
          </ExternalLink>
        </div>
        <PasteAddressForm />
      </>
    );
  }

  return (
    <>
      {outcome?.kind === "failed" ? (
        <Notice tone="error">
          {outcome.message ?? t("failed")}
          {outcome.setupStep === null ? null : (
            <>
              {" "}
              <Link href={setupStepPath(outcome.setupStep)} className={WRAPPING_LINK_CLASS}>
                {t("fix", { step: outcome.setupStep })}
              </Link>
            </>
          )}
        </Notice>
      ) : null}
      <Button
        type="button"
        className="self-start"
        // Until the page is gone, not only until the address is known.
        pending={isStarting || outcome?.kind === "leave"}
        pendingLabel={t("leaving", { bank: bankName })}
        onClick={handleClick}
      >
        {t("continue", { bank: bankName })}
      </Button>
    </>
  );
}
