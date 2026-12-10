"use client";

import { useState, useTransition } from "react";
import { can, type InviteRole, type Role } from "@/lib/auth/permissions";
import {
  changeMemberRoleAction,
  createInviteAction,
  removeMemberAction,
  revokeInviteAction,
} from "@/lib/workspace/actions";
import { Mail, Send, UserMinus, UserPlus } from "lucide-react";
import { SettingsSection } from "@/components/settings/SettingsSection";
import { StatusChip } from "@/components/ui/Chip";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { settingsPagesSr as S } from "@/lib/i18n/settings-pages";
import * as sr from "@/lib/i18n/sr";
import { Tooltip } from "@/components/ui/Tooltip";
import { NativeSelect } from "@/components/ui/NativeSelect";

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
  chef: "Šef kuhinje",
  cook: "Kuvar",
};

export function TeamSettingsClient({
  workspaceId,
  actorRole,
  actorUserId,
  members,
  invites,
  memberLimit,
  seatCount,
  seatsText,
  showInvite = true,
}: {
  workspaceId: string;
  actorRole: Role;
  actorUserId: string;
  members: TeamMemberRow[];
  invites: TeamInviteRow[];
  memberLimit: number;
  seatCount: number;
  /** "{n} od {max} članova na paketu {Plan}" */
  seatsText: string;
  /** False on solo plans (the upsell replaces the invite button). */
  showInvite?: boolean;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<InviteRole>("cook");
  const [pending, startTransition] = useTransition();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<TeamMemberRow | null>(null);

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

  const full = seatCount >= memberLimit;

  return (
    <>
      <SettingsSection id="st-team" title={S.tim.title} description={S.tim.membersText} wide>
        <div className="stx-team-bar">
          <p className="stx-team-count"><b>{members.length}</b> · {seatsText}</p>
          {canInvite && showInvite ? (
            <PrimaryButton
              size="sm"
              variant={inviteOpen ? "ghost" : "primary"}
              leftIcon={<UserPlus aria-hidden="true" />}
              aria-expanded={inviteOpen}
              aria-controls="st-invite"
              onClick={() => setInviteOpen((open) => !open)}
            >
              {sr.workspace.invite}
            </PrimaryButton>
          ) : null}
        </div>

        <div className="stx-panel">
        {canInvite && showInvite && inviteOpen ? (
          <form
            id="st-invite"
            className="stx-invite"
            onSubmit={(event) => {
              event.preventDefault();
              run(() =>
                createInviteAction({
                  workspaceId,
                  email,
                  role: inviteRole,
                }),
              );
            }}
          >
            <label className="flex min-w-0 flex-col">
              <span className="field-label">{sr.workspace.inviteEmail}</span>
              <input
                type="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="stx-input"
                placeholder="ime@restoran.rs"
              />
            </label>
            <label className="flex flex-col">
              <span className="field-label">{sr.workspace.role}</span>
              <NativeSelect
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as InviteRole)}
              >
                <option value="manager">{ROLE_LABEL.manager}</option>
                <option value="chef">{ROLE_LABEL.chef}</option>
                <option value="cook">{ROLE_LABEL.cook}</option>
              </NativeSelect>
            </label>
            <PrimaryButton type="submit" leftIcon={<Send aria-hidden="true" />} loading={pending} disabled={full}>
              {sr.workspace.sendInvite}
            </PrimaryButton>
            {full ? <p className="text-ui-sm text-warning sm:col-span-3">{sr.workspace.limitReached}</p> : null}
          </form>
        ) : null}

        <table className="app-table table-cards st-team-table">
          <thead>
            <tr>
              <th scope="col">{S.tim.colMember}</th>
              <th scope="col">{sr.workspace.role}</th>
              <th scope="col"><span className="sr-only">{S.tim.colActions}</span></th>
            </tr>
          </thead>
          <tbody>
            {members.map((member) => {
              const canEdit =
                can(actorRole, "changeRole") &&
                member.userId !== actorUserId &&
                (actorRole === "owner" ||
                  (actorRole === "manager" &&
                    (member.role === "chef" || member.role === "cook")));
              const canRemove =
                member.userId === actorUserId ||
                (can(actorRole, "removeMember") &&
                  (actorRole === "owner" ||
                    (actorRole === "manager" &&
                      (member.role === "chef" || member.role === "cook"))));
              const name = member.fullName || member.email || member.userId;
              const removeLabel = member.userId === actorUserId ? sr.workspace.leave : sr.workspace.remove;

              return (
                <tr key={member.userId}>
                  <td>
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="stx-avatar" aria-hidden="true">{initials(name)}</span>
                      <span className="min-w-0">
                        <b className="block truncate font-semibold text-text">{name}</b>
                        {member.email && member.email !== name ? <small className="block truncate text-ui-xs text-text-3">{member.email}</small> : null}
                      </span>
                    </div>
                  </td>
                  <td>
                    {canEdit ? (
                      <NativeSelect
                        containerClassName="st-role-select"
                        aria-label={`${sr.workspace.role}: ${name}`}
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
                        <option value="manager">{ROLE_LABEL.manager}</option>
                        <option value="chef">{ROLE_LABEL.chef}</option>
                        <option value="cook">{ROLE_LABEL.cook}</option>
                      </NativeSelect>
                    ) : (
                      <StatusChip>{ROLE_LABEL[member.role]}</StatusChip>
                    )}
                  </td>
                  <td className="text-right">
                    {canRemove ? (
                      <Tooltip content={removeLabel}>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`${removeLabel}: ${name}`}
                        disabled={pending}
                        onClick={() => setRemoveTarget(member)}
                      >
                        <UserMinus className="size-[18px]" aria-hidden="true" />
                      </button>
                      </Tooltip>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
        {message ? <p className="stx-note" role="status">{message}</p> : null}
      </SettingsSection>

      <SettingsSection id="st-invites" title={sr.workspace.activeInvites} description={S.tim.invitesText}>
        {invites.length === 0 ? (
          <p className="stx-note">{sr.workspace.noInvites}</p>
        ) : (
          <div className="stx-panel">
          <ul className="tb-lst">
            {invites.map((invite) => (
              <li key={invite.id}>
                <span className="stx-avatar is-icon" aria-hidden="true"><Mail className="size-4" /></span>
                <span className="tb-nm">
                  <b>{invite.email}</b>
                  <small>
                    {ROLE_LABEL[invite.role]} · {sr.workspace.expires}{" "}
                    {new Date(invite.expiresAt).toLocaleDateString("sr-Latn")}
                  </small>
                </span>
                {canInvite ? (
                  <PrimaryButton
                    size="sm"
                    variant="outline"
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
          </div>
        )}
      </SettingsSection>

      <ConfirmSheet
        open={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        danger
        loading={pending}
        title={removeTarget?.userId === actorUserId ? S.tim.leaveTitle : S.tim.removeTitle(removeTarget?.fullName || removeTarget?.email || "")}
        description={removeTarget?.userId === actorUserId ? S.tim.leaveText : S.tim.removeText}
        confirmLabel={removeTarget?.userId === actorUserId ? sr.workspace.leave : sr.workspace.remove}
        onConfirm={() => {
          const target = removeTarget;
          if (!target) return;
          run(() =>
            removeMemberAction({
              workspaceId,
              userId: target.userId,
            }),
          );
        }}
      />
    </>
  );
}

function initials(name: string): string {
  const parts = name.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}
