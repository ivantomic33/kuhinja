import { describe, expect, it } from "vitest";
import {
  bestRecipeMatch,
  diceCoefficient,
  formatMatchPercent,
  matchBand,
  MATCH_SCORE_HIGH,
  MATCH_SCORE_MEDIUM,
  normalizeMatchName,
  suggestMatches,
} from "@/lib/pos-import/match";

describe("normalizeMatchName", () => {
  it("strips Serbian diacritics and punctuation", () => {
    expect(normalizeMatchName("  Ćevapčići!!! ")).toBe("cevapcici");
    expect(normalizeMatchName("Đuveč sa rižom")).toBe("duvec sa rizom");
    expect(normalizeMatchName("Pizza-Margherita")).toBe("pizza margherita");
  });
});

describe("diceCoefficient", () => {
  it("returns 1 for exact and diacritic-only differences", () => {
    expect(diceCoefficient("Supa", "supa")).toBe(1);
    expect(diceCoefficient("Čorba", "Corba")).toBe(1);
  });

  it("scores close names high and unrelated low", () => {
    const close = diceCoefficient("Margarita pizza", "Pizza Margarita");
    const far = diceCoefficient("Margarita pizza", "Tiramisu");
    expect(close).toBeGreaterThan(0.5);
    expect(far).toBeLessThan(MATCH_SCORE_MEDIUM);
  });

  it("handles empty and short strings", () => {
    expect(diceCoefficient("", "x")).toBe(0);
    expect(diceCoefficient("a", "a")).toBe(1);
    expect(diceCoefficient("a", "b")).toBe(0);
  });
});

describe("matchBand + bestRecipeMatch", () => {
  const recipes = [
    { id: "1", name: "Gulaš" },
    { id: "2", name: "Pizza Margherita" },
    { id: "3", name: "Supa od paradajza" },
  ];

  it("classifies thresholds", () => {
    expect(matchBand(0.9)).toBe("high");
    expect(matchBand(MATCH_SCORE_HIGH)).toBe("high");
    expect(matchBand(0.7)).toBe("medium");
    expect(matchBand(MATCH_SCORE_MEDIUM)).toBe("medium");
    expect(matchBand(0.2)).toBe("low");
  });

  it("picks the best recipe and keeps list order on ties", () => {
    const hit = bestRecipeMatch("pizza margherita", recipes);
    expect(hit?.recipeId).toBe("2");
    expect(hit?.band).toBe("high");

    const soft = bestRecipeMatch("Supa paradajz", recipes);
    expect(soft?.recipeId).toBe("3");
    expect(soft!.score).toBeGreaterThanOrEqual(MATCH_SCORE_MEDIUM);
  });

  it("returns null when there are no recipes", () => {
    expect(bestRecipeMatch("X", [])).toBeNull();
  });
});

describe("suggestMatches", () => {
  it("auto-fills high/medium and leaves low empty", () => {
    const rows = [
      { name: "Gulas", quantity: 2, amount: 1000 },
      { name: "Nepoznato jelo XYZ", quantity: 1, amount: null },
    ];
    const recipes = [
      { id: "g", name: "Gulaš" },
      { id: "p", name: "Pita" },
    ];
    const out = suggestMatches(rows, recipes);
    expect(out[0]!.suggestedRecipeId).toBe("g");
    expect(out[0]!.band).not.toBe("low");
    expect(out[1]!.suggestedRecipeId).toBeNull();
    expect(out[1]!.band).toBe("low");
  });
});

describe("formatMatchPercent", () => {
  it("rounds to whole percent", () => {
    expect(formatMatchPercent(0.856)).toBe("86%");
    expect(formatMatchPercent(1)).toBe("100%");
  });
});
