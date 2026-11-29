import { createHmac } from "node:crypto";
import { expect, it } from "vitest";
import { configuredPrice, planForPrice } from "@/supabase/functions/_shared/billing-prices";
import { readPaidAccess, signPaidAccess } from "@/supabase/functions/_shared/paddle";
import { effectivePlan } from "@/supabase/functions/_shared/entitlements";

const legacyId = `pri_${"a".repeat(26)}`;
const businessId = `pri_${"b".repeat(26)}`;

it("recognizes both Business and legacy price IDs, deduplicating per plan", () => {
  const env: Record<string, string> = {
    PADDLE_PRICE_BUSINESS_MONTHLY_ID: businessId,
    PADDLE_PRICE_ADVANCED_MONTHLY_ID: legacyId,
  };
  const read = (key: string) => env[key];
  expect(configuredPrice(read, "business", "monthly")).toBe(businessId);
  expect(planForPrice(read, businessId)).toBe("business");
  expect(planForPrice(read, legacyId)).toBe("business");
  env.PADDLE_PRICE_BUSINESS_MONTHLY_ID = legacyId;
  env.PADDLE_PRICE_BUSINESS_YEARLY_ID = legacyId;
  expect(planForPrice(read, legacyId)).toBe("business");
  delete env.PADDLE_PRICE_BUSINESS_MONTHLY_ID;
  expect(configuredPrice(read, "business", "monthly")).toBe(legacyId);
  env.PADDLE_PRICE_TEAM_MONTHLY_ID = legacyId;
  expect(planForPrice(read, legacyId)).toBeNull();
});

it.each(["team", "business"] as const)("never resolves a new trial for %s", (plan) => {
  expect(configuredPrice(() => businessId, plan, "monthly", true)).toBeUndefined();
});

it("verifies the original legacy HMAC before normalization", async () => {
  const secret = "legacy-signing-test";
  const sub = "sub_legacy";
  const original = { plan: "advanced", interval: "year", priceId: legacyId, until: "2030-01-01T00:00:00Z" };
  const signature = createHmac("sha256", secret)
    .update(JSON.stringify([sub, original.plan, original.interval, original.priceId, original.until])).digest("hex");
  const signed = { ...original, signature };
  await expect(readPaidAccess(secret, sub, signed)).resolves.toMatchObject({ ...original, plan: "business" });
  await expect(readPaidAccess(secret, sub, { ...signed, plan: "business" })).resolves.toBeNull();
  await expect(readPaidAccess(secret, sub, { ...signed, until: "2031-01-01T00:00:00Z" })).resolves.toBeNull();
  await expect(readPaidAccess(secret, "sub_other", signed)).resolves.toBeNull();
  const canonical = await signPaidAccess(secret, sub, { ...original, plan: "business", interval: "year" });
  expect(canonical.plan).toBe("business");
  await expect(readPaidAccess(secret, sub, canonical)).resolves.toEqual(canonical);
  expect(effectivePlan("advanced", "active", null).plan).toBe("business");
});
