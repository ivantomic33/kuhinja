import { MenuAllergenPrintTable } from "@/components/allergens/MenuAllergenPrintTable";
import { parseMenuAllergenTotals } from "@/lib/allergens/menu";
import { createClient } from "@/lib/supabase/server";
import { requirePageRole } from "@/lib/workspace/server";

export default async function AllergenPrintPage() {
  // Allergens carry no prices, so cooks may print the menu matrix too.
  const workspace = await requirePageRole("cook");
  if (!workspace) return <MenuAllergenPrintTable recipes={[]} error="failed" />;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("menu_allergen_totals", {
    p_workspace_id: workspace.workspaceId,
  });

  if (error) {
    const locked = error.code === "P0001" || (error.message ?? "").includes("UPGRADE_REQUIRED");
    if (!locked) console.error("[allergens/print]", error.code, error.message);
    return <MenuAllergenPrintTable recipes={[]} error={locked ? "locked" : "failed"} />;
  }
  return <MenuAllergenPrintTable recipes={parseMenuAllergenTotals(data)} />;
}
