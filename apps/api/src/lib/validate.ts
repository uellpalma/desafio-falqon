import { zValidator } from "@hono/zod-validator";
import type { ValidationTargets } from "hono";
import type { z } from "zod";
import { DomainError } from "./errors";

/**
 * zValidator com o formato de erro da API: 400 VALIDATION_ERROR com as issues em `details`.
 * Só valida forma; regras de negócio ficam nos serviços (D-05).
 */
export function validate<T extends z.ZodType, Target extends keyof ValidationTargets>(
  target: Target,
  schema: T,
) {
  return zValidator(target, schema, (result) => {
    if (!result.success) {
      throw new DomainError(
        "VALIDATION_ERROR",
        400,
        "Dados inválidos.",
        result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      );
    }
  });
}
