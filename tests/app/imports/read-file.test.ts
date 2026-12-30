import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { readImportFile } from "../../../src/app/imports/read-file";
import { ImportParseError } from "../../../src/domain/import-row";

// Synthetic files: every name, figure and number in them is invented.
function fixture(name: string): ArrayBuffer {
  const bytes = readFileSync(path.join(__dirname, "../../fixtures", name));
  return new Uint8Array(bytes).buffer;
}

const bytesOf = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer as ArrayBuffer;

async function refusalOf(buffer: ArrayBuffer): Promise<string> {
  try {
    await readImportFile(buffer);
  } catch (error) {
    if (error instanceof ImportParseError) return error.ref.key;
    throw error;
  }
  return "read";
}

/** A document of blank pages. Its cross-reference table is left out: the reader rebuilds it. */
function blankPdf(pageCount: number): ArrayBuffer {
  const pages = Array.from({ length: pageCount }, (_, index) => index + 3);
  return bytesOf(
    [
      "%PDF-1.7",
      "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
      `2 0 obj << /Type /Pages /Count ${pageCount} /Kids [${pages.map((page) => `${page} 0 R`).join(" ")}] >> endobj`,
      ...pages.map(
        (page) => `${page} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] >> endobj`,
      ),
      "trailer << /Root 1 0 R >>",
      "%%EOF",
    ].join("\n"),
  );
}

describe("readImportFile", () => {
  it("gives what a PDF prints above its table, and nothing for another format", async () => {
    const pdf = await readImportFile(fixture("statement.pdf"));
    const csv = await readImportFile(bytesOf("Compte;00011122233\nDate;Label;Amount"));

    expect(pdf.heading).toContain("n° 00000 00000 00000000000 00");
    expect(pdf.heading.at(-1)).toBe("RELEVÉ DES OPÉRATIONS");
    expect(csv.heading).toEqual([]);
  });

  it("reads the movements of a PDF statement over its pages, and its two balances", async () => {
    const { format, text, balances } = await readImportFile(fixture("statement.pdf"));

    expect(format).toBe("pdf");
    expect(text.split("\n")).toEqual([
      "Date;Libellé;Débit;Crédit",
      "13/06/2026;CARTE X1234 12/06 GREEN GROCER;18,40;",
      "16/06/2026;000001 VIR PERM POUR: JANE DOE REF: 100000000003 MOTIF: rent share;90,00;",
      "18/06/2026;COTISATION MENSUELLE;3,50;",
      "20/06/2026;PRELEVEMENT EUROPEEN 1000000006 DE: TRANSIT ID: FR00ZZZ000000 MANDAT 0001;52,60;",
      "26/06/2026;VIR RECU 1000000000004 DE: ACME CORP MOTIF: SALAIRE 06;;1.300,00",
      "01/07/2026;CARTE X1234 30/06 BOOKSHOP 75,00 EUR PAYS-BAS COMMERCE ELECTRONIQUE;75,00;",
    ]);
    expect(balances).toEqual({
      opening: { date: "11/06/2026", amount: "512,35" },
      closing: { date: "10/07/2026", amount: "1.572,85" },
    });
  });

  it("reads an Excel 97 workbook as the table of its first sheet", async () => {
    const { format, text } = await readImportFile(fixture("statement.xls"));

    expect(format).toBe("xls");
    expect(text.split("\n")[2]).toBe(
      "Date de l'opération;Libellé;Détail de l'écriture;Montant de l'opération;Devise",
    );
    expect(text.split("\n")[6]).toBe("2026-06-02;COTISATION MENSUEL;COTISATION MENSUELLE;-3;EUR");
  });

  it("tells OFX from CSV by the content", async () => {
    expect((await readImportFile(bytesOf("OFXHEADER:100\n<OFX></OFX>"))).format).toBe("ofx");
    expect((await readImportFile(bytesOf("Date;Label;Amount"))).format).toBe("csv");
  });

  it("says what is wrong with a file it cannot read as a statement", async () => {
    expect(await refusalOf(fixture("fee-summary.pdf"))).toBe("importPdfNoTable");
    expect(await refusalOf(fixture("scanned.pdf"))).toBe("importPdfNoText");
    expect(await refusalOf(bytesOf("%PDF-1.7\nnot really"))).toBe("importPdfUnreadable");
    expect(await refusalOf(bytesOf("PK\u0003\u0004 a workbook"))).toBe("importXlsxUnsupported");
  });

  it("refuses a PDF with too many pages instead of reading part of it", async () => {
    expect(await refusalOf(blankPdf(100))).toBe("importPdfNoText");
    expect(await refusalOf(blankPdf(101))).toBe("importPdfTooLong");
  });
});
