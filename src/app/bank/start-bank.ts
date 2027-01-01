import { unstable_rethrow } from "next/navigation";

import { startBankConnectionAction } from "./actions";

export type BankStartOutcome =
  /** The address to open in place of the page. */
  | { kind: "leave"; url: string }
  /** The address of the bank, to open beside the page: the return has to be pasted in it. */
  | { kind: "open"; url: string }
  /** No message when Demain itself did not answer. */
  | { kind: "failed"; message: string | null; setupStep: 3 | 4 | null };

export async function startBank(bankKey: string, isLocalhost: boolean): Promise<BankStartOutcome> {
  try {
    const start = await startBankConnectionAction(bankKey);
    if (start.status === "error") {
      return { kind: "failed", message: start.message, setupStep: start.setupStep ?? null };
    }
    // Without an application, the address is the one of our own assistant.
    const isBank = !start.url.startsWith("/");
    return { kind: isLocalhost && isBank ? "open" : "leave", url: start.url };
  } catch (error) {
    // The session ended: Next opens the login page.
    unstable_rethrow(error);
    console.error("Starting the connection to a bank failed", error);
    return { kind: "failed", message: null, setupStep: null };
  }
}
