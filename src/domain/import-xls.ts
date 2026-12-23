/**
 * Reads the first sheet of an Excel 97-2003 workbook (.xls, BIFF8) as rows of texts, the shape the
 * CSV reader works on. Only the records that hold cell values are read: no formula is evaluated, no
 * macro or link is followed. Pure functions: no database, no clock.
 */

import { importParseError, ImportParseError } from "./import-row";

const SIGNATURE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
/** Sector numbers from this one on are markers (free, end of chain), not sectors. */
const FIRST_SECTOR_MARKER = 0xffff_fffa;
const HEADER_FAT_SECTORS = 109;
const DIRECTORY_ENTRY_SIZE = 128;
const ROOT_ENTRY = 5;
/** The format has no column after IV: a cell placed further would only fill the memory. */
const MAX_COLUMNS = 256;
/** Characters and cells of a sheet: one shared text repeated in every cell would fill the memory. */
const MAX_SHEET_SIZE = 10_000_000;

const RECORD = {
  formula: 0x06,
  endOfSheet: 0x0a,
  date1904: 0x22,
  password: 0x2f,
  continue: 0x3c,
  sheet: 0x85,
  multipleRk: 0xbd,
  cellFormat: 0xe0,
  sharedStrings: 0xfc,
  sharedLabel: 0xfd,
  number: 0x203,
  label: 0x204,
  rk: 0x27e,
  numberFormat: 0x41e,
} as const;

// The date formats Excel does not write in the file; the others come with their pattern.
const BUILT_IN_DATE_FORMATS: ReadonlySet<number> = new Set([14, 15, 16, 17, 22]);
const DAY_MS = 86_400_000;
// Excel counts 29 February 1900, which never existed: from March 1900 on, day 0 is 30 December 1899.
const EPOCH_1900 = Date.UTC(1899, 11, 30);
const EPOCH_1904 = Date.UTC(1904, 0, 1);
/** Excel keeps and shows 15 significant digits: the rest is noise of the binary number. */
const SIGNIFICANT_DIGITS = 15;

export function looksLikeXls(bytes: Uint8Array): boolean {
  return SIGNATURE.every((byte, index) => bytes[index] === byte);
}

const viewOf = (bytes: Uint8Array): DataView =>
  new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

function unreadable(reason: string): ImportParseError {
  return importParseError(`Unreadable workbook: ${reason}`, "importXlsUnreadable");
}

/** Joins the sectors of a chain; a chain that holds more than its source loops. */
function readChain(
  source: Uint8Array,
  table: readonly number[],
  first: number,
  sectorSize: number,
  offset: number,
): Uint8Array {
  const sectors: Uint8Array[] = [];
  for (let sector = first; sector < FIRST_SECTOR_MARKER; sector = table[sector] ?? Infinity) {
    const start = offset + sector * sectorSize;
    if (sectors.length * sectorSize >= source.length || start >= source.length) {
      throw unreadable("broken sector chain");
    }
    sectors.push(source.subarray(start, start + sectorSize));
  }
  const joined = new Uint8Array(sectors.length * sectorSize);
  sectors.forEach((bytes, index) => joined.set(bytes, index * sectorSize));
  return joined;
}

function uint32List(bytes: Uint8Array): number[] {
  const view = viewOf(bytes);
  return Array.from({ length: bytes.length >> 2 }, (_, index) => view.getUint32(index * 4, true));
}

/** The workbook stream of the compound file that every .xls is. */
function readWorkbookStream(file: Uint8Array): Uint8Array {
  const header = viewOf(file);
  const sectorSize = 1 << header.getUint16(30, true);
  const miniSectorSize = 1 << header.getUint16(32, true);
  // shortcut: files over 7 MB list more allocation sectors elsewhere, a statement never gets there.
  const fat = uint32List(file.subarray(76, 76 + HEADER_FAT_SECTORS * 4))
    .filter((sector) => sector < FIRST_SECTOR_MARKER)
    .flatMap((sector) =>
      uint32List(file.subarray((sector + 1) * sectorSize, (sector + 2) * sectorSize)),
    );
  const read = (first: number): Uint8Array => readChain(file, fat, first, sectorSize, sectorSize);

  const directory = read(header.getUint32(48, true));
  const entries = Array.from({ length: directory.length / DIRECTORY_ENTRY_SIZE }, (_, index) => {
    const entry = viewOf(
      directory.subarray(index * DIRECTORY_ENTRY_SIZE, (index + 1) * DIRECTORY_ENTRY_SIZE),
    );
    const nameLength = Math.max(entry.getUint16(64, true) / 2 - 1, 0);
    return {
      name: readText(entry, 0, nameLength, true),
      type: entry.getUint8(66),
      first: entry.getUint32(116, true),
      size: entry.getUint32(120, true),
    };
  });
  const workbook = entries.find(({ name }) => name === "Workbook");
  const root = entries.find(({ type }) => type === ROOT_ENTRY);
  if (workbook === undefined || root === undefined) throw unreadable("no workbook in the file");

  const isMini = workbook.size < header.getUint32(56, true);
  const stream = isMini
    ? readChain(
        read(root.first),
        uint32List(read(header.getUint32(60, true))),
        workbook.first,
        miniSectorSize,
        0,
      )
    : read(workbook.first);
  if (stream.length < workbook.size) throw unreadable("the file is cut short");
  return stream.subarray(0, workbook.size);
}

function readText(view: DataView, offset: number, length: number, isWide: boolean): string {
  let text = "";
  for (let index = 0; index < length; index += 1) {
    text += String.fromCharCode(
      isWide ? view.getUint16(offset + index * 2, true) : view.getUint8(offset + index),
    );
  }
  return text;
}

interface BiffRecord {
  type: number;
  data: DataView;
}

function* readRecords(stream: Uint8Array, start: number): Generator<BiffRecord> {
  const view = viewOf(stream);
  let offset = start;
  while (offset + 4 <= stream.length) {
    const end = offset + 4 + view.getUint16(offset + 2, true);
    if (end > stream.length) throw unreadable("the file is cut short");
    yield { type: view.getUint16(offset, true), data: viewOf(stream.subarray(offset + 4, end)) };
    offset = end;
  }
}

/** The table of texts, spread over records that can cut a text anywhere. */
function readSharedStrings(chunks: readonly DataView[]): string[] {
  let chunkIndex = 0;
  let offset = 8;
  const chunk = (): DataView => {
    let current = chunks[chunkIndex];
    if (current !== undefined && offset >= current.byteLength) {
      chunkIndex += 1;
      offset = 0;
      current = chunks[chunkIndex];
    }
    if (current === undefined) throw unreadable("the texts are cut short");
    return current;
  };
  const skip = (length: number): void => {
    for (let left = length; left > 0;) {
      const step = Math.min(left, chunk().byteLength - offset);
      offset += step;
      left -= step;
    }
  };

  const count = chunks[0]?.getUint32(4, true) ?? 0;
  const strings: string[] = [];
  while (strings.length < count) {
    const head = chunk();
    let left = head.getUint16(offset, true);
    let flags = head.getUint8(offset + 2);
    offset += 3;
    const richRuns = flags & 0x08 ? head.getUint16(offset, true) : 0;
    if (flags & 0x08) offset += 2;
    const extension = flags & 0x04 ? head.getUint32(offset, true) : 0;
    if (flags & 0x04) offset += 4;

    let text = "";
    while (left > 0) {
      const before = chunkIndex;
      const current = chunk();
      // The rest of a cut text starts with its own flags: it may change width.
      if (chunkIndex !== before) {
        flags = current.getUint8(0);
        offset = 1;
      }
      const isWide = (flags & 0x01) !== 0;
      const width = isWide ? 2 : 1;
      const length = Math.min(left, Math.floor((current.byteLength - offset) / width));
      if (length === 0) throw unreadable("the texts are cut short");
      text += readText(current, offset, length, isWide);
      offset += length * width;
      left -= length;
    }
    strings.push(text);
    skip(richRuns * 4 + extension);
  }
  return strings;
}

function decodeRk(rk: number): number {
  let value: number;
  if (rk & 0x02) {
    value = rk >> 2;
  } else {
    const double = new DataView(new ArrayBuffer(8));
    double.setUint32(4, rk & 0xffff_fffc, true);
    value = double.getFloat64(0, true);
  }
  return rk & 0x01 ? value / 100 : value;
}

const isDatePattern = (pattern: string): boolean =>
  /[dy]/i.test(pattern.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""));

/**
 * The cells of the first sheet. A date is written YYYY-MM-DD; a number is written as Excel shows
 * it, so that an amount is then read from its text like any other (DOMAIN, invariant 1).
 */
export function readXls(bytes: Uint8Array): string[][] {
  try {
    return readFirstSheet(readWorkbookStream(bytes));
  } catch (error) {
    // Reading past the end of a damaged file.
    if (error instanceof RangeError) throw unreadable(error.message);
    throw error;
  }
}

function readFirstSheet(stream: Uint8Array): string[][] {
  const formatOfCell: number[] = [];
  const datePatterns = new Map<number, boolean>();
  const textChunks: DataView[] = [];
  let epoch = EPOCH_1900;
  let sheetOffset: number | null = null;
  let previousType = 0;
  for (const { type, data } of readRecords(stream, 0)) {
    if (type === RECORD.endOfSheet) break;
    if (type === RECORD.password) throw unreadable("protected by a password");
    if (type === RECORD.date1904 && data.getUint16(0, true) === 1) epoch = EPOCH_1904;
    if (type === RECORD.cellFormat) formatOfCell.push(data.getUint16(2, true));
    if (type === RECORD.numberFormat) {
      const isWide = (data.getUint8(4) & 0x01) !== 0;
      const pattern = readText(data, 5, data.getUint16(2, true), isWide);
      datePatterns.set(data.getUint16(0, true), isDatePattern(pattern));
    }
    // A sheet of cells, not of charts or macros.
    if (type === RECORD.sheet && data.getUint8(5) === 0) sheetOffset ??= data.getUint32(0, true);
    const isText = type === RECORD.sharedStrings;
    if (isText || (type === RECORD.continue && previousType === RECORD.sharedStrings)) {
      textChunks.push(data);
    } else {
      previousType = type;
    }
    if (isText) previousType = type;
  }
  if (sheetOffset === null) throw unreadable("no sheet in the workbook");
  const strings = textChunks.length === 0 ? [] : readSharedStrings(textChunks);

  const rows: string[][] = [];
  let size = 0;
  const write = (row: number, column: number, text: string): void => {
    if (column >= MAX_COLUMNS) throw unreadable("a cell out of the sheet");
    size += text.length + 1;
    if (size > MAX_SHEET_SIZE) throw unreadable("too much text for a statement");
    while (rows.length <= row) rows.push([]);
    const cells = rows[row] ?? [];
    while (cells.length < column) cells.push("");
    cells[column] = text;
  };
  const writeNumber = (row: number, column: number, cellFormat: number, value: number): void => {
    const format = formatOfCell[cellFormat] ?? 0;
    const isDate = datePatterns.get(format) ?? BUILT_IN_DATE_FORMATS.has(format);
    write(
      row,
      column,
      isDate
        ? new Date(epoch + Math.floor(value) * DAY_MS).toISOString().slice(0, 10)
        : String(Number(value.toPrecision(SIGNIFICANT_DIGITS))),
    );
  };

  for (const { type, data } of readRecords(stream, sheetOffset)) {
    if (type === RECORD.endOfSheet) return rows;
    const at = (offset: number): number => data.getUint16(offset, true);
    if (type === RECORD.sharedLabel) {
      write(at(0), at(2), strings[data.getUint32(6, true)] ?? "");
    } else if (type === RECORD.label) {
      write(at(0), at(2), readText(data, 9, at(6), (data.getUint8(8) & 0x01) !== 0));
    } else if (type === RECORD.number) {
      writeNumber(at(0), at(2), at(4), data.getFloat64(6, true));
    } else if (type === RECORD.formula && at(12) !== 0xffff) {
      // The last result Excel computed; 0xffff marks one that is not a number.
      writeNumber(at(0), at(2), at(4), data.getFloat64(6, true));
    } else if (type === RECORD.rk) {
      writeNumber(at(0), at(2), at(4), decodeRk(data.getInt32(6, true)));
    } else if (type === RECORD.multipleRk) {
      for (let offset = 4, column = at(2); offset + 6 < data.byteLength; offset += 6, column += 1) {
        writeNumber(at(0), column, at(offset), decodeRk(data.getInt32(offset + 2, true)));
      }
    }
  }
  throw unreadable("the sheet is cut short");
}
