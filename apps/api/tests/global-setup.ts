import { existsSync } from "node:fs";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

// Aplica as migrations no banco de teste antes da suíte.
export default async function setup() {
  const url =
    process.env.DATABASE_URL_TEST ?? "postgres://reseerve:reseerve@localhost:5433/reseerve_test";
  const migrationsFolder = new URL("../drizzle", import.meta.url).pathname;
  if (!existsSync(`${migrationsFolder}/meta/_journal.json`)) return;

  const client = postgres(url, { max: 1 });
  try {
    await migrate(drizzle(client), { migrationsFolder });
  } finally {
    await client.end();
  }
}
