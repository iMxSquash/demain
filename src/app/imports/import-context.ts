import { listAccounts, listEmptyAccounts, listOverflowAccounts } from "../../ledger/accounts";
import { readAssertionLinkSnapshot } from "../../ledger/balance-assertions";
import { listCategories } from "../../ledger/categories";
import {
  listAccountsWithImports,
  listKnownStatementAccounts,
  listRecentImports,
} from "../../ledger/import-history";
import { listEnteredPayments } from "../../ledger/planned-matching";
import { listTransferCandidates } from "../../ledger/transfer-links";
import { withDatabase } from "../../storage/with-database";
import { tagDataRead } from "../data-cache";
import { toImportView } from "./import-form-data";

const RECENT_IMPORT_COUNT = 10;

/**
 * What the import and its review both start from: the accounts, the categories, the balance
 * snapshots, the entries marked as paid that a bank row may replace, the movements that may be the
 * other side of a transfer, the accounts a statement may open, those that have statements and the
 * numbers of these statements.
 */
export async function readImportContext() {
  "use cache";
  tagDataRead();
  return withDatabase((db) => ({
    view: toImportView(listAccounts(db), listCategories(db)),
    ledger: {
      overflowAccounts: listOverflowAccounts(db),
      assertionSnapshot: readAssertionLinkSnapshot(db),
      enteredPayments: listEnteredPayments(db),
      transferCandidates: listTransferCandidates(db),
      emptyAccounts: listEmptyAccounts(db),
      accountsWithImports: listAccountsWithImports(db),
      knownAccounts: listKnownStatementAccounts(db),
    },
    recentImports: listRecentImports(db, RECENT_IMPORT_COUNT),
  }));
}
