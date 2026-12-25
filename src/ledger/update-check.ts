import { z } from "zod";

import { isDailyCheckDue, isNewerVersion, isVersion } from "../domain/app-version";
import type { AppDatabase } from "../storage/database";
import { DEFAULT_SOURCE_URL } from "../storage/source-url";
import { readSetting, writeSetting } from "./settings";

const DAILY_CHECK_KEY = "update_check_daily";
const LAST_CHECK_KEY = "update_check_last";
// The answer is the latest release that is neither a draft nor a pre-release.
const LATEST_RELEASE_URL = `https://api.github.com/repos${new URL(DEFAULT_SOURCE_URL).pathname}/releases/latest`;
const TIMEOUT_MS = 10_000;

const versionSchema = z.string().refine(isVersion);
const releaseSchema = z.object({
  tag_name: z
    .string()
    .startsWith("v")
    .transform((tag) => tag.slice(1))
    .pipe(versionSchema),
});

const lastCheckSchema = z.object({
  checkedAt: z.iso.datetime().transform((text) => new Date(text)),
  outcome: z.enum(["found", "noRelease", "unreachable", "limitReached"]),
  /** Kept when a later check fails, so a known update stays announced. */
  latestVersion: versionSchema.nullable(),
});
type LastCheck = z.infer<typeof lastCheckSchema>;
type ReleaseAnswer =
  { outcome: "found"; version: string } | { outcome: Exclude<LastCheck["outcome"], "found"> };

/** Off until the owner turns it on. */
export function isDailyUpdateCheckEnabled(db: AppDatabase): boolean {
  return readSetting(db, DAILY_CHECK_KEY) === "true";
}

export function setDailyUpdateCheckEnabled(db: AppDatabase, enabled: boolean): void {
  writeSetting(db, DAILY_CHECK_KEY, String(enabled));
}

function readLastCheck(db: AppDatabase): LastCheck | null {
  const stored = readSetting(db, LAST_CHECK_KEY);
  if (stored === undefined) return null;
  try {
    return lastCheckSchema.parse(JSON.parse(stored));
  } catch {
    // A hand-edited or later format: the next check replaces it.
    return null;
  }
}

/** One request to GitHub, which carries nothing of the owner's data. A failure is an outcome. */
async function requestLatestRelease(): Promise<ReleaseAnswer> {
  try {
    const response = await fetch(LATEST_RELEASE_URL, {
      headers: { accept: "application/vnd.github+json", "user-agent": "demain" },
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.status === 404) return { outcome: "noRelease" };
    if (response.status === 403 || response.status === 429) return { outcome: "limitReached" };
    if (!response.ok) return { outcome: "unreachable" };
    return { outcome: "found", version: releaseSchema.parse(await response.json()).tag_name };
  } catch {
    return { outcome: "unreachable" };
  }
}

/** Asks GitHub now and stores the outcome, whether or not the daily check is on. */
export async function checkForUpdate(db: AppDatabase, now: Date): Promise<void> {
  const answer = await requestLatestRelease();
  const latestVersion =
    answer.outcome === "found"
      ? answer.version
      : answer.outcome === "noRelease"
        ? null
        : (readLastCheck(db)?.latestVersion ?? null);
  writeSetting(
    db,
    LAST_CHECK_KEY,
    JSON.stringify({ checkedAt: now.toISOString(), outcome: answer.outcome, latestVersion }),
  );
}

/** What the last check says to the version that runs: once installed, a version is no longer an update. */
export function getUpdateStatus(db: AppDatabase, installed: string) {
  const last = readLastCheck(db);
  const latest = last?.latestVersion ?? null;
  return {
    isDaily: isDailyUpdateCheckEnabled(db),
    checkedAt: last?.checkedAt ?? null,
    outcome: last?.outcome ?? null,
    update:
      latest !== null && isNewerVersion(latest, installed)
        ? { version: latest, notesUrl: `${DEFAULT_SOURCE_URL}/releases/tag/v${latest}` }
        : null,
  };
}
export type UpdateStatus = ReturnType<typeof getUpdateStatus>;

/** Whether the daily check is on and its last run over 24 hours old. */
export function isUpdateCheckDue(status: UpdateStatus, now: Date): boolean {
  return status.isDaily && isDailyCheckDue(status.checkedAt, now);
}
