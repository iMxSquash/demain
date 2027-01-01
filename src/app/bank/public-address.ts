import { headers } from "next/headers";

const CALLBACK_PATH = "/bank/callback";
const LOCAL_NAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

export type CallbackAddress =
  | { kind: "https"; url: string }
  /** The browser cannot open the return page: the user pastes its address (#459). */
  | { kind: "localhost"; url: string }
  | { kind: "blocked" };

/** The address the bank sends the user back to: Enable Banking only accepts `https`. */
export function callbackAddressOf(
  forwardedProto: string | null,
  host: string | null,
): CallbackAddress {
  const isHttps = forwardedProto?.split(",")[0]?.trim() === "https";
  const origin = `${isHttps ? "https" : "http"}://${host ?? ""}`;
  if (!URL.canParse(origin)) return { kind: "blocked" };
  const { hostname, host: publicHost, port } = new URL(origin);
  if (isHttps) return { kind: "https", url: `https://${publicHost}${CALLBACK_PATH}` };
  if (!LOCAL_NAMES.has(hostname)) return { kind: "blocked" };
  // It will not open, but it carries the code.
  return {
    kind: "localhost",
    url: `https://localhost${port === "" ? "" : `:${port}`}${CALLBACK_PATH}`,
  };
}

/** The return address when the application has it, exactly as written. Null otherwise. */
export function registeredUrl(
  address: CallbackAddress,
  redirectUrls: readonly string[],
): string | null {
  return address.kind !== "blocked" && redirectUrls.includes(address.url) ? address.url : null;
}

/** A forged header is harmless: the result is only shown to the one who sent it. */
export async function readCallbackAddress(): Promise<CallbackAddress> {
  const received = await headers();
  return callbackAddressOf(received.get("x-forwarded-proto"), received.get("host"));
}
