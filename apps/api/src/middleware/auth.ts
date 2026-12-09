import type { Role } from "@reseerve/shared";
import { getCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { DomainError } from "../lib/errors";
import { SESSION_COOKIE, setSessionCookie, validateSession } from "../lib/session";
import type { AppEnv, AuthUser, ServiceDeps } from "../types";

/** Carrega a sessão do cookie (se houver) em `c.var.user`. Não bloqueia nada sozinho. */
export function loadSession(deps: ServiceDeps & { secureCookies: boolean }) {
  return createMiddleware<AppEnv>(async (c, next) => {
    c.set("user", null);
    c.set("sessionId", null);

    const token = getCookie(c, SESSION_COOKIE);
    if (token) {
      const session = await validateSession(deps, token);
      if (session) {
        c.set("user", session.user);
        c.set("sessionId", session.sessionId);
        if (session.renewed) setSessionCookie(c, token, session.expiresAt, deps.secureCookies);
      }
    }

    await next();
  });
}

export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  if (!c.get("user")) {
    throw new DomainError("UNAUTHENTICATED", 401, "Faça login para continuar.");
  }
  await next();
});

export function requireRole(role: Role) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const user = c.get("user");
    if (!user) throw new DomainError("UNAUTHENTICATED", 401, "Faça login para continuar.");
    if (user.role !== role) throw new DomainError("FORBIDDEN", 403, "Acesso negado.");
    await next();
  });
}

/** Usuário autenticado; use só depois de `requireAuth`. */
export function currentUser(c: { get: (key: "user") => AuthUser | null }): AuthUser {
  const user = c.get("user");
  if (!user) throw new DomainError("UNAUTHENTICATED", 401, "Faça login para continuar.");
  return user;
}
