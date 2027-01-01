import { requireRequest } from "./require-request";

/** Sends an anonymous visitor the proxy let through to the login page, on a page that awaits nothing. */
export async function SessionCheck() {
  await requireRequest();
  return null;
}
