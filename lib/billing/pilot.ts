import {
  effectivePlan,
  normalizeBillingPlan,
  type PlanKey,
  type SubscriptionStatus,
} from "@/supabase/functions/_shared/entitlements";

const PILOT_TRUE = new Set(["1", "true", "yes", "on"]);

/** `?pilot=1` (and obvious aliases) means “record a request”, never a grant. */
export function isPilotRequestFlag(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value !== "string") return false;
  return PILOT_TRUE.has(value.trim().toLowerCase());
}

/** Signup metadata for a pilot request. Never writes `pilot_access`. */
export function signupMetadataForPilot(requested: boolean): { pilot_requested?: true } {
  return requested ? { pilot_requested: true } : {};
}

export type PilotGrant = {
  plan?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
} | null;

export function isActivePilotGrant(grant: PilotGrant, now = Date.now()): boolean {
  if (!grant) return false;
  if (grant.startsAt) {
    const start = Date.parse(grant.startsAt);
    if (Number.isFinite(start) && start > now) return false;
  }
  if (!grant.endsAt) return true;
  const end = Date.parse(grant.endsAt);
  return Number.isFinite(end) && end > now;
}

function grantPlan(grant: PilotGrant): PlanKey {
  const plan = normalizeBillingPlan(grant?.plan);
  return plan && plan !== "free" ? plan : "pro";
}

export type PilotAwareEntitlement = {
  plan: PlanKey;
  grace: boolean;
  fromPilot: boolean;
  manageSubscription: boolean;
};

/**
 * Paid subscription always wins. An Ivan-granted `pilot_access` row maps to Pro
 * (or the grant's plan) only when there is no paid access. A request flag is
 * not a grant.
 */
export function resolvePilotAwarePlan(input: {
  paid: {
    plan: string | null;
    status: SubscriptionStatus | null;
    periodEnd: number | null;
  };
  grant: PilotGrant;
  now?: number;
}): PilotAwareEntitlement {
  const now = input.now ?? Date.now();
  const paid = effectivePlan(
    input.paid.plan,
    input.paid.status,
    input.paid.periodEnd,
    now,
  );
  if (paid.plan !== "free") {
    return {
      plan: paid.plan,
      grace: paid.grace,
      fromPilot: false,
      manageSubscription: true,
    };
  }
  if (isActivePilotGrant(input.grant, now)) {
    return {
      plan: grantPlan(input.grant),
      grace: false,
      fromPilot: true,
      manageSubscription: false,
    };
  }
  return {
    plan: "free",
    grace: false,
    fromPilot: false,
    manageSubscription: false,
  };
}
