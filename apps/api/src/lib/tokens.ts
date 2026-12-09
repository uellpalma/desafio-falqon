import { createHash, randomBytes } from "node:crypto";

/** Token opaco de 256 bits, seguro para URL e cookie. */
export function generateToken(): string {
  return randomBytes(32).toString("base64url");
}

/** Só o hash do token vai para o banco: um vazamento da tabela não expõe sessões nem convites. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
