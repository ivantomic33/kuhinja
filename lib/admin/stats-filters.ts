/** Statistika page: period filter and pure ratio helpers. Server and client safe. */
export const STATS_PERIODS = [7, 30, 90, 365] as const;
export type StatsPeriod = (typeof STATS_PERIODS)[number];

export function statsDays(value: string | string[] | undefined): StatsPeriod {
  return STATS_PERIODS.find((days) => String(days) === value) ?? 30;
}

/** Share of `part` in `whole` as 0..1, or null when the whole is zero. */
export function ratio(part: number, whole: number): number | null {
  if (!Number.isFinite(part) || !Number.isFinite(whole) || whole <= 0) return null;
  return Math.max(0, part) / whole;
}

/**
 * Churn for the period: cancellations / subscriptions active at the start.
 * Null when there was nothing to churn from (avoids a fake 100 %).
 */
export function churnRate(canceled: number, activeAtStart: number): number | null {
  return ratio(canceled, activeAtStart);
}

const percent = new Intl.NumberFormat("sr-Latn-RS", { style: "percent", maximumFractionDigits: 1 });

export function formatShare(value: number | null): string {
  return value === null ? "—" : percent.format(value);
}

/** Accounts CSV: hard cap on rows per export (paged 100 at a time from the RPC). */
export const ACCOUNTS_CSV_MAX_ROWS = 5000;
