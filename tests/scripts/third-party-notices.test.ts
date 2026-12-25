import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { buildNotices, run } from "../../scripts/third-party-notices";

let root: string;
let packages: Record<string, object>;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "demain-test-"));
  packages = { "": { name: "demain" } };
  write("src/app/fonts/OFL-Outfit.txt", "Outfit font text\n");
  lock();
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function write(file: string, text: string) {
  const target = path.join(root, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, text);
}

function lock() {
  write("package-lock.json", JSON.stringify({ packages }));
}

/** Locks a package, and installs it when it comes with files. */
function add(name: string, locked: object, files?: Record<string, string>, manifest: object = {}) {
  const location = `node_modules/${name}`;
  packages[location] = { version: "1.0.0", ...locked };
  lock();
  if (!files) return;
  write(`${location}/package.json`, JSON.stringify({ name, version: "1.0.0", ...manifest }));
  for (const [file, text] of Object.entries(files)) write(`${location}/${file}`, text);
}

/** The titles of the listed components, in order. */
function titles(notices: string): string[] {
  return [...notices.matchAll(/^={80}\n(.+)\nLicence: /gm)].map((match) => match[1] ?? "");
}

describe("third-party notices", () => {
  it("lists the name, version, licence id and licence text of each production package", () => {
    add("lib", { license: "MIT" }, { "LICENSE.md": "MIT text of lib", "NOTICE.txt": "Notice" });
    add("tool", { license: "MIT", dev: true }, { LICENSE: "MIT text of tool" });

    const notices = buildNotices(root);

    expect(notices).toContain("lib 1.0.0\nLicence: MIT\n");
    expect(notices).toContain("MIT text of lib\n\nNotice\n");
    expect(notices).not.toContain("tool");
  });

  it("lists the Outfit font with its licence text", () => {
    expect(buildNotices(root)).toMatch(
      /Outfit \(font\)\nLicence: OFL-1\.1\n=+\n\nOutfit font text\n/,
    );
  });

  it("fails and names every package that has no known licence", () => {
    add("mystery", {}, { "index.js": "" });
    add("private", { license: "UNLICENSED" }, { LICENSE: "All rights reserved" });
    add("fine", { license: "MIT" }, { LICENSE: "MIT text" });

    expect(() => buildNotices(root)).toThrow(
      /for: mystery 1\.0\.0, private 1\.0\.0 \(UNLICENSED\)\.$/,
    );
  });

  it("fails when the text of a named licence is neither shipped nor known", () => {
    add("odd", { license: "MIT AND Odd-1.0" }, { "index.js": "" });

    expect(() => buildNotices(root)).toThrow("odd 1.0.0 (MIT AND Odd-1.0)");
  });

  it("accepts a package without a licence id that ships its licence", () => {
    add("lib", {}, { LICENSE: "Text of lib" });

    expect(buildNotices(root)).toContain("Licence: see the text below\n");
  });

  it("completes a package that ships no licence text with the standard one and its author", () => {
    add("lib", { license: "MIT" }, { "index.js": "" }, { author: "Ada <ada@example.org>" });

    expect(buildNotices(root)).toContain("Copyright (c) Ada\n\nPermission is hereby granted");
  });

  it("is sorted, whatever the order of the lockfile, and the same on each run", () => {
    add("zeta", { license: "MIT" }, { LICENSE: "z" });
    add("Beta", { license: "MIT" }, { LICENSE: "b" });
    add("alpha", { license: "MIT" }, { LICENSE: "a\r\n" });

    const notices = buildNotices(root);

    expect(titles(notices)).toEqual(["Outfit (font)", "Beta 1.0.0", "alpha 1.0.0", "zeta 1.0.0"]);
    expect(buildNotices(root)).toBe(notices);
    expect(notices).not.toContain("\r");
  });

  it("lists the binaries of the image, installed or not, and no other platform", () => {
    const binary = { license: "MIT", optional: true };
    add(
      "lib",
      { license: "MIT", optionalDependencies: { "lib-linux": "1.0.0", "lib-mac": "1.0.0" } },
      { LICENSE: "MIT text of lib" },
    );
    add("lib-linux", { ...binary, os: ["linux"], cpu: ["arm64"], libc: ["glibc"] });
    add("lib-musl", { ...binary, os: ["linux"], cpu: ["arm64"], libc: ["musl"] });
    add("lib-mac", { ...binary, os: ["darwin"], cpu: ["arm64"] }, { LICENSE: "Mac text" });
    const elsewhere = buildNotices(root);
    add(
      "lib-linux",
      { ...binary, os: ["linux"], cpu: ["arm64"], libc: ["glibc"] },
      { LICENSE: "Linux text" },
    );

    expect(titles(elsewhere)).toEqual(["Outfit (font)", "lib 1.0.0", "lib-linux 1.0.0"]);
    expect(elsewhere.match(/MIT text of lib/g)).toHaveLength(2);
    expect(buildNotices(root)).toBe(elsewhere);
  });

  it("gives a binary under another licence than its parent the standard texts", () => {
    add(
      "lib",
      { license: "Apache-2.0", optionalDependencies: { "lib-linux": "1.0.0" } },
      { LICENSE: "Text of lib" },
    );
    add("lib-linux", { license: "LGPL-3.0-or-later", optional: true, os: ["linux"] });

    const notices = buildNotices(root);

    expect(notices).toContain("GNU LESSER GENERAL PUBLIC LICENSE");
    expect(notices).toContain("GNU GENERAL PUBLIC LICENSE");
  });

  it("adds to the text of the parent the licences that only the binary has", () => {
    add(
      "lib",
      { license: "Apache-2.0", optionalDependencies: { "lib-linux": "1.0.0" } },
      { LICENSE: "Copyright of lib" },
    );
    add("lib-linux", { license: "Apache-2.0 AND MIT", optional: true, os: ["linux"] });

    expect(buildNotices(root)).toMatch(
      /lib-linux 1\.0\.0\n.+\n=+\n\nCopyright of lib\n\n.+\n\nPermission is hereby granted/,
    );
  });

  it("skips an optional package that is not installed and fails on a required one", () => {
    add("extra", { license: "MIT", optional: true });
    expect(titles(buildNotices(root))).toEqual(["Outfit (font)"]);

    add("lib", { license: "MIT" });
    expect(() => buildNotices(root)).toThrow("lib 1.0.0 is not installed");
  });

  it("fails when the installed version is not the locked one", () => {
    add("lib", { license: "MIT", version: "2.0.0" }, { LICENSE: "MIT text" });

    expect(() => buildNotices(root)).toThrow("lib 2.0.0 is installed as 1.0.0");
  });
});

describe("the check mode", () => {
  it("passes on the generated file, and fails without writing when it is missing or stale", () => {
    add("lib", { license: "MIT" }, { LICENSE: "MIT text" });
    expect(() => run(root, ["--check"])).toThrow("THIRD_PARTY_NOTICES is stale");

    run(root, []);
    const committed = readFileSync(path.join(root, "THIRD_PARTY_NOTICES"), "utf8");
    expect(() => run(root, ["--check"])).not.toThrow();

    add("new-lib", { license: "MIT" }, { LICENSE: "MIT text" });
    expect(() => run(root, ["--check"])).toThrow("THIRD_PARTY_NOTICES is stale");
    expect(readFileSync(path.join(root, "THIRD_PARTY_NOTICES"), "utf8")).toBe(committed);
  });
});

describe("the committed file", () => {
  it("covers the Phosphor icons and the Outfit font", () => {
    const notices = readFileSync("THIRD_PARTY_NOTICES", "utf8");

    expect(titles(notices)).toContain("Outfit (font)");
    expect(titles(notices).some((title) => title.startsWith("@phosphor-icons/react "))).toBe(true);
  });
});
