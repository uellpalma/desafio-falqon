/**
 * Cria o primeiro admin (não há auto-cadastro; os demais usuários entram por convite).
 *
 *   pnpm --filter @reseerve/api admin:create --email admin@empresa.com --name "Admin"
 *
 * A senha vem de ADMIN_PASSWORD ou é pedida no terminal.
 */
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { emailSchema, passwordSchema } from "@reseerve/shared";
import { z } from "zod";
import { db, sql } from "../db/client";
import { users } from "../db/schema";
import { findPgError } from "../lib/errors";
import { hashPassword } from "../lib/password";

async function readPassword(): Promise<string> {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await rl.question("Senha do admin (mín. 8 caracteres): ");
  } finally {
    rl.close();
  }
}

async function main() {
  const { values } = parseArgs({
    options: { email: { type: "string" }, name: { type: "string" } },
  });

  const input = z
    .object({ email: emailSchema, name: z.string().trim().min(1), password: passwordSchema })
    .safeParse({ email: values.email, name: values.name, password: await readPassword() });

  if (!input.success) {
    console.error("❌ Dados inválidos:", z.prettifyError(input.error));
    console.error('Uso: admin:create --email admin@empresa.com --name "Nome"');
    process.exitCode = 1;
    return;
  }

  try {
    const [admin] = await db
      .insert(users)
      .values({
        email: input.data.email,
        name: input.data.name,
        role: "admin",
        passwordHash: await hashPassword(input.data.password),
      })
      .returning({ id: users.id, email: users.email });
    console.log(`✅ Admin criado: ${admin?.email}`);
  } catch (err) {
    if (findPgError(err)?.code === "23505") {
      console.error(`❌ Já existe um usuário com o e-mail ${input.data.email}.`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

main().finally(() => sql.end({ timeout: 5 }));
