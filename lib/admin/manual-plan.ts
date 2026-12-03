import { normalizeBillingPlan } from "@/supabase/functions/_shared/entitlements";
/** Manual plan form helpers (pure). */
export const MANUAL_DURATIONS = ["30d", "1y", "none", "date"] as const;
export type ManualDuration = (typeof MANUAL_DURATIONS)[number];

/** End of the grant for a duration choice; `null` = “Bez isteka”. */
export function manualEndsAt(duration: ManualDuration, dateIso: string | null, now: Date = new Date()): string | null | "invalid" {
  if (duration === "none") return null;
  if (duration === "30d") return new Date(now.getTime() + 30 * 86_400_000).toISOString();
  if (duration === "1y") {
    const end = new Date(now);
    end.setUTCFullYear(end.getUTCFullYear() + 1);
    return end.toISOString();
  }
  if (!dateIso) return "invalid";
  const end = new Date(dateIso);
  if (Number.isNaN(end.getTime()) || end.getTime() <= now.getTime()) return "invalid";
  return end.toISOString();
}

const ORDER = ["free", "pro", "business"];

/** Warn before assigning a manual plan below the current Paddle plan (§8). */
export function isDowngradeFromPaddle(manualPlan: string, paddlePlan: string | null | undefined): boolean {
  if (!paddlePlan) return false;
  return ORDER.indexOf(manualPlan) < ORDER.indexOf(normalizeBillingPlan(paddlePlan) ?? "free");
}
