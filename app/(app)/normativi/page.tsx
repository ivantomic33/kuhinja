import { NormativiWorkspace } from "@/components/normativi/NormativiWorkspace";
import { belgradePreviousMonthBounds } from "@/lib/normativi/period";
import {
  loadNormativiBundle,
  loadNormativiVenues,
} from "@/lib/normativi/read";
import { getEntitlements } from "@/lib/plan/entitlements";
import { createClient } from "@/lib/supabase/server";
import { getPlan } from "@/lib/supabase/plan-server";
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
    // Billing plan, same source as the sidebar lock chips; workspace_has_feature reads the legacy profiles.plan.
    const [plan, loadedVenues] = await Promise.all([getPlan(), loadNormativiVenues(supabase)]);

    locked = !getEntitlements(plan).accountingNorms;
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
