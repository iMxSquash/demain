import { setTimeout as sleep } from "node:timers/promises";

const POLL_MS = 2_000;
/** From this many restarts in a row, a version is not going to start. */
export const MAX_RESTARTS = 3;

/** `isHealthy` throws to give up at once. */
export async function waitUntilHealthy(
  isHealthy: () => Promise<boolean>,
  timeoutMs: number,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isHealthy()) return;
    await sleep(POLL_MS);
  }
  throw new Error("The app was not healthy in time");
}
