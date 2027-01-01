export type SetupCheck =
  | { status: "ready" }
  | { status: "todo"; problem: "redirectMissing" | "inactive" }
  | {
      status: "refused";
      problem: "keyInvalid" | "idInvalid" | "sandbox" | "credentialsRefused" | "unreachable";
    };

export type SetupProblem = Exclude<SetupCheck, { status: "ready" }>["problem"];

export const SETUP_CHECK_KEYS = ["accepted", "production", "address"] as const;
type SetupCheckKey = (typeof SETUP_CHECK_KEYS)[number];

const FAILED_CHECK: Record<SetupProblem, SetupCheckKey | null> = {
  keyInvalid: "accepted",
  idInvalid: "accepted",
  credentialsRefused: "accepted",
  sandbox: "production",
  redirectMissing: "address",
  inactive: null,
  // Nothing was checked.
  unreachable: null,
};

export type SetupCheckOutcome = "passed" | "failed" | "unknown";

/** The outcome of each check of step 3, in order: what comes after a failed one is not known. */
export function outcomesOf(
  check: SetupCheck,
): { key: SetupCheckKey; outcome: SetupCheckOutcome }[] {
  const problem = check.status === "ready" ? null : check.problem;
  const failed = problem && FAILED_CHECK[problem];
  const failedIndex =
    problem === "unreachable" ? -1 : failed ? SETUP_CHECK_KEYS.indexOf(failed) : Infinity;
  return SETUP_CHECK_KEYS.map((key, index) => ({
    key,
    outcome: index < failedIndex ? "passed" : key === failed ? "failed" : "unknown",
  }));
}

/** The file is accepted and the address is registered: what remains is to link an account. */
export function isApplicationReady(check: SetupCheck): boolean {
  return check.status === "ready" || (check.status === "todo" && check.problem === "inactive");
}
