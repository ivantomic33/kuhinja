"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { can, type InviteRole, type Role } from "@/lib/auth/permissions";
import {
  changeMemberRoleAction,
  createInviteAction,
  removeMemberAction,
  revokeInviteAction,
  setActiveWorkspaceAction,
} from "@/lib/workspace/actions";
import { BentoCard } from "@/components/ui/BentoCard";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { sr } from "@/lib/i18n/sr";
import type { WorkspaceMembership } from "@/lib/workspace/server";

export type TeamMemberRow = {
  userId: string;
  email: string;
  fullName: string;
  role: Role;
};

export type TeamInviteRow = {
  id: string;
  email: string;
  role: InviteRole;
  expiresAt: string;
};

const ROLE_LABEL: Record<Role, string> = {
  owner: "Vlasnik",
  manager: "Menadžer",
  chef: "Šef",
  cook: "Kuvar",
  viewer: "Posmatrač",
};

export function TeamSettingsClient({
  workspaceId,
  actorRole,
  actorUserId,
  members,
  memberships,
  invites,
  memberLimit,
  seatCount,
}: {
  workspaceId: string;
  actorRole: Role;
  actorUserId: string;
  members: TeamMemberRow[];
  memberships: WorkspaceMembership[];
  invites: TeamInviteRow[];
  memberLimit: number;
  seatCount: number;
}) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<InviteRole>("viewer");
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const canInvite = can(actorRole, "inviteMembers");

  function run(action: () => Promise<{ error?: { message: string } } | { data: unknown }>) {
    startTransition(async () => {
      setMessage(null);
      const result = await action();
      if ("error" in result && result.error) {
        setMessage(result.error.message);
        return;
      }
      setMessage(sr.workspace.saved);
      window.location.reload();
    });
  }

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {memberships.length > 1 ? (
        <label className="grid max-w-sm gap-1">
          Radni prostor
          <select className="min-h-11 rounded-lg border border-border bg-surface px-3"
            value={workspaceId} disabled={pending}
            onChange={(event) => {
              const workspaceId = event.target.value;
              run(() => setActiveWorkspaceAction({ workspaceId }));
            }}>
            {memberships.map((membership) => (
              <option key={membership.workspaceId} value={membership.workspaceId}>{membership.name}</option>
            ))}
          </select>
        </label>
      ) : null}
      <BentoCard
        header={
          <div className="flex w-full items-center justify-between gap-2">
            <h2 className="text-ui-md font-semibold text-text">{sr.workspace.members}</h2>
            <p className="text-ui-sm text-text-2 tabular-nums">
              {seatCount} / {memberLimit}
            </p>
          </div>
        }
      >
        <ul className="divide-y divide-border">
          {members.map((member) => {
            const canEdit =
              can(actorRole, "changeRole") &&
              member.userId !== actorUserId &&
              (actorRole === "owner" ||
                (actorRole === "manager" &&
                  ["chef", "cook", "viewer"].includes(member.role)));
            const canRemove =
              member.userId === actorUserId ||
              (can(actorRole, "removeMember") &&
                (actorRole === "owner" ||
                  (actorRole === "manager" &&
                    ["chef", "cook", "viewer"].includes(member.role))));

            return (
              <li
                key={member.userId}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-text">
                    {member.fullName || member.email || member.userId}
                  </p>
                  <p className="truncate text-ui-sm text-text-2">{member.email}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canEdit ? (
                    <select
                      className="rounded-lg border border-border bg-surface-2 px-2 py-1 text-ui-sm"
                      defaultValue={member.role}
                      disabled={pending}
                      onChange={(event) => {
                        const role = event.target.value as Role;
                        if (role === "owner") return;
                        run(() =>
                          changeMemberRoleAction({
                            workspaceId,
                            userId: member.userId,
                            role,
                          }),
                        );
                      }}
                    >
                      {actorRole === "owner" ? <option value="manager">{ROLE_LABEL.manager}</option> : null}
                      <option value="chef">{ROLE_LABEL.chef}</option>
                      <option value="cook">{ROLE_LABEL.cook}</option>
                      <option value="viewer">{ROLE_LABEL.viewer}</option>
                    </select>
                  ) : (
                    <span className="rounded-full bg-surface-2 px-2 py-1 text-ui-xs text-text-2">
                      {ROLE_LABEL[member.role]}
                    </span>
                  )}
                  {canRemove ? (
                    <PrimaryButton
                      size="sm"
                      variant="danger"
                      disabled={pending}
                      onClick={() =>
                        run(() =>
                          removeMemberAction({
                            workspaceId,
                            userId: member.userId,
                          }),
                        )
                      }
                    >
                      {member.userId === actorUserId
                        ? sr.workspace.leave
                        : sr.workspace.remove}
                    </PrimaryButton>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      </BentoCard>

      {canInvite ? (
        <BentoCard header={<h2 className="text-ui-md font-semibold text-text">{sr.workspace.invite}</h2>}>
          <form
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              startTransition(async () => {
                setMessage(null);
                setInviteLink(null);
                const result = await createInviteAction({ workspaceId, email, role: inviteRole });
                if ("error" in result) {
                  setMessage(result.error.message);
                  return;
                }
                setInviteLink(new URL(result.data.path, window.location.origin).href);
                router.refresh();
              });
            }}
          >
            <label className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="field-label">{sr.workspace.inviteEmail}</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rounded-lg border border-border bg-surface-2 px-3 py-2"
                placeholder="ime@restoran.rs"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="field-label">{sr.workspace.role}</span>
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as InviteRole)}
                className="rounded-lg border border-border bg-surface-2 px-3 py-2"
              >
                {actorRole === "owner" ? <option value="manager">{ROLE_LABEL.manager}</option> : null}
                <option value="chef">{ROLE_LABEL.chef}</option>
                <option value="cook">{ROLE_LABEL.cook}</option>
                      <option value="viewer">{ROLE_LABEL.viewer}</option>
              </select>
            </label>
            <PrimaryButton type="submit" loading={pending} disabled={seatCount >= memberLimit}>
              Napravi link pozivnice
            </PrimaryButton>
          </form>
          {inviteLink ? (
            <label className="mt-3 grid gap-1">
              Link pozivnice
              <input readOnly value={inviteLink} onFocus={(event) => event.target.select()}
                className="min-h-11 rounded-lg border border-border bg-surface-2 px-3" />
              <span className="text-ui-sm text-text-2">Podelite link sa osobom čiju ste adresu uneli.</span>
            </label>
          ) : null}
          {seatCount >= memberLimit ? (
            <p className="text-ui-sm text-warning">{sr.workspace.limitReached}</p>
          ) : null}
        </BentoCard>
      ) : null}

      <BentoCard header={<h2 className="text-ui-md font-semibold text-text">{sr.workspace.activeInvites}</h2>}>
        {invites.length === 0 ? (
          <p className="text-ui-sm text-text-2">{sr.workspace.noInvites}</p>
        ) : (
          <ul className="divide-y divide-border">
            {invites.map((invite) => (
              <li
                key={invite.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium text-text">{invite.email}</p>
                  <p className="text-ui-sm text-text-2">
                    {ROLE_LABEL[invite.role]} · {sr.workspace.expires}{" "}
                    {new Date(invite.expiresAt).toLocaleDateString("sr-Latn")}
                  </p>
                </div>
                {canInvite ? (
                  <PrimaryButton
                    size="sm"
                    variant="secondary"
                    disabled={pending}
                    onClick={() =>
                      run(() =>
                        revokeInviteAction({
                          workspaceId,
                          inviteId: invite.id,
                        }),
                      )
                    }
                  >
                    {sr.workspace.revoke}
                  </PrimaryButton>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </BentoCard>

      {message ? <p className="text-ui-sm text-text-2">{message}</p> : null}
    </div>
  );
}
