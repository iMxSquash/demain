import { execFile } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";

import { isNewerVersion, isVersion } from "../src/domain/app-version.ts";

/** Runs `docker` with these arguments, without a shell, and returns what it printed. */
export type Docker = (args: string[], timeoutMs?: number) => Promise<string>;

const SERVICE = "demain";
const SOCKET = "/var/run/docker.sock";
const COMPOSE = "com.docker.compose";
const LATEST = "latest";
const PREVIOUS_TAG = "before-update";

const COMMAND_TIMEOUT_MS = 5 * 60_000;
const PULL_TIMEOUT_MS = 30 * 60_000;
// The image is unhealthy after about three minutes: this only ends a wait nothing else ends.
const HEALTH_TIMEOUT_MS = 10 * 60_000;
const HEALTH_POLL_MS = 2_000;
const MAX_RESTARTS = 3;

const execute = promisify(execFile);

export const runDocker: Docker = async (args, timeoutMs = COMMAND_TIMEOUT_MS) => {
  const { stdout } = await execute("docker", args, {
    timeout: timeoutMs,
    maxBuffer: 16 * 1024 ** 2,
  });
  return stdout.trim();
};

interface Container {
  Image: string;
  RestartCount: number;
  State: { Status: string; Health?: { Status: string } };
  Config: { Image: string; Labels: Record<string, string> | null };
  Mounts: { Source: string; Destination: string }[];
}

async function inspectContainer(docker: Docker, id: string): Promise<Container> {
  const [container] = JSON.parse(await docker(["container", "inspect", id])) as Container[];
  if (container === undefined) throw new Error(`Container ${id} not found`);
  return container;
}

/**
 * Everything the updater does to Docker: a fixed list of commands on the `demain` service of its own
 * Compose project. Of the request, only the version gets here, once validated.
 */
export class Installation {
  // Fields written out: Node.js cannot run the parameter properties of TypeScript.
  private readonly docker: Docker;
  private readonly self: { image: string; socket: string };
  private readonly labels: Record<string, string>;

  private constructor(
    docker: Docker,
    self: { image: string; socket: string },
    labels: Record<string, string>,
  ) {
    this.docker = docker;
    this.self = self;
    this.labels = labels;
  }

  /** The project comes from the labels Compose put on the container the updater runs in. */
  static async find(docker: Docker, selfId: string): Promise<Installation> {
    const self = await inspectContainer(docker, selfId);
    const socket = self.Mounts.find(({ Destination }) => Destination === SOCKET)?.Source ?? SOCKET;
    return new Installation(docker, { image: self.Image, socket }, self.Config.Labels ?? {});
  }

  /** Throws when this updater cannot update the installation. Changes nothing. */
  async check(version: string): Promise<{ repository: string; previousImage: string }> {
    const [id, ...others] = await this.containers();
    if (id === undefined || others.length > 0) {
      throw new Error(`Expected one container for the service "${SERVICE}"`);
    }
    const { Image: previousImage, Config, State } = await inspectContainer(this.docker, id);
    const repository = Config.Image.replace(/:latest$/, "");
    if (/[:@]/.test(repository.slice(repository.lastIndexOf("/") + 1))) {
      throw new Error(`compose.yaml must ask for the tag "${LATEST}", not for ${Config.Image}`);
    }
    if (State.Health === undefined) {
      throw new Error("The container has no health check, so a failure could not be seen");
    }
    // An image built by hand has no version. A published one has, and an older version could bring
    // back a fixed vulnerability.
    const installed = Config.Labels?.["org.opencontainers.image.version"] ?? "";
    if (isVersion(installed) && !isNewerVersion(version, installed)) {
      throw new Error(`Version ${version} is not newer than ${installed}`);
    }
    await this.compose("config", "--quiet");
    return { repository, previousImage };
  }

  /** Returns the id of the image. The daemon downloads it: the updater itself has no network. */
  async pull(repository: string, version: string): Promise<string> {
    const reference = `${repository}:${version}`;
    await this.docker(["pull", "--quiet", reference], PULL_TIMEOUT_MS);
    return this.docker(["image", "inspect", "--format", "{{.Id}}", reference]);
  }

  /** One previous image is kept, so that the disk does not fill up with them. */
  async keepPrevious(repository: string, previousImage: string): Promise<void> {
    await this.removeTag(`${repository}:${PREVIOUS_TAG}`);
    await this.docker(["tag", previousImage, `${repository}:${PREVIOUS_TAG}`]);
  }

  /** Deletes the image too when nothing else names it, as after a failed update. */
  async removeTag(reference: string): Promise<void> {
    await this.docker(["rmi", reference]).catch(() => undefined);
  }

  /** Recreates the service, and only it, on this image. Throws unless it becomes healthy. */
  async start(repository: string, image: string): Promise<void> {
    await this.docker(["tag", image, `${repository}:${LATEST}`]);
    await this.compose("up", "--detach", "--no-deps", "--no-build", "--pull", "never", SERVICE);
    await this.waitUntilHealthy(image);
  }

  async stop(): Promise<void> {
    const ids = await this.containers();
    if (ids.length > 0) await this.docker(["stop", ...ids]);
  }

  private async containers(): Promise<string[]> {
    const filters = [
      `${COMPOSE}.project=${this.label("project")}`,
      `${COMPOSE}.service=${SERVICE}`,
      `${COMPOSE}.oneoff=False`,
    ].flatMap((label) => ["--filter", `label=${label}`]);
    const ids = await this.docker(["ps", "--all", "--quiet", "--no-trunc", ...filters]);
    return ids.split("\n").filter(Boolean);
  }

  private async waitUntilHealthy(image: string): Promise<void> {
    const deadline = Date.now() + HEALTH_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const [id] = await this.containers();
      if (id === undefined) throw new Error("The container is gone");
      const container = await inspectContainer(this.docker, id);
      const { Status, Health } = container.State;
      if (container.Image !== image) throw new Error("The container runs another image");
      if (Health?.Status === "healthy") return;
      if (Health?.Status === "unhealthy" || Status === "exited" || Status === "dead") {
        throw new Error(`The container is ${Health?.Status ?? Status}`);
      }
      if (container.RestartCount >= MAX_RESTARTS) throw new Error("The container keeps restarting");
      await sleep(HEALTH_POLL_MS);
    }
    throw new Error("The container was not healthy in time");
  }

  /**
   * Compose reads the files of the owner where they are on the host: a relative path in them must mean
   * the same thing. So it runs in a short-lived container that sees them at that path, read-only,
   * and the socket. Not the data: the files of the owner can be under a `/data` of the host.
   */
  private async compose(...command: string[]): Promise<void> {
    const directory = this.label("project.working_dir");
    const composeFiles = this.label("project.config_files").split(",");
    const envFiles = (this.labels[`${COMPOSE}.project.environment_file`] ?? "")
      .split(",")
      .filter(Boolean);
    const outside = [...composeFiles, ...envFiles].filter(
      (file) => !file.startsWith(`${directory}/`),
    );
    await this.docker([
      "run",
      "--rm",
      ...["--pull", "never"],
      ...["--network", "none"],
      ...["--mount", `type=bind,source=${this.self.socket},target=${SOCKET}`],
      ...[directory, ...new Set(outside)].flatMap((source) => [
        "--mount",
        `type=bind,source=${source},target=${source},readonly`,
      ]),
      ...["--workdir", directory],
      ...["--entrypoint", "docker"],
      this.self.image,
      "compose",
      ...["--project-name", this.label("project")],
      ...["--project-directory", directory],
      ...composeFiles.flatMap((file) => ["--file", file]),
      ...envFiles.flatMap((file) => ["--env-file", file]),
      ...command,
    ]);
  }

  private label(name: string): string {
    const value = this.labels[`${COMPOSE}.${name}`];
    if (!value) throw new Error(`The updater was not started by Compose: no label "${name}"`);
    return value;
  }
}
