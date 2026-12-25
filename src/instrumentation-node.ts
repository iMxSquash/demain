import { deleteExpiredSessions } from "./auth/sessions";
import { deleteLeftoverScratchDirectories } from "./export/data-copies";
import { type AppDatabase, openDatabase } from "./storage/database";
import { EnvError, parseEnv } from "./storage/env";
import { UpgradeError, upgradeDatabase } from "./storage/upgrade";

// Fail fast: a missing variable, a failed copy or a failed migration must stop the process.
// Throwing from register() would leave the server up and answering 500.
export async function initializeStorage(): Promise<void> {
  try {
    const env = parseEnv(process.env);
    const db = openDatabase(env.DEMAIN_DATA_DIR);
    try {
      await upgradeDatabase(db);
      deleteLeftovers(db, env.DEMAIN_DATA_DIR);
    } finally {
      db.$client.close();
    }
  } catch (error) {
    console.error(
      error instanceof EnvError || error instanceof UpgradeError ? error.message : error,
    );
    process.exit(1);
  }
}

/** Personal data nobody needs any more. Failing to remove it must not keep the app from starting. */
function deleteLeftovers(db: AppDatabase, dataDir: string): void {
  try {
    deleteExpiredSessions(db, new Date());
  } catch (error) {
    console.error("The expired sessions could not be deleted:", error);
  }
  try {
    const failures = deleteLeftoverScratchDirectories(dataDir);
    if (failures.length > 0) {
      console.error("Leftover snapshot folders could not be deleted:", failures);
    }
  } catch (error) {
    console.error("The data directory could not be read to delete leftover folders:", error);
  }
}
