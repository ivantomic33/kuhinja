import { expect, it } from "vitest";
import {
  LIST_PRICE_NOTICE,
  LIST_PRICE_RSD,
  PRICE_SLOT_UNAVAILABLE,
  checkoutCtaEnabled,
  formatDin,
  listPricePeriodSuffix,
  listPriceRsd,
  livePricePeriodSuffix,
  monthlyEquivalentOfYearly,
  visibleTierAmount,
  yearlyListPrice,
} from "./list-prices";

it("keeps display-only RSD prices separate from Paddle catalog amounts", () => {
  expect(LIST_PRICE_RSD).toEqual({ starter: 990, pro: 1990, team: 3990, business: 5990 });
  expect(["starter", "pro", "team", "business"].map((plan) => yearlyListPrice(plan as keyof typeof LIST_PRICE_RSD)))
    .toEqual([9900, 19900, 39900, 59900]);
  expect(["starter", "pro", "team", "business"].map((plan) => monthlyEquivalentOfYearly(plan as keyof typeof LIST_PRICE_RSD)))
    .toEqual([825, 1658, 3325, 4992]);
  expect([990, 1990, 19900, 825, 1658, 3325, 4992].map(formatDin))
    .toEqual(["990", "1.990", "19.900", "825", "1.658", "3.325", "4.992"]);
});

it("renders list prices immediately without waiting for Paddle preview", () => {
  expect(listPriceRsd("starter", "month")).toBe(990);
  expect(listPriceRsd("pro", "yearly")).toBe(19900);
  expect(visibleTierAmount(undefined, "pro", "month")).toBe("1.990");
  expect(visibleTierAmount(undefined, "pro", "month")).not.toBe("…");
  expect(visibleTierAmount("", "team", "year")).toBe("39.900");
  expect(visibleTierAmount("US$19.90", "pro", "month")).toBe("US$19.90");
  expect(listPricePeriodSuffix("month")).toBe("din / mes");
  expect(livePricePeriodSuffix("yearly")).toBe("/ god");
  expect(LIST_PRICE_NOTICE).toContain("Prikazujemo cene iz cenovnika");
});

it("enables checkout only when a price ID is configured for the slot", () => {
  expect(checkoutCtaEnabled("pri_abcdefghijklmnopqrstuvwxyz")).toBe(true);
  expect(checkoutCtaEnabled("")).toBe(false);
  expect(checkoutCtaEnabled(undefined)).toBe(false);
  expect(PRICE_SLOT_UNAVAILABLE).toBe("Izabrana cena trenutno nije dostupna.");
});
