import { setTimeout as sleep } from "node:timers/promises";

import { HEARTBEAT_MS } from "../src/domain/update-protocol.ts";
import { Updater, type UpdaterOptions } from "./updater.ts";

const REQUEST_POLL_MS = 2_000;

export function log(message: string, error?: unknown): void {
  console.log(new Date().toISOString(), message, ...(error === undefined ? [] : [error]));
}

/** Finishes what was cut short, then waits for requests until the process is stopped. */
export async function watchRequests(options: Omit<UpdaterOptions, "log">): Promise<never> {
  const updater = new Updater({ ...options, log });
  setInterval(() => updater.signal(), HEARTBEAT_MS);
  await updater.recover();
  log("Waiting for a request");
  for (;;) {
    await updater.runPendingRequest();
    await sleep(REQUEST_POLL_MS);
  }
}
