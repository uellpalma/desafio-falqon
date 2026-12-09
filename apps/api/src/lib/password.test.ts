import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

describe("hashPassword / verifyPassword", () => {
  it("verifica a senha correta e rejeita as erradas", async () => {
    const hash = await hashPassword("senha-forte-1");

    expect(await verifyPassword("senha-forte-1", hash)).toBe(true);
    expect(await verifyPassword("senha-forte-2", hash)).toBe(false);
    expect(await verifyPassword("", hash)).toBe(false);
  });

  it("usa salt aleatório e não guarda a senha em claro", async () => {
    const a = await hashPassword("mesma-senha");
    const b = await hashPassword("mesma-senha");

    expect(a).not.toBe(b);
    expect(a).not.toContain("mesma-senha");
    expect(a).toMatch(/^scrypt\$32768\$8\$1\$[^$]+\$[^$]+$/);
  });

  it("normaliza Unicode (NFKC) antes de derivar", async () => {
    const hash = await hashPassword("café-senha");

    expect(await verifyPassword("café-senha", hash)).toBe(true);
  });

  it("rejeita hashes malformados sem lançar erro", async () => {
    expect(await verifyPassword("x", "")).toBe(false);
    expect(await verifyPassword("x", "bcrypt$1$2$3$4$5")).toBe(false);
    expect(await verifyPassword("x", "scrypt$32768$8$1$c2FsdA==")).toBe(false);
  });
});
