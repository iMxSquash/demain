import { describe, expect, it, vi } from "vitest";

import { describeBankFailure } from "../../../src/app/bank/bank-feedback";
import { BankSourceError, type BankSourceReason } from "../../../src/domain/bank-source";
import { BankCredentialsError } from "../../../src/storage/bank-credentials";

describe("describeBankFailure", () => {
  it.each<[BankSourceReason, string]>([
    ["cancelled", "bankCancelled"],
    ["noAccount", "bankNoAccount"],
    ["redirectNotAllowed", "bankRedirectMissing"],
    ["credentialsRefused", "bankCredentialsRefused"],
    ["unreachable", "bankUnreachable"],
    ["rateLimited", "bankUnreachable"],
    ["codeRefused", "bankConnectionFailed"],
    ["consentEnded", "bankConnectionFailed"],
    ["bankUnavailable", "bankConnectionFailed"],
    ["actionRequired", "bankConnectionFailed"],
    ["invalidAnswer", "bankConnectionFailed"],
  ])("says %s with %s", (reason, key) => {
    expect(describeBankFailure(new BankSourceError(reason))).toEqual({ key });
  });

  it("asks for the file again when it cannot be used", () => {
    expect(describeBankFailure(new BankCredentialsError("fileUnreadable"))).toEqual({
      key: "bankCredentialsRefused",
    });
  });

  it("logs what is unexpected and stays general", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});

    expect(describeBankFailure(new Error("disk full"))).toEqual({ key: "bankConnectionFailed" });

    expect(logged).toHaveBeenCalledOnce();
    logged.mockRestore();
  });
});
