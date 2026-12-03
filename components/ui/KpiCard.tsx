import type { ReactNode } from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { AnimatedNumber } from "./AnimatedNumber";
import { MotionCard } from "./MotionPrimitives";

export type KpiCardProps = {
  label: string;
  value: ReactNode;
  suffix?: string;
  hint?: ReactNode;
  icon?: ReactNode;
  highlight?: boolean;
  locked?: boolean;
  lockedTitle?: string;
  lockedHref?: string;
  lockedLinkLabel?: string;
  /** Value colour (mockup kpi2 tones). */
  tone?: "default" | "ok" | "warn" | "bad" | "muted";
  className?: string;
  motionIndex?: number;
};

export function KpiCard({
  label,
  value,
  suffix,
  hint,
  icon,
  highlight = false,
  locked = false,
  lockedTitle,
  lockedHref = "/premium",
  lockedLinkLabel,
  tone = "default",
  className,
  motionIndex,
}: KpiCardProps) {
  return (
    <MotionCard index={motionIndex}
      className={cn("tp-kpi", tone !== "default" && `tp-kpi-${tone}`, highlight && "border-[var(--accent-line)]", className)}
    >
      <p className="tp-kpi-l">
        <span className="truncate">{label}</span>
        {locked ? (
          <Lock className="size-4 shrink-0" aria-hidden="true" />
        ) : icon ? (
          <span className={cn("inline-flex shrink-0 [&_svg]:size-4", highlight ? "text-accent" : "text-text-3")} aria-hidden="true">
            {icon}
          </span>
        ) : null}
      </p>

      <p className="tp-kpi-v">
        {typeof value === "number" ? <AnimatedNumber value={value} /> : value}
        {suffix ? <small>{suffix}</small> : null}
      </p>

      {locked ? (
        <div className="tp-kpi-h flex-col items-start">
          {lockedTitle ? <span>{lockedTitle}</span> : null}
          {lockedLinkLabel ? (
            <Link href={lockedHref} className="font-semibold text-text underline decoration-[var(--border-strong)] underline-offset-[3px]">
              {lockedLinkLabel}
            </Link>
          ) : null}
        </div>
      ) : hint ? (
        <div className="tp-kpi-h">{hint}</div>
      ) : null}
    </MotionCard>
  );
}
