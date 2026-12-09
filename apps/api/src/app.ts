import { Hono } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";
import { logger } from "hono/logger";
import { requestId } from "hono/request-id";
import { secureHeaders } from "hono/secure-headers";
import type { Database } from "./db/client";
import { healthRoutes } from "./routes/health";

export type AppDeps = {
  db: Database;
  corsOrigin: string;
  logRequests?: boolean;
};

export function createApp({ db, corsOrigin, logRequests = true }: AppDeps) {
  const app = new Hono();

  app.use(requestId());
  if (logRequests) app.use(logger());
  app.use(secureHeaders());
  app.use(cors({ origin: corsOrigin }));

  app.route("/health", healthRoutes(db));

  app.notFound((c) => c.json({ error: "Not Found" }, 404));

  app.onError((err, c) => {
    if (err instanceof HTTPException) {
      return c.json({ error: err.message }, err.status);
    }
    console.error(err);
    return c.json({ error: "Internal Server Error" }, 500);
  });

  return app;
}

export type App = ReturnType<typeof createApp>;
