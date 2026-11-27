import { MenuAllergenPrintTable } from "@/components/allergens/MenuAllergenPrintTable";
import { getMenuAllergenMatrix } from "@/lib/allergens/actions";
import { sr } from "@/lib/i18n/sr";
import { resolveActiveWorkspace } from "@/lib/workspace/server";

export default async function AllergenPrintPage() {
  const workspace = await resolveActiveWorkspace();
  if (!workspace) {
    return <MenuAllergenPrintTable recipes={[]} error={{ message: sr.allergens.menuLoadFailed }} />;
  }
  const matrix = await getMenuAllergenMatrix({ workspaceId: workspace.workspaceId });
  return "error" in matrix
    ? <MenuAllergenPrintTable recipes={[]} error={matrix.error} />
    : <MenuAllergenPrintTable recipes={matrix.data.recipes} />;
}
