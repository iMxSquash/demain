import { hostname } from "node:os";

import { DockerInstallation, runDocker } from "./docker.ts";
import { JOURNAL_FILE } from "./updater.ts";
import { watchRequests } from "./watch.ts";

// Node ignores the stop signal of Docker when it is the first process of a container.
process.on("SIGTERM", () => process.exit(0));

await watchRequests({
  dataDir: "/data",
  journalFile: JOURNAL_FILE,
  // Docker names a container after the start of its id.
  installation: await DockerInstallation.find(runDocker, hostname()),
});
