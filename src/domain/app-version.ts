// Semantic Versioning 2.0.0: three numbers, an optional pre-release, then build metadata, which
// does not count in the order.
const VERSION =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-z-][\da-z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-z-][\da-z-]*))*))?(?:\+[\da-z-]+(?:\.[\da-z-]+)*)?$/i;
const MAX_VERSION_LENGTH = 64;
const NUMBER = /^\d+$/;

interface Version {
  numbers: string[];
  /** Empty for a final version. */
  preRelease: string[];
}

function parseVersion(text: string): Version | null {
  const match = text.length <= MAX_VERSION_LENGTH ? VERSION.exec(text) : null;
  if (match === null) return null;
  const [, major = "", minor = "", patch = "", preRelease] = match;
  return { numbers: [major, minor, patch], preRelease: preRelease?.split(".") ?? [] };
}

export function isVersion(text: string): boolean {
  return parseVersion(text) !== null;
}

/** Numbers by value, words in ASCII order, and a number before a word. */
function compareIdentifiers(a: string, b: string): number {
  const isNumberA = NUMBER.test(a);
  if (isNumberA !== NUMBER.test(b)) return isNumberA ? -1 : 1;
  // Without leading zeros, the longer number is the larger one.
  if (isNumberA && a.length !== b.length) return a.length - b.length;
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** A list that runs out first comes first. */
function compareLists(a: string[], b: string[]): number {
  for (const [index, identifier] of a.entries()) {
    const other = b[index];
    if (other === undefined) return 1;
    const order = compareIdentifiers(identifier, other);
    if (order !== 0) return order;
  }
  return a.length - b.length;
}

/** Whether `candidate` comes after `installed`. False when one of them is not a version. */
export function isNewerVersion(candidate: string, installed: string): boolean {
  const a = parseVersion(candidate);
  const b = parseVersion(installed);
  if (a === null || b === null) return false;
  const order = compareLists(a.numbers, b.numbers);
  if (order !== 0) return order > 0;
  // A pre-release comes before its final version.
  if (a.preRelease.length === 0 || b.preRelease.length === 0) {
    return a.preRelease.length === 0 && b.preRelease.length > 0;
  }
  return compareLists(a.preRelease, b.preRelease) > 0;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whether the last check is over 24 hours old. A check dated after `now` (a corrected clock) is due too. */
export function isDailyCheckDue(lastCheck: Date | null, now: Date): boolean {
  if (lastCheck === null) return true;
  const age = now.getTime() - lastCheck.getTime();
  return age > DAY_MS || age < 0;
}
