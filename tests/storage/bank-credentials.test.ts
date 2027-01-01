import { createPublicKey, generateKeyPairSync, type KeyObject } from "node:crypto";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  truncateSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { inspect } from "node:util";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  type BankCredentials,
  BankCredentialsError,
  type BankCredentialsProblem,
  deleteBankCredentials,
  parseBankCredentials,
  readBankCredentials,
  saveBankCredentials,
} from "../../src/storage/bank-credentials";
import { BANK_CREDENTIALS_FILE_NAME } from "../../src/storage/data-files";

const APPLICATION_ID = "3f2b8c1e-5d4a-4e6f-9a7b-0c1d2e3f4a5b";
const OTHER_ID = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";

const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const KEY_PEM = pemOf(privateKey);

function pemOf(key: KeyObject): string {
  return key.export({ type: "pkcs8", format: "pem" }).toString();
}

/** The body of the key, without the PEM header that every key shares. */
const KEY_BODY = KEY_PEM.split("\n")[1] ?? "";

describe("bank credentials", () => {
  let dataDir: string;
  let file: string;
  const credentials = (applicationId = APPLICATION_ID): BankCredentials => ({
    applicationId,
    privateKey,
  });

  beforeEach(() => {
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    file = path.join(dataDir, BANK_CREDENTIALS_FILE_NAME);
  });
  afterEach(() => {
    rmSync(dataDir, { recursive: true, force: true });
  });

  function expectRefusal(action: () => unknown, problem: BankCredentialsProblem): void {
    let error: unknown;
    try {
      action();
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(BankCredentialsError);
    expect(error).toMatchObject({ problem });
    expect((error as Error).cause).toBeUndefined();
    const shown = inspect(error);
    for (const secret of [dataDir, APPLICATION_ID, KEY_BODY, "not-a-uuid", "not a key"]) {
      expect(shown).not.toContain(secret);
    }
  }

  it("names the file enable-banking.json", () => {
    expect(BANK_CREDENTIALS_FILE_NAME).toBe("enable-banking.json");
  });

  describe("parsing", () => {
    it("accepts a UUID and an RSA key, and writes nothing", () => {
      const parsed = parseBankCredentials({
        applicationId: APPLICATION_ID,
        privateKeyPem: KEY_PEM,
      });

      expect(parsed.applicationId).toBe(APPLICATION_ID);
      expect(parsed.privateKey.equals(privateKey)).toBe(true);
      expect(readdirSync(dataDir)).toEqual([]);
    });

    it("refuses an id that is not a UUID", () => {
      expectRefusal(
        () => parseBankCredentials({ applicationId: "not-a-uuid", privateKeyPem: KEY_PEM }),
        "idInvalid",
      );
    });

    it("looks at the key first: the id of a wrong file does not matter", () => {
      expectRefusal(
        () => parseBankCredentials({ applicationId: "not-a-uuid", privateKeyPem: "not a key" }),
        "keyInvalid",
      );
    });

    it.each([
      ["a text", () => "not a key"],
      // Only the label tells a certificate from a key before its content is read.
      [
        "a PEM labelled as a certificate",
        () =>
          createPublicKey(privateKey)
            .export({ type: "spki", format: "pem" })
            .toString()
            .replaceAll("PUBLIC KEY", "CERTIFICATE"),
      ],
      ["an EC key", () => pemOf(generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey)],
      ["half a key", () => KEY_PEM.slice(0, KEY_PEM.length / 2)],
    ])("refuses %s as the key", (_name, pem) => {
      expectRefusal(
        () => parseBankCredentials({ applicationId: APPLICATION_ID, privateKeyPem: pem() }),
        "keyInvalid",
      );
    });
  });

  describe("reading", () => {
    it("gives null when nothing was saved", () => {
      expect(readBankCredentials(dataDir)).toBeNull();
    });

    it("refuses a file cut in half", () => {
      saveBankCredentials(dataDir, credentials());
      truncateSync(file, Math.floor(statSync(file).size / 2));

      expectRefusal(() => readBankCredentials(dataDir), "fileUnreadable");
    });

    it.each([
      ["another shape", { applicationId: APPLICATION_ID }],
      ["an invalid id", { applicationId: "not-a-uuid", privateKey: KEY_PEM }],
      ["an invalid key", { applicationId: APPLICATION_ID, privateKey: "not a key" }],
    ])("refuses a file with %s", (_name, content) => {
      writeFileSync(file, JSON.stringify(content));

      expectRefusal(() => readBankCredentials(dataDir), "fileUnreadable");
    });

    it("refuses what cannot be read as a file", () => {
      mkdirSync(file);

      expectRefusal(() => readBankCredentials(dataDir), "fileUnreadable");
    });
  });

  describe("saving", () => {
    it("is read back the same, from a file only its owner can read", () => {
      saveBankCredentials(dataDir, credentials());

      const read = readBankCredentials(dataDir);
      expect(read?.applicationId).toBe(APPLICATION_ID);
      expect(read?.privateKey.equals(privateKey)).toBe(true);
      expect(statSync(file).mode & 0o777).toBe(0o600);
      expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({
        applicationId: APPLICATION_ID,
        privateKey: KEY_PEM,
      });
      expect(readdirSync(dataDir)).toEqual([BANK_CREDENTIALS_FILE_NAME]);
    });

    it("replaces the previous file, and a partial one left by a crash", () => {
      saveBankCredentials(dataDir, credentials());
      writeFileSync(`${file}.partial`, "half", { mode: 0o644 });

      saveBankCredentials(dataDir, credentials(OTHER_ID));

      expect(readBankCredentials(dataDir)?.applicationId).toBe(OTHER_ID);
      expect(statSync(file).mode & 0o777).toBe(0o600);
      expect(readdirSync(dataDir)).toEqual([BANK_CREDENTIALS_FILE_NAME]);
    });

    it("keeps the previous file when it fails", () => {
      saveBankCredentials(dataDir, credentials());
      chmodSync(dataDir, 0o500);

      try {
        expect(() => saveBankCredentials(dataDir, credentials(OTHER_ID))).toThrow();
      } finally {
        chmodSync(dataDir, 0o700);
      }

      expect(readBankCredentials(dataDir)?.applicationId).toBe(APPLICATION_ID);
    });

    it("leaves no partial file with the key when the last step fails", () => {
      // A folder that cannot be emptied holds the final name.
      mkdirSync(path.join(file, "locked"), { recursive: true });
      writeFileSync(path.join(file, "locked", "content"), "");
      chmodSync(path.join(file, "locked"), 0o500);

      try {
        expect(() => saveBankCredentials(dataDir, credentials())).toThrow();
      } finally {
        chmodSync(path.join(file, "locked"), 0o700);
      }

      expect(readdirSync(dataDir)).toEqual([BANK_CREDENTIALS_FILE_NAME]);
    });
  });

  describe("deleting", () => {
    it("removes the file and a partial one, and works twice", () => {
      saveBankCredentials(dataDir, credentials());
      writeFileSync(`${file}.partial`, KEY_PEM);

      deleteBankCredentials(dataDir);
      expect(readdirSync(dataDir)).toEqual([]);

      deleteBankCredentials(dataDir);
      expect(readBankCredentials(dataDir)).toBeNull();
    });

    it.each([
      ["the file", "", ".partial"],
      ["the partial one", ".partial", ""],
    ])("removes the other one when %s cannot be", (_name, lockedSuffix, otherSuffix) => {
      const locked = file + lockedSuffix;
      mkdirSync(locked);
      writeFileSync(path.join(locked, "content"), "");
      chmodSync(locked, 0o500);
      writeFileSync(file + otherSuffix, KEY_PEM);

      try {
        expect(() => deleteBankCredentials(dataDir)).toThrow();
      } finally {
        chmodSync(locked, 0o700);
      }

      expect(readdirSync(dataDir)).toEqual([path.basename(locked)]);
    });
  });
});
