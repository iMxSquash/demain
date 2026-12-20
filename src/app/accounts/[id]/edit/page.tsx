import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { BackLink } from "../../../../components/back-link";
import { SURFACE_CARD_CLASS } from "../../../../components/card-class";
import { Page } from "../../../../components/page";
import { PageHeader, PageHeaderSkeleton } from "../../../../components/page-header";
import { SkeletonFields, SkeletonRegion } from "../../../../components/skeleton";
import { splitBalanceSide } from "../../../../domain/amount-syntax";
import { formatEditableAmount } from "../../../../domain/money";
import { overflowTargetsOf } from "../../../../domain/overflow";
import { AccountNotFoundError, getAccount, listAccounts } from "../../../../ledger/accounts";
import { withDatabase } from "../../../../storage/with-database";
import { AccountForm } from "../../account-form";
import { updateAccountAction } from "../../actions";
import { requireSession } from "../../../auth/session";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("accounts");
  return { title: t("editMetaTitle") };
}

// The back link shows at once; the title holds the name of the account, so it waits for the
// database with the form.
export default function EditAccountPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Page width="narrow">
      <Suspense fallback={<EditAccountLoading />}>
        <EditAccount params={params} />
      </Suspense>
    </Page>
  );
}

function EditAccountLoading() {
  const t = useTranslations("accounts");
  const loading = useTranslations("loading");

  return (
    <>
      <PageHeaderSkeleton back={<BackLink href="/accounts">{t("backToAccounts")}</BackLink>} />
      <div className={`skeleton-card ${SURFACE_CARD_CLASS}`}>
        <SkeletonRegion label={loading("form")}>
          <SkeletonFields count={7} />
        </SkeletonRegion>
      </div>
    </>
  );
}

async function EditAccount({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  // The id comes from the URL, which the shared App Shell cannot hold: it is read here.
  const { id: rawId } = await params;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id)) notFound();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  const [t, common] = await Promise.all([getTranslations("accounts"), getTranslations("common")]);

  let account;
  let overflowOptions;
  try {
    ({ account, overflowOptions } = withDatabase((db) => ({
      account: getAccount(db, id),
      overflowOptions: overflowTargetsOf(listAccounts(db)).filter((other) => other.id !== id),
    })));
  } catch (error) {
    if (error instanceof AccountNotFoundError) notFound();
    throw error;
  }

  const opening = splitBalanceSide(account.openingBalance);

  return (
    <>
      <PageHeader
        title={t("editTitle", { name: account.name })}
        back={<BackLink href="/accounts">{t("backToAccounts")}</BackLink>}
      />
      <div className={SURFACE_CARD_CLASS}>
        <AccountForm
          action={updateAccountAction.bind(null, account.id)}
          initialValues={{
            name: account.name,
            kind: account.kind,
            currency: account.currency,
            openingDate: account.openingDate,
            openingBalance: formatEditableAmount(opening.magnitude, account.currency),
            openingBalanceSide: opening.side,
            depositCeiling:
              account.depositCeiling === null
                ? ""
                : formatEditableAmount(account.depositCeiling, account.currency),
            overflowAccountId:
              account.overflowAccountId === null ? "" : String(account.overflowAccountId),
          }}
          overflowOptions={overflowOptions}
          submitLabel={common("saveChanges")}
        />
      </div>
    </>
  );
}
