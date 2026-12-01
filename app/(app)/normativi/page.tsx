import { NormativiWorkspace } from "@/components/normativi/NormativiWorkspace";
import { belgradePreviousMonthBounds } from "@/lib/normativi/period";
import {
  loadNormativiBundle,
  loadNormativiVenues,
} from "@/lib/normativi/read";
import { createClient } from "@/lib/supabase/server";
import { requirePageRole, resolveActiveWorkspace } from "@/lib/workspace/server";

export default async function NormativiPage() {
  await requirePageRole("chef");
  const supabase = await createClient();
  const workspace = await resolveActiveWorkspace();
  const workspaceId = workspace?.workspaceId ?? null;
  const bounds = belgradePreviousMonthBounds();

  let locked = true;
  let venues: Array<{ id: string; name: string }> = [];
  let recipes: Awaited<ReturnType<typeof loadNormativiBundle>>["recipes"] = [];
  let sales: Awaited<ReturnType<typeof loadNormativiBundle>>["sales"] = {};
  let initialVenueId: string | null = null;

  if (workspaceId) {
    const [{ data: hasFeature }, loadedVenues] = await Promise.all([
      supabase.rpc("workspace_has_feature", {
        p_workspace_id: workspaceId,
        p_feature: "accounting_norms",
      }),
      loadNormativiVenues(supabase),
    ]);

    locked = !hasFeature;
    venues = loadedVenues;
    initialVenueId = venues[0]?.id ?? null;

    if (!locked && initialVenueId) {
      const bundle = await loadNormativiBundle(
        supabase,
        initialVenueId,
        bounds.from,
        bounds.to,
      );
      recipes = bundle.recipes;
      sales = bundle.sales;
    }
  }

  return (
    <NormativiWorkspace
      workspaceId={workspaceId}
      locked={locked}
      venues={venues}
      initialVenueId={initialVenueId}
      initialFrom={bounds.from}
      initialTo={bounds.to}
      recipes={recipes}
      sales={sales}
    />
  );
}
