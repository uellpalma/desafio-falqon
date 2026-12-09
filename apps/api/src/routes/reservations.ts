import {
  myReservationsQuerySchema,
  reservationInputSchema,
  reservationListQuerySchema,
  reservationUpdateSchema,
} from "@reseerve/shared";
import { Hono } from "hono";
import { z } from "zod";
import { validate } from "../lib/validate";
import { currentUser, requireAuth, requireRole } from "../middleware/auth";
import {
  cancelReservation,
  createReservation,
  listMyReservations,
  listReservations,
  updateReservation,
} from "../services/reservations";
import type { AppEnv, RouteDeps } from "../types";

const idParam = z.object({ id: z.uuid() });

export function reservationRoutes(deps: RouteDeps) {
  return new Hono<AppEnv>()
    .get("/me", requireAuth, validate("query", myReservationsQuerySchema), async (c) =>
      c.json(await listMyReservations(deps, currentUser(c), c.req.valid("query").scope)),
    )
    .get("/", requireRole("admin"), validate("query", reservationListQuerySchema), async (c) =>
      c.json(await listReservations(deps, c.req.valid("query"))),
    )
    .post("/", requireAuth, validate("json", reservationInputSchema), async (c) =>
      c.json(await createReservation(deps, currentUser(c), c.req.valid("json")), 201),
    )
    .patch(
      "/:id",
      requireAuth,
      validate("param", idParam),
      validate("json", reservationUpdateSchema),
      async (c) =>
        c.json(
          await updateReservation(
            deps,
            currentUser(c),
            c.req.valid("param").id,
            c.req.valid("json"),
          ),
        ),
    )
    .post("/:id/cancel", requireAuth, validate("param", idParam), async (c) =>
      c.json(await cancelReservation(deps, currentUser(c), c.req.valid("param").id)),
    );
}
