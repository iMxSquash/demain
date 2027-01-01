import { describe, expect, it } from "vitest";

import { decodeImportFile } from "../../src/domain/decode-import-file";

describe("decodeImportFile", () => {
  it("reads UTF-8", () => {
    const bytes = new TextEncoder().encode("Café");

    expect(decodeImportFile(bytes.buffer as ArrayBuffer)).toBe("Café");
  });

  it("falls back to Windows-1252 for older bank exports", () => {
    const bytes = Uint8Array.from([0x43, 0x61, 0x66, 0xe9]);

    expect(decodeImportFile(bytes.buffer)).toBe("Café");
  });
});
