// Preloaded in the server of the e2e run (NODE_OPTIONS in playwright.config.ts): it answers in place
// of Enable Banking, so that no spec ever calls the real one. Each call adds a line to a log.
import { appendFileSync, readFileSync } from "node:fs";
import path from "node:path";

const API_ORIGIN = "https://api.enablebanking.com";
const realFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.origin !== API_ORIGIN) return realFetch(input, init);
  const directory = process.env.DEMAIN_DATA_DIR;
  appendFileSync(path.join(directory, "fake-enable-banking.log"), `${url.pathname}\n`);
  const { status, body } = JSON.parse(
    readFileSync(path.join(directory, "fake-enable-banking.json"), "utf8"),
  );
  return Response.json(body, { status });
};
