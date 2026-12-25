import { execFile } from "node:child_process";
import { promisify } from "node:util";

const COMMAND_TIMEOUT_MS = 5 * 60_000;

const execute = promisify(execFile);

/** Runs a program with these arguments, without a shell, and returns what it printed. */
export async function runCommand(
  file: string,
  args: string[],
  timeoutMs = COMMAND_TIMEOUT_MS,
): Promise<string> {
  const { stdout } = await execute(file, args, { timeout: timeoutMs, maxBuffer: 16 * 1024 ** 2 });
  return stdout.trim();
}
