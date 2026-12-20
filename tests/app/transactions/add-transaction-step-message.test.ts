import { describe, expect, it } from "vitest";

import {
  stepErrorMessage,
  validateStep,
} from "../../../src/app/transactions/add-transaction-steps";
import en from "../../../messages/en.json";
import fr from "../../../messages/fr.json";

const CONTEXT = { locale: "fr", accounts: [{ id: 1, name: "Courant", currency: "EUR" }] };
const DRAFT = {
  kind: "expense",
  amount: "",
  label: "",
  categoryId: "",
  date: "2026-03-15",
  accountId: "1",
  destinationId: "",
};

describe("the message of a step error (DESIGN section 27, step error)", () => {
  it("asks for an amount above zero when Next is pressed with no amount", () => {
    const [error] = validateStep(1, DRAFT, CONTEXT);

    expect(error === undefined ? undefined : stepErrorMessage(error)).toEqual({
      key: "transactionAmountAboveZero",
    });
    expect(fr.feedback.transactionAmountAboveZero).toBe("Saisissez un montant supérieur à zéro.");
    expect(en.feedback.transactionAmountAboveZero).toBe("Enter an amount above zero.");
  });

  it("asks the same for a zero amount", () => {
    const [error] = validateStep(1, { ...DRAFT, amount: "0,00" }, CONTEXT);

    expect(error && stepErrorMessage(error)?.key).toBe("transactionAmountAboveZero");
  });

  it("keeps the other messages, such as the required label", () => {
    const [error] = validateStep(2, DRAFT, CONTEXT);

    expect(error && stepErrorMessage(error)).toEqual({ key: "transactionLabelRequired" });
  });
});
