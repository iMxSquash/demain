import { Archive, ArrowCounterClockwise, PencilSimple } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { cache, Suspense, type ReactNode } from "react";

import { PageSection } from "../../components/page-section";
import { Page } from "../../components/page";
import { PageHeader } from "../../components/page-header";
import { RowActionLink, RowActions } from "../../components/row-actions";
import { SkeletonBlock, SkeletonLine, SkeletonRegion } from "../../components/skeleton";
import { listAccounts } from "../../ledger/accounts";
import { SURFACE_CARD_CLASS } from "../../components/card-class";
import { CategoryDot } from "../../components/category-dot";
import { categoryIconOf } from "../../components/category-icons";
import { CHIP_DISC_CLASS } from "../../components/chip";
import { CountBadge } from "../../components/data-display";
import { Disclosure } from "../../components/disclosure";
import { FocusKeeper } from "../../components/focus-keeper";
import { Icon } from "../../components/icon";
import {
  categoryColorOf,
  DEFAULT_CATEGORY_COLOR,
  DEFAULT_CATEGORY_ICON,
} from "../../domain/category";
import { listCategories, type Category } from "../../ledger/categories";
import { listUncategorizedTransactions } from "../../ledger/transactions";
import { withDatabase } from "../../storage/with-database";
import { ConfirmActionButton } from "../confirm-action-button";
import { roundButtonClass } from "../../components/round-button";
import { archiveCategoryAction, createCategoryAction, reactivateCategoryAction } from "./actions";
import styles from "./categories.module.css";
import { CategoryForm } from "./category-form";
import { ToCategorizeQueue } from "./to-categorize-queue";
import { requireSession } from "../auth/session";
import { tagDataRead } from "../data-cache";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("categories");
  return { title: t("metaTitle") };
}

// One read for the whole request: every section below asks for it and gets the same answer.
const readCategories = cache(async () => {
  // Inside the `Suspense` of each section, so the page itself joins the prefetched App Shell (ADR-023).
  await requireSession();
  // The page reads the database: it must run per request, never at build time.
  await connection();
  return readCategoriesFromDatabase();
});

async function readCategoriesFromDatabase() {
  "use cache";
  tagDataRead();
  return withDatabase((db) => {
    const all = listCategories(db, { includeArchived: true });
    return {
      accounts: listAccounts(db, { includeArchived: true }),
      categories: all.filter((category) => !category.archived),
      archivedCategories: all.filter((category) => category.archived),
      queue: listUncategorizedTransactions(db),
    };
  });
}

const QUEUE_HEADING_ID = "queue-heading";
const LIST_HEADING_ID = "list-heading";

// One row of a list of categories: the loaded list and its skeleton have the same box.
const CATEGORY_LIST_CLASS = "divide-y divide-divider";
const CATEGORY_ROW_CLASS =
  "grid min-h-16 grid-cols-[0.5rem_2rem_minmax(0,1fr)_auto] items-center gap-3";

// The sections show their heading at once and hold only the data in a `Suspense`, so a slow read
// never delays the rest of the page. The form to add a category needs no data: it is drawn at once.
export default async function CategoriesPage() {
  const t = await getTranslations("categories");

  return (
    <Page>
      <PageHeader title={t("title")} />

      <PageSection
        id={QUEUE_HEADING_ID}
        heading={t("queueHeading")}
        badge={
          <Suspense fallback={null}>
            <QueueCount />
          </Suspense>
        }
        takesFocus
        card
      >
        <Suspense fallback={<QueueLoading />}>
          <Queue />
        </Suspense>
      </PageSection>

      <PageSection id={LIST_HEADING_ID} heading={t("listHeading")} takesFocus card>
        <Suspense fallback={<CategoryListLoading />}>
          <CategoryList />
        </Suspense>
      </PageSection>

      {/* Nothing is drawn for it while it loads: most of the time there is no archived category. */}
      <Suspense fallback={null}>
        <ArchivedCategories />
      </Suspense>

      <PageSection id="new-heading" heading={t("addHeading")} card>
        <CategoryForm
          action={createCategoryAction}
          initialName=""
          initialIcon={DEFAULT_CATEGORY_ICON}
          initialColor={DEFAULT_CATEGORY_COLOR}
          submitLabel={t("addSubmit")}
        />
      </PageSection>
    </Page>
  );
}

const placeholders = (count: number) => Array.from({ length: count }, (_, index) => index);

function QueueLoading() {
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("list")}>
      <div className={styles.queue}>
        {placeholders(3).map((row) => (
          <div key={row} className="flex items-center gap-4 py-4">
            <div className="min-w-0 flex-1">
              <SkeletonLine width="1/2" />
              <SkeletonLine size="caption" width="1/3" />
            </div>
            <SkeletonBlock className="h-12 w-40 rounded-control" />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

/** Decorative: the list under the heading already says how many rows it has. */
async function QueueCount() {
  const { queue } = await readCategories();

  return queue.length === 0 ? null : <CountBadge count={queue.length} decorative />;
}

async function Queue() {
  const { accounts, categories, queue } = await readCategories();

  return (
    <ToCategorizeQueue
      queue={queue}
      accounts={accounts}
      categories={categories}
      headingId={QUEUE_HEADING_ID}
    />
  );
}

function CategoryListLoading() {
  const loading = useTranslations("loading");

  return (
    <SkeletonRegion label={loading("list")} className={CATEGORY_LIST_CLASS}>
      {placeholders(4).map((row) => (
        <div key={row} className={CATEGORY_ROW_CLASS}>
          <SkeletonBlock className="size-2 rounded-pill" />
          <SkeletonBlock className="size-8 rounded-pill" />
          <div>
            <SkeletonLine width="1/3" />
            <SkeletonLine size="caption" width="1/4" />
          </div>
        </div>
      ))}
    </SkeletonRegion>
  );
}

async function CategoryRow({ category, children }: { category: Category; children: ReactNode }) {
  const t = await getTranslations("categories");
  const color = categoryColorOf(category.color);

  return (
    <li className={CATEGORY_ROW_CLASS}>
      <CategoryDot colorKey={color} />
      <span className={CHIP_DISC_CLASS}>
        <Icon icon={categoryIconOf(category.icon)} size={18} />
      </span>
      <div className="min-w-0">
        <p className={`wrap-anywhere ${category.archived ? "text-text-muted" : ""}`}>
          {category.name}
        </p>
        <p className="text-caption text-text-muted">{t(`colors.${color}`)}</p>
      </div>
      {children}
    </li>
  );
}

async function CategoryList() {
  const [t, common, { categories }] = await Promise.all([
    getTranslations("categories"),
    getTranslations("common"),
    readCategories(),
  ]);

  return (
    <FocusKeeper
      ids={categories.map((category) => String(category.id))}
      headingId={LIST_HEADING_ID}
    >
      {categories.length === 0 ? (
        <p className="text-text-muted">{t("empty")}</p>
      ) : (
        <ul role="list" className={CATEGORY_LIST_CLASS}>
          {categories.map((category) => (
            <CategoryRow key={category.id} category={category}>
              <RowActions>
                <RowActionLink
                  href={`/categories/${category.id}/edit`}
                  icon={PencilSimple}
                  label={t("rename")}
                  subject={category.name}
                />
                <ConfirmActionButton
                  action={archiveCategoryAction.bind(null, category.id)}
                  label={common("archive")}
                  icon={<Icon icon={Archive} />}
                  subject={category.name}
                  title={t("archiveTitle", { name: category.name })}
                  message={t("archiveMessage")}
                  confirmLabel={t("archiveConfirm")}
                />
              </RowActions>
            </CategoryRow>
          ))}
        </ul>
      )}
    </FocusKeeper>
  );
}

async function ArchivedCategories() {
  const [t, { archivedCategories }] = await Promise.all([
    getTranslations("categories"),
    readCategories(),
  ]);

  // The keeper stays when the last row leaves, to bring the focus to the active categories.
  return (
    <FocusKeeper
      ids={archivedCategories.map((category) => String(category.id))}
      headingId={LIST_HEADING_ID}
    >
      {archivedCategories.length === 0 ? null : (
        <section className={SURFACE_CARD_CLASS}>
          <Disclosure
            edges="none"
            summary={
              <h2 className="text-body">
                {t("archivedHeading", { count: archivedCategories.length })}
              </h2>
            }
          >
            <p className="mb-3 max-w-[60ch] text-text-muted">{t("archivedIntro")}</p>
            <ul role="list" className={CATEGORY_LIST_CLASS}>
              {archivedCategories.map((category) => (
                <CategoryRow key={category.id} category={category}>
                  <form
                    action={reactivateCategoryAction.bind(null, category.id)}
                    className="row-actions"
                  >
                    <button
                      type="submit"
                      data-tip={t("reactivate")}
                      className={roundButtonClass("plain")}
                    >
                      <Icon icon={ArrowCounterClockwise} />
                      <span className="sr-only">
                        {t("reactivate")} {category.name}
                      </span>
                    </button>
                  </form>
                </CategoryRow>
              ))}
            </ul>
          </Disclosure>
        </section>
      )}
    </FocusKeeper>
  );
}
