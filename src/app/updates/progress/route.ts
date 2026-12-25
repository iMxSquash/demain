import { APP_VERSION } from "../../../app-version";
import { hasCompleteSession } from "../../auth/session";
import { readUpdater } from "../update-status";

/**
 * What the Updates section asks for while an update runs. A route, not a server action: the page left
 * open belongs to the previous version, whose actions the new one does not know.
 */
export async function GET(): Promise<Response> {
  if (!(await hasCompleteSession())) return new Response(null, { status: 401 });
  return Response.json(
    { installed: APP_VERSION, updater: readUpdater() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
