"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { LockChip } from "@/components/plan/LockChip";
import * as sr from "@/lib/i18n/sr";
import { minPlanFor } from "@/lib/plan/entitlements";
import { cn } from "@/lib/utils/cn";

/**
 * Free / locked allergens UI — intentionally renders NO allergen data in the DOM
 * (unlike PremiumLock blur, which still mounts children).
 */
export function AllergenUpgradePlaceholder({
  className,
  title = sr.allergens.lockedTitle,
  message = sr.allergens.lockedBody,
}: {
  className?: string;
  title?: string;
  message?: string;
}) {
  return (
    <div
      className={cn(
        "flex min-h-40 flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border border-border bg-surface-2 px-4 py-8 text-center",
        className,
      )}
    >
      <Lock className="size-6 text-text-2" aria-hidden="true" />
      <div className="space-y-1">
        <p className="flex flex-wrap items-center justify-center gap-2 text-sm font-semibold text-text">
          {title}
          <LockChip plan={minPlanFor("allergens") ?? "pro"} />
        </p>
        <p className="max-w-md text-ui-sm text-text-2">{message}</p>
      </div>
      <Link
        href="/premium"
        className="focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] bg-accent px-5 text-ui-base font-semibold text-text-on-accent outline-none enabled:hover:bg-accent-hover"
      >
        {sr.allergens.viewPlans}
      </Link>
    </div>
  );
}
