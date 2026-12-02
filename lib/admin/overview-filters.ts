export const OVERVIEW_PERIODS = [7, 14, 30] as const;

export function overviewDays(value: string | string[] | undefined) {
  return OVERVIEW_PERIODS.find((days) => String(days) === value) ?? 30;
}

export type HealthLevel = "ok" | "warn" | "bad" | "unknown";

/** Traffic light for a heartbeat: how long since the last event, plus known problems. */
export function healthLevel({
  lastAt,
  now,
  warnHours,
  badHours,
  problems = 0,
}: { lastAt: string | null; now: Date; warnHours: number; badHours: number; problems?: number }): HealthLevel {
  if (!lastAt) return "unknown";
  const t = Date.parse(lastAt);
  if (Number.isNaN(t)) return "unknown";
  const hours = (now.getTime() - t) / 3_600_000;
  if (hours >= badHours) return "bad";
  if (hours >= warnHours || problems > 0) return "warn";
  return "ok";
}
