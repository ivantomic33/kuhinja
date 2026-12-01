import Link from "next/link";
import { Lock, type LucideIcon } from "lucide-react";
import { LockChip } from "@/components/plan/LockChip";
import { appShellSr } from "@/lib/i18n/app-shell";
import { planDisplayName, type PlanId } from "@/lib/plan/entitlements";
import { cn } from "@/lib/utils/cn";

export const UPSELL_HREF = "/premium/ponuda";

export type UsageStripProps = {
  /** Meter label (e.g. "recepata") and the fallback title. */
  label: string;
  used?: number;
  max?: number;
  /** Feature already unlocked → no upsell is rendered (mockup: one upsell, only when locked). */
  isPremium?: boolean;
  /** Bold upsell title (defaults to `label`). */
  title?: string;
  /** One line of upsell text. */
  text?: string;
  /** Lowest plan that unlocks it; drives the lock chip and "Otključaj sa {Plan}". */
  unlockPlan?: PlanId;
  /** Legacy prop (plan badge); ignored by the redesigned card. */
  planLabel?: string;
  icon?: LucideIcon;
  href?: string;
  showMeter?: boolean;
  className?: string;
};

/** Meter tone: amber at ≥80 %, red at 100 % (§3 upsell model). */
export function meterTone(used: number, max: number): "ok" | "near" | "full" {
  if (max <= 0) return "ok";
  if (used >= max) return "full";
  return used / max >= 0.8 ? "near" : "ok";
}

/**
 * The single inline upsell card per page: lock icon, bold title + lock chip,
 * one line of text, optional limit meter, outline "Otključaj sa {Plan}".
 */
export function UsageStrip({
  label,
  used,
  max,
  isPremium = false,
  title,
  text,
  unlockPlan = "starter",
  icon: Icon = Lock,
  href = UPSELL_HREF,
  showMeter = true,
  className,
}: UsageStripProps) {
  if (isPremium) return null;
  const planName = planDisplayName(unlockPlan);
  const hasMeter = showMeter && typeof used === "number" && typeof max === "number" && max > 0;
  const tone = hasMeter ? meterTone(used!, max!) : "ok";
  const pct = hasMeter ? Math.min(100, (used! / max!) * 100) : 0;

  return (
    <section className={cn("tp-upsell", className)} aria-label={title ?? label}>
      <span className="tp-upsell-icon" aria-hidden="true">
        <Icon className="size-4" />
      </span>
      <div className="tp-upsell-text">
        <b>
          {title ?? label}
          <LockChip plan={unlockPlan} />
        </b>
        {text ? <small>{text}</small> : null}
      </div>
      {hasMeter ? (
        <div className="tp-meter">
          <span className="tp-meter-bar" role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.min(used!, max!)} aria-label={label}>
            <span
              style={{
                width: `${pct}%`,
                background: tone === "full" ? "var(--danger)" : tone === "near" ? "var(--warning)" : undefined,
              }}
            />
          </span>
          <span>
            {used}/{max} {label}
          </span>
        </div>
      ) : null}
      <Link
        href={href}
        className="tp-upsell-cta focus-ring inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border border-border-strong px-4 text-ui-sm font-semibold text-text no-underline hover:bg-surface-2"
      >
        {appShellSr.unlockWith.replace("{plan}", planName)}
      </Link>
    </section>
  );
}
