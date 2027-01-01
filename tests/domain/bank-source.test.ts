import { describe, expect, it } from "vitest";

import { BankSourceError } from "../../src/domain/bank-source";

describe("BankSourceError", () => {
  it("says its reason and nothing else, with no cause", () => {
    const error = new BankSourceError("consentEnded");

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe("BankSourceError");
    expect(error.reason).toBe("consentEnded");
    expect(error.message).toBe("Bank source failed: consentEnded");
    expect("cause" in error).toBe(false);
  });
});
