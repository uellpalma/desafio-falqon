import { z } from "zod";
import { resourceTypeSchema } from "./resource";

/** Só datas ISO 8601 com offset ou Z (EC-03): sem offset, o horário seria ambíguo. */
export const isoDateTimeSchema = z.iso.datetime({
  offset: true,
  message: "Data/hora ISO com fuso",
});

export const reservationStatusSchema = z.enum(["confirmed", "cancelled"]);
export type ReservationStatus = z.infer<typeof reservationStatusSchema>;

const titleSchema = z.string().trim().max(120).nullish();

/**
 * Valida apenas a forma. As regras de negócio (passado, conflito, horário comercial, intervalo)
 * ficam no serviço da API e em `rules/` (D-05).
 */
export const reservationInputSchema = z.object({
  resourceId: z.uuid(),
  startAt: isoDateTimeSchema,
  endAt: isoDateTimeSchema,
  title: titleSchema,
});
export type ReservationInput = z.infer<typeof reservationInputSchema>;

export const reservationUpdateSchema = z
  .object({
    resourceId: z.uuid().optional(),
    startAt: isoDateTimeSchema.optional(),
    endAt: isoDateTimeSchema.optional(),
    title: titleSchema,
  })
  .refine((r) => (r.startAt === undefined) === (r.endAt === undefined), {
    path: ["endAt"],
    message: "Informe startAt e endAt juntos",
  });
export type ReservationUpdate = z.infer<typeof reservationUpdateSchema>;

export const reservationSchema = z.object({
  id: z.uuid(),
  title: z.string().nullable(),
  startAt: isoDateTimeSchema,
  endAt: isoDateTimeSchema,
  status: reservationStatusSchema,
  cancelledAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
  resource: z.object({
    id: z.uuid(),
    name: z.string(),
    type: resourceTypeSchema,
    isActive: z.boolean(),
  }),
  location: z.object({
    id: z.uuid(),
    name: z.string(),
    timezone: z.string(),
  }),
  user: z.object({
    id: z.uuid(),
    name: z.string(),
    email: z.string(),
  }),
});
export type Reservation = z.infer<typeof reservationSchema>;

export const myReservationsQuerySchema = z.object({
  scope: z.enum(["upcoming", "past"]).default("upcoming"),
});

export const reservationListQuerySchema = z.object({
  locationId: z.uuid().optional(),
  resourceId: z.uuid().optional(),
  userId: z.uuid().optional(),
  from: isoDateTimeSchema.optional(),
  to: isoDateTimeSchema.optional(),
});
export type ReservationListQuery = z.input<typeof reservationListQuerySchema>;

/** `details` de um 409 RESERVATION_CONFLICT: o intervalo já ocupado. */
export const reservationConflictDetailsSchema = z.object({
  startAt: isoDateTimeSchema,
  endAt: isoDateTimeSchema,
});
