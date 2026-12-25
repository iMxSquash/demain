import { isVersion } from "../src/domain/app-version.ts";
import { HEARTBEAT_MS } from "../src/domain/update-protocol.ts";
import { systemdOptions } from "./systemd.ts";
import { Updater } from "./updater.ts";
import { log } from "./watch.ts";

// Run by deploy/systemd/install.sh, with the update service stopped: they share the journal.
const [version = ""] = process.argv.slice(2);
if (!isVersion(version)) throw new Error("Expected a version, for example 1.2.3");

const options = systemdOptions();
const { installation } = options;

if (installation.installedVersion() === null) {
  log(`Installing ${version}, which takes a few minutes`);
  await installation.start("", await installation.pull("", version));
} else {
  const updater = new Updater({ ...options, log });
  setInterval(() => updater.signal(), HEARTBEAT_MS).unref();
  await updater.recover();
  // A restart is enough for the version already there, and applies a change of its unit.
  if (installation.installedVersion() === version) await installation.start("", version);
  else await updater.update(version);
}

if (installation.installedVersion() !== version) process.exitCode = 1;
