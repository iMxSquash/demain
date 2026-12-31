"use client";

import { useTranslations } from "next-intl";
import { createContext, useActionState, useContext, useId, useState, type ReactNode } from "react";

import { Button } from "../../components/button";
import { WRAPPING_LABEL_CLASS } from "../../components/button-class";
import { Checkbox } from "../../components/checkbox";
import { EntitySelect } from "../entity-select";
import { FormField } from "../form-field";
import { useFocusFirstError } from "../use-focus-first-error";
import { categorizeTransactionsAction } from "./actions";
import styles from "./categories.module.css";
import { readSelection, toggleAll, toggleRow, type QueueSelection } from "./queue-selection";

interface QueueSelectionContextValue {
  selected: ReadonlySet<number>;
  selection: QueueSelection;
  onToggleRow: (id: number) => void;
  onToggleAll: () => void;
}

const QueueSelectionContext = createContext<QueueSelectionContextValue | null>(null);

function useQueueSelection(): QueueSelectionContextValue {
  const context = useContext(QueueSelectionContext);
  if (context === null) {
    throw new Error("Queue selection components must be rendered inside QueueSelectionProvider.");
  }
  return context;
}

export function QueueSelectionProvider({
  ids,
  children,
}: {
  ids: readonly number[];
  children: ReactNode;
}) {
  const [selected, setSelected] = useState<ReadonlySet<number>>(() => new Set());
  const selection = readSelection(selected, ids);
  // Next.js keeps hidden pages alive: drop departed rows from state so a transaction that returns
  // to the queue later does not come back checked.
  if (selection.ids.length !== selected.size) {
    setSelected(new Set(selection.ids));
  }

  return (
    <QueueSelectionContext
      value={{
        selected,
        selection,
        onToggleRow: (id) => setSelected((current) => toggleRow(current, id)),
        onToggleAll: () => setSelected((current) => toggleAll(current, ids)),
      }}
    >
      {children}
    </QueueSelectionContext>
  );
}

export function SelectTransaction({ id, label }: { id: number; label: string }) {
  const t = useTranslations("categories");
  const { selected, onToggleRow } = useQueueSelection();

  return (
    <div className={styles.pick}>
      <Checkbox
        checked={selected.has(id)}
        onChange={() => onToggleRow(id)}
        aria-label={t("selectOne", { transaction: label })}
      />
    </div>
  );
}

interface BulkCategorizeFormProps {
  ids: readonly number[];
  categories: readonly { id: number; name: string }[];
}

function BulkCategorizeForm({ ids, categories }: BulkCategorizeFormProps) {
  const t = useTranslations("categories");
  const [state, formAction, isPending] = useActionState(categorizeTransactionsAction, null);
  const formRef = useFocusFirstError(state);
  const selectId = useId();

  return (
    <form ref={formRef} action={formAction} className={styles.bulkForm}>
      {ids.map((id) => (
        <input key={id} type="hidden" name="transactionId" value={id} />
      ))}
      <div className={styles.bulkSelect}>
        <FormField id={selectId} label={t("categoryForSelection")} hideLabel error={state?.message}>
          <EntitySelect
            // React ignores a new defaultValue on a mounted select: remount to restore the choice.
            key={state?.values.categoryId ?? ""}
            id={selectId}
            name="categoryId"
            defaultValue={state?.values.categoryId ?? ""}
            options={categories}
            placeholder={t("choose")}
          />
        </FormField>
      </div>
      <div className={styles.bulkRule}>
        <Checkbox
          name="createRules"
          defaultChecked={state?.values.createRules ?? false}
          label={t("ruleCreateMany")}
        />
      </div>
      <Button
        type="submit"
        variant="primary"
        pending={isPending}
        pendingLabel={t("categorizePending")}
        className={`${WRAPPING_LABEL_CLASS} ${styles.bulkSubmit}`}
      >
        {t("categorizeSelection", { count: ids.length })}
      </Button>
    </form>
  );
}

export function QueueSelectionBar({
  categories,
}: {
  categories: readonly { id: number; name: string }[];
}) {
  const t = useTranslations("categories");
  const { selection, onToggleAll } = useQueueSelection();
  const count = selection.ids.length;

  return (
    <div className={styles.bar}>
      <div className={styles.barHeader}>
        <Checkbox
          ref={(node) => {
            if (node !== null) node.indeterminate = selection.checked === "mixed";
          }}
          checked={selection.checked === true}
          onChange={onToggleAll}
          label={t("selectAll")}
        />
        <p role="status" className="text-body text-text-muted">
          {t("selectedCount", { count })}
        </p>
      </div>
      {count > 0 ? <BulkCategorizeForm ids={selection.ids} categories={categories} /> : null}
    </div>
  );
}
