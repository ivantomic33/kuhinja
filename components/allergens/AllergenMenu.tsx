"use client";

import { useState } from "react";
import { RecipeAllergenMatrix } from "@/components/allergens/RecipeAllergenMatrix";
import { NativeSelect } from "@/components/ui/NativeSelect";
import { sr } from "@/lib/i18n/sr";

const A = sr.allergens;

/** Pick a recipe, see its allergen matrix (export included in the matrix card). */
export function AllergenMenu({ recipes }: { recipes: { id: string; name: string }[] }) {
  const [recipeId, setRecipeId] = useState(recipes[0]?.id ?? "");

  if (recipes.length === 0) {
    return <p className="text-ui-sm text-text-2">{A.pageEmpty}</p>;
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <label className="flex max-w-sm flex-col gap-1 text-ui-sm font-medium text-text">
        {A.pickRecipe}
        <NativeSelect value={recipeId} onChange={(event) => setRecipeId(event.target.value)}>
          {recipes.map((recipe) => (
            <option key={recipe.id} value={recipe.id}>
              {recipe.name}
            </option>
          ))}
        </NativeSelect>
      </label>
      <RecipeAllergenMatrix key={recipeId} recipeId={recipeId} />
    </div>
  );
}
