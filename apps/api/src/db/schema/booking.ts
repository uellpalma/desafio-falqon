import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth";

export const resourceTypeEnum = pgEnum("resource_type", ["room", "desk", "equipment"]);
export const reservationStatusEnum = pgEnum("reservation_status", ["confirmed", "cancelled"]);

export const locations = pgTable(
  "locations",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: text().notNull(),
    // fuso IANA, ex.: America/Sao_Paulo
    timezone: text().notNull(),
    // 0 = domingo … 6 = sábado
    businessDays: smallint().array().notNull(),
    // horário local do escritório
    opensAt: time().notNull(),
    closesAt: time().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  () => [check("locations_hours_check", sql`closes_at > opens_at`)],
);

export const resources = pgTable(
  "resources",
  {
    id: uuid().primaryKey().defaultRandom(),
    locationId: uuid()
      .notNull()
      .references(() => locations.id),
    type: resourceTypeEnum().notNull(),
    name: text().notNull(),
    description: text(),
    capacity: integer(),
    isActive: boolean().notNull().default(true),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("resources_location_id_idx").on(t.locationId)],
);

/**
 * A garantia de "sem sobreposição" (RN-02) é uma EXCLUDE constraint criada em migration SQL custom
 * (`reservations_no_overlap`), pois o Drizzle não modela EXCLUDE.
 */
export const reservations = pgTable(
  "reservations",
  {
    id: uuid().primaryKey().defaultRandom(),
    resourceId: uuid()
      .notNull()
      .references(() => resources.id),
    userId: uuid()
      .notNull()
      .references(() => users.id),
    title: text(),
    startAt: timestamp({ withTimezone: true }).notNull(),
    endAt: timestamp({ withTimezone: true }).notNull(),
    status: reservationStatusEnum().notNull().default("confirmed"),
    cancelledAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("reservations_interval_check", sql`end_at > start_at`),
    index("reservations_user_id_start_at_idx").on(t.userId, t.startAt),
    index("reservations_resource_id_start_at_idx").on(t.resourceId, t.startAt),
  ],
);
