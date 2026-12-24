import { openDatabase } from "./storage/database";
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
