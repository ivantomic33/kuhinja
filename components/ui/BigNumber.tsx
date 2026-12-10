"use client";

import NumberFlow from "@number-flow/react";
import * as sr from "@/lib/i18n/sr";
import { useNonce } from "@/components/security/NonceProvider";
import { cn } from "@/lib/utils/cn";

export type BigNumberProps = {
  /** Target value to display */
  value: number;
  /** Fraction digits after animation settles */
  fractionDigits?: number;
  /** Optional prefix (e.g. currency) */
  prefix?: string;
  /** Optional suffix (e.g. %) */
  suffix?: string;
  /** Accessible label — defaults to i18n */
  label?: string;
  /** Locale for number formatting (default: sr-Latn) */
  locale?: string;
  className?: string;
  /** Animation duration in ms (default 520, 0 disables) */
  durationMs?: number;
  /** Visual size scale */
  size?: "sm" | "md" | "lg" | "hero";
};

const SIZE_CLASS = {
  sm: "text-2xl sm:text-3xl",
  md: "text-4xl sm:text-5xl",
  lg: "text-5xl sm:text-6xl",
  hero: "text-6xl sm:text-7xl tracking-tighter",
} as const;

export function BigNumber({
  value,
  fractionDigits = 0,
  prefix = "",
  suffix = "",
  label = sr.ui.bigNumber.label,
  locale = "sr-Latn",
  className,
  durationMs = 520,
  size = "md",
}: BigNumberProps) {
  const nonce = useNonce();
  const safe = Number.isFinite(value) ? value : 0;
  const format = { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits };
  const timing = { duration: Math.max(0, durationMs), easing: "cubic-bezier(0.22, 1, 0.36, 1)" };
  const spoken = new Intl.NumberFormat(locale, format).format(safe);

  return (
    <span
      data-numeric
      className={cn(
        "inline-block max-w-full [overflow-wrap:anywhere] font-semibold tabular-nums tracking-tight text-text",
        SIZE_CLASS[size],
        className
      )}
    >
      <NumberFlow
        aria-hidden="true"
        value={safe}
        // NumberFlow renders its digit styles in a <style> tag; without the nonce CSP blocks them (all 0-9 visible).
        nonce={nonce}
        locales={locale}
        format={format}
        prefix={prefix || undefined}
        suffix={suffix || undefined}
        animated={durationMs > 0}
        transformTiming={timing}
        spinTiming={timing}
      />
      <span className="sr-only">{`${label}: ${prefix}${spoken}${suffix}`}</span>
    </span>
  );
}
