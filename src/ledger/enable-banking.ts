import { sign } from "node:crypto";

import { z } from "zod";

import {
  type BankSource,
  BankSourceError,
  type BankSourceReason,
  type BankTransaction,
} from "../domain/bank-source.ts";
import type { BankCredentials } from "../storage/bank-credentials.ts";

export const ENABLE_BANKING_SIGN_IN_URL = "https://enablebanking.com/sign-in/";
export const ENABLE_BANKING_CONTROL_PANEL_URL = "https://enablebanking.com/cp/applications";

const API_URL = "https://api.enablebanking.com";
const TIMEOUT_MS = 30_000;
const TOKEN_SECONDS = 300;
const MAX_PAGES = 100;

const REASON_OF_CODE = new Map<unknown, BankSourceReason>([
  ["EXPIRED_SESSION", "consentEnded"],
  ["CLOSED_SESSION", "consentEnded"],
  ["REVOKED_SESSION", "consentEnded"],
  ["SESSION_DOES_NOT_EXIST", "consentEnded"],
  ["ASPSP_RATE_LIMIT_EXCEEDED", "rateLimited"],
  ["ASPSP_ERROR", "bankUnavailable"],
  ["ASPSP_TIMEOUT", "bankUnavailable"],
  ["ASPSP_PSU_ACTION_REQUIRED", "actionRequired"],
  ["ASPSP_ACCOUNT_NOT_ACCESSIBLE", "actionRequired"],
  ["NO_ACCOUNTS_ADDED", "noAccount"],
  ["REDIRECT_URI_NOT_ALLOWED", "redirectNotAllowed"],
  ["EXPIRED_AUTHORIZATION_CODE", "codeRefused"],
  ["WRONG_AUTHORIZATION_CODE", "codeRefused"],
  ["ALREADY_AUTHORIZED", "codeRefused"],
  ["ACCESS_DENIED", "cancelled"],
  ["UNAUTHORIZED_ACCESS", "credentialsRefused"],
]);

// Zod drops the fields that are not listed: what is not needed, as the name of the holder, stops here.
const errorSchema = z.object({ error: z.string() });

const applicationSchema = z.object({
  environment: z.string(),
  active: z.boolean(),
  redirect_urls: z.array(z.string()),
});

const banksSchema = z.object({
  aspsps: z.array(
    z.object({
      name: z.string(),
      country: z.string(),
      maximum_consent_validity: z.int(),
      required_psu_headers: z.array(z.string()).nullish(),
      beta: z.boolean(),
    }),
  ),
});

const startSchema = z.object({
  // Normalized: the address given back is the one that was checked.
  url: z.url({
    protocol: /^https$/,
    hostname: /^(?:.+\.)?enablebanking\.com$/,
    normalize: true,
  }),
});

const sessionSchema = z.object({
  session_id: z.string().min(1),
  access: z.object({ valid_until: z.iso.datetime({ offset: true }) }),
  accounts: z.array(
    z.object({
      identification_hash: z.string().min(1),
      uid: z.string().nullish(),
      account_id: z.object({ iban: z.string().nullish() }).nullish(),
      product: z.string().nullish(),
      details: z.string().nullish(),
      currency: z.string().nullish(),
    }),
  ),
});

const partySchema = z.object({ name: z.string().nullish() }).nullish();

const transactionsSchema = z.object({
  transactions: z.array(
    z.object({
      entry_reference: z.string().nullish(),
      transaction_amount: z.object({
        amount: z.string().regex(/^\d+(?:\.\d+)?$/),
        currency: z.string(),
      }),
      credit_debit_indicator: z.enum(["CRDT", "DBIT"]),
      status: z.string(),
      booking_date: z.iso.date().nullish(),
      remittance_information: z.array(z.string()).nullish(),
      creditor: partySchema,
      debtor: partySchema,
    }),
  ),
  continuation_key: z.string().nullish(),
});

const balancesSchema = z.object({
  balances: z.array(
    z.object({
      balance_type: z.string(),
      balance_amount: z.object({
        amount: z.string().regex(/^-?\d+(?:\.\d+)?$/),
        currency: z.string(),
      }),
      reference_date: z.iso.date().nullish(),
    }),
  ),
});

function createToken({ applicationId, privateKey }: BankCredentials, now: Date): string {
  const encode = (part: object) => Buffer.from(JSON.stringify(part)).toString("base64url");
  const iat = Math.floor(now.getTime() / 1000);
  const header = encode({ typ: "JWT", alg: "RS256", kid: applicationId });
  const body = encode({
    iss: "enablebanking.com",
    aud: "api.enablebanking.com",
    iat,
    exp: iat + TOKEN_SECONDS,
  });
  const data = `${header}.${body}`;
  return `${data}.${sign("RSA-SHA256", Buffer.from(data), privateKey).toString("base64url")}`;
}

function parseAnswer<T>(schema: z.ZodType<T>, text: string): T | null {
  try {
    return schema.parse(JSON.parse(text));
  } catch {
    return null;
  }
}

function reasonOf(status: number, text: string): BankSourceReason {
  const known = REASON_OF_CODE.get(parseAnswer(errorSchema, text)?.error);
  if (known !== undefined) return known;
  return status === 401 || status === 403 ? "credentialsRefused" : "bankUnavailable";
}

function toTransaction(
  row: z.infer<typeof transactionsSchema>["transactions"][number],
): BankTransaction {
  const isCredit = row.credit_debit_indicator === "CRDT";
  return {
    bookingDate: row.booking_date ?? null,
    amountText: row.transaction_amount.amount,
    currency: row.transaction_amount.currency,
    direction: isCredit ? "credit" : "debit",
    isBooked: row.status === "BOOK",
    // Never `transaction_id`: it changes from one fetch to the next.
    reference: row.entry_reference ?? null,
    labels: row.remittance_information ?? [],
    counterparty: (isCredit ? row.debtor : row.creditor)?.name ?? null,
  };
}

/** The only code that talks to Enable Banking (ADR-034). It sends no `Psu-*` header. */
export function createEnableBankingSource({
  credentials,
  now,
}: {
  credentials: BankCredentials;
  now: () => Date;
}): BankSource {
  async function send(method: string, path: string, body?: object): Promise<string> {
    const token = createToken(credentials, now());
    let response: Response;
    let text: string;
    try {
      response = await fetch(`${API_URL}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          accept: "application/json",
          "user-agent": "demain",
          ...(body && { "content-type": "application/json" }),
        },
        body: body && JSON.stringify(body),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      text = await response.text();
    } catch {
      throw new BankSourceError("unreachable");
    }
    if (!response.ok) throw new BankSourceError(reasonOf(response.status, text));
    return text;
  }

  async function request<T>(
    schema: z.ZodType<T>,
    method: string,
    path: string,
    body?: object,
  ): Promise<T> {
    const answer = parseAnswer(schema, await send(method, path, body));
    if (answer === null) throw new BankSourceError("invalidAnswer");
    return answer;
  }

  return {
    async getApplication() {
      const answer = await request(applicationSchema, "GET", "/application");
      return {
        isProduction: answer.environment === "PRODUCTION",
        isActive: answer.active,
        redirectUrls: answer.redirect_urls,
      };
    },

    async findBank({ aspspName, country }) {
      const query = new URLSearchParams({ country, psu_type: "personal", service: "AIS" });
      const { aspsps } = await request(banksSchema, "GET", `/aspsps?${query}`);
      const found = aspsps.find((bank) => bank.name === aspspName && bank.country === country);
      if (found === undefined) return null;
      return {
        maximumConsentSeconds: found.maximum_consent_validity,
        requiredHeaders: found.required_psu_headers ?? [],
        isBeta: found.beta,
      };
    },

    async startAuthorization({ bank, validUntil, state, redirectUrl, language }) {
      const { url } = await request(startSchema, "POST", "/auth", {
        access: { valid_until: validUntil.toISOString(), balances: true, transactions: true },
        aspsp: { name: bank.aspspName, country: bank.country },
        state,
        redirect_url: redirectUrl,
        psu_type: "personal",
        language,
      });
      return url;
    },

    async openSession(code) {
      const answer = await request(sessionSchema, "POST", "/sessions", { code });
      return {
        sessionId: answer.session_id,
        validUntil: answer.access.valid_until,
        accounts: answer.accounts.map((account) => ({
          identificationHash: account.identification_hash,
          uid: account.uid ?? null,
          iban: account.account_id?.iban ?? null,
          label: account.product ?? account.details ?? null,
          // ISO 4217 code for "no currency".
          currency: account.currency === "XXX" ? null : (account.currency ?? null),
        })),
      };
    },

    async closeSession(sessionId) {
      await send("DELETE", `/sessions/${encodeURIComponent(sessionId)}`);
    },

    async fetchTransactions(uid, { from, isOld }) {
      const query = new URLSearchParams({ date_from: from, ...(isOld && { strategy: "longest" }) });
      const path = `/accounts/${encodeURIComponent(uid)}/transactions`;
      const transactions: BankTransaction[] = [];
      const seenKeys = new Set<string>();
      for (let page = 1; page <= MAX_PAGES; page++) {
        const answer = await request(transactionsSchema, "GET", `${path}?${query}`);
        for (const row of answer.transactions) transactions.push(toTransaction(row));
        const key = answer.continuation_key ?? null;
        if (key === null) return transactions;
        if (seenKeys.has(key)) break;
        seenKeys.add(key);
        query.set("continuation_key", key);
      }
      throw new BankSourceError("invalidAnswer");
    },

    async fetchBookedBalance(uid) {
      const path = `/accounts/${encodeURIComponent(uid)}/balances`;
      const { balances } = await request(balancesSchema, "GET", path);
      const booked =
        balances.find((balance) => balance.balance_type === "CLBD") ??
        balances.find((balance) => balance.balance_type === "ITBD");
      if (booked === undefined) return null;
      return {
        amountText: booked.balance_amount.amount,
        currency: booked.balance_amount.currency,
        date: booked.reference_date ?? null,
      };
    },
  };
}
