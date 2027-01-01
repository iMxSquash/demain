import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
  type AnySQLiteColumn,
} from "drizzle-orm/sqlite-core";

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});

/** The setting of a connection that waits for the return from the bank. Never exported. */
export const BANK_PENDING_AUTHORIZATION_KEY = "bank_pending_authorization";

export const accounts = sqliteTable("accounts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  kind: text("kind", { enum: ["checking", "savings", "other"] }).notNull(),
  currency: text("currency").notNull(),
  // Calendar date as YYYY-MM-DD, without time or timezone.
  openingDate: text("opening_date").notNull(),
  // Signed integer in minor units.
  openingBalance: integer("opening_balance").notNull(),
  archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  // Maximum balance reachable through deposits, in minor units. Null: no ceiling.
  depositCeiling: integer("deposit_ceiling"),
  // Receives what does not fit under the ceiling. Restrict: a referenced
  // account can never be deleted (DOMAIN, protection of the chain).
  overflowAccountId: integer("overflow_account_id").references((): AnySQLiteColumn => accounts.id, {
    onDelete: "restrict",
  }),
});

export const categories = sqliteTable(
  "categories",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    // A key of `CATEGORY_ICONS`: the application checks it, the default fills the categories
    // that existed before icons.
    icon: text("icon").notNull().default("tag"),
    // A key of `CATEGORY_COLORS`, checked the same way; unknown stored keys read as neutral.
    color: text("color").notNull().default("neutral"),
    // Hidden from pickers but kept for history: never deleted.
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
  },
  (table) => [
    // Names are unique regardless of case, archived categories included: the
    // application checks it first, this is the guarantee behind it.
    uniqueIndex("categories_name_unique").on(sql`lower(${table.name})`),
  ],
);

export const categorizationRules = sqliteTable("categorization_rules", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  operator: text("operator", {
    enum: ["contains", "starts_with", "equals"],
  }).notNull(),
  value: text("value").notNull(),
  // Null: the rule applies to every account.
  accountId: integer("account_id").references(() => accounts.id, {
    onDelete: "restrict",
  }),
  categoryId: integer("category_id")
    .notNull()
    .references(() => categories.id, { onDelete: "restrict" }),
  // Lower comes first: the first matching rule wins.
  priority: integer("priority").notNull(),
});

export const importBatches = sqliteTable("import_batches", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // Restrict: an account with imports is archived, never deleted.
  accountId: integer("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "restrict" }),
  // `bank` is a sync, recorded by the server only: the browser cannot send it.
  format: text("format", { enum: ["csv", "ofx", "xls", "pdf", "bank"] }).notNull(),
  // ISO 8601 instant, UTC.
  importedAt: text("imported_at").notNull(),
  // Name as the browser sent it: untrusted text, only ever displayed escaped. For the format
  // `bank`, the name of the bank.
  fileName: text("file_name").notNull(),
  // CSV only: the column mapping as JSON, offered again at the next import.
  mapping: text("mapping"),
  // SHA-256 of the transactions of the batch as recorded: the undo is allowed
  // only while they still hash to it. Null for a batch recorded before it existed.
  contentDigest: text("content_digest"),
  // SHA-256 of the account number written in the file: the next statements with this number are
  // expected on the same account. Null when the file gives none, and for a batch recorded before it
  // existed. It keeps the number out of screens, logs and exports; it does not protect it from
  // someone who holds the database, who can try every number of 11 digits.
  accountFingerprint: text("account_fingerprint"),
});

export const transactions = sqliteTable(
  "transactions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // Restrict: an account with history is archived, never deleted.
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    // Booking date as YYYY-MM-DD, without time or timezone.
    date: text("date").notNull(),
    // Signed integer in minor units: negative leaves the account.
    amount: integer("amount").notNull(),
    kind: text("kind", {
      enum: ["expense", "income", "interest", "transfer"],
    }).notNull(),
    label: text("label").notNull(),
    description: text("description"),
    paymentMode: text("payment_mode", {
      enum: ["card", "transfer", "direct_debit"],
    }),
    // Null: the transaction is in the to-categorize queue. A transfer has none.
    categoryId: integer("category_id").references(() => categories.id, {
      onDelete: "restrict",
    }),
    // The other leg of a transfer. Both legs are deleted together.
    transferCounterpartId: integer("transfer_counterpart_id").references(
      (): AnySQLiteColumn => transactions.id,
    ),
    // Set for a transaction created by an import. A batch row is removed only by
    // undoImportBatch, which first checks the digest so that nothing edited is lost.
    importBatchId: integer("import_batch_id").references(() => importBatches.id, {
      onDelete: "restrict",
    }),
    // Detects the same movement imported twice, see DOMAIN entity Transaction.
    importFingerprint: text("import_fingerprint"),
    // Date, amount and label of an imported movement, kept even when the bank gave an
    // identifier, to recognize the same movement exported again in another format.
    importContentKey: text("import_content_key"),
    // The fingerprint the other source (file or bank) gives to the same movement, so that it is
    // recognized from both.
    importAlias: text("import_alias"),
    // The planned item and the nominal date of the occurrence this transaction settles. Both are
    // null or both are set (DOMAIN, invariant 5); the matching writes them.
    plannedItemId: integer("planned_item_id").references(() => plannedItems.id, {
      onDelete: "restrict",
    }),
    occurrenceDate: text("occurrence_date"),
    // True when the category was inherited from the planned item by a match, so that undoing
    // the match can clear it. A change of category by hand sets it back to false.
    categoryFromPlannedItem: integer("category_from_planned_item", { mode: "boolean" })
      .notNull()
      .default(false),
  },
  (table) => [
    // The guarantee behind the application check: one movement, one row per
    // account. Manual transactions have no fingerprint and are not constrained.
    uniqueIndex("transactions_import_fingerprint_unique")
      .on(table.accountId, table.importFingerprint)
      .where(sql`${table.importFingerprint} is not null`),
    uniqueIndex("transactions_import_alias_unique").on(table.accountId, table.importAlias),
  ],
);

// One consent given at one bank. Instants are ISO 8601, UTC.
export const bankConnections = sqliteTable("bank_connections", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // Key of a supported bank: one connection per bank.
  bank: text("bank").notNull().unique(),
  // Useless without the private key. Never logged nor exported.
  sessionId: text("session_id").notNull(),
  // End of the consent.
  validUntil: text("valid_until").notNull(),
  // `ended`: the bank refused the session.
  status: text("status", { enum: ["active", "ended"] })
    .notNull()
    .default("active"),
  connectedAt: text("connected_at").notNull(),
  // Set while a sync runs, so that two do not overlap.
  syncStartedAt: text("sync_started_at"),
  lastAttemptAt: text("last_attempt_at"),
  lastSuccessAt: text("last_success_at"),
  // Why the last attempt failed. Null after a success.
  lastFailure: text("last_failure"),
  // Failures in a row.
  failureCount: integer("failure_count").notNull().default(0),
});

// An account shared by a bank, linked to an account of Demain or not synchronised.
// Calendar dates are YYYY-MM-DD.
export const bankAccounts = sqliteTable(
  "bank_accounts",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    connectionId: integer("connection_id")
      .notNull()
      .references(() => bankConnections.id, { onDelete: "cascade" }),
    // Never logged nor exported, like `uid`.
    identificationHash: text("identification_hash").notNull(),
    // Of the current consent. Null: not shared any more.
    uid: text("uid"),
    // Product name given by the bank.
    label: text("label"),
    // Last 4 characters of the account number.
    lastDigits: text("last_digits"),
    // Same SHA-256 as `import_batches.account_fingerprint`.
    accountFingerprint: text("account_fingerprint"),
    currency: text("currency"),
    // The account of Demain that receives the movements: one bank account at most feeds it.
    accountId: integer("account_id")
      .unique()
      .references(() => accounts.id, { onDelete: "restrict" }),
    // The user chose not to synchronise it.
    ignored: integer("ignored", { mode: "boolean" }).notNull().default(false),
    // Nothing older is recorded.
    syncFrom: text("sync_from"),
    // Of the last complete fetch.
    lastSyncedDate: text("last_synced_date"),
    // Signed integer in minor units.
    bankBalance: integer("bank_balance"),
    bankBalanceDate: text("bank_balance_date"),
  },
  (table) => [
    uniqueIndex("bank_accounts_identification_hash_unique").on(
      table.connectionId,
      table.identificationHash,
    ),
  ],
);

// Rows of a bank that are not transactions: `held` ones may already be entered by hand, `ignored`
// ones were deleted by the user and never come back.
export const bankRows = sqliteTable(
  "bank_rows",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // The account of Demain and not the bank account: a deleted movement must stay deleted after
    // a disconnection.
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    state: text("state", { enum: ["held", "ignored"] }).notNull(),
    fingerprint: text("fingerprint").notNull(),
    // Calendar date as YYYY-MM-DD.
    date: text("date").notNull(),
    // Signed integer in minor units.
    amount: integer("amount").notNull(),
    // As the bank wrote it.
    label: text("label").notNull(),
    externalId: text("external_id"),
    // Rank among identical rows of the same day.
    occurrence: integer("occurrence").notNull().default(0),
  },
  (table) => [uniqueIndex("bank_rows_fingerprint_unique").on(table.accountId, table.fingerprint)],
);

// What the user plans: a repetition rule with its versions, never the occurrences, which are
// generated (DOMAIN, invariant 4).
export const plannedItems = sqliteTable("planned_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  kind: text("kind", {
    enum: ["expense", "income", "interest", "transfer"],
  }).notNull(),
  // Restrict: an account with planned items is archived, never deleted.
  accountId: integer("account_id")
    .notNull()
    .references(() => accounts.id, { onDelete: "restrict" }),
  // Only for a transfer: the account that receives the amount.
  destinationAccountId: integer("destination_account_id").references(() => accounts.id, {
    onDelete: "restrict",
  }),
  categoryId: integer("category_id").references(() => categories.id, {
    onDelete: "restrict",
  }),
  // Calendar dates as YYYY-MM-DD, without time or timezone.
  startDate: text("start_date").notNull(),
  endDate: text("end_date"),
  // True for a provision: several transactions settle one occurrence.
  acceptsMultipleTransactions: integer("accepts_multiple_transactions", { mode: "boolean" })
    .notNull()
    .default(false),
  provisionLabelFilter: text("provision_label_filter"),
  matchWindowDays: integer("match_window_days").notNull().default(5),
  // Basis points, so that no percentage is ever a float: 500 is 5%.
  matchAmountToleranceBp: integer("match_amount_tolerance_bp").notNull().default(500),
  cancelled: integer("cancelled", { mode: "boolean" }).notNull().default(false),
  // The scenario whose validation created the item. Set null: deleting the scenario keeps the
  // item (DOMAIN, Life of a scenario).
  sourceScenarioId: integer("source_scenario_id").references(() => scenarios.id, {
    onDelete: "set null",
  }),
});

// A named list of modifications (DOMAIN, Scenario and modification). The constant-pace simulation
// is the evaluation with no modification: it is never stored.
export const scenarios = sqliteTable("scenarios", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  status: text("status", { enum: ["draft", "validated"] })
    .notNull()
    .default("draft"),
  // Calendar dates as YYYY-MM-DD.
  validatedAt: text("validated_at"),
  createdAt: text("created_at").notNull(),
  // JSON of what the validation ended, changed and noted, checked by the ledger on write and read
  // (#295). Null for a draft, and for a scenario validated before it was recorded.
  validationRecord: text("validation_record"),
});

// A modification of a scenario, or a child of a life event when `parent_id` is set. Parameters
// are JSON, checked against the schema of their type on every write and read (D6).
export const modifications = sqliteTable(
  "modifications",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    scenarioId: integer("scenario_id")
      .notNull()
      .references(() => scenarios.id, { onDelete: "cascade" }),
    parentId: integer("parent_id").references((): AnySQLiteColumn => modifications.id, {
      onDelete: "cascade",
    }),
    // Order in its list: the modifications of the scenario, or the children of a life event.
    position: integer("position").notNull(),
    // The `MODIFICATION_TYPES` of the domain, which storage does not import (Module boundaries).
    type: text("type", {
      enum: [
        "subscription_change",
        "one_off_purchase",
        "loan",
        "income_change",
        "savings_goal",
        "interest_projection",
        "category_budget_change",
        "life_event",
      ],
    }).notNull(),
    label: text("label").notNull(),
    parameters: text("parameters").notNull(),
  },
  (table) => [
    index("modifications_scenario_parent_position").on(
      table.scenarioId,
      table.parentId,
      table.position,
    ),
  ],
);

// The monthly spending set by the user for one estimate line, shared by every simulation (D3).
// A null category is the uncategorized line of the account.
export const estimateOverrides = sqliteTable(
  "estimate_overrides",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    categoryId: integer("category_id").references(() => categories.id, { onDelete: "cascade" }),
    // Integer in minor units, zero or more.
    monthlyAmount: integer("monthly_amount").notNull(),
  },
  (table) => [
    // Category ids start at 1, so 0 stands for the null category and keeps that line unique too.
    uniqueIndex("estimate_overrides_line_unique").on(
      table.accountId,
      sql`coalesce(${table.categoryId}, 0)`,
    ),
    check("estimate_overrides_amount_non_negative", sql`${table.monthlyAmount} >= 0`),
  ],
);

// A version applies from `effective_from` until the next one.
export const plannedItemVersions = sqliteTable(
  "planned_item_versions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    plannedItemId: integer("planned_item_id")
      .notNull()
      .references(() => plannedItems.id, { onDelete: "restrict" }),
    effectiveFrom: text("effective_from").notNull(),
    // Null: a one-off event. The values are the `kind` strings of `Repetition`.
    repetitionKind: text("repetition_kind", {
      enum: [
        "monthly_on_day",
        "monthly_on_last_day",
        "every_n_months",
        "quarterly",
        "yearly",
        "every_n_weeks",
      ],
    }),
    // The day, the months or the weeks, depending on the kind.
    repetitionValue: integer("repetition_value"),
    businessDayRule: text("business_day_rule", { enum: ["none", "previous", "next"] })
      .notNull()
      .default("none"),
    // Signed integer in minor units.
    amount: integer("amount").notNull(),
    amountMode: text("amount_mode", { enum: ["fixed", "rolling_average"] })
      .notNull()
      .default("fixed"),
    averageWindow: integer("average_window").notNull().default(3),
  },
  (table) => [
    uniqueIndex("planned_item_versions_item_effective_unique").on(
      table.plannedItemId,
      table.effectiveFrom,
    ),
  ],
);

// The single occurrences the user changed. Occurrences themselves are never stored.
export const occurrenceOverrides = sqliteTable(
  "occurrence_overrides",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    plannedItemId: integer("planned_item_id")
      .notNull()
      .references(() => plannedItems.id, { onDelete: "restrict" }),
    // The date computed by the rule: the identity of the occurrence.
    nominalDate: text("nominal_date").notNull(),
    status: text("status", { enum: ["cancelled", "modified"] }).notNull(),
    overrideDate: text("override_date"),
    // Signed integer in minor units.
    overrideAmount: integer("override_amount"),
  },
  (table) => [
    uniqueIndex("occurrence_overrides_item_nominal_unique").on(
      table.plannedItemId,
      table.nominalDate,
    ),
  ],
);

// A real balance observed at the bank. One per account and day: recording the
// same day again replaces the earlier value.
export const balanceAssertions = sqliteTable(
  "balance_assertions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // Restrict: an account with history is archived, never deleted.
    accountId: integer("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "restrict" }),
    // Calendar date as YYYY-MM-DD, end of day.
    date: text("date").notNull(),
    // Signed integer in minor units.
    amount: integer("amount").notNull(),
    note: text("note"),
  },
  (table) => [
    uniqueIndex("balance_assertions_account_date_unique").on(table.accountId, table.date),
  ],
);

// 1 `base` is worth `rate / 10^8` `quote`. One rate per pair and day: entering
// the same day again replaces it.
export const exchangeRates = sqliteTable(
  "exchange_rates",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    // Calendar date of validity as YYYY-MM-DD.
    date: text("date").notNull(),
    base: text("base").notNull(),
    quote: text("quote").notNull(),
    // Exact scaled integer, never a float (ADR-007).
    rate: integer("rate").notNull(),
    source: text("source", { enum: ["manual", "ecb"] }).notNull(),
  },
  (table) => [
    uniqueIndex("exchange_rates_pair_date_unique").on(table.base, table.quote, table.date),
    check("exchange_rates_rate_positive", sql`${table.rate} > 0`),
    check("exchange_rates_distinct_currencies", sql`${table.base} <> ${table.quote}`),
  ],
);

// The single account of the instance. The check makes a second row impossible
// even if the application guard around the setup token were bypassed.
export const owner = sqliteTable(
  "owner",
  {
    id: integer("id").primaryKey(),
    // argon2id hash in PHC format.
    passwordHash: text("password_hash").notNull(),
    // Base32 secret, stored in clear: encryption at rest is delegated to the
    // host (ADR-005). Null: TOTP is not enabled.
    totpSecret: text("totp_secret"),
    // Last accepted TOTP time step, so a code cannot be used twice.
    totpLastStep: integer("totp_last_step"),
    // JSON array of SHA-256 hex hashes of the unused backup codes.
    backupCodeHashes: text("backup_code_hashes").notNull().default("[]"),
    // ISO 8601 instant, UTC.
    createdAt: text("created_at").notNull(),
  },
  (table) => [check("owner_single_row", sql`${table.id} = 1`)],
);

export const sessions = sqliteTable("sessions", {
  // SHA-256 hex of the cookie token: a copy of the database cannot be replayed.
  id: text("id").primaryKey(),
  // ISO 8601 instants, UTC.
  createdAt: text("created_at").notNull(),
  lastSeenAt: text("last_seen_at").notNull(),
  expiresAt: text("expires_at").notNull(),
  // True between the password step and the TOTP step: grants no access.
  mfaPending: integer("mfa_pending", { mode: "boolean" }).notNull().default(false),
});
