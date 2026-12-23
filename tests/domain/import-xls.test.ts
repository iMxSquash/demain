import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { ImportParseError } from "../../src/domain/import-row";
import { looksLikeXls, readXls } from "../../src/domain/import-xls";

// Written with xlwt, not with the code under test.
const statement = new Uint8Array(
  readFileSync(path.join(import.meta.dirname, "../fixtures/statement.xls")),
);

/** A workbook of one shared text, repeated in the first column of every row. */
function repeatedText(length: number, rowCount: number): Uint8Array {
  const record = (type: number, data: readonly number[]) => [
    ...[type & 0xff, type >> 8, data.length & 0xff, data.length >> 8],
    ...data,
  ];
  const u32 = (value: number) => [0, 8, 16, 24].map((shift) => (value >>> shift) & 0xff);
  const strings = [...u32(rowCount), ...u32(1), length & 0xff, length >> 8, 0];
  const globals = [
    ...record(0xfc, [...strings, ...new Array<number>(length).fill(65)]),
    // The sheet starts after this record and the end of the globals.
    ...record(0x85, [...u32(4 + 11 + length + 4 + 9 + 4), 0, 0, 1, 0, 65]),
    ...record(0x0a, []),
  ];
  const rows = Array.from({ length: rowCount }, (_, row) =>
    record(0xfd, [row & 0xff, row >> 8, 0, 0, 0, 0, ...u32(0)]),
  );
  const stream = [...globals, ...rows.flat(), ...record(0x0a, [])];

  const sectorCount = Math.ceil(stream.length / 512);
  const file = new Uint8Array((sectorCount + 3) * 512);
  const view = new DataView(file.buffer);
  file.set(statement.subarray(0, 8));
  view.setUint16(30, 9, true);
  view.setUint16(32, 6, true);
  view.setUint32(48, 1, true);
  view.setUint32(56, 0, true);
  new Uint8Array(file.buffer, 76, 436).fill(0xff);
  view.setUint32(76, 0, true);
  // Sector 0 is the allocation table, sector 1 the directory, then the workbook.
  for (let sector = 1; sector < 128; sector += 1) {
    const isLast = sector === 1 || sector === sectorCount + 1;
    view.setUint32(512 + sector * 4, isLast ? 0xffff_fffe : sector + 1, true);
  }
  const entry = (index: number, name: string, type: number, first: number, size: number) => {
    const at = 1024 + index * 128;
    [...name].forEach((letter, position) =>
      view.setUint16(at + position * 2, letter.charCodeAt(0), true),
    );
    view.setUint16(at + 64, (name.length + 1) * 2, true);
    view.setUint8(at + 66, type);
    view.setUint32(at + 116, first, true);
    view.setUint32(at + 120, size, true);
  };
  entry(0, "Root Entry", 5, 0xffff_fffe, 0);
  entry(1, "Workbook", 2, 2, stream.length);
  file.set(stream, 1536);
  return file;
}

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

  it("refuses a small file whose repeated text would fill the memory", () => {
    expect(readXls(repeatedText(8_000, 3))).toHaveLength(3);
    expect(() => readXls(repeatedText(8_000, 2_000))).toThrow(ImportParseError);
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
