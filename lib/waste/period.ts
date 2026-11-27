/**
 * Europe/Belgrade calendar helpers for waste reports.
 */

const TZ = "Europe/Belgrade";

const belgradeDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** YYYY-MM-DD in Europe/Belgrade for an instant. */
export function belgradeDateString(instant: Date = new Date()): string {
  return belgradeDateFormatter.format(instant);
}

export function wasteMonthBounds(month?: string): { from: string; to: string } {
  if (!month) return belgradeMonthBounds();
  const from = `${month}-01`;
  const last = new Date(`${from}T00:00:00Z`);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  return { from, to: last.toISOString().slice(0, 10) };
}

/** First and last calendar day of the Belgrade month containing `instant`. */
export function belgradeMonthBounds(instant: Date = new Date()): {
  from: string;
  to: string;
} {
  const today = belgradeDateString(instant);
  const [y, m] = today.split("-").map(Number);
  const from = `${today.slice(0, 7)}-01`;
  const last = new Date(0);
  last.setUTCFullYear(y, m, 0);
  const lastDay = last.getUTCDate();
  const to = `${today.slice(0, 7)}-${String(lastDay).padStart(2, "0")}`;
  return { from, to };
}

export function formatBelgradeDateTime(instant: Date | string): string {
  const date = typeof instant === "string" ? new Date(instant) : instant;
  return new Intl.DateTimeFormat("sr-Latn", {
    timeZone: TZ,
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}
