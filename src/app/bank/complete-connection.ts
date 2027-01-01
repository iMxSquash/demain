import { z } from "zod";

import type { BankSource } from "../../domain/bank-source";
import { messageRef } from "../../domain/message";
import { saveBankSession, takePendingAuthorization } from "../../ledger/bank-connections";
import { withDatabase } from "../../storage/with-database";
import { refreshDataFromRoute } from "../data-cache";
import { flashError, flashSuccess } from "../feedback/flash";
import { describeBankFailure } from "./bank-feedback";
import { openBankSource } from "./bank-source";

const paramSchema = z.string().min(1).max(2048);

type ReturnPath = "/bank" | "/bank/accounts";

/**
 * Finishes a connection from what the bank put in the return address. Raises the toast and gives the
 * page to open. The caller has checked the session.
 */
export async function completeBankConnection(params: URLSearchParams): Promise<ReturnPath> {
  try {
    return await complete(params);
  } catch (error) {
    await flashError(describeBankFailure(error));
    return "/bank";
  }
}

async function complete(params: URLSearchParams): Promise<ReturnPath> {
  const read = (name: string) => paramSchema.safeParse(params.get(name)).data;

  // Before anything else is looked at: without a start of ours, the address proves nothing.
  const state = read("state") ?? "";
  const pending = withDatabase((db) => takePendingAuthorization(db, state, new Date()));
  if (pending === null) {
    await flashError(messageRef("bankReturnExpired"));
    return "/bank";
  }

  const code = read("code");
  if (params.has("error") || code === undefined) {
    const isCancelled = read("error") === "access_denied";
    await flashError(messageRef(isCancelled ? "bankCancelled" : "bankConnectionFailed"));
    return "/bank";
  }

  const source = openBankSource();
  if (source === null) {
    await flashError(messageRef("bankCredentialsRefused"));
    return "/bank";
  }
  const session = await source.openSession(code);
  if (session.accounts.length === 0) {
    await flashError(messageRef("bankNoAccount"));
    return "/bank";
  }

  const { replacedSessionId, hasAccountToChoose } = withDatabase((db) =>
    saveBankSession(db, { bank: pending.bank, session, now: new Date() }),
  );
  refreshDataFromRoute();
  if (replacedSessionId !== null && replacedSessionId !== session.sessionId) {
    await closeReplacedSession(source, replacedSessionId);
  }
  if (hasAccountToChoose) return "/bank/accounts";
  await flashSuccess("bankRenewed");
  return "/bank";
}

/** The new session is saved: one left open at the bank only lasts until its consent ends. */
async function closeReplacedSession(source: BankSource, sessionId: string): Promise<void> {
  try {
    await source.closeSession(sessionId);
  } catch (error) {
    console.error("Closing the replaced bank session failed", error);
  }
}
