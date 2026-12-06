import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { ROLE_RANK } from "@/lib/auth/permissions";
import { loadBriefExtras } from "@/lib/dashboard/brief-server";
import { loadHeroSales } from "@/lib/dashboard/hero-server";
import { loadDashboard } from "@/lib/dashboard/load";
import { loadTablaToday } from "@/lib/dashboard/today-server";
import { dehydrateQuery, Hydrate } from "@/lib/query/hydrate";
import { queryKeys } from "@/lib/query/keys";
import { readWorkspacePlan } from "@/lib/workspace/plan";
import { createClient, getServerUser } from "@/lib/supabase/server";
import { requirePageRole } from "@/lib/workspace/server";

export default async function DashboardPage() {
  const active = await requirePageRole("chef");
  const supabase = await createClient();
  const user = getServerUser();
  const plan = active ? readWorkspacePlan(supabase, active.workspaceId) : Promise.resolve("free" as const);
  // Jutarnji brief: owner + manager only.
  const showBrief = active !== null && ROLE_RANK[active.role] >= ROLE_RANK.manager;
  const { data, venueId, recipeCosts } = await loadDashboard({
    supabase,
    user,
    plan,
    workspaceId: active?.workspaceId ?? null,
  });
  const brief = showBrief ? loadBriefExtras(supabase, active.workspaceId, plan, venueId).catch(() => null) : null;
  return (
    <Hydrate state={dehydrateQuery(queryKeys.dashboard(venueId), data)}>
      <DashboardClient venueId={venueId} recipeCosts={recipeCosts} heroSales={loadHeroSales(supabase, venueId).catch(() => null)}
        today={user.then((current) => loadTablaToday(supabase, current?.id ?? null)).catch(() => null)}
        brief={brief}
      />
    </Hydrate>
  );
}
