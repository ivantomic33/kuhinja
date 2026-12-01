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
  /** True while an active manual grant (manual_entitlements) decides the plan. */
  fromManual: boolean;
  /** @deprecated alias of `fromManual` (pilot_access rows now live in manual_entitlements). */
  fromPilot: boolean;
  manageSubscription: boolean;
};

/** A manual grant from `manual_entitlements` (same shape as the old pilot grant). */
export type ManualGrant = (NonNullable<PilotGrant> & { revokedAt?: string | null }) | null;

export function isActiveManualGrant(grant: ManualGrant, now = Date.now()): boolean {
  if (!grant || grant.revokedAt) return false;
  return isActivePilotGrant(grant, now);
}

/**
 * Mirrors `public.billing_entitlement_row` (20261227120100, binding round 2):
 * 1. an active manual grant wins, even over an active Paddle plan;
 * 2. the Paddle subscription is untouched, so the portal stays available
 *    while a Paddle subscription exists;
 * 3. after expiry/revoke the paid/grace logic applies, else Free.
 * `pilot_access` is no longer read; its rows were migrated into
 * `manual_entitlements`. A request flag is still not a grant.
 */
export function resolveManualAwarePlan(input: {
  paid: {
    plan: string | null;
    status: SubscriptionStatus | null;
    periodEnd: number | null;
  };
  manual: ManualGrant;
  /** A Paddle subscription id exists (any status). Defaults to "paid plan is not free". */
  hasPaddleSubscription?: boolean;
  now?: number;
}): PilotAwareEntitlement {
  const now = input.now ?? Date.now();
  const paid = effectivePlan(
    input.paid.plan,
    input.paid.status,
    input.paid.periodEnd,
    now,
  );
  const hasPaddle = input.hasPaddleSubscription ?? paid.plan !== "free";
  if (isActiveManualGrant(input.manual, now)) {
    return {
      plan: grantPlan(input.manual),
      grace: false,
      fromManual: true,
      fromPilot: true,
      manageSubscription: hasPaddle,
    };
  }
  if (paid.plan !== "free") {
    return {
      plan: paid.plan,
      grace: paid.grace,
      fromManual: false,
      fromPilot: false,
      manageSubscription: true,
    };
  }
  return {
    plan: "free",
    grace: false,
    fromManual: false,
    fromPilot: false,
    manageSubscription: false,
  };
}

/**
 * @deprecated Compatibility wrapper. Use `resolveManualAwarePlan`.
 * Same new order: an active grant wins over Paddle.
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
  return resolveManualAwarePlan({ paid: input.paid, manual: input.grant, now: input.now });
}
