import { BankSourceError, type BankSourceReason } from "../../domain/bank-source";
import { type FeedbackKey, messageRef, type MessageRef } from "../../domain/message";
import { BankCredentialsError } from "../../storage/bank-credentials";

const FEEDBACK_KEYS: Record<BankSourceReason, FeedbackKey> = {
  consentEnded: "bankConnectionFailed",
  rateLimited: "bankUnreachable",
  bankUnavailable: "bankConnectionFailed",
  actionRequired: "bankConnectionFailed",
  noAccount: "bankNoAccount",
  redirectNotAllowed: "bankRedirectMissing",
  codeRefused: "bankConnectionFailed",
  credentialsRefused: "bankCredentialsRefused",
  cancelled: "bankCancelled",
  unreachable: "bankUnreachable",
  invalidAnswer: "bankConnectionFailed",
};

/** The message for a connection that failed. Anything the source does not announce is logged. */
export function describeBankFailure(error: unknown): MessageRef {
  if (error instanceof BankSourceError) return messageRef(FEEDBACK_KEYS[error.reason]);
  if (error instanceof BankCredentialsError) return messageRef("bankCredentialsRefused");
  console.error("Connecting a bank failed", error);
  return messageRef("bankConnectionFailed");
}
