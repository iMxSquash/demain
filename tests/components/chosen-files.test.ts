import { describe, expect, it } from "vitest";

import { addFiles, fileKey } from "../../src/components/chosen-files";

const file = (name: string, content = "a", lastModified = 1) =>
  new File([content], name, { lastModified });

describe("addFiles", () => {
  const january = file("january.csv");
  const february = file("february.csv");

  it("adds the new files after the ones already chosen, in the order given", () => {
    const march = file("march.csv");
    expect(addFiles([march], [february, january])).toEqual([march, february, january]);
  });

  it("ignores a file with the same name, size and date, even twice in one choice", () => {
    expect(addFiles([january], [file("january.csv"), february, file("february.csv")])).toEqual([
      january,
      february,
    ]);
  });

  it("keeps two files of one name whose size or date differs", () => {
    const longer = file("january.csv", "ab");
    const later = file("january.csv", "a", 2);
    expect(addFiles([january], [longer, later])).toHaveLength(3);
  });

  it("gives back the same files when nothing is added", () => {
    expect(addFiles([january, february], [])).toEqual([january, february]);
  });
});

describe("fileKey", () => {
  it("does not mix up a name that ends with the size of another", () => {
    expect(fileKey(file("a,1"))).not.toBe(fileKey(file("a", "a", 11)));
  });
});
