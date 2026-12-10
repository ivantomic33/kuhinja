import { Egg, Fish, Milk, Wheat } from "lucide-react";
import { AllergenMenu } from "@/components/allergens/AllergenMenu";
import { SpotlightGroup } from "@/components/marketing/SpotlightGroup";
import { LockGhostTable, LockPanel } from "@/components/plan/PremiumLock";
import { WorkspaceHero, workspaceFx as styles } from "@/components/ui/WorkspaceHero";
import { ALLERGEN_CATALOG } from "@/lib/allergens/catalog";
import * as sr from "@/lib/i18n/sr";
import { getEntitlements, minPlanFor } from "@/lib/plan/entitlements";
import { readWorkspacePlan } from "@/lib/workspace/plan";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils/cn";
import { requirePageRole } from "@/lib/workspace/server";

export const metadata = { title: sr.allergens.pageTitle };

const A = sr.allergens;

export default async function AllergensPage() {
  const [active, supabase] = await Promise.all([requirePageRole("chef"), createClient()]);
  const plan = active ? await readWorkspacePlan(supabase, active.workspaceId) : "free";
  const allowed = getEntitlements(plan).allergens;
  const { data } = allowed && active
    ? await supabase
        .from("recipes")
        .select("id, name")
        .eq("workspace_id", active.workspaceId)
        .order("name", { ascending: true })
        .limit(200)
    : { data: null };

  return (
    <SpotlightGroup className={cn("ws-page", styles.page)}>
      <WorkspaceHero
        id="allergens-title"
        title={A.pageTitle}
        pill={A.heroPill(ALLERGEN_CATALOG.length)}
        lead={A.pageLead}
        icon={<Wheat />}
        orbit={[<Egg key="e" />, <Fish key="f" />, <Milk key="m" />]}
      />
      {allowed ? (
        <AllergenMenu recipes={(data ?? []) as { id: string; name: string }[]} />
      ) : (
        /* Neutral ghost rows only: no allergen data in the DOM for locked plans. */
        <LockPanel
          title={A.lockedTitle}
          text={A.lockedBody}
          bullets={[...A.lockBullets]}
          unlockPlan={minPlanFor("allergens") ?? "pro"}
          preview={<LockGhostTable columns={[A.ingredientCol, ...ALLERGEN_CATALOG.slice(2, 6).map((entry) => entry.label)]} />}
        />
      )}
    </SpotlightGroup>
  );
}
