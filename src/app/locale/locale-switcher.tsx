"use client";

import { useTranslations } from "next-intl";

import { Select } from "../../components/select";
import { SavedChoice } from "../saved-choice";
import { saveLocaleAction } from "./actions";

interface LocaleSwitcherProps {
  stored: string;
  /** Named by the server: the names of a browser may differ and break the hydration. */
  locales: readonly { locale: string; name: string }[];
}

export function LocaleSwitcher({ stored, locales }: LocaleSwitcherProps) {
  const t = useTranslations("locale");

  return (
    <SavedChoice stored={stored} save={saveLocaleAction}>
      {(chosen, choose) => (
        <div className="flex">
          <label htmlFor="locale" className="sr-only">
            {t("label")}
          </label>
          <Select
            id="locale"
            name="locale"
            value={chosen}
            onChange={(event) => choose(event.target.value)}
            autoComplete="off"
            inline
          >
            {locales.map(({ locale, name }) => (
              <option key={locale} value={locale} lang={locale}>
                {name}
              </option>
            ))}
          </Select>
        </div>
      )}
    </SavedChoice>
  );
}
