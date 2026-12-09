import type {
  Resource,
  ResourceInput,
  ResourceUpdate,
  ResourceUpdateResponse,
  resourceListQuerySchema,
} from "@reseerve/shared";
import { and, asc, count, eq, gt, sql } from "drizzle-orm";
import type { z } from "zod";
import { reservations, resources } from "../db/schema";
import { DomainError } from "../lib/errors";
import type { AuthUser, DbExecutor, ServiceDeps } from "../types";
import { getLocationRow } from "./locations";

type ResourceRow = typeof resources.$inferSelect;
type ResourceListFilters = z.output<typeof resourceListQuerySchema>;

function toResource(row: ResourceRow, available?: boolean): Resource {
  return {
    id: row.id,
    locationId: row.locationId,
    type: row.type,
    name: row.name,
    description: row.description,
    capacity: row.capacity,
    isActive: row.isActive,
    ...(available === undefined ? {} : { available }),
  };
}

/**
 * AC-08: com `start`/`end`, cada recurso vem com `available` (nenhuma reserva confirmada
 * sobrepondo o intervalo). Colaboradores nunca veem recursos desativados.
 */
export async function listResources(
  { db }: ServiceDeps,
  filters: ResourceListFilters,
  actor: AuthUser,
): Promise<Resource[]> {
  const showInactive = actor.role === "admin" && filters.includeInactive;
  const where = and(
    filters.type ? eq(resources.type, filters.type) : undefined,
    filters.locationId ? eq(resources.locationId, filters.locationId) : undefined,
    showInactive ? undefined : eq(resources.isActive, true),
  );

  if (filters.start && filters.end) {
    // Nomes qualificados à mão: em campos de select o Drizzle omite a tabela das colunas, o que
    // tornaria `id` ambíguo dentro da subconsulta. Datas como ISO: o driver não serializa Date em sql``.
    const start = new Date(filters.start).toISOString();
    const end = new Date(filters.end).toISOString();
    const rows = await db
      .select({
        resource: resources,
        available: sql<boolean>`not exists (
          select 1 from reservations r
          where r.resource_id = resources.id
            and r.status = 'confirmed'
            and r.start_at < ${end}::timestamptz
            and r.end_at > ${start}::timestamptz
        )`,
      })
      .from(resources)
      .where(where)
      .orderBy(asc(resources.name));
    return rows.map((r) => toResource(r.resource, r.available));
  }

  const rows = await db.select().from(resources).where(where).orderBy(asc(resources.name));
  return rows.map((r) => toResource(r));
}

async function getResourceRow(db: DbExecutor, id: string): Promise<ResourceRow> {
  const [row] = await db.select().from(resources).where(eq(resources.id, id));
  if (!row) throw new DomainError("RESOURCE_NOT_FOUND", 404, "Recurso não encontrado.");
  return row;
}

export async function getResource(
  { db }: ServiceDeps,
  id: string,
  actor: AuthUser,
): Promise<Resource> {
  const row = await getResourceRow(db, id);
  if (!row.isActive && actor.role !== "admin") {
    throw new DomainError("RESOURCE_NOT_FOUND", 404, "Recurso não encontrado.");
  }
  return toResource(row);
}

export async function createResource({ db }: ServiceDeps, input: ResourceInput): Promise<Resource> {
  await getLocationRow(db, input.locationId);
  const [row] = await db
    .insert(resources)
    .values({
      locationId: input.locationId,
      type: input.type,
      name: input.name,
      description: input.description || null,
      capacity: input.capacity ?? null,
    })
    .returning();
  if (!row) throw new Error("Falha ao criar recurso");
  return toResource(row);
}

/** AC-07a / EC-09: desativar não mexe nas reservas; a resposta informa quantas futuras existem. */
export async function updateResource(
  { db, clock }: ServiceDeps,
  id: string,
  input: ResourceUpdate,
): Promise<ResourceUpdateResponse> {
  await getResourceRow(db, id);
  if (input.locationId) await getLocationRow(db, input.locationId);

  const changes: Partial<typeof resources.$inferInsert> = {};
  if (input.locationId !== undefined) changes.locationId = input.locationId;
  if (input.type !== undefined) changes.type = input.type;
  if (input.name !== undefined) changes.name = input.name;
  if (input.description !== undefined) changes.description = input.description || null;
  if (input.capacity !== undefined) changes.capacity = input.capacity ?? null;
  if (input.isActive !== undefined) changes.isActive = input.isActive;

  const row =
    Object.keys(changes).length > 0
      ? (await db.update(resources).set(changes).where(eq(resources.id, id)).returning())[0]
      : await getResourceRow(db, id);
  if (!row) throw new Error("Falha ao atualizar recurso");

  const [future] = await db
    .select({ value: count() })
    .from(reservations)
    .where(
      and(
        eq(reservations.resourceId, id),
        eq(reservations.status, "confirmed"),
        gt(reservations.startAt, clock()),
      ),
    );

  return { resource: toResource(row), futureReservationsCount: future?.value ?? 0 };
}
