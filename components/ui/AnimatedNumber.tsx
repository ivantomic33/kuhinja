"use client";

import NumberFlow, { type Format } from "@number-flow/react";
import { cn } from "@/lib/utils/cn";

export type AnimatedNumberProps = {
  value: number;
  /** Intl format options; defaults to whole numbers. */
  format?: Format;
  locale?: string;
  prefix?: string;
  suffix?: string;
  className?: string;
  /** Hide from assistive tech when a parent already announces the value. */
  decorative?: boolean;
};

/**
 * Digit-rolling number (NumberFlow). Honors prefers-reduced-motion and keeps
 * tabular figures so columns of money stay aligned while animating.
 */
export function AnimatedNumber({
  value,
  format,
  locale = "sr-Latn",
  prefix,
  suffix,
  className,
  decorative = false,
}: AnimatedNumberProps) {
  return (
    <NumberFlow
      value={Number.isFinite(value) ? value : 0}
      locales={locale}
      format={format}
      prefix={prefix}
      suffix={suffix}
      aria-hidden={decorative || undefined}
      className={cn("tabular-nums", className)}
      transformTiming={{ duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }}
      spinTiming={{ duration: 520, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }}
    />
  );
}
