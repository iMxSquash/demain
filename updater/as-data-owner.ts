import { lstatSync } from "node:fs";

/**
 * Runs this synchronous work with the rights of the user the app runs as. The app can swap anything
 * in the data directory for a link at any moment: this way, the kernel refuses what the app could
 * not do itself, and the files written stay usable by the app.
 */
export function asDataOwner<T>(dataDir: string, work: () => T): T {
  const { uid, gid } = lstatSync(dataDir);
  if (process.geteuid?.() !== 0 || uid === 0) return work();
  const groups = process.getgroups!();
  const group = process.getegid!();
  try {
    process.setgroups!([]);
    process.setegid!(gid);
    process.seteuid!(uid);
    return work();
  } finally {
    // The user first: only root may take the groups back.
    process.seteuid!(0);
    process.setegid!(group);
    process.setgroups!(groups);
  }
}
