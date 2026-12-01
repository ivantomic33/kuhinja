/**
 * Display formatting helpers (sr-Latn). UI only — never use for calc.
 */

const LOCALE = "sr-Latn-RS";

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/**
 * Dinar amount for display: whole dinars, dot as the thousands separator
 * ("890", "1.990", "131.290"). Deterministic (no ICU dependency).
 * A non-zero amount that would round to 0 keeps the fewest decimals needed
 * ("0,35", "0,004") so a tiny unit price never reads as "0".
 * Display only — never use for calculations, stored values or export cells.
 */
export function formatDin(value: number): string {
  const v = Number.isFinite(value) ? value : 0;
  const rounded = Math.round(v);
  if (rounded === 0 && v !== 0) {
    const abs = Math.abs(v);
    const fixed = abs.toFixed(abs >= 0.01 ? 2 : 4).replace(/\.?0+$/, "");
    if (fixed !== "0") return `${v < 0 ? "-" : ""}${fixed.replace(".", ",")}`;
    return "0";
  }
  if (rounded === 0) return "0";
  return `${rounded < 0 ? "-" : ""}${groupThousands(String(Math.abs(rounded)))}`;
}

/**
 * Recepti portion cost only (Ivan, 01.12.): always 2 decimals, dot grouping
 * ("27,50", "363,67", "1.234,50"). Every other dinar amount uses formatDin.
 */
export function formatDinPortion(value: number): string {
  const v = Number.isFinite(value) ? value : 0;
  const cents = Math.round(Math.abs(v) * 100);
  const whole = Math.floor(cents / 100);
  const frac = String(cents % 100).padStart(2, "0");
  return `${v < 0 && cents > 0 ? "-" : ""}${groupThousands(String(whole))},${frac}`;
}

/** formatDin + unit: "890 din", "1.990 din". */
export function formatDinLabel(value: number, unit = "din"): string {
  return `${formatDin(value)} ${unit}`;
}

/**
 * Number with thousand separators. Without `fractionDigits` it is a dinar
 * amount and delegates to formatDin; pass digits only for non-money values
 * (percent, shifts, portions).
 */
export function formatMoney(
  value: number,
  options?: { fractionDigits?: number }
): string {
  if (options?.fractionDigits === undefined) return formatDin(value);
  const fractionDigits = options.fractionDigits;
  return new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(Number.isFinite(value) ? value : 0);
}

/** Format a percent with optional sign (+/−). */
export function formatPercent(
  value: number,
  options?: { fractionDigits?: number; signed?: boolean }
): string {
  const fractionDigits = options?.fractionDigits ?? 1;
  if (!Number.isFinite(value)) return "0%";
  const body = new Intl.NumberFormat(LOCALE, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(Math.abs(value));
  if (!options?.signed) return `${body}%`;
  if (value > 0) return `+${body}%`;
  if (value < 0) return `−${body}%`;
  return `${body}%`;
}

/** Short date for tables (e.g. 12. mar 2026.). */
export function formatShortDate(iso: string | Date | null | undefined): string {
  if (!iso) return "—";
  try {
    const date = typeof iso === "string" ? new Date(iso) : iso;
    if (Number.isNaN(date.getTime())) return "—";
    return date.toLocaleDateString(LOCALE, {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return "—";
  }
}
