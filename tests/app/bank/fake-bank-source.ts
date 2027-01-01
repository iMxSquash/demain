import { vi } from "vitest";

import type { BankSession, BankSource } from "../../../src/domain/bank-source";

export const FAKE_BANK_URL = "https://tilisy.enablebanking.com/welcome?sessionid=1";

export const FAKE_SESSION: BankSession = {
  sessionId: "secret-session",
  validUntil: "2027-06-30T10:00:00Z",
  accounts: [
    {
      identificationHash: "hash-a",
      uid: "secret-uid",
      iban: "FR7612345678900001112223310",
      label: "Compte de particulier",
      currency: "EUR",
    },
  ],
};

/** A source where all goes well, for an application registered with this address. */
export function fakeBankSource(redirectUrl: string) {
  return {
    getApplication: vi.fn<BankSource["getApplication"]>(async () => ({
      isProduction: true,
      isActive: true,
      redirectUrls: [redirectUrl],
    })),
    findBank: vi.fn<BankSource["findBank"]>(async () => ({
      maximumConsentSeconds: 180 * 24 * 60 * 60,
      requiredHeaders: [],
      isBeta: true,
    })),
    startAuthorization: vi.fn<BankSource["startAuthorization"]>(async () => FAKE_BANK_URL),
    openSession: vi.fn<BankSource["openSession"]>(async () => FAKE_SESSION),
    closeSession: vi.fn<BankSource["closeSession"]>(async () => undefined),
    fetchTransactions: vi.fn<BankSource["fetchTransactions"]>(async () => []),
    fetchBookedBalance: vi.fn<BankSource["fetchBookedBalance"]>(async () => null),
  } satisfies BankSource;
}
