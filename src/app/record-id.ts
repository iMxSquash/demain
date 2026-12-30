import { notFound } from "next/navigation";
import { connection } from "next/server";

import { requireSession } from "./auth/session";

/**
 * What every page of one record starts with: the session, then the id of the record, or 404 when it
 * is not a whole number. The id comes from the URL, which the shared App Shell cannot hold: call it
 * inside the `Suspense` of the page (ADR-023).
 */
export async function requireRecordId(params: Promise<{ id: string }>): Promise<number> {
  await requireSession();
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id)) notFound();
  // These pages read the database: they must run per request, never at build time.
  await connection();
  return id;
}
