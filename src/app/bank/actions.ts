"use server";

import { randomBytes } from "node:crypto";

import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { z } from "zod";

import { findSupportedBank, type SupportedBank } from "../../domain/bank-registry";
import { messageRef, type MessageRef } from "../../domain/message";
import {
  BankAccountNotFoundError,
  BankLinksError,
  saveBankLinks,
  savePendingAuthorization,
} from "../../ledger/bank-connections";
import { withDatabase } from "../../storage/with-database";
import { requireSession } from "../auth/session";
import { refreshData } from "../data-cache";
import { getTranslator } from "../translator";
import {
  linkFieldName,
  type LinkFormState,
  parseLinks,
  readSubmittedLinks,
} from "./accounts/link-form-data";
import { describeBankFailure } from "./bank-feedback";
import { openBankSource } from "./bank-source";
import { completeBankConnection } from "./complete-connection";
import { readCallbackAddress, registeredUrl } from "./public-address";

const MAX_CONSENT_SECONDS = 180 * 24 * 60 * 60;
/** Enable Banking refuses an end past its maximum, and its clock is not ours. */
const CONSENT_MARGIN_SECONDS = 60;

// Room for a `code` and a `state` of 2048 characters, even encoded.
const pastedAddressSchema = z.string().max(16_384);

type BankStart =
  { status: "redirect"; url: string } | { status: "error"; message: string; setupStep?: 3 | 4 };

/**
 * Gives the address of the bank, which the browser opens by itself: the content security policy
 * stops a form that ends on another site.
 */
export async function startBankConnectionAction(bankKey: string): Promise<BankStart> {
  await requireSession();
  const bank = findSupportedBank(bankKey);
  const start = bank === null ? messageRef("bankNotOffered") : await startConnection(bank);
  refreshData();
  if (typeof start === "string") return { status: "redirect", url: start };

  const message = (await getTranslator())(start);
  if (start.key === "bankRedirectMissing") return { status: "error", message, setupStep: 3 };
  if (start.key === "bankNotActive") return { status: "error", message, setupStep: 4 };
  return { status: "error", message };
}

/** The address to open, or why there is none. */
async function startConnection(bank: SupportedBank): Promise<string | MessageRef> {
  try {
    const source = openBankSource();
    if (source === null) return "/bank/setup";

    const [application, address] = await Promise.all([
      source.getApplication(),
      readCallbackAddress(),
    ]);
    const redirectUrl = registeredUrl(address, application.redirectUrls);
    if (redirectUrl === null) return messageRef("bankRedirectMissing");
    if (!application.isActive) return messageRef("bankNotActive");
    const details = await source.findBank(bank);
    if (details === null) return messageRef("bankNotOffered");

    const state = randomBytes(32).toString("base64url");
    const now = new Date();
    const consentSeconds =
      Math.min(details.maximumConsentSeconds, MAX_CONSENT_SECONDS) - CONSENT_MARGIN_SECONDS;
    withDatabase((db) => savePendingAuthorization(db, { state, bank: bank.key, now }));
    return await source.startAuthorization({
      bank,
      validUntil: new Date(now.getTime() + consentSeconds * 1000),
      state,
      redirectUrl,
      language: await getLocale(),
    });
  } catch (error) {
    return describeBankFailure(error);
  }
}

/**
 * The return for a Demain open on `localhost`: the browser cannot open that page, so the user pastes
 * its address. Only returns when the address is refused.
 */
export async function finishFromAddressAction(
  address: string,
): Promise<{ status: "error"; message: string }> {
  await requireSession();
  const params = await readPastedParams(address);
  if (params === null) {
    const translate = await getTranslator();
    return { status: "error", message: translate(messageRef("bankAddressUnreadable")) };
  }
  redirect(await completeBankConnection(params));
}

async function readPastedParams(address: unknown): Promise<URLSearchParams | null> {
  const callback = await readCallbackAddress();
  const { data: text } = pastedAddressSchema.safeParse(address);
  if (callback.kind !== "localhost" || text === undefined || !URL.canParse(text)) return null;
  const { origin, pathname, searchParams } = new URL(text);
  return `${origin}${pathname}` === callback.url && searchParams.has("state") ? searchParams : null;
}

/** Only returns when a choice is refused. */
export async function saveBankLinksAction(
  _previous: LinkFormState | null,
  formData: FormData,
): Promise<LinkFormState> {
  await requireSession();
  const t = await getTranslations("bank.link.errors");
  const values = readSubmittedLinks(formData);
  const links = parseLinks(values);
  if (links === null) return { values, errors: {}, message: t("changed") };

  // After a refusal too: what the page offers may be out of date.
  refreshData();
  try {
    withDatabase((db) => saveBankLinks(db, links));
  } catch (error) {
    if (error instanceof BankLinksError) {
      const errors = Object.fromEntries(
        [...error.problems].map(([id, problem]) => [linkFieldName(id), t(problem)]),
      );
      return { values, errors };
    }
    if (error instanceof BankAccountNotFoundError) {
      return { values, errors: {}, message: t("changed") };
    }
    console.error("Saving the links of the bank accounts failed", error);
    return { values, errors: {}, message: t("failed") };
  }
  redirect("/bank");
}
