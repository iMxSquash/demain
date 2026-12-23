"use client";

import { Check } from "@phosphor-icons/react/ssr";
import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  startTransition,
  useEffect,
  useEffectEvent,
  useOptimistic,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { LineSample } from "../../../charts/line-sample";
import { Amount } from "../../../components/amount";
import { Button } from "../../../components/button";
import { Checkbox } from "../../../components/checkbox";
import { ChoiceChips } from "../../../components/choice-chips";
import { Pill } from "../../../components/data-display";
import { DatePicker } from "../../../components/date-picker";
import { Icon } from "../../../components/icon";
import { useIsHydrated } from "../../../components/use-is-hydrated";
import { customEndBounds, horizonRange, parseHorizon } from "../../../domain/horizon";
import { MAX_COMPARED_SCENARIOS } from "../../../domain/simulation-comparison";
import { formatCalendarDate } from "../../../i18n/dates";
import { FIELD_LABEL_CLASS, FieldError, FormField } from "../../form-field";
import type { CompareErrorField, CompareFormValues } from "./query";
import { barsHref, COMPARE_PATH, compareHref, REFERENCE_ID } from "./view";

const HORIZONS = ["6", "12", "24", "custom"] as const;
const FORM_ID = "compare-form";
const DRAFTS_HINT_ID = "compare-drafts-hint";
const DRAFTS_ERROR_ID = "compare-drafts-error";
/** How long the status stays (DESIGN.md section 29, "Saving on change"). */
const STATUS_MS = 4000;

/** What the controls hold now, which is ahead of the page while the server compares. */
function formChoices(form: HTMLFormElement, values: CompareFormValues): CompareFormValues {
  const data = new FormData(form);
  // A refused value has no radio checked, or no date in the native input: it stays, with its error.
  const text = (name: "h" | "end" | "at") => String(data.get(name) || values[name]);
  const h = text("h");
  return {
    scenarioIds: data.getAll("s").map(Number),
    h,
    // A preset empties the end date: only "Custom" can hold a refused one.
    end: h === "custom" ? text("end") : String(data.get("end") ?? ""),
    at: text("at"),
  };
}

/** A chip of "Simulation shown": it keeps a choice of the rail the page does not show yet. */
export function ShownLink({
  values,
  shown,
  ...props
}: {
  values: CompareFormValues;
  shown: string;
  className: string;
  "aria-current": "true" | undefined;
  children: ReactNode;
}) {
  const router = useRouter();
  return (
    <Link
      {...props}
      href={barsHref(values, shown)}
      replace
      scroll={false}
      onNavigate={(event) => {
        const form = document.getElementById(FORM_ID) as HTMLFormElement | null;
        if (form === null) return;
        event.preventDefault();
        // For a change in the rail made before the page shows this chip.
        form.dataset.shown = shown;
        router.replace(barsHref(formChoices(form, values), shown), { scroll: false });
      }}
    />
  );
}

export interface CompareFormProps {
  /** Today in the time zone of the app: the horizons count from it (D12). */
  today: string;
  /** Every draft, newest first. */
  drafts: { id: number; name: string }[];
  values: CompareFormValues;
  /** The simulation diagram 2 shows (`bars`), kept when another choice changes. */
  bars?: string | undefined;
  /** The final balance of each simulation that has one, written, by `simulationKey`. */
  finalBalances: { date: string; amounts: Record<string, string> } | null;
  /** The text after "Error:" of each refused field, already in the language of the request. */
  errors: Partial<Record<CompareErrorField, string>>;
}

/**
 * "What to compare" (DESIGN.md section 29): every choice applies at once, by replacing the query of
 * the page. It is still a GET form, so it works without JavaScript, with a button then. The server
 * checks every value with the same rules (`parseCompareQuery`): a refusal comes back in text, on
 * its field.
 */
export function CompareForm({
  today,
  drafts,
  values,
  bars,
  finalBalances,
  errors,
}: CompareFormProps) {
  const t = useTranslations("simulations.compare.form");
  const locale = useLocale();
  const router = useRouter();
  const isEnhanced = useIsHydrated();
  const formRef = useRef<HTMLFormElement>(null);
  // The choice shows at once, and the page follows when the server has compared.
  const [form, setForm] = useOptimistic(values);
  const [isUpdated, setIsUpdated] = useState(false);
  const [isLastRefused, setIsLastRefused] = useState(false);

  useEffect(() => {
    if (!isUpdated) return;
    const timer = setTimeout(() => setIsUpdated(false), STATUS_MS);
    return () => clearTimeout(timer);
  }, [isUpdated]);

  const date = (value: string) => formatCalendarDate(value, locale);
  const endBounds = customEndBounds(today);
  const parsed = parseHorizon({ h: form.h, end: form.end === "" ? undefined : form.end }, today);
  const range = parsed.ok ? horizonRange(parsed.choice, today) : null;
  const isFull = form.scenarioIds.length >= MAX_COMPARED_SCENARIOS;
  const ticked = drafts.filter(({ id }) => form.scenarioIds.includes(id));

  useEffect(() => {
    delete formRef.current!.dataset.shown;
  }, [bars]);

  function apply(change: Partial<CompareFormValues>) {
    const wanted = change.scenarioIds ?? form.scenarioIds;
    // In the order of the list, as the browser would send them: one address per comparison.
    const chosen = drafts.filter(({ id }) => wanted.includes(id));
    const next = { ...form, ...change, scenarioIds: chosen.map(({ id }) => id) };
    if (chosen.length === 0 && form.scenarioIds.length > 0) {
      setIsLastRefused(true);
      return;
    }
    setIsLastRefused(false);
    setIsUpdated(false);
    startTransition(() => {
      setForm(next);
      router.replace(compareHref(next, formRef.current!.dataset.shown ?? bars), { scroll: false });
      // Said with the new diagrams, not before them.
      setIsUpdated(true);
    });
  }

  const applyEarlyChoice = useEffectEvent(() => {
    const early = formChoices(formRef.current!, values);
    if (compareHref(early, bars) !== compareHref(values, bars)) apply(early);
  });
  // React keeps a control changed before hydration, without a change event: it is applied here.
  useEffect(() => applyEarlyChoice(), []);

  // Of the diagrams drawn, whatever was asked since.
  const drawnNames = [
    t("reference"),
    ...drafts.filter(({ id }) => values.scenarioIds.includes(id)).map(({ name }) => name),
  ];
  const scenariosError = isLastRefused ? t("lastDraft") : errors.scenarios;
  const balanceOf = (key: string) => {
    const amount = finalBalances?.amounts[key];
    if (finalBalances === null || amount === undefined) return null;
    return (
      <span className="text-right whitespace-nowrap tabular-nums">
        <span className="sr-only">{t("finalBalanceOn", { date: date(finalBalances.date) })} </span>
        <Amount>{amount}</Amount>
      </span>
    );
  };

  return (
    <form
      ref={formRef}
      id={FORM_ID}
      method="get"
      action={COMPARE_PATH}
      noValidate
      onSubmit={(event) => event.preventDefault()}
      aria-labelledby="compare-form-heading"
      className="group/horizon flex flex-col gap-5"
    >
      <fieldset className="flex min-w-0 flex-col">
        <legend className={`mb-1.5 ${FIELD_LABEL_CLASS}`}>{t("drafts")}</legend>
        <p id={DRAFTS_HINT_ID} className="mb-2 text-caption text-text-muted">
          {isEnhanced && isFull ? t("draftsFull") : t("draftsHint")}
        </p>
        <ul>
          <SimulationRow position={0} balance={balanceOf(REFERENCE_ID)}>
            <span className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              {t("reference")}
              <Pill>{t("referencePill")}</Pill>
            </span>
          </SimulationRow>
          {drafts.map((draft) => {
            // Ticked drafts take the positions after the reference, in the order of the list.
            const position = ticked.indexOf(draft) + 1;
            const isChecked = position > 0;
            return (
              <SimulationRow
                key={draft.id}
                position={isChecked ? position : null}
                balance={balanceOf(String(draft.id))}
              >
                <Checkbox
                  name="s"
                  value={draft.id}
                  checked={isChecked}
                  onChange={(event) =>
                    apply({
                      scenarioIds: event.target.checked
                        ? [...form.scenarioIds, draft.id]
                        : form.scenarioIds.filter((id) => id !== draft.id),
                    })
                  }
                  // Only once interactive: without JavaScript a box could not be enabled again, and
                  // the server refuses more than three anyway.
                  disabled={isEnhanced && isFull && !isChecked}
                  aria-describedby={
                    scenariosError ? `${DRAFTS_HINT_ID} ${DRAFTS_ERROR_ID}` : DRAFTS_HINT_ID
                  }
                  aria-invalid={scenariosError ? true : undefined}
                  label={<span className="wrap-anywhere">{draft.name}</span>}
                />
              </SimulationRow>
            );
          })}
        </ul>
        {scenariosError ? <FieldError id={DRAFTS_ERROR_ID} message={scenariosError} /> : null}
      </fieldset>

      <ChoiceChips
        id="compare-horizon"
        legend={t("horizon")}
        name="h"
        value={form.h}
        // "Custom" starts on the end already shown, so it never opens on an error.
        onChange={(h) => apply({ h, end: h === "custom" ? (range?.to ?? endBounds.max) : "" })}
        layout="row"
        options={HORIZONS.map((value) => ({
          value,
          label: value === "custom" ? t("custom") : t(`months${value}`),
        }))}
        error={errors.horizon}
      />
      {/* Always in the page, so it works without JavaScript: shown while "Custom" is checked. */}
      <div className="hidden group-has-[input[name=h][value=custom]:checked]/horizon:block">
        <FormField
          id="compare-end"
          label={t("endsOn")}
          hint={t("endsOnHint", { min: date(endBounds.min), max: date(endBounds.max) })}
          error={errors.end}
        >
          <DatePicker
            id="compare-end"
            name="end"
            value={form.end}
            min={endBounds.min}
            max={endBounds.max}
            onChange={(event) => apply({ end: event.target.value })}
          />
        </FormField>
      </div>
      <FormField id="compare-at" label={t("savingsAt")} hint={t("savingsAtHint")} error={errors.at}>
        <DatePicker
          id="compare-at"
          name="at"
          value={form.at}
          {...(range === null ? {} : { min: range.from, max: range.to })}
          onChange={(event) => apply({ at: event.target.value })}
        />
      </FormField>
      {/* Present from the first render, so its text is announced, with the room of two lines. */}
      <p role="status" className="flex min-h-9 items-start gap-1.5 text-caption text-text-muted">
        {isUpdated && Object.keys(errors).length === 0 ? (
          <>
            <span className="mt-px shrink-0">
              <Icon icon={Check} size={16} />
            </span>
            <span className="min-w-0 wrap-anywhere">
              {t("updated", { names: drawnNames.join(", ") })}
            </span>
          </>
        ) : null}
      </p>
      <noscript>
        <Button type="submit" variant="secondary" className="w-full">
          {t("submit")}
        </Button>
      </noscript>
    </form>
  );
}

/** A compared simulation, or a draft that can be: its line, what names it, its final balance. */
function SimulationRow({
  position,
  balance,
  children,
}: {
  /** Null for a draft that is not compared: its place stays empty. */
  position: number | null;
  balance: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="grid min-h-12 grid-cols-[34px_minmax(0,1fr)_auto] items-center gap-x-3 border-divider not-first:border-t">
      {position === null ? <span /> : <LineSample position={position} />}
      {children}
      {balance}
    </li>
  );
}
