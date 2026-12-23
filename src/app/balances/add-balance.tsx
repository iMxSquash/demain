import { useTranslations } from "next-intl";
import { getTimeZone } from "next-intl/server";
import { Suspense, type ComponentProps } from "react";

import { todayIn } from "../../i18n/dates";
import { BalanceAssertionForm } from "../accounts/[id]/balances/balance-assertion-form";
import { AddDialog, type AddDialogVariant } from "../add-dialog";
import { FormLoading } from "../form-loading";

type FormProps = Omit<ComponentProps<typeof BalanceAssertionForm>, "initialValues">;

/** "Record a balance" and its dialog, for one account or with a choice among `accounts`. */
export function AddBalance({ variant, ...form }: FormProps & { variant?: AddDialogVariant }) {
  const t = useTranslations("balances");

  return (
    <AddDialog label={t("addHeading")} variant={variant}>
      <Suspense fallback={<FormLoading count={4} />}>
        <NewBalance {...form} />
      </Suspense>
    </AddDialog>
  );
}

async function NewBalance(form: FormProps) {
  const timeZone = await getTimeZone();

  return (
    <BalanceAssertionForm
      {...form}
      initialValues={{
        accountId: "",
        date: todayIn(timeZone, new Date()),
        amount: "",
        side: "credit",
        note: "",
      }}
    />
  );
}
