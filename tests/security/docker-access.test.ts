import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { readSourceFiles } from "../source-files";

const withoutComments = (file: string) => readFileSync(file, "utf8").replace(/^\s*#.*$/gm, "");

// ADR-029: the Docker socket is root on the server. Only the optional updater gets it.
describe("Docker access", () => {
  const services = withoutComments("compose.yaml").split(/^volumes:/m)[0]!;
  const [app, updater] = services.split(/^ {2}updater:/m) as [string, string];

  it("gives the socket to the updater only, which is off by default and publishes no port", () => {
    expect(app).toMatch(/^ {2}demain:/m);
    expect(app).not.toMatch(/docker\.sock|privileged/);
    expect(updater).toContain("/var/run/docker.sock:/var/run/docker.sock");
    expect(updater).toContain("profiles: [updater]");
    expect(updater).toContain("network_mode: none");
    expect(services).not.toMatch(/^\s*ports:/m);
  });

  it("puts no Docker CLI in the image of the app, nor the updater", () => {
    const image = withoutComments("Dockerfile")
      .split(/^FROM /m)
      .at(-1)!;

    expect(withoutComments("Dockerfile")).not.toMatch(/FROM docker|docker\.sock|docker-cli/);
    expect(image).not.toMatch(/apt-get|\/app\/updater/);
  });

  it("keeps the source of the app away from Docker and from other programs", () => {
    const offenders = readSourceFiles("src").flatMap(({ relative, codeLines }) =>
      codeLines
        .filter(({ text }) => /child_process|docker\.sock/.test(text))
        .map(({ line }) => `${relative}:${line}`),
    );

    expect(offenders).toEqual([]);
  });

  it("copies into the updater image every module it imports, and no package", () => {
    const image = withoutComments("updater/Dockerfile");
    const files = [
      ...readSourceFiles("updater"),
      ...readSourceFiles("src").filter(({ relative }) => image.includes(relative)),
    ];
    const imports = files.flatMap(({ relative, text }) =>
      [...text.matchAll(/^(?:import|export|\}) .*from "([^"]+)"/gm)].map(([, from]) =>
        from!.startsWith(".") ? path.posix.join(path.posix.dirname(relative), from!) : from!,
      ),
    );

    expect(imports.filter((from) => !/^(?:node:|(?:src|updater)\/.+\.ts$)/.test(from))).toEqual([]);
    expect(image).toContain("COPY updater/*.ts ");
    for (const from of imports.filter((name) => name.startsWith("src/"))) {
      expect(image).toContain(from);
    }
  });
});
