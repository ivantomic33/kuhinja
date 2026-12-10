"use client";

import Link from "next/link";
import { BookOpen } from "lucide-react";
import { useState } from "react";
import { RecipeAllergenMatrix } from "@/components/allergens/RecipeAllergenMatrix";
import { NativeSelect } from "@/components/ui/NativeSelect";
import { workspaceFx as styles } from "@/components/ui/WorkspaceHero";
import * as sr from "@/lib/i18n/sr";
import { cn } from "@/lib/utils/cn";

const A = sr.allergens;

/** Pick a recipe, see its allergen matrix (export included in the matrix card). */
export function AllergenMenu({ recipes }: { recipes: { id: string; name: string }[] }) {
  const [recipeId, setRecipeId] = useState(recipes[0]?.id ?? "");

  if (recipes.length === 0) {
    return (
      <section data-spotlight className="tb-cd fx-spot-border flex flex-wrap items-center justify-between gap-3 p-5">
        <p className="text-ui-sm text-text-2">{A.pageEmpty}</p>
        <Link href="/recipes" className={cn("fx-shine focus-ring inline-flex min-h-11 items-center gap-2 rounded-[10px] px-4 font-semibold no-underline", styles.cta)}>
          <BookOpen className="size-4" aria-hidden="true" />
          {A.goRecipes}
        </Link>
      </section>
    );
  }

  return (
    <>
      <section data-spotlight className="tb-cd fx-spot-border p-4">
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
      </section>
      <RecipeAllergenMatrix key={recipeId} recipeId={recipeId} className={cn("fx-spot-border", styles.panel)} />
    </>
  );
}
