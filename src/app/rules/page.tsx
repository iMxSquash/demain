import {
  ArrowDown,
  ArrowUp,
  ListChecks,
  PencilSimple,
  Tag,
  Trash,
} from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { cache, Suspense } from "react";

import { BackLink } from "../../components/back-link";
import { DataTable, EmptyState } from "../../components/data-display";
import { Icon } from "../../components/icon";
import { IconButton, IconButtonSlot } from "../../components/icon-button";
import { Page } from "../../components/page";
import { INTRO_CLASS, PageHeader } from "../../components/page-header";
import { PageSection } from "../../components/page-section";
import { RowActionLink, RowActions } from "../../components/row-actions";
import { SkeletonBlock, SkeletonDataTable, SkeletonRegion } from "../../components/skeleton";
import { listAccounts } from "../../ledger/accounts";
import { listCategories } from "../../ledger/categories";
import { listRules } from "../../ledger/categorization-rules";
import { withDatabase } from "../../storage/with-database";
import { AddDialog, type AddDialogVariant } from "../add-dialog";
import { requireSession } from "../auth/session";
import { AddCategory } from "../categories/add-category";
import { tagDataRead } from "../data-cache";
import { ConfirmActionButton } from "../confirm-action-button";
import { deleteRuleAction, createRuleAction, moveRuleAction } from "./actions";
import { RuleForm } from "./rule-form";
import { VocabularySection } from "./vocabulary-section";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("rules");
  return { title: t("metaTitle") };
}

// One read for the whole request: every section below asks for it and gets the same answer.
const readRules = cache(async () => {
  // Inside the `Suspense` of each section, so the page itself joins the prefetched App Shell (ADR-023).
  await requireSession();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  return readRulesFromDatabase();
});

async function readRulesFromDatabase() {
  "use cache";
  tagDataRead();
  return withDatabase((db) => ({
    rules: listRules(db),
    // Archived ones are kept to name the rules that still point to them.
    accounts: listAccounts(db, { includeArchived: true }),
    categories: listCategories(db, { includeArchived: true }),
  }));
}

// The sections show their heading at once and hold only the data in a `Suspense`, so a slow read
// never delays the rest of the page.
export default async function RulesPage() {
  const [t, categories] = await Promise.all([
    getTranslations("rules"),
    getTranslations("categories"),
  ]);

  return (
    <Page>
      <PageHeader
        title={t("title")}
        back={<BackLink href="/categories">{categories("backToCategories")}</BackLink>}
        actions={
          <Suspense fallback={<SkeletonBlock className="h-11 w-40 rounded-pill" />}>
            <AddAction />
          </Suspense>
        }
      >
        <p className={INTRO_CLASS}>{t("intro")}</p>
      </PageHeader>

      <PageSection id="list-heading" heading={t("listHeading")} card>
        <Suspense fallback={<RuleListLoading />}>
          <RuleList />
        </Suspense>
      </PageSection>

      <VocabularySection />
    </Page>
  );
}

// The same `thead` for the loaded table and for its skeleton.
function RulesHead() {
  const t = useTranslations("rules");

  return (
    <thead>
      <tr>
        <th scope="col">{t("columns.order")}</th>
        <th scope="col">{t("columns.condition")}</th>
        <th scope="col">{t("columns.account")}</th>
        <th scope="col">{t("columns.category")}</th>
        <th scope="col" className="text-right">
          {t("columns.actions")}
        </th>
      </tr>
    </thead>
  );
}

function RuleListLoading() {
  const t = useTranslations("rules");
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("table")}>
      <SkeletonDataTable
        caption={t("caption")}
        head={<RulesHead />}
        columns={["start", "start", "start", "start", "end"]}
        rows={4}
      />
    </SkeletonRegion>
  );
}

async function RuleList() {
  const [t, { rules, accounts, categories }] = await Promise.all([
    getTranslations("rules"),
    readRules(),
  ]);
  const accountName = new Map(accounts.map((account) => [account.id, account.name]));
  const categoryName = new Map(
    categories.map((category) => [
      category.id,
      category.archived ? `${category.name} ${t("archivedSuffix")}` : category.name,
    ]),
  );

  if (rules.length === 0) {
    if (categories.every((category) => category.archived)) {
      return (
        <EmptyState icon={Tag} action={<AddCategory />}>
          {t("noCategory")}
        </EmptyState>
      );
    }
    return (
      <EmptyState icon={ListChecks} action={<AddRule />}>
        {t("empty")}
      </EmptyState>
    );
  }

  return (
    <DataTable caption={t("caption")}>
      <RulesHead />
      <tbody>
        {rules.map((rule, index) => {
          const subject = t("condition", {
            operator: t(`operators.${rule.operator}`),
            value: rule.value,
          });
          return (
            <tr key={rule.id}>
              <td>{index + 1}</td>
              <th scope="row">{subject}</th>
              <td>
                {rule.accountId === null
                  ? t("allAccounts")
                  : (accountName.get(rule.accountId) ?? "")}
              </td>
              <td>{categoryName.get(rule.categoryId) ?? ""}</td>
              <td>
                <RowActions>
                  {index === 0 ? (
                    <IconButtonSlot />
                  ) : (
                    <form action={moveRuleAction.bind(null, rule.id, "up")}>
                      <IconButton
                        type="submit"
                        icon={ArrowUp}
                        label={`${t("moveUp")} ${subject}`}
                        tip={t("moveUp")}
                      />
                    </form>
                  )}
                  {index === rules.length - 1 ? (
                    <IconButtonSlot />
                  ) : (
                    <form action={moveRuleAction.bind(null, rule.id, "down")}>
                      <IconButton
                        type="submit"
                        icon={ArrowDown}
                        label={`${t("moveDown")} ${subject}`}
                        tip={t("moveDown")}
                      />
                    </form>
                  )}
                  <RowActionLink
                    href={`/rules/${rule.id}/edit`}
                    icon={PencilSimple}
                    label={t("edit")}
                    subject={subject}
                  />
                  <ConfirmActionButton
                    action={deleteRuleAction.bind(null, rule.id)}
                    label={t("delete")}
                    icon={<Icon icon={Trash} />}
                    subject={subject}
                    title={t("deleteTitle")}
                    message={t("deleteMessage")}
                    confirmLabel={t("deleteConfirm")}
                  />
                </RowActions>
              </td>
            </tr>
          );
        })}
      </tbody>
    </DataTable>
  );
}

/**
 * "Add a rule" and its dialog. A rule gives a category: without one, the button adds the category
 * first. Without anything the list holds the only button.
 */
async function AddAction() {
  const { rules, categories } = await readRules();

  if (categories.some((category) => !category.archived)) return <AddRule variant="primary" />;
  return rules.length === 0 ? null : <AddCategory variant="primary" />;
}

async function AddRule({ variant }: { variant?: AddDialogVariant }) {
  const [t, { accounts, categories }] = await Promise.all([getTranslations("rules"), readRules()]);

  return (
    <AddDialog label={t("addHeading")} variant={variant}>
      <RuleForm
        action={createRuleAction}
        accounts={accounts.filter((account) => !account.archived)}
        categories={categories.filter((category) => !category.archived)}
        submitLabel={t("addSubmit")}
      />
    </AddDialog>
  );
}
