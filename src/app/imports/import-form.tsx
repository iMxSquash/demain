"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useEffectEvent,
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
import { CSV_DATE_FORMATS, CSV_DELIMITERS } from "../../domain/import-csv";
import { isAmountText } from "../../domain/money";
import { withoutEmptyFilePlaceholders } from "../form-files";
import { CONTROL_CLASS, FORM_CLASS, FormField, FormRow } from "../form-field";
import { Modal } from "../modal";
import { readMappingAction } from "./actions";
import { groupFiles } from "./file-groups";
import { FilePreview } from "./file-preview";
import {
  AMOUNT_KINDS,
  readMappingFields,
  type ImportFormState,
  type ImportView,
  type MappingFields,
} from "./import-form-data";
import { useReviewSession, type LedgerSnapshot } from "./review-session";
import { useOpenReview } from "./use-open-review";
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
  defaultAccountId,
  ...ledger
}: Pick<ImportView, "accounts"> &
  LedgerSnapshot & {
    /** The account chosen from the start; null when the files are to tell which one it is. */
    defaultAccountId: number | null;
  }) {
  const t = useTranslations("imports");
  const [state, setState] = useState<ImportFormState | null>(null);
  // Why the files chosen without an account open nothing.
  const [problems, setProblems] = useState<string[]>([]);
  // Null until the user chooses: the default follows the accounts, which can be added meanwhile.
  const [chosenAccount, setChosenAccount] = useState<string | null>(null);
  const accountText = chosenAccount ?? String(defaultAccountId ?? "");
  const [previewed, setPreviewed] = useState<{ file: File; accountText: string } | null>(null);
  const [isPending, startTransition] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const { setQueue, setSorting, finishedReviews } = useReviewSession();
  const { staging, identifyFiles, openReview, dropReading } = useOpenReview(ledger);
  const closePreview = useCallback(() => setPreviewed(null), []);

  const keepEarlyAccount = useEffectEvent(() => {
    const select = formRef.current?.querySelector<HTMLSelectElement>("select[name=accountId]");
    if (select && select.value !== accountText) setChosenAccount(select.value);
  });
  // React keeps an account chosen before hydration, without a change event: it is read here.
  useEffect(() => keepEarlyAccount(), []);

  // Next.js hides a page it leaves with its state: coming back must not open the dialog again.
  useLayoutEffect(() => closePreview, [closePreview]);

  function openPreview(file: File) {
    // shortcut: a file in another currency is previewed with the symbol of the first account, until the preview reads a file without one.
    setPreviewed({ file, accountText: accountText || String(accounts[0]?.id ?? "") });
  }

  const showMappingForm = (formData: FormData) =>
    startTransition(async () => {
      setState(await readMappingAction(formData));
    });

  // The files say which account they are about: one is reviewed at once, several are sorted first.
  async function openIdentified(files: File[], formData: FormData) {
    const identified = await identifyFiles(files);
    if (identified === null) return;
    const [group, ...others] = groupFiles(identified, accounts, ledger.knownAccounts);
    if (group === undefined) {
      setProblems(
        identified.map(({ fileName, message }) =>
          t("staged.summary.failed", { name: fileName, message }),
        ),
      );
      return;
    }
    if (others.length > 0) {
      setQueue(null);
      setSorting({ sources: files, files: identified });
      router.push("/imports/sort");
      return;
    }
    const accountId = group.proposedAccountId;
    if (accountId === null) {
      setProblems([t("accountNotFound", { count: group.files.length })]);
      return;
    }
    if (await openReview({ accountId, sources: files, queue: null })) return;
    // The mapping belongs to an account: the field shows the one found.
    setChosenAccount(String(accountId));
    formData.set("accountId", String(accountId));
    showMappingForm(formData);
  }

  // The action is called by hand rather than through the form's `action`: React
  // would reset the form afterwards and the chosen file would be lost.
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = withoutEmptyFilePlaceholders(new FormData(event.currentTarget));
    const files = formData
      .getAll("file")
      .filter((file): file is File => file instanceof File && file.size > 0);
    setProblems([]);
    // The action says what is missing.
    if (files.length === 0) {
      showMappingForm(formData);
      return;
    }
    if (accountText === "") {
      setState(null);
      await openIdentified(files, formData);
      return;
    }
    // Every file opens the review, a mapped one too: nothing is recorded before it (ADR-016).
    const mapping = readMappingFields(formData);
    // Nothing to read the file with: said at once, and the fields stay as typed.
    if (state !== null && state.mapping !== null && mapping === null) {
      setState({ ...state, status: "error", message: t("mappingIncomplete") });
      return;
    }
    // The mapping form stays in view while its file is read.
    if (mapping === null) setState(null);
    const isOpened = await openReview({
      accountId: Number(accountText),
      sources: files,
      mapping,
      queue: null,
    });
    // `/imports` stays mounted while hidden: back from the review, it must not show this file's mapping.
    if (isOpened) setState(null);
    // A lone CSV whose columns are not found goes back to the mapping form.
    else showMappingForm(formData);
  }

  // The mapping form, the messages and a reading are about these files and this account: any change makes them stale.
  const discardMessages = () => {
    dropReading();
    setState(null);
    setProblems([]);
  };

  return (
    <>
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        className="@container flex flex-col gap-5"
        noValidate
      >
        <div className={FORM_CLASS}>
          <FormField id="accountId" label={t("accountLabel")} hint={t("accountHint")}>
            <EntitySelect
              id="accountId"
              name="accountId"
              onChange={(event) => {
                setChosenAccount(event.currentTarget.value);
                discardMessages();
              }}
              options={accounts}
              placeholder={t("detectAccount")}
              value={accountText}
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
              onFilesChange={discardMessages}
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
          {problems.map((problem, position) => (
            <Notice key={position} tone="error">
              <span className="wrap-anywhere">{problem}</span>
            </Notice>
          ))}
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
