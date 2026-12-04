import { cn } from "@/lib/utils/cn";
import { formatDinPortion, formatPercent } from "@/lib/utils/format";
import { FOOD_COST_TARGET_MAX, FOOD_COST_TARGET_MIN } from "@/lib/calc/recipe-food-cost";

export type FoodCostCellProps = {
  /** Trošak namirnica percent 0–100 */
  percent: number | null | undefined;
  /** Portion cost in din (shown with 2 decimals, like the Recepti portion column). */
  cost?: number | null;
  className?: string;
  /** Venue target band; defaults to the legacy global band. */
  target?: { min: number; max: number };
};

const LEGACY_TARGET = { min: FOOD_COST_TARGET_MIN, max: FOOD_COST_TARGET_MAX };

export function foodCostTone(
  percent: number,
  target: { min: number; max: number } = LEGACY_TARGET,
): "success" | "neutral" | "danger" {
  if (percent > target.max) return "danger";
  if (percent < target.min) return "neutral";
  return "success";
}

export function FoodCostCell({ percent, cost, className, target }: FoodCostCellProps) {
  if (percent == null || !Number.isFinite(percent)) {
    return <span className={cn("text-text-3", className)}>—</span>;
  }

  const tone = foodCostTone(percent, target);
  const color =
    tone === "danger"
      ? "var(--danger)"
      : tone === "neutral"
        ? "var(--text-3)"
        : "var(--success)";
  const width = Math.max(0, Math.min(100, percent));

  return (
    <div className={cn("inline-flex items-center gap-3", className)}>
      <span
        className="relative block h-1.5 w-16 overflow-hidden rounded-full bg-surface-3"
        aria-hidden="true"
      >
        <span
          className="absolute inset-y-0 left-0 rounded-full"
          style={{ width: `${width}%`, background: color }}
        />
      </span>
      <span className="font-semibold tabular-nums text-text">
        {formatPercent(percent, { fractionDigits: 0 })}
      </span>
      {cost != null && Number.isFinite(cost) ? (
        <span className="hide-sm text-ui-sm tabular-nums text-text-3">
          {formatDinPortion(cost)} din
        </span>
      ) : null}
    </div>
  );
}
