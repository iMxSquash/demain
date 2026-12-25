import { systemdOptions } from "./systemd.ts";
import { watchRequests } from "./watch.ts";

await watchRequests(systemdOptions());
