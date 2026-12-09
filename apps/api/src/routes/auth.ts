import { loginInputSchema } from "@reseerve/shared";
import { Hono } from "hono";
import { clearSessionCookie, createSession, revokeSession, setSessionCookie } from "../lib/session";
import { validate } from "../lib/validate";
import { currentUser, requireAuth } from "../middleware/auth";
import { authenticate } from "../services/auth";
import type { AppEnv, RouteDeps } from "../types";

export function authRoutes(deps: RouteDeps) {
  return new Hono<AppEnv>()
    .post("/login", validate("json", loginInputSchema), async (c) => {
      const user = await authenticate(deps, c.req.valid("json"));
      const { token, expiresAt } = await createSession(deps.db, deps.clock(), user.id);
      setSessionCookie(c, token, expiresAt, deps.secureCookies);
      return c.json(user);
    })
    .post("/logout", async (c) => {
      const sessionId = c.get("sessionId");
      if (sessionId) await revokeSession(deps.db, sessionId);
      clearSessionCookie(c);
      return c.body(null, 204);
    })
    .get("/me", requireAuth, (c) => c.json(currentUser(c)));
}
