import {
  type BusinessHours,
  hasStarted,
  isInPast,
  isValidReservationInterval,
  isWithinBusinessHours,
  type Reservation,
  type ReservationInput,
  type ReservationListQuery,
  type ReservationUpdate,
} from "@reseerve/shared";
import { and, asc, desc, eq, gt, lt, lte, ne, type SQL } from "drizzle-orm";
import { locations, reservations, resources, users } from "../db/schema";
import { DomainError } from "../lib/errors";
import type { AuthUser, DbExecutor, ServiceDeps } from "../types";

// ---------------------------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------------------------

const reservationColumns = {
  id: reservations.id,
  userId: reservations.userId,
  title: reservations.title,
  startAt: reservations.startAt,
  endAt: reservations.endAt,
  status: reservations.status,
  cancelledAt: reservations.cancelledAt,
  createdAt: reservations.createdAt,
  resource: {
    id: resources.id,
    name: resources.name,
    type: resources.type,
    isActive: resources.isActive,
  },
  location: { id: locations.id, name: locations.name, timezone: locations.timezone },
  user: { id: users.id, name: users.name, email: users.email },
};

type ReservationRow = {
  id: string;
  userId: string;
  title: string | null;
  startAt: Date;
  endAt: Date;
  status: Reservation["status"];
  cancelledAt: Date | null;
  createdAt: Date;
  resource: Reservation["resource"];
  location: Reservation["location"];
  user: Reservation["user"];
};

function toReservation(row: ReservationRow): Reservation {
  return {
    id: row.id,
    title: row.title,
    startAt: row.startAt.toISOString(),
    endAt: row.endAt.toISOString(),
    status: row.status,
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    resource: row.resource,
    location: row.location,
    user: row.user,
  };
}

export async function selectReservations(
  db: DbExecutor,
  where: SQL | undefined,
  order: "asc" | "desc" = "asc",
  limit = 500,
): Promise<Reservation[]> {
  const rows = await db
    .select(reservationColumns)
    .from(reservations)
    .innerJoin(resources, eq(resources.id, reservations.resourceId))
    .innerJoin(locations, eq(locations.id, resources.locationId))
    .innerJoin(users, eq(users.id, reservations.userId))
    .where(where)
    .orderBy(order === "asc" ? asc(reservations.startAt) : desc(reservations.startAt))
    .limit(limit);
  return rows.map(toReservation);
}

async function getReservationRow(db: DbExecutor, id: string): Promise<ReservationRow> {
  const [row] = await db
    .select(reservationColumns)
    .from(reservations)
    .innerJoin(resources, eq(resources.id, reservations.resourceId))
    .innerJoin(locations, eq(locations.id, resources.locationId))
    .innerJoin(users, eq(users.id, reservations.userId))
    .where(eq(reservations.id, id));
  if (!row) throw new DomainError("RESERVATION_NOT_FOUND", 404, "Reserva não encontrada.");
  return row;
}

/** AC-23: próximas = ainda não terminaram (asc); passadas = já terminaram (desc). */
export function listMyReservations(
  { db, clock }: ServiceDeps,
  actor: AuthUser,
  scope: "upcoming" | "past",
): Promise<Reservation[]> {
  const now = clock();
  return scope === "upcoming"
    ? selectReservations(
        db,
        and(eq(reservations.userId, actor.id), gt(reservations.endAt, now)),
        "asc",
      )
    : selectReservations(
        db,
        and(eq(reservations.userId, actor.id), lte(reservations.endAt, now)),
        "desc",
      );
}

/** Listagem geral do admin; `from`/`to` filtram reservas que tocam a janela. */
export function listReservations(
  { db }: ServiceDeps,
  query: ReservationListQuery,
): Promise<Reservation[]> {
  return selectReservations(
    db,
    and(
      query.locationId ? eq(resources.locationId, query.locationId) : undefined,
      query.resourceId ? eq(reservations.resourceId, query.resourceId) : undefined,
      query.userId ? eq(reservations.userId, query.userId) : undefined,
      query.from ? gt(reservations.endAt, new Date(query.from)) : undefined,
      query.to ? lt(reservations.startAt, new Date(query.to)) : undefined,
    ),
  );
}

// ---------------------------------------------------------------------------------------------
// Regras (ordem da D-05)
// ---------------------------------------------------------------------------------------------

type BookableResource = { id: string; isActive: boolean; hours: BusinessHours };

async function loadResource(db: DbExecutor, resourceId: string): Promise<BookableResource> {
  const [row] = await db
    .select({
      id: resources.id,
      isActive: resources.isActive,
      timezone: locations.timezone,
      businessDays: locations.businessDays,
      opensAt: locations.opensAt,
      closesAt: locations.closesAt,
    })
    .from(resources)
    .innerJoin(locations, eq(locations.id, resources.locationId))
    .where(eq(resources.id, resourceId));
  if (!row) throw new DomainError("RESOURCE_NOT_FOUND", 404, "Recurso não encontrado.");

  return {
    id: row.id,
    isActive: row.isActive,
    hours: {
      timezone: row.timezone,
      businessDays: row.businessDays,
      opensAt: row.opensAt.slice(0, 5),
      closesAt: row.closesAt.slice(0, 5),
    },
  };
}

/** RN-04, RN-03, RN-01, RN-08 — nessa ordem. */
function assertBookingRules(resource: BookableResource, startAt: Date, endAt: Date, now: Date) {
  if (!resource.isActive) {
    throw new DomainError("RESOURCE_UNAVAILABLE", 422, "Este recurso está desativado.");
  }
  if (!isValidReservationInterval(startAt, endAt)) {
    throw new DomainError(
      "INVALID_INTERVAL",
      422,
      "O fim precisa ser depois do início, com horários em passos de 15 minutos.",
    );
  }
  if (isInPast(startAt, now)) {
    throw new DomainError("RESERVATION_IN_PAST", 422, "Não é possível reservar no passado.");
  }
  if (!isWithinBusinessHours({ startAt, endAt }, resource.hours)) {
    throw new DomainError(
      "OUTSIDE_BUSINESS_HOURS",
      422,
      "A reserva precisa estar dentro do horário comercial do local.",
      { ...resource.hours },
    );
  }
}

/**
 * RN-02 (checagem amigável): devolve o intervalo ocupado no 409. A garantia real é a EXCLUDE
 * constraint `reservations_no_overlap` (D-02); uma corrida que passe daqui vira 409 pelo handler.
 */
async function assertNoConflict(
  db: DbExecutor,
  resourceId: string,
  startAt: Date,
  endAt: Date,
  ignoreReservationId?: string,
) {
  const [conflict] = await db
    .select({ startAt: reservations.startAt, endAt: reservations.endAt })
    .from(reservations)
    .where(
      and(
        eq(reservations.resourceId, resourceId),
        eq(reservations.status, "confirmed"),
        lt(reservations.startAt, endAt),
        gt(reservations.endAt, startAt),
        ignoreReservationId ? ne(reservations.id, ignoreReservationId) : undefined,
      ),
    )
    .orderBy(asc(reservations.startAt))
    .limit(1);

  if (conflict) {
    throw new DomainError(
      "RESERVATION_CONFLICT",
      409,
      "Este recurso já está reservado nesse horário.",
      { startAt: conflict.startAt.toISOString(), endAt: conflict.endAt.toISOString() },
    );
  }
}

function assertCanModify(row: ReservationRow, actor: AuthUser, now: Date) {
  if (row.userId !== actor.id && actor.role !== "admin") {
    throw new DomainError("FORBIDDEN", 403, "Você só pode alterar as suas reservas.");
  }
  if (row.status === "cancelled" || hasStarted(row.startAt, now)) {
    throw new DomainError(
      "RESERVATION_LOCKED",
      422,
      "Reservas canceladas ou que já começaram não podem ser alteradas.",
    );
  }
}

// ---------------------------------------------------------------------------------------------
// Escrita
// ---------------------------------------------------------------------------------------------

export async function createReservation(
  { db, clock }: ServiceDeps,
  actor: AuthUser,
  input: ReservationInput,
): Promise<Reservation> {
  const now = clock();
  const startAt = new Date(input.startAt);
  const endAt = new Date(input.endAt);

  const resource = await loadResource(db, input.resourceId);
  assertBookingRules(resource, startAt, endAt, now);
  await assertNoConflict(db, resource.id, startAt, endAt);

  const [created] = await db
    .insert(reservations)
    .values({
      resourceId: resource.id,
      userId: actor.id,
      title: input.title || null,
      startAt,
      endAt,
    })
    .returning({ id: reservations.id });
  if (!created) throw new Error("Falha ao criar reserva");

  return toReservation(await getReservationRow(db, created.id));
}

/** RN-05/RN-06: revalida todas as regras com os valores finais; a própria reserva não conta como conflito. */
export async function updateReservation(
  { db, clock }: ServiceDeps,
  actor: AuthUser,
  id: string,
  input: ReservationUpdate,
): Promise<Reservation> {
  const now = clock();
  const current = await getReservationRow(db, id);
  assertCanModify(current, actor, now);

  const resourceId = input.resourceId ?? current.resource.id;
  const startAt = input.startAt ? new Date(input.startAt) : current.startAt;
  const endAt = input.endAt ? new Date(input.endAt) : current.endAt;
  const title = input.title === undefined ? current.title : input.title || null;

  const resource = await loadResource(db, resourceId);
  assertBookingRules(resource, startAt, endAt, now);
  await assertNoConflict(db, resource.id, startAt, endAt, id);

  await db
    .update(reservations)
    .set({ resourceId, startAt, endAt, title })
    .where(eq(reservations.id, id));

  return toReservation(await getReservationRow(db, id));
}

/** AC-21: cancelar uma reserva já cancelada devolve o estado atual (idempotente). */
export async function cancelReservation(
  { db, clock }: ServiceDeps,
  actor: AuthUser,
  id: string,
): Promise<Reservation> {
  const now = clock();
  const current = await getReservationRow(db, id);

  if (current.status === "cancelled") {
    if (current.userId !== actor.id && actor.role !== "admin") {
      throw new DomainError("FORBIDDEN", 403, "Você só pode alterar as suas reservas.");
    }
    return toReservation(current);
  }

  assertCanModify(current, actor, now);
  await db
    .update(reservations)
    .set({ status: "cancelled", cancelledAt: now })
    .where(eq(reservations.id, id));

  return toReservation(await getReservationRow(db, id));
}
