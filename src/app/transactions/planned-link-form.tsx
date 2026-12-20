"use client";

import { CircleNotch, Link, LinkBreak } from "@phosphor-icons/react/ssr";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";

import { Button } from "../../components/button";
import { Icon } from "../../components/icon";
import { Select } from "../../components/select";
import { FIELD_LABEL_CLASS } from "../form-field";
import { OCCURRENCE_FIELD, PLANNED_LINK_HEADING_ID } from "./planned-link-data";

const SELECT_ID = "planned-link-occurrence";
const HINT_ID = `${SELECT_ID}-hint`;

// The button that was activated is unmounted once the section shows its new state, which would
// drop the focus on the body (WCAG 2.4.3): it moves to the heading of the section instead.
function focusSectionHeading(): void {
  document.getElementById(PLANNED_LINK_HEADING_ID)?.focus();
}

interface PlannedLinkFormProps {
  action: (formData: FormData) => Promise<void>;
  /** Text already built on the server: name, date, amount and status of each occurrence. */
  options: readonly { key: string; text: string }[];
}

export function PlannedLinkForm({ action, options }: PlannedLinkFormProps) {
  const t = useTranslations("transactions.plannedLink");
  // The outcome is a toast: the state only exists to know when the call is pending.
  const [, formAction, isPending] = useActionState(async (_previous: null, formData: FormData) => {
    await action(formData);
    focusSectionHeading();
    return null;
  }, null);

  return (
    <form action={formAction} className="flex flex-col gap-1.5">
      <label htmlFor={SELECT_ID} className={FIELD_LABEL_CLASS}>
        {t("selectLabel")}
      </label>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <Select
          id={SELECT_ID}
          name={OCCURRENCE_FIELD}
          defaultValue={options[0]?.key}
          aria-describedby={HINT_ID}
        >
          {options.map((option) => (
            <option key={option.key} value={option.key}>
              {option.text}
            </option>
          ))}
        </Select>
        <div className="row-actions">
          <Button type="submit" variant="icon" pending={isPending} data-tip={t("link")}>
            <Icon icon={isPending ? CircleNotch : Link} />
            <span className="sr-only">{isPending ? t("linkPending") : t("link")}</span>
          </Button>
        </div>
      </div>
      {/* Under the row: it is about the list of the select, not about a format to type. */}
      <p id={HINT_ID} className="text-caption text-text-muted">
        {t("selectHint")}
      </p>
    </form>
  );
}

export function UnlinkForm({ action }: { action: () => Promise<void> }) {
  return (
    <form
      action={async () => {
        await action();
        focusSectionHeading();
      }}
    >
      <UnlinkButton />
    </form>
  );
}

function UnlinkButton() {
  const t = useTranslations("transactions.plannedLink");
  const { pending } = useFormStatus();

  return (
    <Button type="submit" variant="icon" pending={pending} data-tip={t("unlink")}>
      <Icon icon={pending ? CircleNotch : LinkBreak} />
      <span className="sr-only">{pending ? t("unlinkPending") : t("unlink")}</span>
    </Button>
  );
}
