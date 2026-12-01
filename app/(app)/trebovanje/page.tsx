import { ChefTrebovanje } from "@/components/trebovanje/ChefTrebovanje";
import { CookTrebovanje } from "@/components/trebovanje/CookTrebovanje";
import { EmptyState } from "@/components/ui/EmptyState";
import { PageHeader } from "@/components/ui/PageHeader";
import { canSeeCosts } from "@/lib/auth/permissions";
import { trebovanjeSr as t } from "@/lib/i18n/trebovanje";
import { createClient } from "@/lib/supabase/server";
import { loadChefTrebovanje, loadCookTrebovanje } from "@/lib/trebovanje/load";
import { resolveActiveWorkspace } from "@/lib/workspace/server";

/** Trebovanje (§9.7): šef shopping list, kuvar request form + history. */
export default async function TrebovanjePage() {
  const active = await resolveActiveWorkspace();
  if (!active) {
    return (
      <div className="grid gap-5">
        <PageHeader title={t.title} lead={[t.leadEmpty]} />
        <EmptyState title={t.noVenue} />
      </div>
    );
  }
  const supabase = await createClient();

  if (canSeeCosts(active.role)) {
    const data = await loadChefTrebovanje(supabase, active.workspaceId);
    return (
      <ChefTrebovanje
        workspaceId={active.workspaceId}
        hasVenue={data.venueId !== null}
        rows={data.rows}
        suppliers={data.suppliers}
        ingredientOptions={data.ingredientOptions}
        stockItemCount={data.stockItemCount}
        loadError={data.loadError}
      />
    );
  }

  // Kuvar: cook RPCs only, no prices (§6.3).
  const data = await loadCookTrebovanje(supabase, active.workspaceId);
  return (
    <CookTrebovanje
      hasVenue={data.venueId !== null}
      options={data.options}
      requests={data.requests}
      shortages={data.shortages}
      loadError={data.loadError}
    />
  );
}
