export interface SupportedBank {
  /** In our addresses and in the database: never change it. */
  key: string;
  name: string;
  initials: string;
  country: string;
  /** The exact name Enable Banking gives the bank. */
  aspspName: string;
}

export const SUPPORTED_BANKS: readonly SupportedBank[] = [
  {
    key: "societe-generale",
    name: "Société Générale",
    initials: "SG",
    country: "FR",
    aspspName: "Société Générale",
  },
];

export function findSupportedBank(key: string): SupportedBank | null {
  return SUPPORTED_BANKS.find((bank) => bank.key === key) ?? null;
}

/** The key itself for a bank that is not supported any more. */
export const bankNameOf = (key: string): string => findSupportedBank(key)?.name ?? key;
