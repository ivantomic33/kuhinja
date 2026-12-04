import { AllergenMenu } from "@/components/allergens/AllergenMenu";
import { AllergenUpgradePlaceholder } from "@/components/allergens/AllergenUpgradePlaceholder";
import { PageHeader } from "@/components/ui/PageHeader";
import { sr } from "@/lib/i18n/sr";
import { getEntitlements } from "@/lib/plan/entitlements";
import { getPlan } from "@/lib/supabase/plan-server";
import { createClient } from "@/lib/supabase/server";
import { requirePageRole } from "@/lib/workspace/server";

export const metadata = { title: sr.allergens.pageTitle };

export default async function AllergensPage() {
  const [active, plan] = await Promise.all([requirePageRole("chef"), getPlan()]);
  const allowed = getEntitlements(plan).allergens;
  const supabase = await createClient();
  const { data } = allowed && active
    ? await supabase
        .from("recipes")
        .select("id, name")
        .eq("workspace_id", active.workspaceId)
        .order("name", { ascending: true })
        .limit(200)
    : { data: null };

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader title={sr.allergens.pageTitle} description={sr.allergens.pageLead} />
      {allowed ? <AllergenMenu recipes={(data ?? []) as { id: string; name: string }[]} /> : <AllergenUpgradePlaceholder />}
    </div>
  );
}
