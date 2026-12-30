import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { identifyFileAction } from "../../../src/app/imports/identify-actions";
import { digestAccountNumber } from "../../../src/domain/import-digest";
import { MAX_IMPORT_FILE_BYTES } from "../../../src/app/imports/import-form-data";
import { type AppDatabase, migrateDatabase, openDatabase } from "../../../src/storage/database";
import { statementPdf } from "../../statement-pdf";
import { translateKey } from "../translate-key";

const holder = vi.hoisted(() => ({ requireSession: vi.fn(async () => undefined) }));

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));
vi.mock("../../../src/app/auth/session", () => ({ requireSession: holder.requireSession }));
vi.mock("../../../src/app/translator", () => ({ getTranslator: async () => translateKey }));

// Invented, like every number of the tests: the account part of the printed number identifies it.
const ACCOUNT_PART = "00044455566";
const NUMBER = `12345 67890 ${ACCOUNT_PART} 27`;
const PDF = statementPdf({
  title: "LIVRET A - en euros",
  number: NUMBER,
  opening: { date: "31/05/2026", amount: "0,00" },
  closing: { date: "30/06/2026", amount: "100,00" },
  rows: [{ date: "14/06/2026", label: "ACME", credit: "100,00" }],
});

function formOf(file?: File): FormData {
  const form = new FormData();
  if (file !== undefined) form.set("file", file);
  return form;
}
const upload = (bytes: BlobPart, name = "statement.pdf") => formOf(new File([bytes], name));

describe("identifyFileAction", () => {
  let dataDir: string;
  let db: AppDatabase;

  beforeEach(() => {
    holder.requireSession.mockClear();
    dataDir = mkdtempSync(path.join(tmpdir(), "demain-test-"));
    vi.stubEnv("DEMAIN_DATA_DIR", dataDir);
    db = openDatabase(dataDir);
    migrateDatabase(db);
  });

  afterEach(() => {
    db.$client.close();
    vi.unstubAllEnvs();
    rmSync(dataDir, { recursive: true, force: true });
  });

  it("refuses a call without a session, before it reads the file", async () => {
    holder.requireSession.mockRejectedValueOnce(new Error("redirect:/login"));

    await expect(identifyFileAction(upload(new Uint8Array(PDF)))).rejects.toThrow(
      "redirect:/login",
    );
  });

  it("gives the fingerprint and the title of a statement, never its number", async () => {
    const identified = await identifyFileAction(upload(new Uint8Array(PDF)));

    expect(identified).toEqual({
      fileName: "statement.pdf",
      status: "ready",
      message: "",
      account: {
        fingerprint: digestAccountNumber(ACCOUNT_PART),
        title: "LIVRET A",
      },
    });
    const answer = JSON.stringify(identified);
    expect(answer).not.toContain(NUMBER);
    expect(answer).not.toContain(ACCOUNT_PART);
  });

  it("gives no account for a file that writes none", async () => {
    const form = upload("Date;Label;Amount\n02/03/2026;SHOP;-12,50", "march.csv");

    expect(await identifyFileAction(form)).toEqual({
      fileName: "march.csv",
      status: "ready",
      message: "",
      account: null,
    });
  });

  it("says why a file cannot be read", async () => {
    const failed = async (form: FormData) => {
      const { status, message, account } = await identifyFileAction(form);
      return { status, message, account };
    };
    const tooLarge = new Uint8Array(MAX_IMPORT_FILE_BYTES + 1);
    const feeSummary = readFileSync(path.join(process.cwd(), "tests/fixtures/fee-summary.pdf"));

    expect(await failed(formOf())).toMatchObject({ status: "failed", message: "fileEmpty" });
    expect(await failed(upload(""))).toMatchObject({ status: "failed", message: "fileEmpty" });
    expect(await failed(upload(tooLarge))).toMatchObject({
      status: "failed",
      message: "fileTooLarge",
    });
    expect(await failed(upload(new Uint8Array(feeSummary)))).toEqual({
      status: "failed",
      message: "importPdfNoTable",
      account: null,
    });
  });

  it("answers an unexpected failure with a general message, and logs its detail", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const failure = new Error("interrupted");
    const file = new File(["x"], "march.csv");
    file.arrayBuffer = () => Promise.reject(failure);

    expect(await identifyFileAction(formOf(file))).toMatchObject({
      status: "failed",
      message: "importFailed",
    });
    expect(log).toHaveBeenCalledWith("Reading an uploaded statement failed", failure);
    log.mockRestore();
  });

  it("writes nothing", async () => {
    const dump = () => db.$client.serialize();
    const before = dump();

    await identifyFileAction(upload(new Uint8Array(PDF)));

    expect(dump().equals(before)).toBe(true);
  });
});
