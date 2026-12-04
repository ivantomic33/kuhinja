import { KeyRound } from "lucide-react";
import { UsageStrip } from "@/components/ui/UsageStrip";
import { TeamSettingsClient } from "@/components/workspace/TeamSettingsClient";
import type { InviteRole, Role } from "@/lib/auth/permissions";
import { can, isRole } from "@/lib/auth/permissions";
import { settingsPagesSr as S } from "@/lib/i18n/settings-pages";
import { getEntitlements, planDisplayName } from "@/lib/plan/entitlements";
import { teamPlan } from "@/lib/settings/venue-server";
import { getPlanDetails } from "@/lib/supabase/plan-server";
import { getWorkspaceMemberLimit, getWorkspaceSeatCount, requirePageRole, resolveActiveWorkspace } from "@/lib/workspace/server";
import { requireActionUser } from "@/lib/server/action";
import { redirect } from "next/navigation";

export default async function TeamSettingsPage() {
  await requirePageRole("chef");
  const active = await resolveActiveWorkspace();
  if (!active) redirect("/settings/nalog");

  const auth = await requireActionUser();
  if ("error" in auth) redirect("/login");

  const { data: memberRows } = await auth.supabase.rpc("list_workspace_members", {
    p_workspace_id: active.workspaceId,
  });

  const members = (memberRows ?? [])
    .map((row: {
      user_id: string;
      role: string;
      full_name: string | null;
      email: string | null;
    }) => {
      if (!isRole(row.role)) return null;
      return {
        userId: row.user_id,
        role: row.role as Role,
        fullName: row.full_name ?? "",
        email: row.email ?? "",
      };
    })
    .filter(Boolean) as {
    userId: string;
    role: Role;
    fullName: string;
    email: string;
  }[];

  const { data: inviteRows } = await auth.supabase
    .from("workspace_invites")
    .select("id, email, role, expires_at")
    .eq("workspace_id", active.workspaceId)
    .is("accepted_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false });

  const invites = (inviteRows ?? [])
    .filter((row) => row.role === "manager" || row.role === "chef" || row.role === "cook")
    .map((row) => ({
      id: row.id as string,
      email: row.email as string,
      role: row.role as InviteRole,
      expiresAt: row.expires_at as string,
    }));

  const [memberLimit, seatCount, details] = await Promise.all([
    getWorkspaceMemberLimit(auth, active.workspaceId),
    getWorkspaceSeatCount(auth, active.workspaceId),
    getPlanDetails(),
  ]);
  const canInvite = can(active.role, "inviteMembers");
  const soloPlan = getEntitlements(details.plan).maxMembers <= 1;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!canInvite ? <p className="text-ui-sm text-text-2">{S.tim.readOnly}</p> : null}
      {soloPlan ? (
        <UsageStrip label={S.tim.freeTitle} title={S.tim.freeTitle} text={S.tim.freeText} unlockPlan={teamPlan()} showMeter={false} />
      ) : null}
      <TeamSettingsClient
        workspaceId={active.workspaceId}
        actorRole={active.role}
        actorUserId={auth.user.id}
        members={members}
        invites={invites}
        memberLimit={memberLimit}
        seatCount={seatCount}
        seatsText={S.tim.seats(seatCount, memberLimit, planDisplayName(details.plan))}
        showInvite={!soloPlan}
      />
      <section className="tb-cd" aria-labelledby="st-roles-title">
        <div className="tb-cd-h">
          <h2 id="st-roles-title"><span className="tb-ic" aria-hidden="true"><KeyRound /></span>{S.tim.rolesTitle}</h2>
        </div>
        <table className="app-table st-roles-table">
          <thead>
            <tr>
              <th scope="col">{S.tim.colRole}</th>
              <th scope="col">{S.tim.colSees}</th>
            </tr>
          </thead>
          <tbody>
            {S.tim.roles.map((row) => (
              <tr key={row.role}>
                <td className="font-semibold text-text">{row.role}</td>
                <td className="text-text-2">{row.text}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
