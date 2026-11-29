/**
 * Fuzzy name matching for POS article → recipe.
 * Sørensen–Dice on character bigrams after Serbian-aware normalization.
 */

export const MATCH_SCORE_HIGH = 0.85;
export const MATCH_SCORE_MEDIUM = 0.55;

export type MatchBand = "high" | "medium" | "low";

export type RecipeMatchCandidate = {
  id: string;
  name: string;
};

export type BestRecipeMatch = {
  recipeId: string;
  recipeName: string;
  score: number;
  band: MatchBand;
};

export type PosRowMatchSuggestion = {
  /** Stable key — aggregated POS name. */
  key: string;
  posName: string;
  quantity: number;
  amount: number | null;
  score: number;
  band: MatchBand;
  /** Best automatic pick when score ≥ medium; otherwise null. */
  suggestedRecipeId: string | null;
  suggestedRecipeName: string | null;
};

/** Lowercase, strip Serbian diacritics, drop punctuation, collapse spaces. */
export function normalizeMatchName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Multiset of character bigrams. */
export function bigramCounts(value: string): Map<string, number> {
  const map = new Map<string, number>();
  if (value.length < 2) return map;
  for (let i = 0; i < value.length - 1; i += 1) {
    const bg = value.slice(i, i + 2);
    map.set(bg, (map.get(bg) ?? 0) + 1);
  }
  return map;
}

/**
 * Sørensen–Dice coefficient on character bigrams (0–1).
 * Exact normalized equality → 1. Very short strings fall back to equality.
 */
export function diceCoefficient(aRaw: string, bRaw: string): number {
  const a = normalizeMatchName(aRaw);
  const b = normalizeMatchName(bRaw);
  if (!a || !b) return 0;
  if (a === b) return 1;

  if (a.length < 2 || b.length < 2) {
    return a === b ? 1 : 0;
  }

  const A = bigramCounts(a);
  const B = bigramCounts(b);
  let intersection = 0;
  for (const [bg, count] of A) {
    const other = B.get(bg);
    if (other) intersection += Math.min(count, other);
  }
  let totalA = 0;
  let totalB = 0;
  for (const n of A.values()) totalA += n;
  for (const n of B.values()) totalB += n;
  const denom = totalA + totalB;
  if (denom <= 0) return 0;
  return (2 * intersection) / denom;
}

export function matchBand(score: number): MatchBand {
  if (score >= MATCH_SCORE_HIGH) return "high";
  if (score >= MATCH_SCORE_MEDIUM) return "medium";
  return "low";
}

/** Best recipe for one POS name. Ties keep the first in list order. */
export function bestRecipeMatch(
  posName: string,
  recipes: readonly RecipeMatchCandidate[],
): BestRecipeMatch | null {
  if (recipes.length === 0) return null;

  let best: BestRecipeMatch | null = null;
  for (const recipe of recipes) {
    const score = diceCoefficient(posName, recipe.name);
    if (!best || score > best.score) {
      best = {
        recipeId: recipe.id,
        recipeName: recipe.name,
        score,
        band: matchBand(score),
      };
    }
  }
  return best;
}

/** Auto-suggestions for every aggregated POS row. */
export function suggestMatches(
  rows: readonly {
    name: string;
    quantity: number;
    amount: number | null;
  }[],
  recipes: readonly RecipeMatchCandidate[],
): PosRowMatchSuggestion[] {
  return rows.map((row) => {
    const best = bestRecipeMatch(row.name, recipes);
    const score = best?.score ?? 0;
    const band = matchBand(score);
    const accept = band === "high" || band === "medium";
    return {
      key: row.name,
      posName: row.name,
      quantity: row.quantity,
      amount: row.amount,
      score,
      band,
      suggestedRecipeId: accept && best ? best.recipeId : null,
      suggestedRecipeName: accept && best ? best.recipeName : null,
    };
  });
}

export function formatMatchPercent(score: number): string {
  const pct = Math.round(Math.max(0, Math.min(1, score)) * 100);
  return `${pct}%`;
}
