import {
  type BusinessHours,
  isBusinessDay,
  listDaySlots,
  localDateTimeToInstant,
  toLocalDateString,
} from "@reseerve/shared";

export type TimeSelection = {
  /** "YYYY-MM-DD" no fuso do local */
  date: string | null;
  /** "HH:mm" no fuso do local */
  start: string | null;
  end: string | null;
};

export const emptyTimeSelection: TimeSelection = { date: null, start: null, end: null };

/** Inícios possíveis: do expediente, em passos de 15 min, a partir de agora (RN-01, RN-08). */
export function startOptions(date: string, hours: BusinessHours, now: Date): string[] {
  return listDaySlots(date, hours)
    .slice(0, -1)
    .filter((slot) => localDateTimeToInstant(date, slot, hours.timezone) >= now);
}

/** Fins possíveis: depois do início, até o fechamento (sem duração máxima, RN-09). */
export function endOptions(date: string, hours: BusinessHours, start: string): string[] {
  return listDaySlots(date, hours).filter((slot) => slot > start);
}

/** Dia selecionável: não passou, é dia útil e ainda tem horário de início disponível. */
export function isSelectableDay(date: string, hours: BusinessHours, now: Date): boolean {
  if (date < toLocalDateString(now, hours.timezone)) return false;
  if (!isBusinessDay(date, hours)) return false;
  return startOptions(date, hours, now).length > 0;
}

/** Intervalo em ISO (UTC) a partir da seleção no fuso do local; null se incompleta. */
export function selectionToInterval(
  selection: TimeSelection,
  timezone: string,
): { startAt: string; endAt: string } | null {
  if (!selection.date || !selection.start || !selection.end) return null;
  return {
    startAt: localDateTimeToInstant(selection.date, selection.start, timezone).toISOString(),
    endAt: localDateTimeToInstant(selection.date, selection.end, timezone).toISOString(),
  };
}

/** Seleção (no fuso do local) a partir de um intervalo ISO; usada na edição. */
export function intervalToSelection(
  startAt: string,
  endAt: string,
  timezone: string,
): TimeSelection {
  const fmt = (iso: string) =>
    new Intl.DateTimeFormat("en-GB", {
      timeZone: timezone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).format(new Date(iso));
  return {
    date: toLocalDateString(new Date(startAt), timezone),
    start: fmt(startAt),
    end: fmt(endAt),
  };
}
