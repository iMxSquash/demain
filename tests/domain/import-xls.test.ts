import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { ImportParseError } from "../../src/domain/import-row";
import { looksLikeXls, readXls } from "../../src/domain/import-xls";

// Written with xlwt, not with the code under test.
const statement = new Uint8Array(
  readFileSync(path.join(import.meta.dirname, "../fixtures/statement.xls")),
);

describe("readXls", () => {
  it("reads the cells of the first sheet, dates as dates and amounts as written", () => {
    expect(readXls(statement)).toEqual([
      ["00000000000", "2026-06-01", "2026-06-30", "4", "2026-06-30", "1240.55"],
      [],
      [
        "Date de l'opération",
        "Libellé",
        "Détail de l'écriture",
        "Montant de l'opération",
        "Devise",
      ],
      [
        "2026-06-30",
        "CARTE X1234 29/06 ",
        "CARTE X1234 29/06 GREEN GROCER 4,25 EUR IRLANDE COMMERCE ELECTRONIQUE 100000000000011IOPD",
        "-4.25",
        "EUR",
      ],
      [
        "2026-06-18",
        "PRELEVEMENT EUROPE",
        "PRELEVEMENT EUROPEEN 1000000007 DE: TRANSIT ID: FR00ZZZ000000 MOTIF: PASS",
        "-18.75",
        "EUR",
      ],
      [
        "2026-06-05",
        "VIR RECU    100000",
        "VIR RECU    1000000001S DE: ACME CORP MOTIF: SALAIRE 06",
        "1500.25",
        "EUR",
      ],
      ["2026-06-02", "COTISATION MENSUEL", "COTISATION MENSUELLE", "-3", "EUR"],
    ]);
  });

  it("refuses a workbook cut short instead of reading part of it", () => {
    expect(() => readXls(statement.slice(0, 2_000))).toThrow(ImportParseError);
  });

  it("does not hang on a sector chain that loops", () => {
    const looping = statement.slice();
    const view = new DataView(looping.buffer);
    const fatOffset = 512 + view.getUint32(76, true) * 512;
    for (let sector = 0; sector < 128; sector += 1) {
      if (view.getUint32(fatOffset + sector * 4, true) < 0xffff_fffa) {
        view.setUint32(fatOffset + sector * 4, sector, true);
      }
    }
    expect(() => readXls(looping)).toThrow(ImportParseError);
  });

  it("refuses a cell placed after the last column of the format", () => {
    const hostile = statement.slice();
    const view = new DataView(hostile.buffer);
    // The number cell -3 of the last row: record 0x203 or 0x27e, then its row and its column.
    const cells = Array.from({ length: hostile.length - 8 }, (_, offset) => offset).filter(
      (offset) =>
        [0x203, 0x27e].includes(view.getUint16(offset, true)) &&
        [14, 10].includes(view.getUint16(offset + 2, true)) &&
        view.getUint16(offset + 4, true) === 6 &&
        view.getUint16(offset + 6, true) === 3,
    );
    expect(cells).toHaveLength(1);
    view.setUint16((cells[0] ?? 0) + 6, 0xffff, true);
    expect(() => readXls(hostile)).toThrow(ImportParseError);
  });
});

describe("looksLikeXls", () => {
  it("tells a workbook from a text file named .xls", () => {
    expect(looksLikeXls(statement)).toBe(true);
    expect(looksLikeXls(new TextEncoder().encode("Date\tLabel\tAmount"))).toBe(false);
  });
});
