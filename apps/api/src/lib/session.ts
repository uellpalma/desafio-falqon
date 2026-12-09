import { eq } from "drizzle-orm";
import type { Context } from "hono";
import { deleteCookie, setCookie } from "hono/cookie";
import { sessions, users } from "../db/schema";
import type { AuthUser, DbExecutor, ServiceDeps } from "../types";
import { generateToken, hashToken } from "./tokens";

export const SESSION_COOKIE = "reseerve_session";
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export async function createSession(
  db: DbExecutor,
  now: Date,
  userId: string,
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateToken();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  await db.insert(sessions).values({ id: hashToken(token), userId, expiresAt });
  return { token, expiresAt };
}

export type ValidSession = {
  user: AuthUser;
  sessionId: string;
  expiresAt: Date;
  /** true quando a validade foi estendida e o cookie precisa ser reenviado. */
  renewed: boolean;
};

/** Valida o token do cookie; renova quando falta menos da metade da validade (sessão deslizante). */
export async function validateSession(
  { db, clock }: ServiceDeps,
  token: string,
): Promise<ValidSession | null> {
  const sessionId = hashToken(token);
  const [row] = await db
    .select({
      expiresAt: sessions.expiresAt,
      user: { id: users.id, name: users.name, email: users.email, role: users.role },
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, sessionId));

  if (!row) return null;

  const now = clock();
  if (row.expiresAt.getTime() <= now.getTime()) {
    await db.delete(sessions).where(eq(sessions.id, sessionId));
    return null;
  }

  if (row.expiresAt.getTime() - now.getTime() < SESSION_TTL_MS / 2) {
    const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
    await db.update(sessions).set({ expiresAt }).where(eq(sessions.id, sessionId));
    return { user: row.user, sessionId, expiresAt, renewed: true };
  }

  return { user: row.user, sessionId, expiresAt: row.expiresAt, renewed: false };
}

export async function revokeSession(db: DbExecutor, sessionId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, sessionId));
}

export function setSessionCookie(c: Context, token: string, expiresAt: Date, secure: boolean) {
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "Lax",
    secure,
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(c: Context) {
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
}
