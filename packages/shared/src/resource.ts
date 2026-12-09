import { z } from "zod";

export const resourceTypeSchema = z.enum(["room", "desk", "equipment"]);
export type ResourceType = z.infer<typeof resourceTypeSchema>;

export const RESOURCE_TYPE_LABELS: Record<ResourceType, string> = {
  room: "Sala de reunião",
  desk: "Mesa",
  equipment: "Equipamento",
};

export const resourceInputSchema = z.object({
  locationId: z.uuid("Escolha o local"),
  type: resourceTypeSchema,
  name: z.string().trim().min(1, "Informe o nome").max(120),
  description: z.string().trim().max(500).nullish(),
  capacity: z.number().int().positive("A capacidade precisa ser maior que zero").nullish(),
});
export type ResourceInput = z.infer<typeof resourceInputSchema>;

export const resourceUpdateSchema = resourceInputSchema.partial().extend({
  isActive: z.boolean().optional(),
});
export type ResourceUpdate = z.infer<typeof resourceUpdateSchema>;

export const resourceSchema = z.object({
  id: z.uuid(),
  locationId: z.uuid(),
  type: resourceTypeSchema,
  name: z.string(),
  description: z.string().nullable(),
  capacity: z.number().int().nullable(),
  isActive: z.boolean(),
  /** Presente só quando a listagem recebe `start` e `end`. */
  available: z.boolean().optional(),
});
export type Resource = z.infer<typeof resourceSchema>;

/** AC-07a / EC-09: desativar não cancela reservas; a resposta informa quantas reservas futuras existem. */
export const resourceUpdateResponseSchema = z.object({
  resource: resourceSchema,
  futureReservationsCount: z.number().int().nonnegative(),
});
export type ResourceUpdateResponse = z.infer<typeof resourceUpdateResponseSchema>;

export const resourceListQuerySchema = z
  .object({
    type: resourceTypeSchema.optional(),
    locationId: z.uuid().optional(),
    start: z.iso.datetime({ offset: true }).optional(),
    end: z.iso.datetime({ offset: true }).optional(),
    includeInactive: z
      .enum(["true", "false"])
      .optional()
      .transform((v) => v === "true"),
  })
  .refine((q) => (q.start === undefined) === (q.end === undefined), {
    path: ["end"],
    message: "Informe start e end juntos",
  });
export type ResourceListQuery = z.input<typeof resourceListQuerySchema>;
