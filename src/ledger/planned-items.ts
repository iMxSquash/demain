import { and, asc, eq, inArray, isNotNull, or } from "drizzle-orm";

import type { PlannedSchedule } from "../domain/occurrences";
import {
  fromRepetition,
  isPlannedItemOver,
  toRepetition,
  validatePlannedItemDetails,
  validatePlannedItemEndDate,
  validatePlannedItemInput,
  validatePlannedItemVersion,
  validateOccurrenceOverride,
  validateOccurrenceOverrideRemoval,
  type OccurrenceOverrideContext,
  type OccurrenceOverrideInput,
  type PlannedItemDetails,
  type PlannedItemInput,
  type PlannedItemVersionInput,
} from "../domain/planned-item";
import type { AppDatabase } from "../storage/database";
import {
  accounts,
  categories,
  occurrenceOverrides,
  plannedItems,
  plannedItemVersions,
  transactions,
} from "../storage/schema";

export type PlannedItem = typeof plannedItems.$inferSelect;
export type PlannedItemVersion = typeof plannedItemVersions.$inferSelect;
export type StoredOccurrenceOverride = typeof occurrenceOverrides.$inferSelect;

/** An item with its versions sorted by effective date and its overrides. */
export type PlannedItemWithDetails = PlannedItem & {
  versions: PlannedItemVersion[];
  overrides: StoredOccurrenceOverride[];
};

type Reader = Pick<AppDatabase, "select">;
// Each write opens its own transaction; given a transaction, it runs as a savepoint inside it.
type Writer = Pick<AppDatabase, "transaction">;

export class PlannedItemNotFoundError extends Error {
  constructor(id: number) {
    super(`Planned item ${id} does not exist`);
    this.name = "PlannedItemNotFoundError";
  }
}

export class PlannedItemHasTransactionsError extends Error {
  constructor(id: number) {
    super(`Planned item ${id} is linked to transactions: cancel it instead`);
    this.name = "PlannedItemHasTransactionsError";
  }
}

function attachDetails(db: Reader, items: PlannedItem[]): PlannedItemWithDetails[] {
  if (items.length === 0) return [];
  const ids = items.map((item) => item.id);
  const versions = Map.groupBy(
    db
      .select()
      .from(plannedItemVersions)
      .where(inArray(plannedItemVersions.plannedItemId, ids))
      .orderBy(asc(plannedItemVersions.effectiveFrom))
      .all(),
    (version) => version.plannedItemId,
  );
  const overrides = Map.groupBy(
    db
      .select()
      .from(occurrenceOverrides)
      .where(inArray(occurrenceOverrides.plannedItemId, ids))
      .orderBy(asc(occurrenceOverrides.nominalDate))
      .all(),
    (override) => override.plannedItemId,
  );
  return items.map((item) => ({
    ...item,
    versions: versions.get(item.id) ?? [],
    overrides: overrides.get(item.id) ?? [],
  }));
}

export function getPlannedItem(db: Reader, id: number): PlannedItemWithDetails {
  const item = db.select().from(plannedItems).where(eq(plannedItems.id, id)).get();
  if (item === undefined) throw new PlannedItemNotFoundError(id);
  return attachDetails(db, [item])[0]!;
}

export function listPlannedItems(
  db: Reader,
  { includeCancelled, accountIds }: { includeCancelled: boolean; accountIds?: readonly number[] },
): PlannedItemWithDetails[] {
  const rows = db
    .select()
    .from(plannedItems)
    .where(
      and(
        includeCancelled ? undefined : eq(plannedItems.cancelled, false),
        accountIds === undefined ? undefined : inArray(plannedItems.accountId, [...accountIds]),
      ),
    )
    .orderBy(asc(plannedItems.id))
    .all();
  return attachDetails(db, rows);
}

/**
 * Validates an item, then writes it and its first version, effective from its start date, in one
 * transaction: both are recorded or neither is. `sourceScenarioId` names the scenario whose
 * validation creates it (D14).
 */
export function createPlannedItem(
  db: Writer,
  input: PlannedItemInput,
  { sourceScenarioId }: { sourceScenarioId?: number } = {},
): PlannedItemWithDetails {
  return db.transaction((tx) => {
    const valid = validatePlannedItemInput(input, {
      accounts: tx.select().from(accounts).all(),
      categories: tx.select().from(categories).all(),
    });
    const { kind: repetitionKind, value: repetitionValue } = fromRepetition(valid.repetition);
    const item = tx
      .insert(plannedItems)
      .values({
        name: valid.name,
        kind: valid.kind,
        accountId: valid.accountId,
        destinationAccountId: valid.destinationAccountId,
        categoryId: valid.categoryId,
        startDate: valid.startDate,
        endDate: valid.endDate,
        acceptsMultipleTransactions: valid.acceptsMultipleTransactions,
        provisionLabelFilter: valid.provisionLabelFilter,
        matchWindowDays: valid.matchWindowDays,
        matchAmountToleranceBp: valid.matchAmountToleranceBp,
        sourceScenarioId: sourceScenarioId ?? null,
      })
      .returning({ id: plannedItems.id })
      .get();
    tx.insert(plannedItemVersions)
      .values({
        plannedItemId: item.id,
        effectiveFrom: valid.startDate,
        repetitionKind,
        repetitionValue,
        businessDayRule: valid.businessDayRule,
        amount: valid.amount,
        amountMode: valid.amountMode,
        averageWindow: valid.averageWindow,
      })
      .run();
    return getPlannedItem(tx, item.id);
  });
}

/**
 * Changes the name, category, matching window, tolerance and label filter of an item. Amounts and
 * schedules change through versions.
 */
export function updatePlannedItemDetails(
  db: AppDatabase,
  id: number,
  details: PlannedItemDetails,
): PlannedItemWithDetails {
  return db.transaction((tx) => {
    const item = getPlannedItem(tx, id);
    const valid = validatePlannedItemDetails(details, item, tx.select().from(categories).all());
    tx.update(plannedItems).set(valid).where(eq(plannedItems.id, id)).run();
    return getPlannedItem(tx, id);
  });
}

/** Maps a stored item to the schedule the occurrence generator reads. */
export function toPlannedSchedule(item: PlannedItemWithDetails): PlannedSchedule {
  return {
    startDate: item.startDate,
    endDate: item.endDate,
    cancelled: item.cancelled,
    versions: item.versions.map((version) => ({
      effectiveFrom: version.effectiveFrom,
      repetition: toRepetition(version.repetitionKind, version.repetitionValue),
      businessDayRule: version.businessDayRule,
      amount: version.amount,
      amountMode: version.amountMode,
      averageWindow: version.averageWindow,
    })),
  };
}

/**
 * The names of the planned items that keep an account in use: it is their account or their
 * destination and they are not over at `today` (DOMAIN, archiving an account).
 */
export function listItemsBlockingArchive(
  db: AppDatabase,
  accountId: number,
  today: string,
): string[] {
  const targeting = db
    .select()
    .from(plannedItems)
    .where(
      or(eq(plannedItems.accountId, accountId), eq(plannedItems.destinationAccountId, accountId)),
    )
    .orderBy(asc(plannedItems.id))
    .all();
  return attachDetails(db, targeting)
    .filter((item) => !isPlannedItemOver(toPlannedSchedule(item), item.overrides, today))
    .map((item) => item.name);
}

/**
 * Adds a version effective from a date, or replaces the one that already has this date. Refused
 * when it would rewrite an occurrence that is settled or overridden.
 */
export function addPlannedItemVersion(
  db: Writer,
  itemId: number,
  input: PlannedItemVersionInput,
): { item: PlannedItemWithDetails; replaced: boolean } {
  return db.transaction((tx) => {
    const current = getPlannedItem(tx, itemId);
    const valid = validatePlannedItemVersion(input, {
      item: { ...toPlannedSchedule(current), kind: current.kind },
      accountArchived: isAccountArchived(tx, current.accountId),
      settledNominalDates: readSettledNominalDates(tx, itemId),
      overrides: current.overrides,
    });
    const { kind: repetitionKind, value: repetitionValue } = fromRepetition(valid.repetition);
    const stored = {
      repetitionKind,
      repetitionValue,
      businessDayRule: valid.businessDayRule,
      amount: valid.amount,
      amountMode: valid.amountMode,
      averageWindow: valid.averageWindow,
    };
    tx.insert(plannedItemVersions)
      .values({ plannedItemId: itemId, effectiveFrom: valid.effectiveFrom, ...stored })
      .onConflictDoUpdate({
        target: [plannedItemVersions.plannedItemId, plannedItemVersions.effectiveFrom],
        set: stored,
      })
      .run();
    return { item: getPlannedItem(tx, itemId), replaced: valid.replaces };
  });
}

export function setPlannedItemEnd(
  db: Writer,
  itemId: number,
  endDate: string | null,
): PlannedItemWithDetails {
  return db.transaction((tx) => {
    const item = getPlannedItem(tx, itemId);
    const valid = validatePlannedItemEndDate(endDate, {
      item: toPlannedSchedule(item),
      settledNominalDates: readSettledNominalDates(tx, itemId),
      overrides: item.overrides,
    });
    tx.update(plannedItems).set({ endDate: valid }).where(eq(plannedItems.id, itemId)).run();
    return getPlannedItem(tx, itemId);
  });
}

export function cancelPlannedItem(db: AppDatabase, itemId: number): PlannedItemWithDetails {
  return db.transaction((tx) => {
    const { changes } = tx
      .update(plannedItems)
      .set({ cancelled: true })
      .where(eq(plannedItems.id, itemId))
      .run();
    if (changes === 0) throw new PlannedItemNotFoundError(itemId);
    return getPlannedItem(tx, itemId);
  });
}

/** Whether a transaction is linked to the item, with or without an occurrence date. */
export function hasLinkedTransactions(db: Reader, itemId: number): boolean {
  const linked = db
    .select({ id: transactions.id })
    .from(transactions)
    .where(eq(transactions.plannedItemId, itemId))
    .limit(1)
    .get();
  return linked !== undefined;
}

/**
 * Deletes an item created by mistake, with its versions and overrides. An item that a transaction
 * references is kept for the history (DOMAIN, invariant 5): it can only be cancelled.
 */
export function deletePlannedItem(db: AppDatabase, itemId: number): void {
  db.transaction((tx) => {
    // Checked inside the transaction of the write: a link recorded since the page was shown counts.
    if (hasLinkedTransactions(tx, itemId)) throw new PlannedItemHasTransactionsError(itemId);
    tx.delete(occurrenceOverrides).where(eq(occurrenceOverrides.plannedItemId, itemId)).run();
    tx.delete(plannedItemVersions).where(eq(plannedItemVersions.plannedItemId, itemId)).run();
    const { changes } = tx.delete(plannedItems).where(eq(plannedItems.id, itemId)).run();
    if (changes === 0) throw new PlannedItemNotFoundError(itemId);
  });
}

// Called inside the transaction of the write: a match recorded in between cannot slip through. The
// validation of a scenario reads them the same way, whatever their date, so that its plan sees what
// the write refuses.
export function readSettledNominalDates(tx: Reader, itemId: number): string[] {
  return tx
    .select({ occurrenceDate: transactions.occurrenceDate })
    .from(transactions)
    .where(and(eq(transactions.plannedItemId, itemId), isNotNull(transactions.occurrenceDate)))
    .all()
    .flatMap(({ occurrenceDate }) => (occurrenceDate === null ? [] : [occurrenceDate]));
}

function isAccountArchived(tx: Reader, accountId: number): boolean {
  const account = tx
    .select({ archived: accounts.archived })
    .from(accounts)
    .where(eq(accounts.id, accountId))
    .get();
  return account?.archived ?? false;
}

function overrideContextOf(tx: Reader, item: PlannedItemWithDetails): OccurrenceOverrideContext {
  return {
    item: { ...toPlannedSchedule(item), kind: item.kind },
    accountArchived: isAccountArchived(tx, item.accountId),
    settledNominalDates: readSettledNominalDates(tx, item.id),
  };
}

/** Skips, moves or changes the amount of one occurrence, replacing any override it already has. */
export function saveOccurrenceOverride(
  db: Writer,
  itemId: number,
  input: OccurrenceOverrideInput,
): PlannedItemWithDetails {
  return db.transaction((tx) => {
    const item = getPlannedItem(tx, itemId);
    const valid = validateOccurrenceOverride(input, overrideContextOf(tx, item));
    const stored = {
      status: valid.status,
      overrideDate: valid.overrideDate,
      overrideAmount: valid.overrideAmount,
    };
    tx.insert(occurrenceOverrides)
      .values({ plannedItemId: itemId, nominalDate: valid.nominalDate, ...stored })
      .onConflictDoUpdate({
        target: [occurrenceOverrides.plannedItemId, occurrenceOverrides.nominalDate],
        set: stored,
      })
      .run();
    return getPlannedItem(tx, itemId);
  });
}

/**
 * Gives an occurrence back its computed date and amount. An occurrence without override is left as
 * it is, so that a repeated request does not fail.
 */
export function deleteOccurrenceOverride(
  db: AppDatabase,
  itemId: number,
  nominalDate: string,
): PlannedItemWithDetails {
  return db.transaction((tx) => {
    const item = getPlannedItem(tx, itemId);
    validateOccurrenceOverrideRemoval(nominalDate, overrideContextOf(tx, item));
    tx.delete(occurrenceOverrides)
      .where(
        and(
          eq(occurrenceOverrides.plannedItemId, itemId),
          eq(occurrenceOverrides.nominalDate, nominalDate),
        ),
      )
      .run();
    return getPlannedItem(tx, itemId);
  });
}
