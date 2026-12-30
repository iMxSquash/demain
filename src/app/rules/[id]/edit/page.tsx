import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { BackLink } from "../../../../components/back-link";
import { SURFACE_CARD_CLASS } from "../../../../components/card-class";
import { Page } from "../../../../components/page";
import { INTRO_CLASS, PageHeader } from "../../../../components/page-header";
import { listAccounts } from "../../../../ledger/accounts";
import { listCategories } from "../../../../ledger/categories";
import { getRule, RuleNotFoundError } from "../../../../ledger/categorization-rules";
import { withDatabase } from "../../../../storage/with-database";
import { requireSession } from "../../../auth/session";
import { EditPageLoading } from "../../../edit-page-loading";
import { categoryOptionsOf } from "../../../entity-options";
import { updateRuleAction } from "../../actions";
import { RuleForm } from "../../rule-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("rules");
  return { title: t("editMetaTitle") };
}

export default function EditRulePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Page width="narrow">
      <Suspense fallback={<EditPageLoading back={<BackToRules />} fieldCount={4} />}>
        <EditRule params={params} />
      </Suspense>
    </Page>
  );
}

function BackToRules() {
  const t = useTranslations("rules");

  return <BackLink href="/rules">{t("backToRules")}</BackLink>;
}

async function EditRule({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  // The id comes from the URL, which the shared App Shell cannot hold: it is read here.
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id)) notFound();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  const [t, common] = await Promise.all([getTranslations("rules"), getTranslations("common")]);

  let data;
  try {
    data = withDatabase((db) => ({
      rule: getRule(db, id),
      accounts: listAccounts(db, { includeArchived: true }),
      categories: listCategories(db, { includeArchived: true }),
    }));
  } catch (error) {
    if (error instanceof RuleNotFoundError) notFound();
    throw error;
  }
  const { rule, accounts, categories } = data;
  const archivedName = (name: string) => `${name} ${t("archivedSuffix")}`;

  return (
    <>
      <PageHeader title={t("editTitle")} back={<BackToRules />}>
        <p className={INTRO_CLASS}>{t("editIntro")}</p>
      </PageHeader>
      <div className={SURFACE_CARD_CLASS}>
        <RuleForm
          action={updateRuleAction.bind(null, rule.id)}
          initialValues={{
            operator: rule.operator,
            value: rule.value,
            accountId: rule.accountId === null ? "" : String(rule.accountId),
            categoryId: String(rule.categoryId),
          }}
          accounts={categoryOptionsOf(accounts, rule.accountId, archivedName)}
          categories={categoryOptionsOf(categories, rule.categoryId, archivedName)}
          submitLabel={common("saveChanges")}
        />
      </div>
    </>
  );
}
