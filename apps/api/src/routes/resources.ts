import {
  resourceInputSchema,
  resourceListQuerySchema,
  resourceUpdateSchema,
} from "@reseerve/shared";
import { Hono } from "hono";
import { z } from "zod";
import { validate } from "../lib/validate";
import { currentUser, requireAuth, requireRole } from "../middleware/auth";
import { createResource, getResource, listResources, updateResource } from "../services/resources";
import type { AppEnv, RouteDeps } from "../types";

const idParam = z.object({ id: z.uuid() });

export function resourceRoutes(deps: RouteDeps) {
  const admin = requireRole("admin");

  return new Hono<AppEnv>()
    .get("/", requireAuth, validate("query", resourceListQuerySchema), async (c) =>
      c.json(await listResources(deps, c.req.valid("query"), currentUser(c))),
    )
    .get("/:id", requireAuth, validate("param", idParam), async (c) =>
      c.json(await getResource(deps, c.req.valid("param").id, currentUser(c))),
    )
    .post("/", admin, validate("json", resourceInputSchema), async (c) =>
      c.json(await createResource(deps, c.req.valid("json")), 201),
    )
    .patch(
      "/:id",
      admin,
      validate("param", idParam),
      validate("json", resourceUpdateSchema),
      async (c) => c.json(await updateResource(deps, c.req.valid("param").id, c.req.valid("json"))),
    );
}
