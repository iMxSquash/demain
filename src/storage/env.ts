import { z } from "zod";

import { DEFAULT_SOURCE_URL } from "./source-url.ts";

const SETUP_TOKEN_MIN_LENGTH = 32;

// Paths are added after the URL, and every visitor of the page sees it.
function isPlainUrl(value: string): boolean {
  const { search, hash, username, password } = new URL(value);
  return `${search}${hash}${username}${password}` === "";
}

/** How this instance was installed: only the commands Settings shows depend on it. */
const INSTALL_KINDS = ["docker", "systemd", "source"] as const;
export type InstallKind = (typeof INSTALL_KINDS)[number];

const envSchema = z.object({
  DEMAIN_DATA_DIR: z.string({ error: "is required" }).trim().min(1, { error: "must not be empty" }),
  // Only needed until the account exists. A blank value (typical of a compose
  // file) counts as unset.
  DEMAIN_SETUP_TOKEN: z
    .string()
    .trim()
    .min(SETUP_TOKEN_MIN_LENGTH, {
      error: `must be at least ${SETUP_TOKEN_MIN_LENGTH} characters`,
    })
    .optional()
    .or(z.literal("").transform(() => undefined)),
  // Shown as a link, never called. The protocol check keeps out `javascript:`.
  DEMAIN_SOURCE_URL: z
    .string()
    .trim()
    .transform((url) => url || DEFAULT_SOURCE_URL)
    .pipe(
      z
        .url({ protocol: /^https?$/, error: "must be an http(s) URL", abort: true })
        .refine(isPlainUrl, { error: "must have no query, fragment or credentials" }),
    )
    .transform((url) => url.replace(/\/+$/, ""))
    .default(DEFAULT_SOURCE_URL),
  DEMAIN_INSTALL: z
    .string()
    .trim()
    .transform((kind) => kind || "docker")
    .pipe(z.enum(INSTALL_KINDS, { error: `must be one of: ${INSTALL_KINDS.join(", ")}` }))
    .default("docker"),
});

export type Env = z.infer<typeof envSchema>;

export class EnvError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EnvError";
  }
}

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (result.success) {
    return result.data;
  }

  const problems = result.error.issues
    .map((issue) => `- ${issue.path.join(".")}: ${issue.message}`)
    .join("\n");
  throw new EnvError(
    `Invalid environment, the application cannot start:\n${problems}\nSee .env.example for the expected variables.`,
  );
}
