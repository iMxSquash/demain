"use client";

import { useTranslations } from "next-intl";

import { SavedChoice } from "../saved-choice";
import { saveThemeAction } from "./actions";
import { THEME_PREFERENCES, type ThemePreference } from "./theme-preference";

export function ThemeSwitcher({ stored }: { stored: ThemePreference }) {
  const t = useTranslations("theme");

  return (
    <SavedChoice stored={stored} save={saveThemeAction}>
      {(chosen, choose) => (
        <fieldset>
          <legend className="sr-only">{t("legend")}</legend>
          <div className="segmented">
            {THEME_PREFERENCES.map((preference) => (
              <label key={preference}>
                <input
                  type="radio"
                  name="theme"
                  value={preference}
                  checked={preference === chosen}
                  onChange={() => choose(preference)}
                  autoComplete="off"
                />
                {t(preference)}
              </label>
            ))}
          </div>
        </fieldset>
      )}
    </SavedChoice>
  );
}
