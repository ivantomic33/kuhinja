/**
 * Admin-only date/time formatting: numeric dates `dd.mm.yyyy.`, Europe/Belgrade.
 * Does not touch the global `formatShortDate`.
 */
export const ADMIN_TIME_ZONE = "Europe/Belgrade";

type Input = string | number | Date | null | undefined;

function toDate(value: Input): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function parts(date: Date) {
  const fmt = new Intl.DateTimeFormat("en-GB", {
    timeZone: ADMIN_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const map: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) map[p.type] = p.value;
  return { y: map.year, m: map.month, d: map.day, hh: map.hour, mm: map.minute };
}

/** `01.12.2026.` */
export function formatNumericDate(value: Input): string {
  const date = toDate(value);
  if (!date) return "—";
  const p = parts(date);
  return `${p.d}.${p.m}.${p.y}.`;
}

/** `01.12.` */
export function formatDayMonth(value: Input): string {
  const date = toDate(value);
  if (!date) return "—";
  const p = parts(date);
  return `${p.d}.${p.m}.`;
}

/** `09:02` (Belgrade) */
export function formatTime(value: Input): string {
  const date = toDate(value);
  if (!date) return "—";
  const p = parts(date);
  return `${p.hh}:${p.mm}`;
}

/** `01.12.2026. 09:02` */
export function formatDateTime(value: Input): string {
  const date = toDate(value);
  if (!date) return "—";
  return `${formatNumericDate(date)} ${formatTime(date)}`;
}

/** Belgrade calendar day key `2026-12-01`. */
export function belgradeDayKey(value: Input): string {
  const date = toDate(value);
  if (!date) return "";
  const p = parts(date);
  return `${p.y}-${p.m}-${p.d}`;
}

/** “danas 09:02”, “juče 16:41”, otherwise `dd.mm.yyyy. HH:mm`. */
export function formatRelativeDay(value: Input, now: Date = new Date()): string {
  const date = toDate(value);
  if (!date) return "—";
  const today = belgradeDayKey(now);
  const yesterday = belgradeDayKey(new Date(now.getTime() - 86_400_000));
  const key = belgradeDayKey(date);
  if (key === today) return `danas ${formatTime(date)}`;
  if (key === yesterday) return `juče ${formatTime(date)}`;
  return formatDateTime(date);
}

/** Activity labels: “pre 12 min”, “pre 3 h”, “juče”, “pre 4 dana”, `dd.mm.yyyy.`. */
export function formatAgo(value: Input, now: Date = new Date()): string {
  const date = toDate(value);
  if (!date) return "—";
  const diff = Math.max(0, now.getTime() - date.getTime());
  const min = Math.floor(diff / 60_000);
  if (min < 1) return "upravo";
  if (min < 60) return `pre ${min} min`;
  const hours = Math.floor(min / 60);
  if (belgradeDayKey(date) === belgradeDayKey(now)) return `pre ${hours} h`;
  if (belgradeDayKey(date) === belgradeDayKey(new Date(now.getTime() - 86_400_000))) return "juče";
  const days = Math.floor(diff / 86_400_000);
  if (days < 30) return `pre ${Math.max(days, 2)} ${days % 10 === 1 && days % 100 !== 11 ? "dan" : "dana"}`;
  return formatNumericDate(date);
}

/** Countdown `22 h 46 min` or `29:41`. */
export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s >= 3600) {
    return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, "0")} min`;
  }
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

/** Parse a `datetime-local` value as Europe/Belgrade wall time → ISO (UTC). */
export function belgradeLocalToIso(local: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number) as unknown as number[];
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  // Offset of Belgrade at that instant (handles DST): compare wall clock.
  const p = parts(new Date(guess));
  const wall = Date.UTC(Number(p.y), Number(p.m) - 1, Number(p.d), Number(p.hh), Number(p.mm));
  const offset = wall - guess;
  const result = new Date(guess - offset);
  return Number.isNaN(result.getTime()) ? null : result.toISOString();
}

/** ISO → `datetime-local` value in Belgrade wall time. */
export function isoToBelgradeLocal(value: Input): string {
  const date = toDate(value);
  if (!date) return "";
  const p = parts(date);
  return `${p.y}-${p.m}-${p.d}T${p.hh}:${p.mm}`;
}
