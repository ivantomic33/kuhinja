import { expect, it } from "vitest";
import { foodCostHero, foodCostSeries, heroChip } from "./hero";

const target = { min: 28, max: 32 };
const costs = new Map([["r1", 300], ["r2", 100]]);

it("D19 chip: above / within / below the target", () => {
  expect(heroChip(35.25, target)).toEqual({ tone: "bad", text: "+3,3 p.p. iznad cilja" });
  expect(heroChip(30, target)).toEqual({ tone: "ok", text: "U okviru cilja" });
  expect(heroChip(32, target)).toEqual({ tone: "ok", text: "U okviru cilja" });
  expect(heroChip(25.5, target)).toEqual({ tone: "info", text: "2,5 p.p. ispod cilja" });
  expect(heroChip(null, target)).toBeNull();
});

it("uses today's sales when any exist, else yesterday's with the word juče", () => {
  const yesterdayOnly = [
    { recipeId: "r1", saleDate: "2026-11-30", portions: 2, price: 1000, createdAt: "2026-11-30T20:15:00Z" },
    { recipeId: "r2", saleDate: "2026-11-30", portions: 1, price: 400, createdAt: "2026-11-30T21:40:00Z" },
    { recipeId: "r1", saleDate: "2026-11-25", portions: 1, price: 600, createdAt: "2026-11-25T20:00:00Z" },
  ];
  const hero = foodCostHero({ sales: yesterdayOnly, portionCosts: costs, today: "2026-12-01", target })!;
  expect(hero.label).toBe("Food cost juče · Pon 30.11.");
  expect(hero.cost).toBe(700);
  expect(hero.revenue).toBe(2400);
  expect(hero.portions).toBe(3);
  expect(hero.pct).toBeCloseTo((700 / 2400) * 100);
  expect(hero.weekPct).toBeCloseTo((1000 / 3000) * 100);
  expect(hero.lastAt).toBe("2026-11-30T21:40:00Z");

  const withToday = [...yesterdayOnly, { recipeId: "r2", saleDate: "2026-12-01", portions: 4, price: 500, createdAt: "2026-12-01T10:00:00Z" }];
  const today = foodCostHero({ sales: withToday, portionCosts: costs, today: "2026-12-01", target })!;
  expect(today.label).toBe("Food cost danas · Uto 01.12.");
  expect(today.pct).toBeCloseTo(20);
  expect(today.chip?.tone).toBe("info");
});

it("returns null without sales today or yesterday", () => {
  expect(foodCostHero({ sales: [{ recipeId: "r1", saleDate: "2026-11-20", portions: 1, price: 1, createdAt: "x" }], portionCosts: costs, today: "2026-12-01", target })).toBeNull();
});

it("builds the 7/30-day chart ending at the hero day", () => {
  const sales = [
    { recipeId: "r1", saleDate: "2026-11-30", portions: 2, price: 1000, createdAt: "x" },
    { recipeId: "r1", saleDate: "2026-11-25", portions: 1, price: 600, createdAt: "x" },
    { recipeId: "r1", saleDate: "2026-11-10", portions: 1, price: 600, createdAt: "x" },
  ];
  const week = foodCostSeries({ sales, portionCosts: costs, today: "2026-12-01", days: 7 });
  expect(week.days.map((day) => day.label)).toEqual(["Ut", "Sr", "Če", "Pe", "Su", "Ne", "Juče"]);
  expect(week.days.at(-1)).toMatchObject({ day: "2026-11-30", current: true, revenue: 2000 });
  expect(week.revenue).toBe(2600);
  expect(week.hasSales).toBe(true);
  const month = foodCostSeries({ sales, portionCosts: costs, today: "2026-12-01", days: 30 });
  expect(month.days).toHaveLength(30);
  expect(month.days[0]?.label).toBe("01.11.");
  expect(month.revenue).toBe(3200);
  expect(foodCostSeries({ sales: [], portionCosts: costs, today: "2026-12-01", days: 7 }).hasSales).toBe(false);
});
