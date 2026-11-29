import {
  belgradeDateString,
  belgradeMonthBounds,
} from "@/lib/waste/period";

export type NormativiPeriodPreset = "this_month" | "last_month" | "quarter";

/** Previous full calendar month in Europe/Belgrade. */
export function belgradePreviousMonthBounds(instant: Date = new Date()): {
  from: string;
  to: string;
} {
  const today = belgradeDateString(instant);
  const [y, m] = today.split("-").map(Number);
  const prevMonth = m === 1 ? 12 : m - 1;
  const prevYear = m === 1 ? y - 1 : y;
  // Mid-month UTC date is enough for month-bound calendar math.
  return belgradeMonthBounds(
    new Date(Date.UTC(prevYear, prevMonth - 1, 15, 12, 0, 0)),
  );
}

/**
 * Previous full calendar quarter in Europe/Belgrade (Q14).
 * E.g. in May → Jan 1 – Mar 31; in February → Oct 1 – Dec 31 prior year.
 */
export function belgradePreviousQuarterBounds(instant: Date = new Date()): {
  from: string;
  to: string;
} {
  const today = belgradeDateString(instant);
  const [y, m] = today.split("-").map(Number);
  const currentQuarter = Math.floor((m - 1) / 3); // 0..3
  const prevQuarter = currentQuarter === 0 ? 3 : currentQuarter - 1;
  const year = currentQuarter === 0 ? y - 1 : y;
  const startMonth = prevQuarter * 3 + 1; // 1, 4, 7, 10
  const endMonth = startMonth + 2;
  const from = `${year}-${String(startMonth).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(year, endMonth, 0)).getUTCDate();
  const to = `${year}-${String(endMonth).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  return { from, to };
}

export function boundsForPreset(
  preset: NormativiPeriodPreset,
  instant: Date = new Date(),
): { from: string; to: string } {
  switch (preset) {
    case "this_month":
      return belgradeMonthBounds(instant);
    case "last_month":
      return belgradePreviousMonthBounds(instant);
    case "quarter":
      return belgradePreviousQuarterBounds(instant);
  }
}

/** Detect which preset matches exact from/to, else null (custom). */
export function detectPreset(
  from: string,
  to: string,
  instant: Date = new Date(),
): NormativiPeriodPreset | null {
  const presets: NormativiPeriodPreset[] = [
    "this_month",
    "last_month",
    "quarter",
  ];
  for (const preset of presets) {
    const bounds = boundsForPreset(preset, instant);
    if (bounds.from === from && bounds.to === to) return preset;
  }
  return null;
}
