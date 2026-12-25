import { describe, expect, it } from "vitest";

import { logsCommand, updateCommand } from "../../../src/app/updates/install-commands";

describe("commands to run on the server", () => {
  it("follows the kind of installation", () => {
    expect(updateCommand("docker", "0.2.0")).toBe("docker compose pull && docker compose up -d");
    expect(updateCommand("systemd", "0.2.0")).toBe(
      "sudo /opt/demain/current/deploy/systemd/install.sh 0.2.0",
    );
    expect(updateCommand("source", "0.2.0")).toBe(
      "git fetch --tags && git checkout v0.2.0 && npm ci && npm run build",
    );
  });

  it("names the logs of the app and of the updater", () => {
    expect(logsCommand("docker", "updater")).toBe("docker compose logs updater");
    expect(logsCommand("systemd", "demain")).toBe("journalctl -u demain");
    expect(logsCommand("systemd", "updater")).toBe("journalctl -u demain-updater");
  });
});
