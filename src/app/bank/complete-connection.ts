import { z } from "zod";

import type { BankSource } from "../../domain/bank-source";
import { messageRef, type MessageRef } from "../../domain/message";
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
  let outcome: ReturnPath | MessageRef;
  try {
    outcome = await complete(params);
  } catch (error) {
    outcome = describeBankFailure(error);
  }
  if (typeof outcome === "string") return outcome;
  await flashError(outcome);
  return "/bank";
}

/** The page to open, or why nothing was stored. */
async function complete(params: URLSearchParams): Promise<ReturnPath | MessageRef> {
  const read = (name: string) => paramSchema.safeParse(params.get(name)).data;

  // Before anything else is looked at: without a start of ours, the address proves nothing.
  const state = read("state") ?? "";
  const pending = withDatabase((db) => takePendingAuthorization(db, state, new Date()));
  if (pending === null) return messageRef("bankReturnExpired");

  if (read("error") === "access_denied") return messageRef("bankCancelled");
  const code = read("code");
  if (params.has("error") || code === undefined) return messageRef("bankConnectionFailed");

  const source = openBankSource();
  if (source === null) return messageRef("bankCredentialsRefused");
  const session = await source.openSession(code);
  // An account without a `uid` cannot be read.
  if (session.accounts.every(({ uid }) => uid === null)) return messageRef("bankNoAccount");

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
