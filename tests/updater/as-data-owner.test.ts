import { lstatSync } from "node:fs";
import { tmpdir } from "node:os";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { asDataOwner } from "../../updater/as-data-owner";

vi.mock("node:fs", () => ({ lstatSync: vi.fn() }));

describe("rights of the updater in the data directory", () => {
  let calls: string[];
  const ownedBy = (uid: number) =>
    vi.mocked(lstatSync).mockReturnValue({ uid, gid: uid } as ReturnType<typeof lstatSync>);

  beforeEach(() => {
    calls = [];
    vi.spyOn(process, "geteuid").mockReturnValue(0);
    vi.spyOn(process, "getegid").mockReturnValue(0);
    vi.spyOn(process, "getgroups").mockReturnValue([0, 10]);
    for (const name of ["setgroups", "setegid", "seteuid"] as const) {
      vi.spyOn(process, name).mockImplementation((id: unknown) => {
        calls.push(`${name} ${JSON.stringify(id)}`);
      });
    }
  });
  afterEach(() => vi.restoreAllMocks());

  it("works as the user of the app, then takes root back, even after an error", () => {
    ownedBy(1000);

    expect(() =>
      asDataOwner(tmpdir(), () => {
        calls.push("work");
        throw new Error("refused");
      }),
    ).toThrow("refused");

    expect(calls).toEqual([
      ...["setgroups []", "setegid 1000", "seteuid 1000"],
      "work",
      ...["seteuid 0", "setegid 0", "setgroups [0,10]"],
    ]);
  });

  it("changes nothing when it is not root, or when the directory belongs to root", () => {
    ownedBy(0);
    expect(asDataOwner(tmpdir(), () => "done")).toBe("done");
    ownedBy(1000);
    vi.mocked(process.geteuid!).mockReturnValue(501);
    expect(asDataOwner(tmpdir(), () => "done")).toBe("done");

    expect(calls).toEqual([]);
  });
});
