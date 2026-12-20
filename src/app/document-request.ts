import { headers } from "next/headers";

/**
 * Whether the request loads a document, not a navigation of the app. Only a script replaces the
 * fallback of a `Suspense`, so a page puts what must work without one in a `noscript` there.
 */
export async function isDocumentRequest(): Promise<boolean> {
  return (await headers()).get("accept")?.includes("text/html") ?? false;
}
