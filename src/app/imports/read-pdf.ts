import { importParseError } from "../../domain/import-row";
import type { PdfText } from "../../domain/import-pdf";

/** A statement has a few pages: a longer document is not one, and would hold the server. */
const MAX_PAGES = 100;

/** The horizontal texts of a PDF, page by page. Runs on the server only, and fetches nothing. */
export async function readPdfTexts(bytes: Uint8Array): Promise<PdfText[][]> {
  // Loaded on demand: the library is heavy, and only a PDF needs it.
  const { getDocument, PasswordException, InvalidPDFException } =
    await import("pdfjs-dist/legacy/build/pdf.mjs");
  // A copy: the library takes the buffer over.
  const loading = getDocument({ data: bytes.slice(), disableFontFace: true, verbosity: 0 });
  try {
    const document = await loading.promise;
    if (document.numPages > MAX_PAGES) {
      throw importParseError("The PDF has too many pages", "importPdfTooLong");
    }
    const pages: PdfText[][] = [];
    for (let number = 1; number <= document.numPages; number += 1) {
      const { items } = await (await document.getPage(number)).getTextContent();
      pages.push(
        items.flatMap((item) => {
          if (!("str" in item)) return [];
          const [size, rotation, , , x, y] = item.transform as number[];
          // Texts printed along the margin are never part of the table.
          if (size === undefined || rotation !== 0 || x === undefined || y === undefined) return [];
          return [{ text: item.str, x, right: x + item.width, y, size }];
        }),
      );
    }
    if (pages.every((page) => page.length === 0)) {
      throw importParseError("The PDF holds no text", "importPdfNoText");
    }
    return pages;
  } catch (error) {
    if (error instanceof PasswordException || error instanceof InvalidPDFException) {
      throw importParseError(`Unreadable PDF: ${error.message}`, "importPdfUnreadable");
    }
    throw error;
  } finally {
    await loading.destroy();
  }
}
