import { describe, expect, it } from "vitest";

import { EnvError, parseEnv } from "../../src/storage/env";

describe("parseEnv", () => {
  it("returns the data directory when it is provided", () => {
    const env = parseEnv({ DEMAIN_DATA_DIR: "/data" });

    expect(env.DEMAIN_DATA_DIR).toBe("/data");
  });

  it("rejects a missing data directory with a message naming the variable", () => {
    const parse = () => parseEnv({});

    expect(parse).toThrow(EnvError);
    expect(parse).toThrow(/DEMAIN_DATA_DIR/);
  });

  it("rejects an empty or blank data directory", () => {
    expect(() => parseEnv({ DEMAIN_DATA_DIR: "" })).toThrow(EnvError);
    expect(() => parseEnv({ DEMAIN_DATA_DIR: "   " })).toThrow(EnvError);
  });

  it("ignores variables it does not know", () => {
    const env = parseEnv({ DEMAIN_DATA_DIR: "/data", PATH: "/usr/bin" });

    expect(env).not.toHaveProperty("PATH");
  });

  describe("source URL", () => {
    const sourceUrl = (value?: string) =>
      parseEnv({ DEMAIN_DATA_DIR: "/data", DEMAIN_SOURCE_URL: value }).DEMAIN_SOURCE_URL;

    it.each([undefined, "", "  "])("is the official repository when it is %j", (value) => {
      expect(sourceUrl(value)).toBe("https://github.com/iMxSquash/demain");
    });

    it.each([
      ["https://git.example.org/me/demain", "https://git.example.org/me/demain"],
      ["http://localhost:3001/demain/", "http://localhost:3001/demain"],
    ])("accepts %s, without its final slash", (value, expected) => {
      expect(sourceUrl(value)).toBe(expected);
    });

    it.each(["javascript:alert(1)", "ftp://example.org/demain", "github.com/me/demain", "demain"])(
      "rejects %s, naming the variable",
      (value) => {
        expect(() => sourceUrl(value)).toThrow(EnvError);
        expect(() => sourceUrl(value)).toThrow(/DEMAIN_SOURCE_URL: must be an http\(s\) URL/);
      },
    );
  });

  describe("kind of installation", () => {
    const install = (value?: string) =>
      parseEnv({ DEMAIN_DATA_DIR: "/data", DEMAIN_INSTALL: value }).DEMAIN_INSTALL;

    it.each([undefined, "", "  "])("is Docker when it is %j", (value) => {
      expect(install(value)).toBe("docker");
    });

    it("accepts the known kinds and refuses another one, naming the variable", () => {
      expect(install("systemd")).toBe("systemd");
      expect(install("source")).toBe("source");
      expect(() => install("pm2")).toThrow(/DEMAIN_INSTALL: must be one of: docker, systemd/);
    });
  });

  describe("source URL parts", () => {
    it.each([
      "https://example.org/demain?tab=1",
      "https://example.org/demain#readme",
      "https://user@example.org/demain",
      "https://user:secret@example.org/demain",
    ])("rejects %s without printing it", (value) => {
      const parse = () => parseEnv({ DEMAIN_DATA_DIR: "/data", DEMAIN_SOURCE_URL: value });

      expect(parse).toThrow(/DEMAIN_SOURCE_URL: must have no query, fragment or credentials/);
      expect(parse).not.toThrow(value);
    });
  });

  describe("setup token", () => {
    const LONG_TOKEN = "t".repeat(32);

    it("is optional, an instance already set up does not need it", () => {
      expect(parseEnv({ DEMAIN_DATA_DIR: "/data" }).DEMAIN_SETUP_TOKEN).toBeUndefined();
    });

    it("is returned when it is long enough to resist guessing", () => {
      const env = parseEnv({ DEMAIN_DATA_DIR: "/data", DEMAIN_SETUP_TOKEN: LONG_TOKEN });

      expect(env.DEMAIN_SETUP_TOKEN).toBe(LONG_TOKEN);
    });

    it("rejects a token shorter than 32 characters, naming the variable", () => {
      const parse = () => parseEnv({ DEMAIN_DATA_DIR: "/data", DEMAIN_SETUP_TOKEN: "short" });

      expect(parse).toThrow(EnvError);
      expect(parse).toThrow(/DEMAIN_SETUP_TOKEN/);
    });

    it("treats an empty value as not set, as compose files often leave it blank", () => {
      const env = parseEnv({ DEMAIN_DATA_DIR: "/data", DEMAIN_SETUP_TOKEN: "" });

      expect(env.DEMAIN_SETUP_TOKEN).toBeUndefined();
    });
  });
});
