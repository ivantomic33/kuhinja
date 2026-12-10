import "server-only";

import { ROLE_LABEL, type Role } from "@/lib/auth/permissions";
import { initialsFrom, type ShellContext } from "@/components/layout/shell-types";
import type { PlanId } from "@/lib/plan/entitlements";
import type { createClient } from "@/lib/supabase/server";
import { canSeeCosts } from "@/lib/auth/permissions";
import { sharedTrebovanjeCount } from "@/lib/trebovanje/load";
import { resolveActiveWorkspace } from "@/lib/workspace/server";
import { readWorkspacePlan } from "@/lib/workspace/plan";
import { avatarUrl } from "@/lib/profile/avatar";

type ServerClient = Awaited<ReturnType<typeof createClient>>;

/** Role used when the user has no membership yet (own data only, RLS-scoped). */
export const SHELL_FALLBACK_ROLE: Role = "owner";

/**
 * Server-side shell data: role from the active workspace membership (never only
 * the client store), venue name + count for that workspace, profile name.
 * Every read is RLS-scoped; failures degrade to neutral labels.
 */
export async function loadShellContext(
  supabase: ServerClient,
  input: { userId: string; email: string | null; metadataName: string | null; plan: PlanId | Promise<PlanId>; isAdmin: boolean | Promise<boolean> },
): Promise<ShellContext> {
  const [active, profile] = await Promise.all([
    resolveActiveWorkspace(),
    Promise.resolve(
      supabase.from("profiles").select("full_name, avatar_version").eq("id", input.userId).maybeSingle(),
    ).catch(() => null),
  ]);
  const role = active?.role ?? SHELL_FALLBACK_ROLE;

  let venueName: string | null = null;
  let venueCount = 0;
  let trebovanjeCount: number | null = null;
  let workspacePlan: PlanId | null = null;
  if (active) {
    // Šef badge (§4.2): rows on the shopping list. Cooks get no badge.
    const countPromise = canSeeCosts(active.role) ? sharedTrebovanjeCount(active.workspaceId) : Promise.resolve(null);
    const planPromise = readWorkspacePlan(supabase, active.workspaceId).catch(() => "free" as const);
    const venues = await Promise.resolve(
      supabase
        .from("venues")
        .select("name", { count: "exact" })
        .eq("workspace_id" as "name", active.workspaceId)
        .order("created_at", { ascending: true })
        .limit(1),
    ).catch(() => null);
    if (venues && !venues.error) {
      venueName = venues.data?.[0]?.name?.trim() || null;
      venueCount = venues.count ?? venues.data?.length ?? 0;
    }
    trebovanjeCount = await countPromise;
    workspacePlan = await planPromise;
  }

  // Plan/admin may still be in flight so the reads above need not wait for them.
  const [fallbackPlan, isAdmin] = await Promise.all([input.plan, input.isAdmin]);
  const profileName = (profile && !profile.error ? profile.data?.full_name : null)?.trim() || null;
  const displayName = profileName || input.metadataName || input.email || "Foodrino";

  return {
    role,
    workspaceId: active?.workspaceId ?? null,
    plan: workspacePlan ?? fallbackPlan,
    venueName,
    venueCount,
    trebovanjeCount,
    displayName,
    roleLabel: ROLE_LABEL[role],
    initials: initialsFrom(profileName || input.metadataName || input.email),
    avatarUrl: profile && !profile.error ? avatarUrl(input.userId, profile.data?.avatar_version) : null,
    email: input.email,
    isAdmin,
  };
}
