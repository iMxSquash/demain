import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";

import { getSession, type SessionState } from "../../auth/sessions";
import { SECONDS_PER_DAY } from "../../domain/calendar-date";
import { withDatabase } from "../../storage/with-database";

const IS_PRODUCTION = process.env.NODE_ENV === "production";
// The __Host- prefix makes browsers refuse the cookie unless it is Secure,
// scoped to the whole host and set without a Domain: it cannot be planted
// from a sibling subdomain. Over plain HTTP (local development) it cannot be
// used, hence the two names.
export const SESSION_COOKIE = IS_PRODUCTION ? "__Host-demain_session" : "demain_session";

const LOGIN_PATH = "/login";
// Mirrors the lifetimes enforced by the server in auth/sessions.ts: the cookie
// only avoids sending a token that is certainly dead.
export const ACTIVE_COOKIE_MAX_AGE = 30 * SECONDS_PER_DAY;
export const PENDING_COOKIE_MAX_AGE = 5 * 60;

export async function setSessionCookie(token: string, mfaPending: boolean): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: IS_PRODUCTION,
    sameSite: "lax",
    path: "/",
    maxAge: mfaPending ? PENDING_COOKIE_MAX_AGE : ACTIVE_COOKIE_MAX_AGE,
  });
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function readSessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

export async function readSession(): Promise<SessionState | null> {
  const token = await readSessionToken();
  if (!token) {
    return null;
  }
  // A session is checked against the clock, so this read belongs to the request and never to a
  // prerender (Cache Components, ADR-023).
  await connection();
  return withDatabase((db) => getSession(db, token, new Date()));
}

/**
 * Every page and server action that reads or changes data calls this. The
 * proxy already redirects anonymous visitors, but Server Functions are plain
 * POST requests that a matcher change could leave uncovered.
 */
export async function requireSession(): Promise<void> {
  if (!(await hasCompleteSession())) {
    redirect(LOGIN_PATH);
  }
}

/** A session that passed every step, second factor included. */
export async function hasCompleteSession(): Promise<boolean> {
  const session = await readSession();
  return session !== null && !session.mfaPending;
}
