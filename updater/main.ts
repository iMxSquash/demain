import { hostname } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";

import { HEARTBEAT_MS } from "../src/domain/update-protocol.ts";
import { Installation, runDocker } from "./docker.ts";
import { Updater } from "./updater.ts";

const REQUEST_POLL_MS = 2_000;

// Node ignores the stop signal of Docker when it is the first process of a container.
process.on("SIGTERM", () => process.exit(0));

function log(message: string, error?: unknown): void {
  console.log(new Date().toISOString(), message, ...(error === undefined ? [] : [error]));
}

const updater = new Updater({
  dataDir: "/data",
  journalFile: "/var/lib/demain-updater/journal.json",
  // Docker names a container after the start of its id.
  installation: await Installation.find(runDocker, hostname()),
  log,
});

setInterval(() => updater.signal(), HEARTBEAT_MS);
await updater.recover();
log("Waiting for a request");
for (;;) {
  await updater.runPendingRequest();
  await sleep(REQUEST_POLL_MS);
}
