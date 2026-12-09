import {
  type BusinessHours,
  isWithinBusinessHours,
  type Location,
  type LocationInput,
  type LocationUpdateResponse,
  type Reservation,
} from "@reseerve/shared";
import { and, asc, eq, gt } from "drizzle-orm";
import { locations, reservations, resources } from "../db/schema";
import { DomainError } from "../lib/errors";
import type { DbExecutor, ServiceDeps } from "../types";
import { selectReservations } from "./reservations";

type LocationRow = typeof locations.$inferSelect;

/** O Postgres devolve `time` como "HH:mm:ss"; a API trabalha com "HH:mm". */
export function toLocation(row: LocationRow): Location {
  return {
    id: row.id,
    name: row.name,
    timezone: row.timezone,
    businessDays: row.businessDays,
    opensAt: row.opensAt.slice(0, 5),
    closesAt: row.closesAt.slice(0, 5),
  };
}

export async function getLocationRow(db: DbExecutor, id: string): Promise<LocationRow> {
  const [row] = await db.select().from(locations).where(eq(locations.id, id));
  if (!row) throw new DomainError("LOCATION_NOT_FOUND", 404, "Local não encontrado.");
  return row;
}

export async function listLocations({ db }: ServiceDeps): Promise<Location[]> {
  const rows = await db.select().from(locations).orderBy(asc(locations.name));
  return rows.map(toLocation);
}

export async function getLocation({ db }: ServiceDeps, id: string): Promise<Location> {
  return toLocation(await getLocationRow(db, id));
}

export async function createLocation({ db }: ServiceDeps, input: LocationInput): Promise<Location> {
  const [row] = await db.insert(locations).values(input).returning();
  if (!row) throw new Error("Falha ao criar local");
  return toLocation(row);
}

/** Reservas confirmadas e futuras do local que ficam fora do horário informado (RN-10). */
async function futureReservationsOutside(
  db: DbExecutor,
  locationId: string,
  hours: BusinessHours,
  now: Date,
): Promise<Reservation[]> {
  const future = await selectReservations(
    db,
    and(
      eq(resources.locationId, locationId),
      eq(reservations.status, "confirmed"),
      gt(reservations.startAt, now),
    ),
    "asc",
    10_000,
  );
  return future.filter(
    (r) =>
      !isWithinBusinessHours({ startAt: new Date(r.startAt), endAt: new Date(r.endAt) }, hours),
  );
}

/** RN-10: a mudança não é retroativa; só informa quantas reservas ficaram fora do expediente. */
export async function updateLocation(
  { db, clock }: ServiceDeps,
  id: string,
  input: LocationInput,
): Promise<LocationUpdateResponse> {
  await getLocationRow(db, id);
  const [row] = await db.update(locations).set(input).where(eq(locations.id, id)).returning();
  if (!row) throw new Error("Falha ao atualizar local");

  const location = toLocation(row);
  const outside = await futureReservationsOutside(db, id, location, clock());
  return { location, reservationsOutsideHours: outside.length };
}

export async function listReservationsOutsideHours(
  { db, clock }: ServiceDeps,
  id: string,
): Promise<Reservation[]> {
  const location = toLocation(await getLocationRow(db, id));
  return futureReservationsOutside(db, id, location, clock());
}
