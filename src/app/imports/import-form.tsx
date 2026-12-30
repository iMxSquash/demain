"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
} from "react";

import { EntitySelect } from "../entity-select";
import { Amount } from "../../components/amount";
import { Button } from "../../components/button";
import { Checkbox } from "../../components/checkbox";
import { fileKey } from "../../components/chosen-files";
import { DataTable } from "../../components/data-display";
import { FileInput } from "../../components/file-input";
import { Notice } from "../../components/notice";
import type { KnownStatementAccount } from "../../domain/account-match";
import type { AssertionLinkSnapshot } from "../../domain/import-assertions";
import type { EmptyAccount } from "../../ledger/accounts";
import type { EnteredPaymentEntry } from "../../ledger/planned-matching";
import type { TransferCandidate } from "../../ledger/transfer-links";
import { CSV_DATE_FORMATS, CSV_DELIMITERS, type CsvMapping } from "../../domain/import-csv";
import { isAmountText } from "../../domain/money";
import { withoutEmptyFilePlaceholders } from "../form-files";
import { CONTROL_CLASS, FORM_CLASS, FormField, FormRow } from "../form-field";
import { Modal } from "../modal";
import { readMappingAction } from "./actions";
import { FilePreview } from "./file-preview";
import {
  AMOUNT_KINDS,
  readMappingFields,
  type ImportFormState,
  type ImportView,
  type MappingFields,
} from "./import-form-data";
import { useReviewSession } from "./review-session";
import type { MappingsBySource } from "./stage-sources";
import { useStaging } from "./use-staging";
import { Select } from "../../components/select";

const DELIMITER_KEY = { ";": "semicolon", ",": "comma", "\t": "tab" } as const;

type ColumnField = "dateColumn" | "labelColumn" | "amountColumn" | "debitColumn" | "creditColumn";

function ColumnInput({ name, fields }: { name: ColumnField; fields: MappingFields }) {
  const t = useTranslations("imports");

  return (
    <FormField id={name} label={t(name)}>
      <input
        id={name}
        name={name}
        inputMode="numeric"
        defaultValue={fields[name]}
        className={CONTROL_CLASS}
      />
    </FormField>
  );
}

function ChoiceSelect<T extends string>({
  name,
  values,
  defaultValue,
  optionLabel,
}: {
  name: "delimiter" | "dateFormat" | "amountKind";
  values: readonly T[];
  defaultValue: T;
  optionLabel: (value: T) => string;
}) {
  const t = useTranslations("imports");

  return (
    <FormField id={name} label={t(name)}>
      <Select id={name} name={name} defaultValue={defaultValue}>
        {values.map((value) => (
          <option key={value} value={value}>
            {optionLabel(value)}
          </option>
        ))}
      </Select>
    </FormField>
  );
}

function MappingFieldset({ fields }: { fields: MappingFields }) {
  const t = useTranslations("imports");

  return (
    <fieldset>
      <legend className="mb-2 text-title">{t("mappingHeading")}</legend>
      <p className="mb-5 max-w-[60ch] text-text-muted">{t("mappingHint")}</p>
      <input type="hidden" name="mappingPresent" value="1" />
      <FormRow>
        <ChoiceSelect
          name="delimiter"
          values={CSV_DELIMITERS}
          defaultValue={fields.delimiter}
          optionLabel={(value) => t(`delimiters.${DELIMITER_KEY[value]}`)}
        />
        <Checkbox name="hasHeader" defaultChecked={fields.hasHeader} label={t("hasHeader")} />
        <ColumnInput name="dateColumn" fields={fields} />
        <ChoiceSelect
          name="dateFormat"
          values={CSV_DATE_FORMATS}
          defaultValue={fields.dateFormat}
          optionLabel={(value) => t(`dateFormats.${value}`)}
        />
        <ColumnInput name="labelColumn" fields={fields} />
        <ChoiceSelect
          name="amountKind"
          values={AMOUNT_KINDS}
          defaultValue={fields.amountKind}
          optionLabel={(value) => t(`amountKinds.${value}`)}
        />
        <ColumnInput name="amountColumn" fields={fields} />
        <ColumnInput name="debitColumn" fields={fields} />
        <ColumnInput name="creditColumn" fields={fields} />
      </FormRow>
    </fieldset>
  );
}

function RawRows({ rows }: { rows: string[][] }) {
  const t = useTranslations("imports");
  const width = Math.max(...rows.map((row) => row.length));

  return (
    <DataTable caption={t("rawHeading")} roundsRows>
      <thead>
        <tr>
          {Array.from({ length: width }, (_, index) => (
            <th key={index} scope="col">
              {t("rawColumn", { number: index + 1 })}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, rowIndex) => (
          <tr key={rowIndex}>
            {row.map((cell, cellIndex) => (
              <td key={cellIndex} className="text-text-muted">
                {isAmountText(cell) ? <Amount>{cell}</Amount> : cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </DataTable>
  );
}

export function ImportForm({
  accounts,
  overflowAccounts,
  assertionSnapshot,
  enteredPayments,
  transferCandidates,
  emptyAccounts,
  accountsWithImports,
  knownAccounts,
  defaultAccountId,
}: Pick<ImportView, "accounts" | "overflowAccounts"> & {
  assertionSnapshot: AssertionLinkSnapshot;
  enteredPayments: EnteredPaymentEntry[];
  transferCandidates: TransferCandidate[];
  emptyAccounts: EmptyAccount[];
  accountsWithImports: number[];
  knownAccounts: KnownStatementAccount[];
  /** The account chosen from the start; null when nothing tells which one it is. */
  defaultAccountId: number | null;
}) {
  const t = useTranslations("imports");
  const [state, setState] = useState<ImportFormState | null>(null);
  const [previewed, setPreviewed] = useState<{ file: File; accountText: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const { setReview, finishedReviews } = useReviewSession();
  const { staging, stageFiles } = useStaging();
  const closePreview = useCallback(() => setPreviewed(null), []);

  // Next.js hides a page it leaves with its state: coming back must not open the dialog again.
  useLayoutEffect(() => closePreview, [closePreview]);

  function openPreview(file: File) {
    const accountText =
      formRef.current === null ? "" : String(new FormData(formRef.current).get("accountId") ?? "");
    setPreviewed({ file, accountText });
  }

  async function stageThenReview(
    files: File[],
    accountText: string,
    mapping: CsvMapping | null,
    fallback: () => void,
  ) {
    // A mapping set by hand belongs to the lone file of the mapping form.
    const mappings: MappingsBySource = mapping === null ? {} : { 0: mapping };
    const staged = await stageFiles(files, accountText, { columns: {}, mappings });
    // A lone CSV whose columns are not found goes back to the mapping form.
    if (files.length === 1 && staged[0]?.needsMapping === true) {
      fallback();
      return;
    }
    // `/imports` stays mounted while hidden: back from the review, it must not show this file's mapping.
    setState(null);
    setReview((current) => ({
      session: (current?.session ?? 0) + 1,
      accountId: Number(accountText),
      sources: files,
      files: staged,
      overflowAccounts,
      storedOverflowAccounts: overflowAccounts,
      assertionSnapshot,
      enteredPayments,
      transferCandidates,
      emptyAccounts,
      accountsWithImports,
      knownAccounts,
      overflowChoices: [],
      columnChoices: {},
      mappings,
      batch: 1,
    }));
    router.push("/imports/review");
  }

  // The action is called by hand rather than through the form's `action`: React
  // would reset the form afterwards and the chosen file would be lost.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = withoutEmptyFilePlaceholders(new FormData(event.currentTarget));
    const files = formData
      .getAll("file")
      .filter((file): file is File => file instanceof File && file.size > 0);
    const accountText = String(formData.get("accountId") ?? "");
    const showMappingForm = () =>
      startTransition(async () => {
        setState(await readMappingAction(formData));
      });
    // Every file opens the review, a mapped one too: nothing is recorded before it (ADR-016).
    if (files.length > 0 && accountText !== "") {
      const mapping = readMappingFields(formData);
      // Nothing to read the file with: said at once, and the fields stay as typed.
      if (state !== null && state.mapping !== null && mapping === null) {
        setState({ ...state, status: "error", message: t("mappingIncomplete") });
        return;
      }
      // The mapping form stays in view while its file is read.
      if (mapping === null) setState(null);
      void stageThenReview(files, accountText, mapping, showMappingForm);
      return;
    }
    // The action says what is missing.
    showMappingForm();
  }

  // The mapping form describes one file and one account: any change makes it stale.
  const discardMapping = () => setState(null);

  return (
    <>
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="@container flex flex-col gap-5"
        noValidate
      >
        <div className={FORM_CLASS}>
          <FormField id="accountId" label={t("accountLabel")}>
            <EntitySelect
              id="accountId"
              name="accountId"
              onChange={discardMapping}
              options={accounts}
              placeholder={t("chooseAccount")}
              defaultValue={defaultAccountId ?? ""}
            />
          </FormField>
          <FormField id="file" label={t("fileLabel")} hint={t("fileHint")}>
            <FileInput
              key={finishedReviews}
              id="file"
              name="file"
              multiple
              isDropZone
              accept=".pdf,.xls,.csv,.ofx,.qfx,.txt,application/pdf,application/vnd.ms-excel,text/csv,application/x-ofx"
              onFilesChange={discardMapping}
              onPreview={openPreview}
            />
          </FormField>
        </div>

        {state !== null && state.mapping !== null ? (
          <div className="flex min-w-0 flex-col gap-6 border-t border-divider pt-6">
            {state.rawRows.length > 0 ? <RawRows rows={state.rawRows} /> : null}
            <MappingFieldset key={JSON.stringify(state.mapping)} fields={state.mapping} />
          </div>
        ) : null}

        <div aria-live="polite" className="flex flex-col gap-3 empty:-mt-5">
          {staging === null ? null : (
            <p role="status" className="text-caption text-text-muted">
              {t("staged.reading", { ...staging })}
            </p>
          )}
          {state === null ? null : (
            <Notice tone={state.status === "error" ? "error" : "warning"}>{state.message}</Notice>
          )}
        </div>

        <div className="flex flex-wrap gap-3">
          <Button
            type="submit"
            pending={isPending || staging !== null}
            pendingLabel={t("previewSubmitPending")}
          >
            {t("previewSubmit")}
          </Button>
        </div>
      </form>
      <Modal
        isOpen={previewed !== null}
        onClose={closePreview}
        title={previewed?.file.name ?? ""}
        isForm
      >
        {previewed === null ? null : (
          <FilePreview
            key={fileKey(previewed.file)}
            file={previewed.file}
            accountText={previewed.accountText}
          />
        )}
      </Modal>
    </>
  );
}
