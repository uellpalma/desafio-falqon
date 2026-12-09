-- RN-02: duas reservas confirmadas do mesmo recurso não podem se sobrepor.
-- Intervalos semiabertos [início, fim): reservas encadeadas (10:00–11:00 e 11:00–12:00) são válidas.
-- Reservas canceladas ficam fora da constraint e não bloqueiam o horário.
CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
ALTER TABLE "reservations"
  ADD CONSTRAINT "reservations_no_overlap"
  EXCLUDE USING gist (
    "resource_id" WITH =,
    tstzrange("start_at", "end_at", '[)') WITH &&
  ) WHERE ("status" = 'confirmed');
