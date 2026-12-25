import { beforeEach, describe, expect, it, vi } from "vitest";

import { type Docker, DockerInstallation } from "../../updater/docker";

vi.mock("node:timers/promises", () => ({ setTimeout: async () => undefined }));

const IMAGE_VERSION = "org.opencontainers.image.version";

describe("commands of the updater", () => {
  let calls: string[];
  let containers: string[];
  let labels: Record<string, string>;
  let app: {
    Image: string;
    RestartCount: number;
    State: { Status: string; Health?: { Status: string } };
    Config: { Image: string; Labels: Record<string, string> | null };
  };
  const Mounts = [
    { Source: "/var/lib/docker/volumes/data", Destination: "/data" },
    { Source: "/run/user/1000/docker.sock", Destination: "/var/run/docker.sock" },
  ];

  const docker: Docker = async (args) => {
    calls.push(args.join(" "));
    if (args[0] === "ps") return containers.join("\n");
    if (args[0] === "container" && args[2] === "self") {
      return JSON.stringify([
        { ...app, Image: "updater-image", Config: { Labels: labels }, Mounts },
      ]);
    }
    if (args[0] === "container") return JSON.stringify([app]);
    return args[0] === "image" ? "new" : "";
  };
  const find = () => DockerInstallation.find(docker, "self");
  const check = async (version = "0.2.0") => (await find()).check(version);

  beforeEach(() => {
    calls = [];
    containers = ["app"];
    labels = {
      "com.docker.compose.project": "budget",
      "com.docker.compose.project.working_dir": "/srv/demain",
      "com.docker.compose.project.config_files": "/srv/demain/compose.yaml,/etc/demain.yaml",
      "com.docker.compose.project.environment_file": "/srv/demain/.env",
    };
    app = {
      Image: "old",
      RestartCount: 0,
      State: { Status: "running", Health: { Status: "healthy" } },
      Config: { Image: "ghcr.io/x/demain:latest", Labels: { [IMAGE_VERSION]: "0.1.0" } },
    };
  });

  it("accepts the published image under latest, whatever its registry", async () => {
    expect(await check()).toEqual({ repository: "ghcr.io/x/demain", previousImage: "old" });
    app.Config.Image = "localhost:5000/demain";
    expect(await check()).toEqual({ repository: "localhost:5000/demain", previousImage: "old" });
    // Built by hand: no version to compare.
    app.Config.Labels = null;
    await expect(check()).resolves.toBeDefined();
  });

  it.each<[string, () => unknown, RegExp]>([
    ["a fixed version", () => (app.Config.Image = "ghcr.io/x/demain:0.1"), /latest/],
    ["a digest", () => (app.Config.Image = "ghcr.io/x/demain@sha256:ab"), /latest/],
    ["no health check", () => delete app.State.Health, /health check/],
    ["no container", () => (containers = []), /one container/],
    ["two containers", () => (containers = ["app", "other"]), /one container/],
    ["the installed version", () => (app.Config.Labels = { [IMAGE_VERSION]: "0.2.0" }), /newer/],
    ["a newer version", () => (app.Config.Labels = { [IMAGE_VERSION]: "0.3.0" }), /newer/],
    ["a container Compose did not start", () => (labels = {}), /Compose/],
  ])("refuses %s", async (_, change, message) => {
    change();

    await expect(check()).rejects.toThrow(message);
    expect(calls.some((call) => /^(pull|tag|stop|run)/.test(call))).toBe(false);
  });

  it("recreates only the demain service, with the files of the owner read-only", async () => {
    app.Image = "new";

    await (await find()).start("ghcr.io/x/demain", "new");

    expect(calls[1]).toBe("tag new ghcr.io/x/demain:latest");
    expect(calls[2]).toBe(
      "run --rm --pull never --network none" +
        " --mount type=bind,source=/run/user/1000/docker.sock,target=/var/run/docker.sock" +
        " --mount type=bind,source=/srv/demain,target=/srv/demain,readonly" +
        " --mount type=bind,source=/etc/demain.yaml,target=/etc/demain.yaml,readonly" +
        " --workdir /srv/demain --entrypoint docker updater-image compose --project-name budget" +
        " --project-directory /srv/demain --file /srv/demain/compose.yaml --file /etc/demain.yaml" +
        " --env-file /srv/demain/.env up --detach --no-deps --no-build --pull never demain",
    );
  });

  it("waits for the health check", async () => {
    app.State.Health = { Status: "starting" };
    let polls = 0;
    const starting: Docker = async (args) => {
      if (args[2] === "app" && ++polls === 3) app.State.Health = { Status: "healthy" };
      return docker(args);
    };

    await (await DockerInstallation.find(starting, "self")).start("ghcr.io/x/demain", "old");

    expect(polls).toBe(3);
  });

  it.each<[string, () => unknown, RegExp]>([
    ["unhealthy", () => (app.State.Health = { Status: "unhealthy" }), /unhealthy/],
    ["stopped", () => (app.State = { Status: "exited" }), /exited/],
    ["another image", () => (app.Image = "other"), /another image/],
    ["gone", () => (containers = []), /gone/],
    [
      "restarting in a loop",
      () => Object.assign(app, { RestartCount: 3, State: { Status: "restarting" } }),
      /restarting/,
    ],
  ])("fails on a container that is %s", async (_, change, message) => {
    change();

    await expect((await find()).start("ghcr.io/x/demain", "old")).rejects.toThrow(message);
  });

  it("pulls the exact version, and stops the containers of the service", async () => {
    const installation = await find();

    expect(await installation.pull("ghcr.io/x/demain", "0.2.0")).toBe("new");
    await installation.keepPrevious("ghcr.io/x/demain", "old");
    await installation.stop();
    containers = [];
    await installation.stop();

    expect(calls).toContain("pull --quiet ghcr.io/x/demain:0.2.0");
    expect(calls).toContain("tag old ghcr.io/x/demain:before-update");
    expect(calls.filter((call) => call.startsWith("stop"))).toEqual(["stop app"]);
  });
});
