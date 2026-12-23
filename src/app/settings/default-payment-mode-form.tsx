"use client";

import { useTranslations } from "next-intl";

import { ChoiceChips } from "../../components/choice-chips";
import { PAYMENT_MODES, type PaymentMode } from "../../domain/transaction";
import { SavedChoice } from "../saved-choice";
import { saveDefaultPaymentModeAction } from "./actions";

export function DefaultPaymentModeForm({ stored }: { stored: PaymentMode }) {
  const t = useTranslations("settings");
  const transactions = useTranslations("transactions");
  const options = PAYMENT_MODES.map((mode) => ({
    value: mode,
    label: transactions(`paymentModes.${mode}`),
  }));

  return (
    <SavedChoice stored={stored} save={saveDefaultPaymentModeAction}>
      {(chosen, choose) => (
        <ChoiceChips
          id="defaultPaymentMode"
          legend={t("defaultPaymentModeLegend")}
          name="paymentMode"
          value={chosen}
          onChange={choose}
          options={options}
          layout="row"
        />
      )}
    </SavedChoice>
  );
}
