"use server";

import { z } from "zod";
import {
  can,
  canChangeMemberRole,
  canRemoveMember,
  isRole,
  type Role,
} from "@/lib/auth/permissions";
import {
  actionData,
  actionError,
  parseActionInput,
  requireActionUser,
  type ActionResult,
  internalError,
} from "@/lib/server/action";
import {
  acceptInviteSchema,
  changeMemberRoleSchema,
  createInviteSchema,
  removeMemberSchema,
  setActiveWorkspaceSchema,
  workspaceIdSchema,
} from "@/lib/schemas/workspace";
import {
  getWorkspaceMemberLimit,
  getWorkspaceSeatCount,
  requireWorkspaceMember,
} from "@/lib/workspace/server";
import {
  generateInviteToken,
  hashInviteToken,
  inviteExpiresAt,
  INVITE_GENERIC_ERROR,
} from "@/lib/workspace/invite-token";
import { escapeHtml, resendConfigured, sendResendEmail } from "@/lib/email/resend";
import { getSeoSiteUrl, SITE_NAME } from "@/lib/seo/site";
import {
  clearActiveWorkspaceCookie,
  writeActiveWorkspaceCookie,
} from "@/lib/workspace/cookie";
import { readWorkspacePlan } from "@/lib/workspace/plan";

export type CreateInviteResult = ActionResult<{ inviteId: string; email: string }>;

const revokeInviteSchema = z
  .object({
    workspaceId: workspaceIdSchema,
    inviteId: z.string().uuid(),
  })
  .strict();

/**
 * Create a workspace invite. Token is emailed once and never returned to the client.
 * Email delivery is not configured in this repo — returns a clear error until a provider exists.
 */
export async function createInviteAction(input: unknown): Promise<CreateInviteResult> {
  const parsed = parseActionInput(createInviteSchema, input);
  if ("error" in parsed) return parsed;

  const access = await requireWorkspaceMember("manager", parsed.data.workspaceId);
  if ("error" in access) return access;

  if (!can(access.role, "inviteMembers")) {
    return actionError("FORBIDDEN", "Nemaš dozvolu za pozivnice.");
  }

  // Mirrors canChangeMemberRole: only the owner may create managers (RLS enforces it too).
  if (parsed.data.role === "manager" && access.role !== "owner") {
    return actionError("FORBIDDEN", "Samo vlasnik može pozvati menadžera.");
  }

  const limit = await getWorkspaceMemberLimit(access, access.workspaceId);
  const seats = await getWorkspaceSeatCount(access, access.workspaceId);
  if (seats >= limit) {
    return {
      error: {
        code: "LIMIT_REACHED",
        message: `Dostignut je limit članova (${limit}) za trenutni paket.`,
        resource: "members",
        status: 403,
      },
    };
  }

  if (!resendConfigured()) {
    return actionError(
      "INTERNAL_ERROR",
      "Slanje e-pošte nije konfigurisano. Podesi RESEND_API_KEY i EMAIL_FROM.",
    );
  }

  const token = generateInviteToken();
  const tokenHash = hashInviteToken(token);
  const expiresAt = inviteExpiresAt().toISOString();

  const { data, error } = await access.supabase
    .from("workspace_invites")
    .insert({
      workspace_id: access.workspaceId,
      email: parsed.data.email,
      role: parsed.data.role,
      token_hash: tokenHash,
      expires_at: expiresAt,
    })
    .select("id")
    .single();

  if (error || !data) {
    return actionError("INTERNAL_ERROR", "Pozivnica nije sačuvana.");
  }

  // Token is only for the email body — never returned in the action payload.
  const link = `${getSeoSiteUrl()}/invite/${token}`;
  const title = `Pozvan si u tim „${access.name}“ na ${SITE_NAME}.`;
  const sent = await sendResendEmail("invite:email", {
    to: [parsed.data.email],
    subject: `Pozivnica za tim ${access.name}`,
    text: `${title}

Prihvati pozivnicu: ${link}

Link važi ograničeno vreme.`,
    html: `<p><strong>${escapeHtml(title)}</strong></p><p><a href="${escapeHtml(link)}">Prihvati pozivnicu</a></p><p>Link važi ograničeno vreme.</p>`,
  });
  if (!sent) {
    // Nobody has the token, so the row is useless; drop it and let the user retry.
    await access.supabase.from("workspace_invites").delete().eq("id", data.id);
    return actionError("INTERNAL_ERROR", "Pozivnica nije poslata e-poštom. Pokušaj ponovo.");
  }

  return actionData({ inviteId: data.id as string, email: parsed.data.email });
}

export async function acceptInviteAction(
  input: unknown,
): Promise<ActionResult<{ workspaceId: string }>> {
  const parsed = parseActionInput(acceptInviteSchema, input);
  if ("error" in parsed) return parsed;

  const auth = await requireActionUser();
  if ("error" in auth) return auth;

  const tokenHash = hashInviteToken(parsed.data.token);
  const { data, error } = await auth.supabase.rpc("accept_workspace_invite", {
    p_token_hash: tokenHash,
  });

  if (error || !data) {
    const msg = error?.message ?? "";
    if (msg.includes("INVITE_EMAIL_MISMATCH")) {
      return actionError("FORBIDDEN", "Pozivnica je namenjena drugoj e-pošti.");
    }
    if (msg.includes("ALREADY_MEMBER")) {
      return actionError("FORBIDDEN", "Već si član ovog workspace-a.");
    }
    if (msg.includes("MEMBER_LIMIT")) {
      return {
        error: {
          code: "LIMIT_REACHED",
          message: "Dostignut je limit članova za trenutni paket.",
          resource: "members",
          status: 403,
        },
      };
    }
    return actionError("NOT_FOUND", INVITE_GENERIC_ERROR);
  }

  const workspaceId = String(data);
  await writeActiveWorkspaceCookie(workspaceId);
  return actionData({ workspaceId });
}

export async function changeMemberRoleAction(
  input: unknown,
): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(changeMemberRoleSchema, input);
  if ("error" in parsed) return parsed;

  const access = await requireWorkspaceMember("manager", parsed.data.workspaceId);
  if ("error" in access) return access;

  const { data: target } = await access.supabase
    .from("workspace_members")
    .select("user_id, role")
    .eq("workspace_id", access.workspaceId)
    .eq("user_id", parsed.data.userId)
    .maybeSingle();

  if (!target || !isRole(target.role)) {
    return actionError("NOT_FOUND", "Član nije pronađen.");
  }

  if (
    !canChangeMemberRole({
      actorRole: access.role,
      actorUserId: access.user.id,
      targetUserId: target.user_id as string,
      targetRole: target.role,
      nextRole: parsed.data.role as Role,
    })
  ) {
    return actionError("FORBIDDEN", "Promena uloge nije dozvoljena.");
  }

  const { error } = await access.supabase
    .from("workspace_members")
    .update({ role: parsed.data.role })
    .eq("workspace_id", access.workspaceId)
    .eq("user_id", parsed.data.userId);

  if (error) {
    if (error.message?.includes("LAST_OWNER")) {
      return actionError("FORBIDDEN", "Poslednji vlasnik ne može da se degradira.");
    }
    return actionError("INTERNAL_ERROR", "Uloga nije sačuvana.");
  }

  return actionData({ ok: true });
}

export async function removeMemberAction(
  input: unknown,
): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(removeMemberSchema, input);
  if ("error" in parsed) return parsed;

  const access = await requireWorkspaceMember("cook", parsed.data.workspaceId);
  if ("error" in access) return access;

  const { data: target } = await access.supabase
    .from("workspace_members")
    .select("user_id, role")
    .eq("workspace_id", access.workspaceId)
    .eq("user_id", parsed.data.userId)
    .maybeSingle();

  if (!target || !isRole(target.role)) {
    return actionError("NOT_FOUND", "Član nije pronađen.");
  }

  if (
    !canRemoveMember({
      actorRole: access.role,
      actorUserId: access.user.id,
      targetUserId: target.user_id as string,
      targetRole: target.role,
    })
  ) {
    return actionError("FORBIDDEN", "Uklanjanje nije dozvoljeno.");
  }

  const { error } = await access.supabase
    .from("workspace_members")
    .delete()
    .eq("workspace_id", access.workspaceId)
    .eq("user_id", parsed.data.userId);

  if (error) {
    if (error.message?.includes("LAST_OWNER")) {
      return actionError("FORBIDDEN", "Poslednji vlasnik ne može da se ukloni.");
    }
    return actionError("INTERNAL_ERROR", "Član nije uklonjen.");
  }

  if (parsed.data.userId === access.user.id) {
    await clearActiveWorkspaceCookie();
  }

  return actionData({ ok: true });
}

export async function setActiveWorkspaceAction(
  input: unknown,
): Promise<ActionResult<{ workspaceId: string }>> {
  const parsed = parseActionInput(setActiveWorkspaceSchema, input);
  if ("error" in parsed) return parsed;

  const access = await requireWorkspaceMember("cook", parsed.data.workspaceId);
  if ("error" in access) return access;

  await writeActiveWorkspaceCookie(access.workspaceId);
  return actionData({ workspaceId: access.workspaceId });
}

/** Client creation sheets resolve their fallback on the server, where the active cookie lives. */
export async function getActiveVenueIdAction(): Promise<ActionResult<{ venueId: string | null }>> {
  const member = await requireWorkspaceMember("cook");
  if ("error" in member) return member;
  const { data, error } = await member.supabase.from("venues").select("id")
    .eq("workspace_id", member.workspaceId).order("created_at", { ascending: true }).limit(1);
  if (error) return actionError("INTERNAL_ERROR", "Lokal nije dostupan.");
  return actionData({ venueId: data?.[0]?.id ?? null });
}

/** Kitchen client limits use the owner's plan; personal billing stays in get_entitlements. */
export async function getActiveWorkspacePlanAction() {
  const member = await requireWorkspaceMember("cook");
  if ("error" in member) return member;
  try {
    return actionData({ plan: await readWorkspacePlan(member.supabase, member.workspaceId) });
  } catch (error) {
    return internalError("workspace:plan", error instanceof Error ? error : null);
  }
}

export async function revokeInviteAction(
  input: unknown,
): Promise<ActionResult<{ ok: true }>> {
  const parsed = parseActionInput(revokeInviteSchema, input);
  if ("error" in parsed) return parsed;

  const access = await requireWorkspaceMember("manager", parsed.data.workspaceId);
  if ("error" in access) return access;

  const { error } = await access.supabase
    .from("workspace_invites")
    .delete()
    .eq("id", parsed.data.inviteId)
    .eq("workspace_id", access.workspaceId)
    .is("accepted_at", null);

  if (error) return actionError("INTERNAL_ERROR", "Pozivnica nije opozvana.");
  return actionData({ ok: true });
}
