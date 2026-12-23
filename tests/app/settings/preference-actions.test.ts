import { revalidatePath } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { saveLocaleAction } from "../../../src/app/locale/actions";
import { saveThemeAction, setThemeAction } from "../../../src/app/theme/actions";
import { THEME_COOKIE } from "../../../src/app/theme/theme-preference";
import { LOCALE_COOKIE } from "../../../src/i18n/negotiate";

const jar = vi.hoisted(() => new Map<string, string>());

vi.mock("next/headers", () => ({
  cookies: async () => ({ set: (name: string, value: string) => jar.set(name, value) }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

describe("saving the theme and the language as soon as they are chosen", () => {
  beforeEach(() => {
    jar.clear();
    vi.mocked(revalidatePath).mockClear();
  });

  it.each([
    ["theme", saveThemeAction, THEME_COOKIE, "dark"],
    ["language", saveLocaleAction, LOCALE_COOKIE, "fr"],
  ])("stores a known %s and renders every page again", async (_name, save, cookie, value) => {
    await expect(save(value)).resolves.toEqual({ saved: true });

    expect(jar.get(cookie)).toBe(value);
    expect(revalidatePath).toHaveBeenCalledWith("/", "layout");
  });

  it.each([
    ["theme", saveThemeAction, "sepia"],
    ["theme", saveThemeAction, null],
    ["language", saveLocaleAction, "xx"],
    ["language", saveLocaleAction, null],
  ])("stores nothing for the unknown %s", async (_name, save, value) => {
    await expect(save(value)).resolves.toEqual({ saved: false });

    expect(jar.size).toBe(0);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("keeps the plain form post of the top bar button", async () => {
    const formData = new FormData();
    formData.set("theme", "light");

    await setThemeAction(formData);

    expect(jar.get(THEME_COOKIE)).toBe("light");
  });
});
