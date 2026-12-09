/**
 * Cria o banco de `DATABASE_URL` se ele ainda não existir e aplica as migrations.
 * Usado pelo E2E (banco dedicado) e útil para subir um ambiente novo.
 *
 *   DATABASE_URL=postgres://… pnpm --filter @reseerve/api db:prepare
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Defina DATABASE_URL.");

  const target = new URL(url);
  const database = decodeURIComponent(target.pathname.slice(1));
  if (!/^[a-z0-9_]+$/i.test(database)) throw new Error(`Nome de banco inválido: ${database}`);

  const maintenance = new URL(url);
  maintenance.pathname = "/postgres";
  const admin = postgres(maintenance.toString(), { max: 1, onnotice: () => {} });
  try {
    const [exists] = await admin`select 1 from pg_database where datname = ${database}`;
    if (!exists) {
      await admin.unsafe(`create database "${database}"`);
      console.log(`✅ Banco ${database} criado.`);
    }
  } finally {
    await admin.end();
  }

  const client = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(client), {
      migrationsFolder: new URL("../../drizzle", import.meta.url).pathname,
    });
    console.log(`✅ Migrations aplicadas em ${database}.`);
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error("❌", err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
