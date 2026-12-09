import { acceptInvitationInputSchema, invitationInputSchema } from "@reseerve/shared";
import { Hono } from "hono";
import { z } from "zod";
import { setSessionCookie } from "../lib/session";
import { validate } from "../lib/validate";
import { currentUser, requireRole } from "../middleware/auth";
import {
  acceptInvitation,
  createInvitation,
  listOpenInvitations,
  previewInvitation,
  resendInvitation,
  revokeInvitation,
} from "../services/invitations";
import type { AppEnv, RouteDeps } from "../types";

const idParam = z.object({ id: z.uuid() });
const tokenParam = z.object({ token: z.string().min(1).max(200) });

export function invitationRoutes(deps: RouteDeps) {
  const admin = requireRole("admin");

  return (
    new Hono<AppEnv>()
      // públicas: aceite do convite
      .get("/accept/:token", validate("param", tokenParam), async (c) =>
        c.json(await previewInvitation(deps, c.req.valid("param").token)),
      )
      .post(
        "/accept/:token",
        validate("param", tokenParam),
        validate("json", acceptInvitationInputSchema),
        async (c) => {
          const { user, session } = await acceptInvitation(
            deps,
            c.req.valid("param").token,
            c.req.valid("json"),
          );
          setSessionCookie(c, session.token, session.expiresAt, deps.secureCookies);
          return c.json(user, 201);
        },
      )
      // admin
      .get("/", admin, async (c) => c.json(await listOpenInvitations(deps)))
      .post("/", admin, validate("json", invitationInputSchema), async (c) =>
        c.json(await createInvitation(deps, c.req.valid("json"), currentUser(c)), 201),
      )
      .post("/:id/resend", admin, validate("param", idParam), async (c) =>
        c.json(await resendInvitation(deps, c.req.valid("param").id, currentUser(c)), 201),
      )
      .delete("/:id", admin, validate("param", idParam), async (c) => {
        await revokeInvitation(deps, c.req.valid("param").id);
        return c.body(null, 204);
      })
  );
}
