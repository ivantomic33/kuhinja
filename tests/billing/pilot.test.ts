import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  isActivePilotGrant,
  isPilotRequestFlag,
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

describe("pilot program", () => {
  it("pilot → pro when no paid plan", () => {
    expect(
      resolvePilotAwarePlan({
        paid: { plan: null, status: null, periodEnd: null },
        grant,
        now,
      }),
    ).toEqual({
      plan: "pro",
      grace: false,
      fromPilot: true,
      manageSubscription: false,
    });
  });

  it("manageSubscription remains false for pure pilot", () => {
    const result = resolvePilotAwarePlan({
      paid: { plan: "free", status: null, periodEnd: null },
      grant,
      now,
    });
    expect(result.plan).toBe("pro");
    expect(result.fromPilot).toBe(true);
    expect(result.manageSubscription).toBe(false);
  });

  it("paid package always beats pilot", () => {
    expect(
      resolvePilotAwarePlan({
        paid: { plan: "starter", status: "active", periodEnd: now + day },
        grant,
        now,
      }),
    ).toEqual({
      plan: "starter",
      grace: false,
      fromPilot: false,
      manageSubscription: true,
    });
    expect(
      resolvePilotAwarePlan({
        paid: { plan: "team", status: "past_due", periodEnd: now - day },
        grant,
        now,
      }),
    ).toMatchObject({ plan: "team", fromPilot: false, manageSubscription: true });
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
});
