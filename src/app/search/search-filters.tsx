"use client";

import { MagnifyingGlass, SlidersHorizontal } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import { useId, useRef, useState } from "react";

import { Button } from "../../components/button";
import { CountBadge } from "../../components/data-display";
import { DatePicker } from "../../components/date-picker";
import { Icon } from "../../components/icon";
import { EntitySelect } from "../entity-select";
import { CONTROL_BOX_CLASS, FormField } from "../form-field";
import { useEarlyChange } from "../use-early-change";
import type { Found } from "./found";
import { MAX_SEARCH_LENGTH } from "./search-params";
import type { PageQuery } from "./use-page-query";

// `pl-11!` overrides `pl-4` in `CONTROL_BOX_CLASS` to leave 9 px between the 20 px icon and text.
const SEARCH_INPUT_CLASS = `${CONTROL_BOX_CLASS} truncate pr-4 pl-11! placeholder:truncate [&::-webkit-search-cancel-button]:hidden`;

interface SearchFilter<Name extends string> {
  name: Name;
  label: string;
  /** Without it, the filter is a date. `all` names the choice that filters nothing. */
  choice?: { all: string; options: readonly { id: number | string; name: string }[] };
}

interface SearchFiltersProps<T extends { q: string }> {
  /** What is searched, and where: the name of the field. */
  label: string;
  query: PageQuery<T>;
  filters: readonly SearchFilter<Exclude<keyof T, "q"> & string>[];
  /** Null when nothing is searched. */
  found: Found | null;
}

/** The search of a list: a text that forgives typos, and filters behind a button. */
export function SearchFilters<T extends { q: string }>({
  label,
  query,
  filters,
  found,
}: SearchFiltersProps<T>) {
  const t = useTranslations("search");
  // Not a constant: Next.js keeps the hidden pages in the document, with the same fields.
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const { shown, apply, type } = query;
  const valueOf = (name: keyof T) => String(shown[name]);
  const activeCount = filters.filter(({ name }) => valueOf(name) !== "").length;
  const filtersLabel =
    activeCount === 0 ? t("filters") : t("activeFilters", { count: activeCount });
  useEarlyChange(() => inputRef.current?.value, shown.q, type);

  function clear() {
    const empty = Object.fromEntries(
      ["q", ...filters.map(({ name }) => name)].map((key) => [key, ""]),
    );
    apply(empty as Partial<T>);
    inputRef.current?.focus();
  }

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        apply({});
      }}
      className="@container flex flex-wrap items-center gap-3"
    >
      <div className="min-w-0 flex-1 @min-[640px]:max-w-112">
        <FormField id={`${id}-q`} label={label} hideLabel>
          <div className="relative">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-4 flex h-12 items-center text-text-muted"
            >
              <Icon icon={MagnifyingGlass} />
            </span>
            <input
              ref={inputRef}
              id={`${id}-q`}
              type="search"
              name="q"
              value={shown.q}
              onChange={(event) => type(event.target.value)}
              placeholder={label}
              maxLength={MAX_SEARCH_LENGTH}
              autoComplete="off"
              enterKeyHint="search"
              className={SEARCH_INPUT_CLASS}
            />
          </div>
        </FormField>
      </div>
      <Button
        type="button"
        variant="secondary"
        aria-label={filtersLabel}
        aria-expanded={isOpen}
        aria-controls={`${id}-panel`}
        onClick={() => setIsOpen((open) => !open)}
        className={`shrink-0 aria-expanded:bg-control-fill-hover ${
          activeCount === 0 ? "@max-[480px]:px-0!" : "@max-[480px]:px-3!"
        }`}
      >
        <Icon icon={SlidersHorizontal} />
        <span aria-hidden="true" className="hidden @min-[480px]:inline">
          {t("filters")}
        </span>
        {activeCount > 0 ? (
          <CountBadge
            count={activeCount}
            decorative
            className="border border-border-glass font-regular"
          />
        ) : null}
      </Button>
      {/* Follows the button in DOM for keyboard order, placed visually below the first row. */}
      <div
        id={`${id}-panel`}
        hidden={!isOpen}
        className="motion-enter order-last grid basis-full grid-cols-[repeat(auto-fill,minmax(min(180px,100%),1fr))] gap-4 pt-1 [--motion-offset:0px] *:min-w-0"
      >
        {filters.map(({ name, label: filterLabel, choice }) => {
          const fieldId = `${id}-${name}`;
          const applyValue = (value: string) => apply({ [name]: value } as Partial<T>);
          return (
            <FormField key={name} id={fieldId} label={filterLabel}>
              {choice === undefined ? (
                <DatePicker
                  id={fieldId}
                  name={name}
                  value={valueOf(name)}
                  onChange={(event) => applyValue(event.target.value)}
                  autoComplete="off"
                />
              ) : (
                <EntitySelect
                  id={fieldId}
                  name={name}
                  value={valueOf(name)}
                  onChange={(event) => applyValue(event.target.value)}
                  autoComplete="off"
                  placeholder={choice.all}
                  options={choice.options}
                />
              )}
            </FormField>
          );
        })}
      </div>
      {/* Always in the document so live-region updates are announced; out of flow while empty. */}
      <div
        className={
          found === null
            ? "sr-only"
            : "flex basis-full items-center justify-between gap-3 @min-[640px]:ml-auto @min-[640px]:min-w-0 @min-[640px]:basis-auto"
        }
      >
        <p role="status" className="min-w-0 text-caption text-text-muted">
          {found === null
            ? null
            : t(found.isExact || found.count === 0 ? "found" : "near", { count: found.count })}
        </p>
        {found === null ? null : (
          <Button type="button" variant="link" onClick={clear} className="shrink-0">
            {t("clear")}
          </Button>
        )}
      </div>
    </form>
  );
}
