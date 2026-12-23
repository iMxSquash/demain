import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { Suspense, type ComponentProps } from "react";

import { overflowTargetsOf } from "../../domain/overflow";
import { AddDialog, type AddDialogVariant } from "../add-dialog";
import { AccountForm } from "./account-form";
import { readAccounts } from "./accounts-data";
import { createAccountAction } from "./actions";
import { FormLoading } from "../form-loading";

const NEW_ACCOUNT_DEFAULTS = {
  name: "",
  kind: "checking",
  currency: "EUR",
  openingDate: "",
  openingBalance: "0",
  openingBalanceSide: "credit",
  depositCeiling: "",
  overflowAccountId: "",
};

/** "Add an account" and its dialog, for the accounts page and every page that needs an account first. */
export function AddAccount({ variant }: { variant?: AddDialogVariant }) {
  const t = useTranslations("accounts");

  return (
    <AddDialog label={t("addHeading")} variant={variant}>
      <NewAccount />
    </AddDialog>
  );
}

type NewAccountProps = Partial<Pick<ComponentProps<typeof AccountForm>, "action">>;

/** The add form with its data, without the dialog. */
export function NewAccount({ action = createAccountAction }: NewAccountProps) {
  return (
    <Suspense fallback={<FormLoading count={7} />}>
      <NewAccountForm action={action} />
    </Suspense>
  );
}

async function NewAccountForm({ action }: Required<NewAccountProps>) {
  const [t, { all }] = await Promise.all([getTranslations("accounts"), readAccounts()]);

  return (
    <AccountForm
      action={action}
      initialValues={NEW_ACCOUNT_DEFAULTS}
      overflowOptions={overflowTargetsOf(all.filter((account) => !account.archived))}
      submitLabel={t("addSubmit")}
    />
  );
}
