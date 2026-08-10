import "server-only";
import { cookies } from "next/headers";
import type { KotakPendingSession, KotakSession } from "./types";

const SESSION_COOKIE = "kn_session";
const PENDING_COOKIE = "kn_pending";

const SESSION_MAX_AGE = 60 * 60 * 8; // 8h — a typical trading session
const PENDING_MAX_AGE = 60 * 5; // 5m — just long enough to enter the MPIN

const cookieOpts = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

export async function getSession(): Promise<KotakSession | null> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  try {
    return JSON.parse(raw) as KotakSession;
  } catch {
    return null;
  }
}

export async function setSession(session: KotakSession): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, JSON.stringify(session), {
    ...cookieOpts,
    maxAge: SESSION_MAX_AGE,
  });
}

export async function clearSession(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  store.delete(PENDING_COOKIE);
}

export async function getPendingSession(): Promise<KotakPendingSession | null> {
  const store = await cookies();
  const raw = store.get(PENDING_COOKIE)?.value;
  if (!raw) return null;
  try {
    return JSON.parse(raw) as KotakPendingSession;
  } catch {
    return null;
  }
}

export async function setPendingSession(pending: KotakPendingSession): Promise<void> {
  const store = await cookies();
  store.set(PENDING_COOKIE, JSON.stringify(pending), {
    ...cookieOpts,
    maxAge: PENDING_MAX_AGE,
  });
}

export async function clearPendingSession(): Promise<void> {
  const store = await cookies();
  store.delete(PENDING_COOKIE);
}
