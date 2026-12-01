import { z } from "zod";
import { targetFoodCostPctSchema } from "@/lib/alerts/schemas";

/**
 * Per-venue target food cost band (percent of the net selling price).
 * Approved by Ivan: a min–max range per venue, default 28–32 %.
 * Mirrors the defaults of `venues.target_food_cost_min_pct` / `_max_pct`.
 */
export type VenueFoodCostTarget = { min: number; max: number };

export const DEFAULT_VENUE_FOOD_COST_TARGET: VenueFoodCostTarget = Object.freeze({
  min: 28,
  max: 32,
});

export const venueFoodCostTargetSchema = z
  .object({
    min: targetFoodCostPctSchema,
    max: targetFoodCostPctSchema,
  })
  .strict()
  .refine((value) => value.min < value.max, {
    message: "Donja granica mora biti manja od gornje.",
    path: ["max"],
  });

export const updateVenueFoodCostTargetSchema = z
  .object({
    venueId: z.string().uuid(),
    min: targetFoodCostPctSchema,
    max: targetFoodCostPctSchema,
  })
  .strict()
  .refine((value) => value.min < value.max, {
    message: "Donja granica mora biti manja od gornje.",
    path: ["max"],
  });

/** Columns to select on `venues` to read the target band. */
export const VENUE_TARGET_COLUMNS = "target_food_cost_min_pct, target_food_cost_max_pct" as const;

/**
 * Read the band from a venues row. Falls back to the default when the row
 * (or the columns, before the migration ran) is missing or invalid.
 */
export function venueFoodCostTarget(
  row: { target_food_cost_min_pct?: unknown; target_food_cost_max_pct?: unknown } | null | undefined,
): VenueFoodCostTarget {
  const parsed = venueFoodCostTargetSchema.safeParse({
    min: row?.target_food_cost_min_pct == null ? undefined : Number(row.target_food_cost_min_pct),
    max: row?.target_food_cost_max_pct == null ? undefined : Number(row.target_food_cost_max_pct),
  });
  return parsed.success ? parsed.data : { ...DEFAULT_VENUE_FOOD_COST_TARGET };
}

/** A recipe at exactly the upper bound is not over target. */
export function isOverVenueTarget(percent: number | null | undefined, target: VenueFoodCostTarget): boolean {
  return percent != null && Number.isFinite(percent) && percent > target.max;
}

export function isWithinVenueTarget(percent: number | null | undefined, target: VenueFoodCostTarget): boolean {
  return percent != null && Number.isFinite(percent) && percent >= target.min && percent <= target.max;
}

/** Display label, e.g. "28–32%". */
export function venueTargetLabel(target: VenueFoodCostTarget): string {
  const fmt = (value: number) =>
    new Intl.NumberFormat("sr-Latn-RS", { maximumFractionDigits: 2 }).format(value);
  return `${fmt(target.min)}–${fmt(target.max)}%`;
}

/**
 * Gauge geometry for the Tabla hero (mockup track 20–45 %). Returns the band
 * offset/width and marker position in percent of the track. Values outside
 * the track are clamped; widening the scale for custom targets (§16 Q17) is
 * still an open question and is not done here.
 */
export function gaugeGeometry(
  target: VenueFoodCostTarget,
  percent: number | null,
  scale: { from: number; to: number } = { from: 20, to: 45 },
): { bandLeft: number; bandWidth: number; marker: number | null } {
  const span = scale.to - scale.from;
  const clamp = (value: number) => Math.min(100, Math.max(0, ((value - scale.from) / span) * 100));
  const bandLeft = clamp(target.min);
  const bandRight = clamp(target.max);
  return {
    bandLeft,
    bandWidth: Math.max(0, bandRight - bandLeft),
    marker: percent == null || !Number.isFinite(percent) ? null : clamp(percent),
  };
}
