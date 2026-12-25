import { isVersion } from "../src/domain/app-version.ts";
import { installVersion } from "./install-version.ts";
import { systemdOptions } from "./systemd.ts";
import { log } from "./watch.ts";

// Run by deploy/systemd/install.sh, with the update service stopped: they share the journal.
const [version = ""] = process.argv.slice(2);
if (!isVersion(version)) throw new Error("Expected a version, for example 1.2.3");
if (!(await installVersion({ ...systemdOptions(), log }, version))) process.exitCode = 1;
