"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";

import { Amount } from "../../components/amount";
import { Button } from "../../components/button";
import { Checkbox } from "../../components/checkbox";
import { Disclosure } from "../../components/disclosure";
import { CARD_INTRO_CLASS, PageSection } from "../../components/page-section";
import { Select, type SelectHandle } from "../../components/select";
import { formatDisplayAmount } from "../../domain/money";
import { AddCategory } from "../categories/add-category";
import { detailsOfChoice, isUndecided, LATER, MIXED, type LabelGroup } from "./label-groups";
import type { ReviewDispatch, RowLookups } from "./staged-row-editor";

const FIRST_SHOWN = 8;

interface GroupListProps {
  groups: readonly LabelGroup[];
  currency: string;
  lookups: RowLookups;
  isBusy: boolean;
  onChoose: (group: LabelGroup, value: string) => void;
  /** Receives the select of a group, by its key. */
  registerSelect?: (key: string, handle: SelectHandle | null) => void;
}

function GroupList({
  groups,
  currency,
  lookups,
  isBusy,
  onChoose,
  registerSelect,
}: GroupListProps) {
  const t = useTranslations("imports.staged.groups");
  const locale = useLocale();

  return (
    <ul>
      {groups.map((group) => (
        <li
          key={group.key}
          className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-divider py-2.5 not-first:border-t @min-[640px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,17rem)]"
        >
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="wrap-anywhere">{group.label}</span>
            <span className="text-caption text-text-muted">
              {t("count", { count: group.rows.length })}
            </span>
          </span>
          <span className="text-right whitespace-nowrap">
            <Amount>{formatDisplayAmount(group.total, currency, locale, "exceptZero")}</Amount>
          </span>
          <div className="@max-[640px]:col-span-2">
            <Select
              ref={(handle) => registerSelect?.(group.key, handle)}
              aria-label={t(group.isOutgoing ? "selectOut" : "selectIn", { label: group.label })}
              value={group.choice}
              disabled={isBusy}
              onChange={(event) => onChoose(group, event.currentTarget.value)}
            >
              {group.choice === MIXED ? <option value={MIXED}>{t("mixed")}</option> : null}
              <option value={LATER}>{t("later")}</option>
              {lookups.categories.map(({ id, name }) => (
                <option key={`category-${id}`} value={`category:${id}`}>
                  {name}
                </option>
              ))}
              {lookups.savingsAccounts.map(({ id, name }) => (
                <option key={`savings-${id}`} value={`savings:${id}`}>
                  {t("savings", { name })}
                </option>
              ))}
            </Select>
          </div>
        </li>
      ))}
    </ul>
  );
}

interface LabelChoicesProps {
  groups: readonly LabelGroup[];
  currency: string;
  lookups: RowLookups;
  isBusy: boolean;
  /** The labels classified here: the next imports take their category when `isRemembered`. */
  chosen: ReadonlyMap<string, ChosenPlace>;
  onChosenChange: (chosen: ReadonlyMap<string, ChosenPlace>) => void;
  isRemembered: boolean;
  onRememberedChange: (isRemembered: boolean) => void;
  dispatch: ReviewDispatch;
}

/** The list a classified group stays in: a choice never moves the row the user is on. */
export type ChosenPlace = "toDecide" | "known";

/** One choice for every movement of a merchant or a person, over all the files. All optional. */
export function LabelChoices({
  groups,
  currency,
  lookups,
  isBusy,
  chosen,
  onChosenChange,
  isRemembered,
  onRememberedChange,
  dispatch,
}: LabelChoicesProps) {
  const t = useTranslations("imports.staged.groups");
  const headingId = useId();
  const [areAllShown, setAreAllShown] = useState(false);
  const selects = useRef(new Map<string, SelectHandle>());
  const firstHidden = useRef<string | null>(null);

  // "Show the others" leaves with the focus: it goes to the first group it reveals.
  useEffect(() => {
    if (firstHidden.current === null) return;
    selects.current.get(firstHidden.current)?.focus();
    firstHidden.current = null;
  }, [areAllShown]);

  const placeOf = (group: LabelGroup): ChosenPlace =>
    chosen.get(group.key) ?? (isUndecided(group) ? "toDecide" : "known");
  const toDecide = groups.filter((group) => placeOf(group) === "toDecide");
  const known = groups.filter((group) => placeOf(group) === "known");
  const shown = areAllShown ? toDecide : toDecide.slice(0, FIRST_SHOWN);
  const hiddenCount = toDecide.length - shown.length;
  const canChoose = lookups.categories.length + lookups.savingsAccounts.length > 0;

  function choose(group: LabelGroup, value: string) {
    const details = detailsOfChoice(value, group.isOutgoing);
    if (details === null) return;
    onChosenChange(new Map(chosen).set(group.key, placeOf(group)));
    dispatch({ type: "setDetailsMany", rows: group.rows, details });
  }

  const listProps = { currency, lookups, isBusy, onChoose: choose };

  return (
    <PageSection id={headingId} heading={t("heading")} control={<AddCategory />} card>
      <p className={CARD_INTRO_CLASS}>{t(canChoose ? "intro" : "noCategory")}</p>
      {!canChoose ? null : (
        <div className="@container flex flex-col gap-5">
          {toDecide.length === 0 ? (
            <p>{t("allKnown")}</p>
          ) : (
            <GroupList
              {...listProps}
              groups={shown}
              registerSelect={(key, handle) => {
                if (handle === null) selects.current.delete(key);
                else selects.current.set(key, handle);
              }}
            />
          )}
          {hiddenCount === 0 ? null : (
            <Button
              type="button"
              variant="secondary"
              className="self-start"
              onClick={() => {
                firstHidden.current = toDecide[FIRST_SHOWN]?.key ?? null;
                setAreAllShown(true);
              }}
            >
              {t("showOthers", { count: hiddenCount })}
            </Button>
          )}
          {known.length === 0 ? null : (
            <Disclosure summary={t("known", { count: known.length })}>
              <GroupList {...listProps} groups={known} />
            </Disclosure>
          )}
          <Checkbox
            checked={isRemembered}
            disabled={isBusy}
            onChange={(event) => onRememberedChange(event.currentTarget.checked)}
            label={t("remember")}
          />
        </div>
      )}
    </PageSection>
  );
}
