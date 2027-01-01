import type { useTranslations } from "next-intl";

/** What a bank account is called, and the same with the last characters of its number. */
export function nameBankAccount(
  t: ReturnType<typeof useTranslations<"bank.accounts">>,
  { label, lastDigits }: { label: string | null; lastDigits: string | null },
): { name: string; title: string } {
  const name = label ?? t("unnamed");
  return {
    name,
    title: lastDigits === null ? name : t("numbered", { name, digits: lastDigits }),
  };
}
