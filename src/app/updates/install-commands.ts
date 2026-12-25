import type { InstallKind } from "../../storage/env";

/** What to run on the server to install this version by hand. */
export function updateCommand(install: InstallKind, version: string): string {
  switch (install) {
    case "docker":
      return "docker compose pull && docker compose up -d";
    case "systemd":
      return `sudo /opt/demain/current/deploy/systemd/install.sh ${version}`;
    case "source":
      return `git fetch --tags && git checkout v${version} && npm ci && npm run build`;
  }
}

/** What shows the logs of a service. Without Docker, only systemd has an updater. */
export function logsCommand(install: InstallKind, service: "demain" | "updater"): string {
  if (install === "docker") return `docker compose logs ${service}`;
  return `journalctl -u ${service === "updater" ? "demain-updater" : service}`;
}
