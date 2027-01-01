import type { SupportedBank } from "./bank-registry.ts";

/** What the setup assistant checks. */
export interface SourceApplication {
  isProduction: boolean;
  isActive: boolean;
  redirectUrls: string[];
}

export interface BankDetails {
  maximumConsentSeconds: number;
  requiredHeaders: string[];
  isBeta: boolean;
}

export interface BankAccountInfo {
  /** Stable from one consent to the next: identifies the account. */
  identificationHash: string;
  /** Changes at each consent. Null when the account cannot be read. */
  uid: string | null;
  /** In memory only: never stored, logged or sent to the browser. */
  iban: string | null;
  /** The name of the product, never the name of the holder. */
  label: string | null;
  currency: string | null;
}

export interface BankSession {
  sessionId: string;
  validUntil: string;
  accounts: BankAccountInfo[];
}

export interface BankTransaction {
  /** YYYY-MM-DD */
  bookingDate: string | null;
  /** Unsigned decimal text, as "12.50". */
  amountText: string;
  currency: string;
  direction: "credit" | "debit";
  isBooked: boolean;
  reference: string | null;
  labels: string[];
  counterparty: string | null;
}

export interface SourceBalance {
  /** Decimal text, with a minus sign when the account is overdrawn. */
  amountText: string;
  currency: string;
  /** YYYY-MM-DD */
  date: string | null;
}

/** A way to read bank accounts. Every method fails with a `BankSourceError`. */
export interface BankSource {
  getApplication(): Promise<SourceApplication>;
  /** Null when the source does not offer the bank. */
  findBank(bank: SupportedBank): Promise<BankDetails | null>;
  /** Gives the address where the user approves the access. */
  startAuthorization(request: {
    bank: SupportedBank;
    validUntil: Date;
    state: string;
    redirectUrl: string;
    language: string;
  }): Promise<string>;
  openSession(code: string): Promise<BankSession>;
  closeSession(sessionId: string): Promise<void>;
  /** `from` is YYYY-MM-DD. `isOld` asks for the longest history the bank gives. */
  fetchTransactions(
    uid: string,
    range: { from: string; isOld: boolean },
  ): Promise<BankTransaction[]>;
  fetchBookedBalance(uid: string): Promise<SourceBalance | null>;
}

export type BankSourceReason =
  | "consentEnded"
  | "rateLimited"
  | "bankUnavailable"
  | "actionRequired"
  | "noAccount"
  | "redirectNotAllowed"
  | "codeRefused"
  | "credentialsRefused"
  | "cancelled"
  | "unreachable"
  | "invalidAnswer";

/** Has no `cause`, which could carry an answer with personal data: it can be logged. */
export class BankSourceError extends Error {
  readonly reason: BankSourceReason;

  constructor(reason: BankSourceReason) {
    super(`Bank source failed: ${reason}`);
    this.name = "BankSourceError";
    this.reason = reason;
  }
}
