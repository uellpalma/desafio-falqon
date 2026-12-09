import { z } from "zod";

/** Códigos de erro estáveis da API. O front usa o código (não a mensagem) para decidir o que mostrar. */
export const ERROR_CODES = [
  // genéricos
  "VALIDATION_ERROR",
  "NOT_FOUND",
  "INTERNAL_ERROR",
  // auth
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "INVALID_CREDENTIALS",
  // convites e usuários
  "EMAIL_ALREADY_REGISTERED",
  "INVITE_INVALID",
  "LAST_ADMIN",
  // locais e recursos
  "LOCATION_NOT_FOUND",
  "RESOURCE_NOT_FOUND",
  "RESOURCE_UNAVAILABLE",
  // reservas
  "RESERVATION_NOT_FOUND",
  "RESERVATION_IN_PAST",
  "RESERVATION_CONFLICT",
  "INVALID_INTERVAL",
  "OUTSIDE_BUSINESS_HOURS",
  "RESERVATION_LOCKED",
] as const;

export const errorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const errorResponseSchema = z.object({
  error: z.object({
    code: errorCodeSchema,
    message: z.string(),
    details: z.unknown().optional(),
  }),
});

export type ErrorResponse = z.infer<typeof errorResponseSchema>;
