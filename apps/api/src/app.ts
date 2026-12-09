import { Hono } from "hono";
import { cors } from "hono/cors";
import { csrf } from "hono/csrf";
import { logger } from "hono/logger";
import { requestId } from "hono/request-id";
import { secureHeaders } from "hono/secure-headers";
import type { Database } from "./db/client";
import { errorBody, internalErrorBody, notFoundBody, toDomainError } from "./lib/errors";
import { loadSession } from "./middleware/auth";
import { authRoutes } from "./routes/auth";
import { healthRoutes } from "./routes/health";
import { invitationRoutes } from "./routes/invitations";
import { locationRoutes } from "./routes/locations";
import { reservationRoutes } from "./routes/reservations";
import { resourceRoutes } from "./routes/resources";
import { type AppEnv, type Clock, type RouteDeps, systemClock } from "./types";

export type AppDeps = {
  db: Database;
  corsOrigin: string;
  logRequests?: boolean;
  /** Fonte de "agora" (D-03). Os testes passam um relógio fixo. */
  clock?: Clock;
  /** Cookie de sessão com `Secure` (produção). */
  secureCookies?: boolean;
};

export function createApp({
  db,
  corsOrigin,
  logRequests = true,
  clock = systemClock,
  secureCookies = false,
}: AppDeps) {
  const deps: RouteDeps = { db, clock, secureCookies };
  const app = new Hono<AppEnv>();

  app.use(requestId());
  if (logRequests) app.use(logger());
  app.use(secureHeaders());
  app.use(cors({ origin: corsOrigin, credentials: true }));
  app.use(csrf({ origin: corsOrigin }));

  app.route("/health", healthRoutes(db));

  app.use(loadSession(deps));
  app.route("/auth", authRoutes(deps));
  app.route("/invitations", invitationRoutes(deps));
  app.route("/locations", locationRoutes(deps));
  app.route("/resources", resourceRoutes(deps));
  app.route("/reservations", reservationRoutes(deps));

  app.notFound((c) => c.json(notFoundBody, 404));

  app.onError((err, c) => {
    const domainError = toDomainError(err);
    if (domainError) return c.json(errorBody(domainError), domainError.status);
    console.error(err);
    return c.json(internalErrorBody, 500);
  });

  return app;
}

export type App = ReturnType<typeof createApp>;
