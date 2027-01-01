import { redirect } from "next/navigation";

import { requireSession } from "../../auth/session";
import { completeBankConnection } from "../complete-connection";

/** Where the bank sends the user back. */
export async function GET(request: Request): Promise<never> {
  await requireSession();
  redirect(await completeBankConnection(new URL(request.url).searchParams));
}
