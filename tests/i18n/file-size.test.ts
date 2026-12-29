import { describe, expect, it } from "vitest";

import { formatFileSize } from "../../src/i18n/file-size";

const MEGABYTE = 1024 * 1024;

describe("formatFileSize", () => {
  it.each([
    [0, "1 kB", "1 ko"],
    [500, "1 kB", "1 ko"],
    [1536, "2 kB", "2 ko"],
    [1023 * 1024, "1,023 kB", "1 023 ko"],
    [MEGABYTE - 1, "1 MB", "1 Mo"],
    [MEGABYTE, "1 MB", "1 Mo"],
    [1.26 * MEGABYTE, "1.3 MB", "1,3 Mo"],
    [2.5 * MEGABYTE, "2.5 MB", "2,5 Mo"],
  ])("writes %i bytes", (bytes, en, fr) => {
    // French puts a narrow no-break space before the unit.
    const plain = (text: string) => text.replace(/\s/gu, " ");
    expect(plain(formatFileSize(bytes, "en"))).toBe(en);
    expect(plain(formatFileSize(bytes, "fr"))).toBe(fr);
  });
});
