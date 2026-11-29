import { and, asc, eq, isNull, sql } from "drizzle-orm";

import { messageRef, type FeedbackKey, type MessageRef } from "../domain/message";
import {
  ESTIMATION_WINDOWS,
  type EstimateOverride,
  type EstimationWindow,
} from "../domain/variable-estimate";
import type { AppDatabase } from "../storage/database";
import { accounts, categories, estimateOverrides } from "../storage/schema";
import { readSetting, writeSetting } from "./settings";

/** The settings shared by every simulation, the constant-pace one included (D3). */
export interface SimulationSettings {
  window: EstimationWindow;
  overrides: EstimateOverride[];
}

type Reader = Pick<AppDatabase, "select">;

const WINDOW_KEY = "simulation.estimationWindow";
const DEFAULT_WINDOW: EstimationWindow = 3;

export class SimulationSettingsError extends Error {
  constructor(
    /** English text for logs and tests: users read the translation of `messageRef`. */
    message: string,
    readonly messageRef: MessageRef,
  ) {
    super(message);
    this.name = "SimulationSettingsError";
  }
}

function refuse(message: string, key: FeedbackKey): never {
  throw new SimulationSettingsError(message, messageRef(key));
}

function isEstimationWindow(value: unknown): value is EstimationWindow {
  return ESTIMATION_WINDOWS.some((window) => window === value);
}

/** A stored value that is not a valid window reads as the default, like a missing one. */
function storedWindow(db: Reader): EstimationWindow {
  const stored = readSetting(db, WINDOW_KEY);
  return ESTIMATION_WINDOWS.find((window) => String(window) === stored) ?? DEFAULT_WINDOW;
}

export function getSimulationSettings(db: Reader): SimulationSettings {
  const overrides = db
    .select({
      accountId: estimateOverrides.accountId,
      categoryId: estimateOverrides.categoryId,
      monthlyAmount: estimateOverrides.monthlyAmount,
    })
    .from(estimateOverrides)
    // Account id, then category id, the uncategorized line of an account last (D5).
    .orderBy(
      asc(estimateOverrides.accountId),
      sql`${estimateOverrides.categoryId} is null`,
      asc(estimateOverrides.categoryId),
    )
    .all();
  return { window: storedWindow(db), overrides };
}

export function setEstimationWindow(db: AppDatabase, window: EstimationWindow): void {
  if (!isEstimationWindow(window)) {
    refuse(`The estimation window must be 3, 6 or 12, got ${window}`, "estimationWindowInvalid");
  }
  writeSetting(db, WINDOW_KEY, String(window));
}

function assertOverridable(db: Reader, { accountId, categoryId, monthlyAmount }: EstimateOverride) {
  if (!Number.isSafeInteger(monthlyAmount) || monthlyAmount < 0) {
    refuse(
      `The monthly amount must be an integer of zero or more, got ${monthlyAmount}`,
      "estimateOverrideAmountInvalid",
    );
  }
  const account = db
    .select({ archived: accounts.archived })
    .from(accounts)
    .where(eq(accounts.id, accountId))
    .get();
  if (!account) refuse(`Unknown account ${accountId}`, "accountUnknown");
  if (account.archived) {
    refuse(`Account ${accountId} is archived`, "estimateOverrideAccountArchived");
  }
  if (categoryId === null) return;
  const category = db
    .select({ id: categories.id })
    .from(categories)
    .where(eq(categories.id, categoryId))
    .get();
  if (!category) refuse(`Unknown category ${categoryId}`, "categoryUnknown");
}

/** Inserts or replaces the override of one line. */
export function setEstimateOverride(
  db: Pick<AppDatabase, "transaction">,
  override: EstimateOverride,
): void {
  const { accountId, categoryId, monthlyAmount } = override;
  // Checked inside the write so that the account or category cannot change in between.
  db.transaction((tx) => {
    assertOverridable(tx, override);
    tx.insert(estimateOverrides)
      .values({ accountId, categoryId, monthlyAmount })
      .onConflictDoUpdate({
        target: [estimateOverrides.accountId, sql`coalesce(${estimateOverrides.categoryId}, 0)`],
        set: { monthlyAmount },
      })
      .run();
  });
}

/** Removing a line that has no override does nothing. */
export function removeEstimateOverride(
  db: AppDatabase,
  accountId: number,
  categoryId: number | null,
): void {
  db.delete(estimateOverrides)
    .where(
      and(
        eq(estimateOverrides.accountId, accountId),
        categoryId === null
          ? isNull(estimateOverrides.categoryId)
          : eq(estimateOverrides.categoryId, categoryId),
      ),
    )
    .run();
}
