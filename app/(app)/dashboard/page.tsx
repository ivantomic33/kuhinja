import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { loadHeroSales } from "@/lib/dashboard/hero-server";
import { loadDashboard } from "@/lib/dashboard/load";
import { loadTablaToday } from "@/lib/dashboard/today-server";
import { dehydrateQuery, Hydrate } from "@/lib/query/hydrate";
import { queryKeys } from "@/lib/query/keys";
import { getPlan } from "@/lib/supabase/plan-server";
import { createClient, getServerUser } from "@/lib/supabase/server";
import { requirePageRole } from "@/lib/workspace/server";

export default async function DashboardPage() {
  await requirePageRole("chef");
  const supabase = await createClient();
  const user = getServerUser();
  const { data, venueId, recipeCosts } = await loadDashboard({
    supabase,
    user,
    plan: getPlan(),
  });
  return (
    <Hydrate state={dehydrateQuery(queryKeys.dashboard(venueId), data)}>
      <DashboardClient venueId={venueId} recipeCosts={recipeCosts} heroSales={loadHeroSales(supabase, venueId).catch(() => null)}
        today={user.then((current) => loadTablaToday(supabase, current?.id ?? null)).catch(() => null)}
      />
    </Hydrate>
  );
}
