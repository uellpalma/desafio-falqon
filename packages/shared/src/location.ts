import { z } from "zod";

/** Horário local "HH:mm" em passos de 15 minutos. */
export const timeOfDaySchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):(00|15|30|45)$/, "Use o formato HH:mm em passos de 15 minutos");

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

export const timezoneSchema = z.string().min(1).refine(isValidTimeZone, "Fuso horário inválido");

/** 0 = domingo … 6 = sábado. Normalizado: sem repetição e em ordem. */
export const businessDaysSchema = z
  .array(z.number().int().min(0).max(6))
  .min(1, "Escolha pelo menos um dia útil")
  .transform((days) => [...new Set(days)].sort((a, b) => a - b));

export const locationInputSchema = z
  .object({
    name: z.string().trim().min(1, "Informe o nome").max(120),
    timezone: timezoneSchema,
    businessDays: businessDaysSchema,
    opensAt: timeOfDaySchema,
    closesAt: timeOfDaySchema,
  })
  .refine((l) => l.closesAt > l.opensAt, {
    path: ["closesAt"],
    message: "O fechamento precisa ser depois da abertura",
  });
export type LocationInput = z.infer<typeof locationInputSchema>;

export const locationSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  timezone: z.string(),
  businessDays: z.array(z.number().int()),
  opensAt: timeOfDaySchema,
  closesAt: timeOfDaySchema,
});
export type Location = z.infer<typeof locationSchema>;

/** RN-10: ao mudar horário/fuso, as reservas futuras ficam válidas e a resposta informa quantas ficaram fora. */
export const locationUpdateResponseSchema = z.object({
  location: locationSchema,
  reservationsOutsideHours: z.number().int().nonnegative(),
});
export type LocationUpdateResponse = z.infer<typeof locationUpdateResponseSchema>;
