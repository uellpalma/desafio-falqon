import { toLocalDateString } from "@reseerve/shared";

const LOCALE = "pt-BR";

/** "qua., 10 de mar." no fuso informado. */
export function formatDate(iso: string | Date, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    weekday: "short",
    day: "2-digit",
    month: "short",
  }).format(new Date(iso));
}

/** "10:00" no fuso informado. */
export function formatTime(iso: string | Date, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** "qua., 10 de mar. · 10:00–11:00" no fuso informado. */
export function formatRange(
  startAt: string | Date,
  endAt: string | Date,
  timeZone: string,
): string {
  return `${formatDate(startAt, timeZone)} · ${formatTime(startAt, timeZone)}–${formatTime(endAt, timeZone)}`;
}

/** "10/03/2027 14:07" no fuso do navegador. */
export function formatDateTime(iso: string | Date): string {
  return new Intl.DateTimeFormat(LOCALE, { dateStyle: "short", timeStyle: "short" }).format(
    new Date(iso),
  );
}

/** Nome curto do fuso, ex.: "GMT-3". */
export function timeZoneOffsetLabel(timeZone: string, at: Date = new Date()): string {
  const part = new Intl.DateTimeFormat(LOCALE, { timeZone, timeZoneName: "shortOffset" })
    .formatToParts(at)
    .find((p) => p.type === "timeZoneName");
  return part?.value ?? timeZone;
}

/** "Hoje" no fuso informado, como "YYYY-MM-DD". */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  return toLocalDateString(now, timeZone);
}

/**
 * O calendário (react-day-picker) trabalha com Date no fuso do navegador. Convertemos
 * de/para "YYYY-MM-DD" usando os componentes locais, sem mudança de fuso.
 */
export function dateStringToPickerDate(date: string): Date {
  const [y = 1970, m = 1, d = 1] = date.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function pickerDateToDateString(date: Date): string {
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${mm}-${dd}`;
}

export const WEEKDAY_LABELS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] as const;
