import { locationInputSchema } from "@reseerve/shared";
import { Hono } from "hono";
import { z } from "zod";
import { validate } from "../lib/validate";
import { requireAuth, requireRole } from "../middleware/auth";
import {
  createLocation,
  getLocation,
  listLocations,
  listReservationsOutsideHours,
  updateLocation,
} from "../services/locations";
import type { AppEnv, RouteDeps } from "../types";

const idParam = z.object({ id: z.uuid() });

export function locationRoutes(deps: RouteDeps) {
  const admin = requireRole("admin");

  return (
    new Hono<AppEnv>()
      .get("/", requireAuth, async (c) => c.json(await listLocations(deps)))
      .get("/:id", requireAuth, validate("param", idParam), async (c) =>
        c.json(await getLocation(deps, c.req.valid("param").id)),
      )
      .post("/", admin, validate("json", locationInputSchema), async (c) =>
        c.json(await createLocation(deps, c.req.valid("json")), 201),
      )
      // substituição completa: o horário comercial é validado como um todo (fechamento > abertura)
      .put(
        "/:id",
        admin,
        validate("param", idParam),
        validate("json", locationInputSchema),
        async (c) =>
          c.json(await updateLocation(deps, c.req.valid("param").id, c.req.valid("json"))),
      )
      .get("/:id/reservations-outside-hours", admin, validate("param", idParam), async (c) =>
        c.json(await listReservationsOutsideHours(deps, c.req.valid("param").id)),
      )
  );
}
