import type { HealthResponse } from "@reseerve/shared";
import { sql } from "drizzle-orm";
import { Hono } from "hono";
import type { Database } from "../db/client";

async function isDatabaseUp(db: Database): Promise<boolean> {
  try {
    await db.execute(sql`select 1`);
    return true;
  } catch {
    return false;
  }
}

export function healthRoutes(db: Database) {
  return new Hono().get("/", async (c) => {
    const dbUp = await isDatabaseUp(db);
    const body: HealthResponse = {
      status: dbUp ? "ok" : "degraded",
      db: dbUp ? "up" : "down",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    };
    return c.json(body, dbUp ? 200 : 503);
  });
}
