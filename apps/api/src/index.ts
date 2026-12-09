import { serve } from "@hono/node-server";
import { createApp } from "./app";
import { db, sql } from "./db/client";
import { env } from "./env";

const app = createApp({
  db,
  corsOrigin: env.CORS_ORIGIN,
  secureCookies: env.NODE_ENV === "production",
});

const server = serve({ fetch: app.fetch, port: env.PORT }, (info) => {
  console.log(`🚀 API rodando em http://localhost:${info.port}`);
});

async function shutdown() {
  server.close();
  await sql.end({ timeout: 5 });
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
