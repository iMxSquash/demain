import { connection } from "next/server";

import { parseEnv } from "../../storage/env";
import { isDatabaseReadable } from "../../storage/health";

/** Public, for the Docker health check: a status and nothing else. */
export async function GET(): Promise<Response> {
  // Without it, Next.js would run the check once, at build time.
  await connection();
  const readable = isDatabaseReadable(parseEnv(process.env).DEMAIN_DATA_DIR);
  return Response.json(
    { status: readable ? "ok" : "error" },
    { status: readable ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
