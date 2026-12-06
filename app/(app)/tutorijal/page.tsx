import type { Metadata } from "next";
import { navLockPlan, navRoute, isCookRole } from "@/components/layout/nav-routes";
import { TutorialGuide } from "@/components/tutorial/TutorialGuide";
import "@/components/tutorial/tutorial.css";
import { TUTORIAL_MODULES } from "@/content/tutorial";
import { requireUser } from "@/lib/auth/require-user";
import type { PlanId } from "@/lib/plan/entitlements";
import { getPlan } from "@/lib/supabase/plan-server";
import { createClient } from "@/lib/supabase/server";
import { readWorkspacePlan } from "@/lib/workspace/plan";
import { resolveActiveWorkspace } from "@/lib/workspace/server";

export const metadata: Metadata = { title: "Tutorijal" };

/** In-app tutorial: how every module works, filtered by role, lock chips by plan. */
export default async function TutorialPage() {
  await requireUser();
  const workspace = await resolveActiveWorkspace();
  const plan = workspace
    ? await readWorkspacePlan(await createClient(), workspace.workspaceId)
    : await getPlan();
  const role = workspace?.role ?? "cook";

  const locks: Record<string, PlanId | null> = {};
  for (const tutorialModule of TUTORIAL_MODULES) {
    locks[tutorialModule.id] = tutorialModule.nav ? navLockPlan(navRoute(tutorialModule.nav), plan, role) : null;
  }

  return <TutorialGuide cook={isCookRole(role)} locks={locks} />;
}
