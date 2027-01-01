export type SetupCheck =
  | { status: "ready" }
  | { status: "todo"; problem: "redirectMissing" | "inactive" }
  | {
      status: "refused";
      problem: "keyInvalid" | "idInvalid" | "sandbox" | "credentialsRefused" | "unreachable";
    };

const SETUP_CHECK_KEYS = ["accepted", "production", "address"] as const;

/** The check that each problem fails. The others are not about the file. */
const FAILED_CHECK = {
  keyInvalid: "accepted",
  idInvalid: "accepted",
  credentialsRefused: "accepted",
  sandbox: "production",
  redirectMissing: "address",
} as const;

/** The outcome of each check of step 3, in order: what comes after the failed one is not known. */
export function outcomesOf(problem: keyof typeof FAILED_CHECK) {
  const failedIndex = SETUP_CHECK_KEYS.indexOf(FAILED_CHECK[problem]);
  return SETUP_CHECK_KEYS.map((key, index) => ({
    key,
    outcome:
      index < failedIndex
        ? ("passed" as const)
        : index === failedIndex
          ? ("failed" as const)
          : ("unknown" as const),
  }));
}

/** The file is accepted and the address is registered: what remains is to link an account. */
export function isApplicationReady(check: SetupCheck): boolean {
  return check.status === "ready" || (check.status === "todo" && check.problem === "inactive");
}
