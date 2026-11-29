import { expect, it } from "vitest";
import { checkoutErrorMessage } from "@/lib/billing/checkout-errors";
import { sr } from "@/lib/i18n/sr";

it("maps known checkout failures and falls back for generic errors", () => {
  expect(checkoutErrorMessage("PRICE_UNAVAILABLE")).toBe(sr.billing.checkoutErrors.PRICE_UNAVAILABLE);
  expect(checkoutErrorMessage("1")).toBe(sr.marketing.landing.checkoutError);
  expect(checkoutErrorMessage("UNKNOWN")).toBe(sr.billing.checkoutError);
});
