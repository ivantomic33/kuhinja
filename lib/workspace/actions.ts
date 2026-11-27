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
  requireWorkspaceMember,
} from "@/lib/workspace/server";
import {
  generateInviteToken,
  hashInviteToken,
  INVITE_GENERIC_ERROR,
} from "@/lib/workspace/invite-token";
import {
  clearActiveWorkspaceCookie,
  writeActiveWorkspaceCookie,
} from "@/lib/workspace/cookie";

export type CreateInviteResult = ActionResult<{ inviteId: string; path: string }>;

const revokeInviteSchema = z
  .object({
    workspaceId: workspaceIdSchema,
    inviteId: z.string().uuid(),
  })
  .strict();

export async function createInviteAction(input: unknown): Promise<CreateInviteResult> {
  const parsed = parseActionInput(createInviteSchema, input);
  if ("error" in parsed) return parsed;

  const access = await requireWorkspaceMember("manager", parsed.data.workspaceId);
  if ("error" in access) return access;

  if (!can(access.role, "inviteMembers")) {
    return actionError("FORBIDDEN", "Nemate dozvolu za pozivnice.");
  }

  const token = generateInviteToken();
  const { data, error } = await access.supabase.rpc("create_workspace_invite", {
    p_workspace_id: access.workspaceId,
    p_email: parsed.data.email,
    p_role: parsed.data.role,
    p_token_hash: hashInviteToken(token),
  });
  if (error || typeof data !== "string") {
    if (error?.message === "MEMBER_LIMIT") return actionError("LIMIT_REACHED", "Dostignut je limit članova.");
    if (error?.message === "INVITE_PENDING") return actionError("VALIDATION_ERROR", "Pozivnica za ovu adresu već postoji.");
    if (error?.code === "42501") return actionError("FORBIDDEN", "Nemate dozvolu za tu ulogu.");
    return actionError("INTERNAL_ERROR", "Pozivnica nije sačuvana.");
  }
  return actionData({ inviteId: data, path: `/invite/${token}` });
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
      return actionError("FORBIDDEN", "Već ste član ovog workspace-a.");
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

  const access = await requireWorkspaceMember("viewer", parsed.data.workspaceId);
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

  const access = await requireWorkspaceMember("viewer", parsed.data.workspaceId);
  if ("error" in access) return access;

  await writeActiveWorkspaceCookie(access.workspaceId);
  return actionData({ workspaceId: access.workspaceId });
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
