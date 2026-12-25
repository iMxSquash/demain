import { hostname } from "node:os";

import { Installation, runDocker } from "./docker.ts";
import { watchRequests } from "./watch.ts";

// Node ignores the stop signal of Docker when it is the first process of a container.
process.on("SIGTERM", () => process.exit(0));

await watchRequests({
  dataDir: "/data",
  journalFile: "/var/lib/demain-updater/journal.json",
  // Docker names a container after the start of its id.
  installation: await Installation.find(runDocker, hostname()),
});
