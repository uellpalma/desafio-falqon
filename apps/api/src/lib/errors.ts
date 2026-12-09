import type { ErrorCode, ErrorResponse } from "@reseerve/shared";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";

/** Erro de regra de negócio: vira `{ error: { code, message, details } }` com o status informado. */
export class DomainError extends Error {
  constructor(
    public readonly code: ErrorCode,
    public readonly status: ContentfulStatusCode,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "DomainError";
  }
}

type PgErrorLike = { code: string; message?: string; constraint_name?: string };

/** O driver `postgres` lança PostgresError; o Drizzle o embrulha em DrizzleQueryError (via `cause`). */
export function findPgError(err: unknown): PgErrorLike | undefined {
  let current: unknown = err;
  for (let depth = 0; current && depth < 5; depth++) {
    if (
      typeof current === "object" &&
      "code" in current &&
      typeof current.code === "string" &&
      /^[0-9A-Z]{5}$/.test(current.code)
    ) {
      return current as PgErrorLike;
    }
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

const PG_EXCLUSION_VIOLATION = "23P01";
const PG_UNIQUE_VIOLATION = "23505";
const PG_RAISE_EXCEPTION = "P0001";

/** Converte erros de domínio, do Hono e do Postgres em um DomainError. Devolve undefined se for desconhecido. */
export function toDomainError(err: unknown): DomainError | undefined {
  if (err instanceof DomainError) return err;

  if (err instanceof HTTPException) {
    const status = err.status;
    if (status === 401)
      return new DomainError("UNAUTHENTICATED", 401, "Faça login para continuar.");
    if (status === 403) return new DomainError("FORBIDDEN", 403, "Acesso negado.");
    if (status === 404) return new DomainError("NOT_FOUND", 404, "Não encontrado.");
    return new DomainError("VALIDATION_ERROR", status, err.message || "Requisição inválida.");
  }

  const pg = findPgError(err);
  if (pg?.code === PG_EXCLUSION_VIOLATION) {
    return new DomainError(
      "RESERVATION_CONFLICT",
      409,
      "Este recurso já está reservado nesse horário.",
    );
  }
  if (pg?.code === PG_RAISE_EXCEPTION && pg.message === "LAST_ADMIN") {
    return new DomainError("LAST_ADMIN", 409, "O sistema precisa ter pelo menos um admin.");
  }
  if (pg?.code === PG_UNIQUE_VIOLATION && pg.constraint_name === "users_email_unique") {
    return new DomainError("EMAIL_ALREADY_REGISTERED", 409, "Já existe uma conta com este e-mail.");
  }

  return undefined;
}

export function errorBody(err: DomainError): ErrorResponse {
  return {
    error: {
      code: err.code,
      message: err.message,
      ...(err.details === undefined ? {} : { details: err.details }),
    },
  };
}

export const internalErrorBody: ErrorResponse = {
  error: { code: "INTERNAL_ERROR", message: "Erro interno do servidor." },
};

export const notFoundBody: ErrorResponse = {
  error: { code: "NOT_FOUND", message: "Não encontrado." },
};
