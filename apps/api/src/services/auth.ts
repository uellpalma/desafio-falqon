import type { LoginInput } from "@reseerve/shared";
import { eq } from "drizzle-orm";
import { users } from "../db/schema";
import { DomainError } from "../lib/errors";
import { getDummyHash, verifyPassword } from "../lib/password";
import type { AuthUser, ServiceDeps } from "../types";

/** AC-02: e-mail inexistente e senha errada dão a mesma resposta, com custo de tempo parecido. */
export async function authenticate({ db }: ServiceDeps, input: LoginInput): Promise<AuthUser> {
  const [user] = await db.select().from(users).where(eq(users.email, input.email));
  const passwordOk = await verifyPassword(
    input.password,
    user?.passwordHash ?? (await getDummyHash()),
  );

  if (!user || !passwordOk) {
    throw new DomainError("INVALID_CREDENTIALS", 401, "E-mail ou senha incorretos.");
  }

  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
