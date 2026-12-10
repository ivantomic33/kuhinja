import { belgradeDayKey } from "../admin/format.ts";

/** Support workspace dates, always in Belgrade time so server output is stable. */
const LOCALE = "sr-Latn-RS";
const TZ = "Europe/Belgrade";
const fmt = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(LOCALE, { timeZone: TZ, ...options });
const fClock = fmt({ hour: "2-digit", minute: "2-digit" });
const fWeekday = fmt({ weekday: "short" });
const fShort = fmt({ day: "numeric", month: "short" });
const fShortYear = fmt({ day: "numeric", month: "short", year: "numeric" });
const fFull = fmt({ day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });
const fDay = fmt({ weekday: "long", day: "numeric", month: "long" });
const fYear = fmt({ year: "numeric" });

function dayNumber(value: string | Date) {
  const [y, m, d] = belgradeDayKey(value).split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 86_400_000;
}

function daysAgo(value: string, now: Date) {
  return dayNumber(now) - dayNumber(value);
}

/** Inbox time: `14:05`, `juče`, `uto`, `3. dec`, `3. dec 2025.` */
export function compactTime(value: string, now = new Date()) {
  const days = daysAgo(value, now);
  const date = new Date(value);
  if (days <= 0) return fClock.format(date);
  if (days === 1) return "juče";
  if (days < 7) return fWeekday.format(date);
  return fYear.format(date) === fYear.format(now) ? fShort.format(date) : fShortYear.format(date);
}

export const fullTime = (value: string) => fFull.format(new Date(value));
export const clockTime = (value: string) => fClock.format(new Date(value));

/** Day separator: `Danas`, `Juče`, `Utorak, 8. decembar`. */
export function dayLabel(value: string, now = new Date()) {
  const days = daysAgo(value, now);
  if (days <= 0) return "Danas";
  if (days === 1) return "Juče";
  const text = fDay.format(new Date(value));
  return text.charAt(0).toLocaleUpperCase(LOCALE) + text.slice(1);
}

export const sameDay = (a: string, b: string) => belgradeDayKey(a) === belgradeDayKey(b);

/** Display reference derived from the real ticket UUID (not a separate ticket number). */
export const shortTicketId = (id: string) => `#${id.replace(/-/g, "").slice(0, 6).toUpperCase()}`;
