import { HEARTBEAT_MS } from "../src/domain/update-protocol.ts";
import type { SystemdInstallation } from "./systemd.ts";
import { Updater, type UpdaterOptions } from "./updater.ts";

/** An installation or an update by hand. Returns whether this version is the one installed. */
export async function installVersion(
  options: UpdaterOptions & { installation: SystemdInstallation },
  version: string,
): Promise<boolean> {
  const { installation } = options;
  if (installation.installedVersion() === null) {
    await installation.start("", await installation.pull("", version));
  } else {
    const updater = new Updater(options);
    const heartbeat = setInterval(() => updater.signal(), HEARTBEAT_MS);
    try {
      await updater.recover();
      // A restart is enough for the version already there, and applies a change of its unit.
      if (installation.installedVersion() === version) await installation.start("", version);
      else await updater.update(version);
    } finally {
      clearInterval(heartbeat);
    }
  }
  return installation.installedVersion() === version;
}
