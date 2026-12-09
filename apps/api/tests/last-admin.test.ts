import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { users } from "../src/db/schema";
import { toDomainError } from "../src/lib/errors";
import { createUser, db, useTestDatabase } from "./helpers";

useTestDatabase();

// AC-26: a proteção é um trigger no banco (D-10), então os testes falam direto com o banco.

async function catchError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (err) {
    return err;
  }
  throw new Error("A operação deveria ter falhado");
}

const demote = (id: string) => db.update(users).set({ role: "member" }).where(eq(users.id, id));
const remove = (id: string) => db.delete(users).where(eq(users.id, id));
const adminCount = async () =>
  (await db.select().from(users).where(eq(users.role, "admin"))).length;

describe("último admin (AC-26)", () => {
  it("impede rebaixar o único admin e a API traduz para 409 LAST_ADMIN", async () => {
    const admin = await createUser({ role: "admin" });

    const err = await catchError(demote(admin.id));

    const domain = toDomainError(err);
    expect(domain?.code).toBe("LAST_ADMIN");
    expect(domain?.status).toBe(409);
    expect(await adminCount()).toBe(1);
  });

  it("impede excluir o único admin", async () => {
    const admin = await createUser({ role: "admin" });

    const err = await catchError(remove(admin.id));

    expect(toDomainError(err)?.code).toBe("LAST_ADMIN");
    expect(await adminCount()).toBe(1);
  });

  it("permite outras mudanças no único admin", async () => {
    const admin = await createUser({ role: "admin" });

    await db.update(users).set({ name: "Novo nome" }).where(eq(users.id, admin.id));
    await db.update(users).set({ role: "admin" }).where(eq(users.id, admin.id));

    expect(await adminCount()).toBe(1);
  });

  it("permite rebaixar ou excluir quando há outro admin, até sobrar um", async () => {
    const first = await createUser({ role: "admin" });
    const second = await createUser({ role: "admin" });
    const third = await createUser({ role: "admin" });

    await demote(first.id);
    await remove(second.id);

    expect(toDomainError(await catchError(demote(third.id)))?.code).toBe("LAST_ADMIN");
    expect(await adminCount()).toBe(1);
  });

  it("não interfere em members", async () => {
    await createUser({ role: "admin" });
    const member = await createUser({ role: "member" });

    await remove(member.id);

    expect(await db.select().from(users)).toHaveLength(1);
  });

  it("duas transações simultâneas rebaixando admins diferentes: só uma passa", async () => {
    const first = await createUser({ role: "admin" });
    const second = await createUser({ role: "admin" });

    const results = await Promise.allSettled(
      [first, second].map((admin) =>
        db.transaction(async (tx) => {
          await tx.update(users).set({ role: "member" }).where(eq(users.id, admin.id));
        }),
      ),
    );

    const rejected = results.filter((r) => r.status === "rejected");
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(toDomainError((rejected[0] as PromiseRejectedResult).reason)?.code).toBe("LAST_ADMIN");
    expect(await adminCount()).toBe(1);
  });
});
