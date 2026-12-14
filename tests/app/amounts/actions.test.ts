import { revalidatePath } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { setAmountsHiddenAction } from "../../../src/app/amounts/actions";
import { AMOUNTS_COOKIE, areAmountsHidden } from "../../../src/app/amounts/amounts-preference";

const jar = vi.hoisted(() => ({
  set: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("next/headers", () => ({ cookies: async () => jar }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

function formOf(hidden: string): FormData {
  const formData = new FormData();
  formData.set("hidden", hidden);
  return formData;
}

describe("areAmountsHidden", () => {
  it.each([
    ["hidden", true],
    [undefined, false],
    ["", false],
    ["true", false],
    ["shown", false],
  ])("reads %s as %s", (value, expected) => {
    expect(areAmountsHidden(value)).toBe(expected);
  });
});

describe("setAmountsHiddenAction", () => {
  beforeEach(() => {
    jar.set.mockClear();
    jar.delete.mockClear();
    vi.mocked(revalidatePath).mockClear();
  });

  it("sets the cookie for a year for true, like the theme", async () => {
    await setAmountsHiddenAction(formOf("true"));

    expect(jar.set).toHaveBeenCalledWith(AMOUNTS_COOKIE, "hidden", {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
    });
    expect(jar.delete).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it("deletes the cookie for false", async () => {
    await setAmountsHiddenAction(formOf("false"));

    expect(jar.delete).toHaveBeenCalledWith(AMOUNTS_COOKIE);
    expect(jar.set).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it.each(["hidden", "", "TRUE", "1"])("ignores the value %j", async (value) => {
    await setAmountsHiddenAction(formOf(value));

    expect(jar.set).not.toHaveBeenCalled();
    expect(jar.delete).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("ignores a form without the field", async () => {
    await setAmountsHiddenAction(new FormData());

    expect(jar.set).not.toHaveBeenCalled();
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
