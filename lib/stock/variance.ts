/**
 * Detekcija anomalija: odstupanje stvarne potrošnje od normativa između dva popisa.
 * Pure — shared by the stock sheet and the Jutarnji brief. Input rows come from
 * the consumption_variance RPC (newest popis first per ingredient).
 */

export type VarianceInterval = {
  countedAt: string;
  /** Σ prodaja po normativu od prethodnog popisa. */
  expected: number;
  /** Pozitivno = manjak, negativno = višak (−korekcija). */
  gap: number;
  unitCost: number;
};

export type VarianceLevel = "ok" | "warn" | "crit";

/** Sugestija, ne dokaz. */
export type VarianceCause = "ok" | "portion" | "loss" | "surplus" | "count";

export type VarianceResult = {
  ingredientId: string;
  name: string;
  unit: string;
  countedAt: string;
  expected: number;
  gap: number;
  /** gap / expected × 100; null kad nema prodaje u periodu. */
  pct: number | null;
  /** gap × cena (din), pozitivno = manjak. */
  value: number;
  level: VarianceLevel;
  cause: VarianceCause;
  /** Koliko popisa zaredom je manjak iznad praga (≥ 1 kad je cause = portion). */
  repeats: number;
};

export const VARIANCE_WARN_PCT = 5;
export const VARIANCE_CRIT_PCT = 15;
export const VARIANCE_WARN_DIN = 500;
export const VARIANCE_CRIT_DIN = 3000;

export function varianceLevel(interval: VarianceInterval): VarianceLevel {
  const value = Math.abs(interval.gap * interval.unitCost);
  const pct = interval.expected > 0 ? Math.abs(interval.gap / interval.expected) * 100 : null;
  let level: VarianceLevel;
  if (pct === null) {
    // Nema prodaje: odlučuje samo vrednost.
    level = value >= VARIANCE_CRIT_DIN ? "crit" : value >= VARIANCE_WARN_DIN ? "warn" : "ok";
  } else if (pct >= VARIANCE_CRIT_PCT && value >= VARIANCE_WARN_DIN || value >= VARIANCE_CRIT_DIN) {
    level = "crit";
  } else {
    level = pct >= VARIANCE_WARN_PCT && value >= VARIANCE_WARN_DIN ? "warn" : "ok";
  }
  // Višak nije gubitak — najviše upozorenje.
  return interval.gap < 0 && level === "crit" ? "warn" : level;
}

/** intervals: newest first, at least one. */
export function classifyVariance(
  ingredient: { ingredientId: string; name: string; unit: string },
  intervals: readonly VarianceInterval[],
): VarianceResult {
  const [latest, previous] = intervals;
  const level = varianceLevel(latest);
  const flagged = (i: VarianceInterval | undefined, shortage: boolean) =>
    i !== undefined && varianceLevel(i) !== "ok" && (i.gap > 0) === shortage;

  let repeats = 0;
  while (repeats < intervals.length && flagged(intervals[repeats], true)) repeats += 1;

  let cause: VarianceCause = "ok";
  if (level !== "ok") {
    if (latest.gap < 0) cause = flagged(previous, true) ? "count" : "surplus";
    else if (flagged(previous, false)) cause = "count";
    else cause = repeats >= 2 ? "portion" : "loss";
  }

  return {
    ...ingredient,
    countedAt: latest.countedAt,
    expected: latest.expected,
    gap: latest.gap,
    pct: latest.expected > 0 ? (latest.gap / latest.expected) * 100 : null,
    value: latest.gap * latest.unitCost,
    level,
    cause,
    repeats,
  };
}

export type VarianceRpcRow = {
  ingredient_id: string;
  ingredient_name: string;
  unit: string;
  counted_at: string;
  expected: number | string;
  gap: number | string;
  unit_cost: number | string;
};

const LEVEL_ORDER: Record<VarianceLevel, number> = { crit: 0, warn: 1, ok: 2 };

/** Group RPC rows per ingredient and classify; worst first, then biggest loss. */
export function buildVariance(rows: readonly VarianceRpcRow[]): VarianceResult[] {
  const groups = new Map<string, { meta: { ingredientId: string; name: string; unit: string }; intervals: VarianceInterval[] }>();
  for (const row of rows) {
    let group = groups.get(row.ingredient_id);
    if (!group) {
      group = { meta: { ingredientId: row.ingredient_id, name: row.ingredient_name, unit: row.unit }, intervals: [] };
      groups.set(row.ingredient_id, group);
    }
    group.intervals.push({
      countedAt: row.counted_at,
      expected: Number(row.expected) || 0,
      gap: Number(row.gap) || 0,
      unitCost: Number(row.unit_cost) || 0,
    });
  }
  return [...groups.values()]
    .map(({ meta, intervals }) =>
      classifyVariance(meta, intervals.sort((a, b) => b.countedAt.localeCompare(a.countedAt))))
    .sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || b.value - a.value || a.name.localeCompare(b.name, "sr"));
}
