import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  isActiveManualGrant,
  isActivePilotGrant,
  isPilotRequestFlag,
  resolveManualAwarePlan,
  resolvePilotAwarePlan,
  signupMetadataForPilot,
} from "@/lib/billing/pilot";

const now = Date.parse("2026-11-28T12:00:00Z");
const day = 86_400_000;
const grant = {
  plan: "pro",
  startsAt: "2026-01-01T00:00:00Z",
  endsAt: null as string | null,
};

describe("manual grants (pilot_access migrated into manual_entitlements)", () => {
  it("manual Pro with no Paddle → Pro, portal hidden", () => {
    expect(
      resolveManualAwarePlan({
        paid: { plan: null, status: null, periodEnd: null },
        manual: grant,
        now,
      }),
    ).toEqual({
      plan: "pro",
      grace: false,
      fromManual: true,
      fromPilot: true,
      manageSubscription: false,
    });
  });

  it("active manual Business wins over active Paddle Pro; portal stays", () => {
    const result = resolveManualAwarePlan({
      paid: { plan: "pro", status: "active", periodEnd: now + 10 * day },
      manual: { plan: "business", startsAt: "2026-11-01T00:00:00Z", endsAt: "2026-12-31T00:00:00Z" },
      now,
    });
    expect(result).toMatchObject({ plan: "business", fromManual: true, manageSubscription: true });
  });

  it("after the manual grant ends, the Paddle plan returns", () => {
    const manual = { plan: "business", startsAt: "2026-11-01T00:00:00Z", endsAt: "2026-11-20T00:00:00Z" };
    expect(
      resolveManualAwarePlan({
        paid: { plan: "pro", status: "active", periodEnd: now + 10 * day },
        manual,
        now,
      }),
    ).toMatchObject({ plan: "pro", fromManual: false, manageSubscription: true });
    expect(
      resolveManualAwarePlan({ paid: { plan: null, status: null, periodEnd: null }, manual, now }),
    ).toMatchObject({ plan: "free", fromManual: false, manageSubscription: false });
  });

  it("revoked grants do not count", () => {
    expect(isActiveManualGrant({ ...grant, revokedAt: "2026-11-02T00:00:00Z" }, now)).toBe(false);
    expect(isActiveManualGrant({ ...grant, startsAt: "2026-12-01T00:00:00Z" }, now)).toBe(false);
  });

  it("deprecated wrapper follows the new order (grant beats paid starter)", () => {
    expect(
      resolvePilotAwarePlan({
        paid: { plan: "starter", status: "active", periodEnd: now + day },
        grant,
        now,
      }),
    ).toMatchObject({ plan: "pro", fromPilot: true, manageSubscription: true });
  });

  it("?pilot=1 only records request, no auto grant", () => {
    expect(isPilotRequestFlag("1")).toBe(true);
    expect(isPilotRequestFlag("true")).toBe(true);
    expect(isPilotRequestFlag("0")).toBe(false);
    expect(signupMetadataForPilot(true)).toEqual({ pilot_requested: true });
    expect(signupMetadataForPilot(false)).toEqual({});
    expect(
      resolvePilotAwarePlan({
        paid: { plan: null, status: null, periodEnd: null },
        grant: null,
        now,
      }),
    ).toEqual({
      plan: "free",
      grace: false,
      fromManual: false,
      fromPilot: false,
      manageSubscription: false,
    });
    expect(isActivePilotGrant(null, now)).toBe(false);
    expect(isActivePilotGrant({ ...grant, endsAt: "2026-11-01T00:00:00Z" }, now)).toBe(false);

    const registerAction = readFileSync(resolve("lib/auth/actions.ts"), "utf8");
    expect(registerAction).toContain("signupMetadataForPilot");
    expect(registerAction).not.toContain("pilot_access");
    const landingPilot = readFileSync(
      resolve("components/marketing/LandingPilot.tsx"),
      "utf8",
    );
    expect(landingPilot).toContain('href="/register?pilot=1"');
  });

  it("billing_entitlement_row migration no longer reads pilot_access", () => {
    const sql = readFileSync(resolve("supabase/migrations/20261227120100_manual_entitlements.sql"), "utf8");
    const body = sql.slice(sql.indexOf("function public.billing_entitlement_row"));
    expect(body.slice(0, body.indexOf("$fn$;"))).not.toContain("pilot_access");
  });
});
