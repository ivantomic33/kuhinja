import { Lock } from "lucide-react";
import { appShellSr } from "@/lib/i18n/app-shell";
import { planDisplayName, type PlanId } from "@/lib/plan/entitlements";
import { cn } from "@/lib/utils/cn";

export type LockChipProps = {
  /** Lowest plan that unlocks the feature (from minPlanFor / navLockPlan). */
  plan: PlanId;
  className?: string;
};

/** Lock chip (`🔒 PRO`) next to a plan-gated control or menu item; tinted per plan. */
export function LockChip({ plan, className }: LockChipProps) {
  const name = planDisplayName(plan);
  return (
    <span
      className={cn("tp-lock", className)}
      data-plan={plan}
      aria-label={appShellSr.lockAria.replace("{plan}", name)}
      role="img"
    >
      <Lock aria-hidden="true" />
      <span aria-hidden="true">{name}</span>
    </span>
  );
}
