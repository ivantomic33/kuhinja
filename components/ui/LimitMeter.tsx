import Link from "next/link";
import { sr } from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";
import { AnimatedNumber } from "./AnimatedNumber";
import { ProgressBar } from "./ProgressBar";

export type LimitMeterProps = {
  /** Used count */
  used: number;
  /** Max for free plan */
  max: number;
  /** Label e.g. Recepti */
  label: string;
  /** Premium users see unlimited copy */
  isPremium?: boolean;
  /** Show upgrade CTA when near/at limit */
  showUpgrade?: boolean;
  className?: string;
};

export function LimitMeter({
  used,
  max,
  label,
  isPremium = false,
  showUpgrade = true,
  className,
}: LimitMeterProps) {
  if (isPremium) {
    return (
      <p className={cn("text-xs text-muted", className)}>
        {label}: {sr.create.ingredient.limitPremium}
      </p>
    );
  }

  const safeMax = Math.max(1, max);
  const pct = (used / safeMax) * 100;
  const full = used >= max;
  const near = used >= max - 1 || pct >= 80;

  const status = full ? "Limit dostignut" : near ? "Blizu limita" : null;

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-muted">{label}</p>
          <p className="text-ui-lg font-semibold leading-tight tabular-nums text-text">
            <AnimatedNumber value={used} />
            <span className="text-xs font-medium text-text-3"> {sr.create.ingredient.limitFreeOf} {max}</span>
          </p>
        </div>
        <span
          className={cn(
            "shrink-0 text-xs font-medium tabular-nums",
            full ? "text-danger-text" : near ? "text-warning" : "text-text-2"
          )}
        >
          {Math.min(100, Math.round(pct))}%
        </span>
      </div>
      <ProgressBar value={pct} ariaLabel={label} warnNearLimit />
      {status || (showUpgrade && near) ? (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className={full ? "text-danger-text" : "text-warning"}>{status}</span>
          {showUpgrade && near ? (
            <Link
              href="/premium"
              className="rounded font-medium text-accent hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {sr.settings.upgrade}
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
