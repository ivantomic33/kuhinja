import { describe, expect, it } from "vitest";
import {
  buildNormLine,
  buildNormRecipe,
  formatNormNumber,
  grossFromNet,
  perPortionNet,
  roundNormQty,
  summarizeNorms,
} from "./calc";

describe("normativi calc", () => {
  it("divides recipe quantity by portions", () => {
    expect(perPortionNet(0.5, 10)).toBeCloseTo(0.05, 10);
    expect(perPortionNet(500, 10)).toBeCloseTo(50, 10);
    expect(perPortionNet(1, 0)).toBe(1);
  });

  it("Crni luk 0,050 at 10% waste → 0,056 bruto", () => {
    const gross = grossFromNet(0.05, 10);
    expect(roundNormQty(gross, "kg")).toBe(0.056);

    const line = buildNormLine(
      {
        ingredientId: "1",
        name: "Crni luk",
        quantity: 0.5,
        unit: "kg",
        wastePercent: 10,
        price: 80,
      },
      10,
      100,
      true,
    );
    expect(line.net).toBe(0.05);
    expect(line.gross).toBe(0.056);
    expect(line.usage).toBe(5.6);
    expect(line.usageValue).toBeCloseTo(5.6 * 80, 6);
  });

  it("converts g to kg for display", () => {
    const line = buildNormLine(
      {
        ingredientId: "1",
        name: "Crni luk",
        quantity: 500,
        unit: "g",
        wastePercent: 10,
        price: 80, // per g would be unusual; treat as per g
      },
      10,
      0,
      false,
    );
    expect(line.unit).toBe("kg");
    expect(line.net).toBe(0.05);
    expect(line.gross).toBe(0.056);
    expect(line.usage).toBe(0);
  });

  it("uses 0 decimals for kom", () => {
    const line = buildNormLine(
      {
        ingredientId: "2",
        name: "Jaje",
        quantity: 10,
        unit: "kom",
        wastePercent: 0,
        price: 20,
      },
      10,
      3,
      true,
    );
    expect(line.net).toBe(1);
    expect(line.gross).toBe(1);
    expect(line.usage).toBe(3);
    expect(formatNormNumber(line.usage, "kom")).toBe("3");
  });

  it("usage and totals with sales on", () => {
    const recipe = buildNormRecipe(
      {
        id: "r1",
        name: "Čorba",
        portions: 10,
        sellingPrice: 450,
        items: [
          {
            ingredientId: "1",
            name: "Crni luk",
            quantity: 0.5,
            unit: "kg",
            wastePercent: 10,
            price: 100,
          },
          {
            ingredientId: "2",
            name: "Šargarepa",
            quantity: 0.3,
            unit: "kg",
            wastePercent: 0,
            price: 90,
          },
        ],
      },
      20,
      true,
    );
    expect(recipe.sold).toBe(20);
    expect(recipe.lines[0]!.usage).toBe(1.12); // 0.056 * 20
    expect(recipe.lines[1]!.usage).toBe(0.6); // 0.03 * 20
    expect(recipe.usageValue).toBeCloseTo(1.12 * 100 + 0.6 * 90, 6);

    const summary = summarizeNorms([recipe], true);
    expect(summary.dishCount).toBe(1);
    expect(summary.portionCount).toBe(20);
    expect(summary.usageValue).toBeCloseTo(recipe.usageValue, 6);
  });

  it("hides sales-driven fields when toggle is off", () => {
    const recipe = buildNormRecipe(
      {
        id: "r1",
        name: "Čorba",
        portions: 10,
        sellingPrice: 450,
        items: [
          {
            ingredientId: "1",
            name: "Crni luk",
            quantity: 0.5,
            unit: "kg",
            wastePercent: 10,
            price: 100,
          },
        ],
      },
      50,
      false,
    );
    expect(recipe.sold).toBe(0);
    expect(recipe.lines[0]!.usage).toBe(0);
    expect(recipe.usageValue).toBe(0);
    expect(recipe.lines[0]!.gross).toBe(0.056);

    const summary = summarizeNorms([recipe], false);
    expect(summary.portionCount).toBe(0);
    expect(summary.usageValue).toBe(0);
    expect(summary.dishCount).toBe(1);
  });
});
