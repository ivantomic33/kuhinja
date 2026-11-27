import { MenuAllergenPrintTable } from "@/components/allergens/MenuAllergenPrintTable";
import { resolveActiveWorkspace } from "@/lib/workspace/server";
import { createClient } from "@/lib/supabase/server";

export default async function AllergenPrintPage() {
  const [supabase, workspace] = await Promise.all([createClient(), resolveActiveWorkspace()]);
  if (!workspace) return <MenuAllergenPrintTable recipeIds={[]} loadError />;
  const { data: recipes, error } = await supabase
    .from("recipes")
    .select("id")
    .eq("workspace_id", workspace.workspaceId)
    .order("name", { ascending: true })
    .limit(200);

  return (
    <MenuAllergenPrintTable
      recipeIds={(recipes ?? []).map((recipe) => recipe.id)}
      loadError={Boolean(error)}
    />
  );
}
