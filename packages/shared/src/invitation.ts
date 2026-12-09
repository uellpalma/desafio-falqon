import { z } from "zod";
import { emailSchema, passwordSchema, roleSchema } from "./auth";

export const invitationInputSchema = z.object({
  email: emailSchema,
  name: z.string().trim().min(1, "Informe o nome").max(120),
  role: roleSchema,
});
export type InvitationInput = z.infer<typeof invitationInputSchema>;

export const invitationStatusSchema = z.enum(["pending", "expired"]);

/** Convite em aberto (não aceito e não revogado). */
export const invitationSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  name: z.string(),
  role: roleSchema,
  status: invitationStatusSchema,
  expiresAt: z.iso.datetime({ offset: true }),
  createdAt: z.iso.datetime({ offset: true }),
});
export type Invitation = z.infer<typeof invitationSchema>;

/** Resposta de criar/reenviar: o token em claro só aparece aqui. O link é `/invite/<token>`. */
export const invitationCreatedSchema = invitationSchema.extend({
  token: z.string(),
});
export type InvitationCreated = z.infer<typeof invitationCreatedSchema>;

export const invitationPreviewSchema = z.object({
  email: z.string(),
  name: z.string(),
});
export type InvitationPreview = z.infer<typeof invitationPreviewSchema>;

export const acceptInvitationInputSchema = z.object({
  password: passwordSchema,
});
export type AcceptInvitationInput = z.infer<typeof acceptInvitationInputSchema>;
