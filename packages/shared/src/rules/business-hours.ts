import { TZDate } from "@date-fns/tz";
import { SLOT_MINUTES } from "./reservation-rules";

export type BusinessHours = {
  timezone: string;
  /** 0 = domingo … 6 = sábado */
  businessDays: number[];
  /** "HH:mm" no horário local */
  opensAt: string;
  closesAt: string;
};

function toMinutes(hhmm: string): number {
  const [h = "0", m = "0"] = hhmm.split(":");
  return Number(h) * 60 + Number(m);
}

function minutesOfDay(d: TZDate): number {
  return d.getHours() * 60 + d.getMinutes();
}

/** "YYYY-MM-DD" do instante no fuso informado. */
export function toLocalDateString(instant: Date, timezone: string): string {
  const d = new TZDate(instant.getTime(), timezone);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** "HH:mm" do instante no fuso informado. */
export function toLocalTimeString(instant: Date, timezone: string): string {
  const d = new TZDate(instant.getTime(), timezone);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Converte data local ("YYYY-MM-DD") + hora local ("HH:mm") do fuso em um instante. */
export function localDateTimeToInstant(date: string, time: string, timezone: string): Date {
  const [y = 0, mo = 1, d = 1] = date.split("-").map(Number);
  const [h = 0, mi = 0] = time.split(":").map(Number);
  return new Date(new TZDate(y, mo - 1, d, h, mi, timezone).getTime());
}

/** Dia da semana (0–6) de uma data local "YYYY-MM-DD". */
export function weekdayOf(date: string, timezone: string): number {
  return new TZDate(localDateTimeToInstant(date, "12:00", timezone).getTime(), timezone).getDay();
}

export function isBusinessDay(date: string, hours: BusinessHours): boolean {
  return hours.businessDays.includes(weekdayOf(date, hours.timezone));
}

/**
 * RN-08: início e fim no mesmo dia local, num dia útil, entre abertura e fechamento (inclusive nas
 * bordas). Avaliado no fuso do local, não em UTC.
 */
export function isWithinBusinessHours(
  interval: { startAt: Date; endAt: Date },
  hours: BusinessHours,
): boolean {
  const start = new TZDate(interval.startAt.getTime(), hours.timezone);
  const end = new TZDate(interval.endAt.getTime(), hours.timezone);

  const sameDay =
    toLocalDateString(interval.startAt, hours.timezone) ===
    toLocalDateString(interval.endAt, hours.timezone);
  if (!sameDay) return false;
  if (!hours.businessDays.includes(start.getDay())) return false;

  return (
    minutesOfDay(start) >= toMinutes(hours.opensAt) &&
    minutesOfDay(end) <= toMinutes(hours.closesAt)
  );
}

/**
 * Horários ("HH:mm") de um dia local, da abertura ao fechamento (inclusive), em passos de 15 min.
 * Vazio em dia não útil. Usado pelo front para montar os selects de início e fim.
 */
export function listDaySlots(date: string, hours: BusinessHours): string[] {
  if (!isBusinessDay(date, hours)) return [];
  const slots: string[] = [];
  for (let m = toMinutes(hours.opensAt); m <= toMinutes(hours.closesAt); m += SLOT_MINUTES) {
    slots.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  }
  return slots;
}
