"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AdminIcon } from "@/components/admin/AdminIcon";
import { ConfirmModal } from "@/components/admin/ConfirmModal";
import { useStepUp } from "@/components/admin/StepUp";
import { createInviteAction, removeAdminAction, revokeInviteAction, setAdminRoleAction } from "@/lib/admin/actions";
import { srAdmin } from "@/lib/i18n/sr-admin";

const t = srAdmin.admini;
const ROLE_LABEL: Record<string, string> = { owner: "Vlasnik", support: "Podrška", reader: "Čitalac" };

/** “Pozovi admina” (owner; invites support/reader only — §18 Q20 default). */
export function InviteAdmin() {
  const router = useRouter();
  const run = useStepUp();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"support" | "reader">("support");
  const [reason, setReason] = useState("");
  const [link, setLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!open) {
    return (
      <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
        <AdminIcon name="userplus" />
        {t.invite}
      </button>
    );
  }
  return (
    <div className="card" style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12, minWidth: 280, maxWidth: 420 }}>
      {link ? (
        <>
          <p className="sm">{t.inviteLink}</p>
          <div className="mono-box">{link}</div>
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-o btn-sm" onClick={() => void navigator.clipboard?.writeText(link)}>
              {t.copy}
            </button>
            <button
              type="button"
              className="btn btn-o btn-sm"
              onClick={() => {
                setLink(null);
                setOpen(false);
              }}
            >
              {srAdmin.korisnici.close}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="fld">
            <label htmlFor="inv-email">{t.inviteEmail}</label>
            <input id="inv-email" className="input" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="fld">
            <label htmlFor="inv-role">{t.inviteRole}</label>
            <select id="inv-role" className="select" value={role} onChange={(e) => setRole(e.target.value as "support" | "reader")}>
              <option value="support">Podrška</option>
              <option value="reader">Čitalac</option>
            </select>
          </div>
          <div className="fld">
            <label htmlFor="inv-reason">
              {srAdmin.korisnici.reason} <span className="req">*</span>
            </label>
            <input id="inv-reason" className="input" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
          </div>
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
            <button type="button" className="btn btn-o btn-sm" onClick={() => setOpen(false)}>
              {srAdmin.modal.cancel}
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={pending || !email.includes("@") || reason.trim().length < 3}
              onClick={() =>
                start(async () => {
                  setError(null);
                  const result = await run(() => createInviteAction({ email: email.trim(), role, reason: reason.trim() }));
                  if ("error" in result && result.error) setError(result.error.message);
                  else if ("data" in result && result.data) {
                    setLink(result.data.link);
                    setEmail("");
                    setReason("");
                    router.refresh();
                  }
                })
              }
            >
              {t.inviteSend}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export function AdminRoleSelect({ userId, name, role }: { userId: string; name: string; role: string }) {
  const router = useRouter();
  const [nextRole, setNextRole] = useState<string | null>(null);
  return (
    <>
      <select
        className="select"
        aria-label={t.roleChange}
        value={role}
        onChange={(e) => {
          if (e.target.value !== role) setNextRole(e.target.value);
        }}
      >
        <option value="owner">Vlasnik</option>
        <option value="support">Podrška</option>
        <option value="reader">Čitalac</option>
      </select>
      {nextRole ? (
        <ConfirmModal
          title={`${t.roleChange}: ${name}`}
          bullets={[`${ROLE_LABEL[role] ?? role} → ${ROLE_LABEL[nextRole] ?? nextRole}`]}
          word=""
          tone="safe"
          adminsSafe={false}
          confirmLabel={t.roleChange}
          onConfirm={({ reason }) => setAdminRoleAction({ userId, role: nextRole, reason })}
          onClose={(done) => {
            setNextRole(null);
            if (done) router.refresh();
          }}
        />
      ) : null}
    </>
  );
}

export function RemoveButton({ userId, name }: { userId: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="btn btn-danger-o btn-sm"
        onClick={() => setOpen(true)}
      >
        {t.remove}
      </button>
      {open ? (
        <ConfirmModal
          title={`${t.remove}: ${name}?`}
          bullets={[t.remove]}
          word=""
          adminsSafe={false}
          confirmLabel={t.remove}
          onConfirm={({ reason }) => removeAdminAction({ userId, reason })}
          onClose={(done) => {
            setOpen(false);
            if (done) router.refresh();
          }}
        />
      ) : null}
    </>
  );
}

export function RevokeInviteButton({ id }: { id: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn btn-o btn-sm" onClick={() => setOpen(true)}>
        {t.revoke}
      </button>
      {open ? (
        <ConfirmModal
          title={`${t.revoke}?`}
          bullets={[t.revoke]}
          word=""
          tone="safe"
          adminsSafe={false}
          confirmLabel={t.revoke}
          onConfirm={({ reason }) => revokeInviteAction({ id, reason })}
          onClose={(done) => {
            setOpen(false);
            if (done) router.refresh();
          }}
        />
      ) : null}
    </>
  );
}
