/** Granularidade das reservas (RN-03). */
export const SLOT_MINUTES = 15;
const SLOT_MS = SLOT_MINUTES * 60 * 1000;

/**
 * RN-03: fim depois do início e ambos alinhados em múltiplos de 15 min (sem segundos).
 * Todos os offsets de fuso reais são múltiplos de 15 min, então alinhar no epoch equivale a alinhar
 * no horário local.
 */
export function isValidReservationInterval(startAt: Date, endAt: Date): boolean {
  const start = startAt.getTime();
  const end = endAt.getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return false;
  if (end <= start) return false;
  return start % SLOT_MS === 0 && end % SLOT_MS === 0;
}

/** RN-01: começar exatamente "agora" é permitido; qualquer instante anterior é passado. */
export function isInPast(startAt: Date, now: Date): boolean {
  return startAt.getTime() < now.getTime();
}

/** RN-05: a reserva fica bloqueada para edição/cancelamento a partir do início. */
export function hasStarted(startAt: Date, now: Date): boolean {
  return startAt.getTime() <= now.getTime();
}

/** Intervalos semiabertos [início, fim): encostar não é sobrepor (RN-02). */
export function intervalsOverlap(
  a: { startAt: Date; endAt: Date },
  b: { startAt: Date; endAt: Date },
): boolean {
  return a.startAt.getTime() < b.endAt.getTime() && b.startAt.getTime() < a.endAt.getTime();
}
