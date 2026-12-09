import { type ErrorCode, reservationConflictDetailsSchema } from "@reseerve/shared";
import { ApiError } from "./api";
import { formatTime } from "./datetime";

/** Mensagens em português por código de erro da API (AC-25). */
export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  VALIDATION_ERROR: "Alguns dados estão inválidos. Revise o formulário.",
  NOT_FOUND: "Não encontrado.",
  INTERNAL_ERROR: "Erro inesperado no servidor. Tente novamente.",
  UNAUTHENTICATED: "Sua sessão expirou. Entre novamente.",
  FORBIDDEN: "Você não tem permissão para fazer isso.",
  INVALID_CREDENTIALS: "E-mail ou senha incorretos.",
  EMAIL_ALREADY_REGISTERED: "Já existe uma conta com este e-mail.",
  INVITE_INVALID: "Este convite expirou ou não é mais válido. Peça um novo ao admin.",
  LAST_ADMIN: "O sistema precisa ter pelo menos um admin.",
  LOCATION_NOT_FOUND: "Local não encontrado.",
  RESOURCE_NOT_FOUND: "Recurso não encontrado.",
  RESOURCE_UNAVAILABLE: "Este recurso está desativado e não aceita reservas.",
  RESERVATION_NOT_FOUND: "Reserva não encontrada.",
  RESERVATION_IN_PAST: "Esse horário já passou. Escolha um horário futuro.",
  RESERVATION_CONFLICT: "Este recurso já está reservado nesse horário.",
  INVALID_INTERVAL: "O fim precisa ser depois do início, em passos de 15 minutos.",
  OUTSIDE_BUSINESS_HOURS: "A reserva precisa estar dentro do horário comercial do local.",
  RESERVATION_LOCKED: "Reservas canceladas ou que já começaram não podem ser alteradas.",
};

/**
 * Mensagem para exibir ao usuário. Com `timeZone`, o conflito informa o intervalo ocupado
 * (ex.: "… nesse horário (ocupado das 10:00 às 11:00).").
 */
export function getErrorMessage(error: unknown, options?: { timeZone?: string }): string {
  if (error instanceof ApiError) {
    if (!error.code) {
      return error.status >= 500 ? ERROR_MESSAGES.INTERNAL_ERROR : "Não foi possível concluir.";
    }
    const base = ERROR_MESSAGES[error.code];
    if (error.code === "RESERVATION_CONFLICT" && options?.timeZone) {
      const busy = reservationConflictDetailsSchema.safeParse(error.details);
      if (busy.success) {
        const from = formatTime(busy.data.startAt, options.timeZone);
        const to = formatTime(busy.data.endAt, options.timeZone);
        return `${base.slice(0, -1)} (ocupado das ${from} às ${to}).`;
      }
    }
    return base;
  }
  if (error instanceof TypeError) return "Não foi possível conectar à API.";
  return "Algo deu errado. Tente novamente.";
}
