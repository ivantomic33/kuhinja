"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { OtpCodeInput } from "@/components/auth/OtpCodeInput";
import { StatusChip } from "@/components/ui/Chip";
import { ConfirmSheet } from "@/components/ui/ConfirmSheet";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { useToast } from "@/components/ui/Toast";
import { settingsPagesSr } from "@/lib/i18n/settings-pages";
// Dynamic so supabase-js stays out of this page's first-load JS (bundle budget); it loads right after hydration.
const supabase = () => import("@/lib/supabase/client").then((m) => m.createClient());

const copy = settingsPagesSr.nalog;

type Kind = "totp" | "phone";
type Pending =
  | { kind: "totp"; factorId: string; qr: string; secret: string }
  | { kind: "phone"; factorId: string; challengeId: string }
  | null;

/**
 * Rows for "Bezbednost": account email, 2FA via authenticator app (TOTP) and
 * via SMS (Supabase phone MFA; needs an SMS provider in the Supabase dashboard).
 * Verifying a factor upgrades this session to aal2, so removing one later works.
 */
export function SecurityFactors({ email }: { email: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [factors, setFactors] = useState<{ totp?: string; phone?: { id: string; phone: string } } | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [phoneInput, setPhoneInput] = useState("");
  const [askPhone, setAskPhone] = useState(false);
  const [code, setCode] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [editEmail, setEditEmail] = useState(false);
  const [removing, setRemoving] = useState<Kind | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function load() {
    const { data } = await (await supabase()).auth.mfa.listFactors();
    const totp = data?.totp?.find((f) => f.status === "verified");
    const phone = data?.phone?.find((f) => f.status === "verified");
    setFactors({ totp: totp?.id, phone: phone ? { id: phone.id, phone: phone.friendly_name ?? "" } : undefined });
  }

  useEffect(() => {
    void load();
  }, []);

  async function run(task: () => Promise<string | undefined>) {
    setBusy(true);
    setError(undefined);
    try {
      const failure = await task();
      if (failure) setError(failure);
    } catch {
      setError(copy.mfaError);
    } finally {
      setBusy(false);
    }
  }

  /** Drop half-finished enrollments so enroll() does not hit a duplicate. */
  async function clearUnverified(kind: Kind) {
    const auth = (await supabase()).auth.mfa;
    const { data } = await auth.listFactors();
    for (const f of data?.all ?? []) {
      if (f.factor_type === kind && f.status !== "verified") await auth.unenroll({ factorId: f.id });
    }
  }

  const startTotp = () => run(async () => {
    await clearUnverified("totp");
    const { data, error: e } = await (await supabase()).auth.mfa.enroll({ factorType: "totp", friendlyName: "Foodrino" });
    if (e || !data) return copy.mfaError;
    setCode("");
    setPending({ kind: "totp", factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  });

  const startPhone = (event: FormEvent) => {
    event.preventDefault();
    const phone = phoneInput.replace(/[\s()-]/g, "");
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      setError(copy.phoneInvalid);
      return;
    }
    void run(async () => {
      await clearUnverified("phone");
      const auth = (await supabase()).auth.mfa;
      // The typed Factor has no phone field; the masked number lives in friendly_name.
      const { data, error: e } = await auth.enroll({ factorType: "phone", phone, friendlyName: `${phone.slice(0, 4)} ••• ${phone.slice(-3)}` });
      if (e || !data) return copy.smsUnavailable;
      const { data: challenge, error: ce } = await auth.challenge({ factorId: data.id });
      if (ce || !challenge) return copy.smsUnavailable;
      setCode("");
      setPending({ kind: "phone", factorId: data.id, challengeId: challenge.id });
    });
  };

  const confirmCode = (event: FormEvent) => {
    event.preventDefault();
    if (!pending || code.length !== 6) return;
    void run(async () => {
      const auth = (await supabase()).auth.mfa;
      const { error: e } = pending.kind === "totp"
        ? await auth.challengeAndVerify({ factorId: pending.factorId, code })
        : await auth.verify({ factorId: pending.factorId, challengeId: pending.challengeId, code });
      if (e) {
        setCode("");
        return copy.codeWrong;
      }
      setPending(null);
      setAskPhone(false);
      await load();
      toast(copy.mfaOn, "success");
      router.refresh();
    });
  };

  const remove = () => run(async () => {
    const factorId = removing === "totp" ? factors?.totp : factors?.phone?.id;
    if (!factorId) return;
    const { error: e } = await (await supabase()).auth.mfa.unenroll({ factorId });
    if (e) return copy.mfaError;
    setRemoving(null);
    await load();
    toast(copy.mfaOff, "success");
  });

  const changeEmail = (event: FormEvent) => {
    event.preventDefault();
    const value = newEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError(copy.emailInvalid);
      return;
    }
    void run(async () => {
      const { error: e } = await (await supabase()).auth.updateUser(
        { email: value },
        { emailRedirectTo: `${location.origin}/auth/callback?next=/settings/nalog` },
      );
      if (e) return copy.emailChangeError;
      setEditEmail(false);
      setNewEmail("");
      toast(copy.emailChangeSent, "success");
    });
  };

  const codeForm = pending ? (
    <form onSubmit={confirmCode} className="flex w-full flex-col gap-3 pt-2">
      {pending.kind === "totp" ? (
        <>
          <p className="text-ui-sm text-text-2">{copy.totpScan}</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- data: URL from Supabase, CSP img-src allows data: */}
          <img src={pending.qr} alt={copy.totpQrAlt} className="size-44 rounded-lg bg-white p-2" />
          <small className="text-text-2">{copy.totpSecret}</small>
          <code className="break-all text-ui-sm">{pending.secret}</code>
        </>
      ) : (
        <p className="text-ui-sm text-text-2">{copy.smsSent}</p>
      )}
      <label htmlFor="st-mfa-code" className="text-ui-sm font-medium">{copy.code}</label>
      <OtpCodeInput id="st-mfa-code" value={code} onChange={setCode} invalid={Boolean(error)} />
      <span className="flex gap-2">
        <PrimaryButton type="submit" size="sm" loading={busy} disabled={code.length !== 6}>{copy.confirm}</PrimaryButton>
        <PrimaryButton type="button" size="sm" variant="ghost" onClick={() => { setPending(null); setError(undefined); }}>{copy.cancel}</PrimaryButton>
      </span>
    </form>
  ) : null;

  return (
    <>
      <li className="flex-wrap">
        <span className="tb-nm">
          <b>{copy.accountEmail}</b>
          <small>{email}</small>
        </span>
        {editEmail ? (
          <form onSubmit={changeEmail} className="flex w-full flex-wrap gap-2 pt-2">
            <label htmlFor="st-new-email" className="sr-only">{copy.newEmail}</label>
            <span className="field-input min-w-0 flex-1">
              <input id="st-new-email" type="email" autoComplete="email" value={newEmail} placeholder={copy.newEmail} onChange={(e) => setNewEmail(e.target.value)} />
            </span>
            <PrimaryButton type="submit" size="sm" loading={busy}>{copy.save}</PrimaryButton>
            <PrimaryButton type="button" size="sm" variant="ghost" onClick={() => setEditEmail(false)}>{copy.cancel}</PrimaryButton>
          </form>
        ) : (
          <button type="button" className="st-btn-sm focus-ring" onClick={() => setEditEmail(true)}>{copy.changeEmail}</button>
        )}
      </li>

      <li className="flex-wrap">
        <span className="tb-nm">
          <b>{copy.totpTitle}</b>
          <small>{copy.totpHint}</small>
        </span>
        {factors?.totp ? (
          <span className="flex items-center gap-2">
            <StatusChip tone="ok">{copy.on}</StatusChip>
            <button type="button" className="st-btn-sm focus-ring" onClick={() => setRemoving("totp")}>{copy.turnOff}</button>
          </span>
        ) : pending?.kind !== "totp" ? (
          <button type="button" className="st-btn-sm focus-ring" disabled={busy || !factors} onClick={() => void startTotp()}>{copy.turnOn}</button>
        ) : null}
        {pending?.kind === "totp" ? codeForm : null}
      </li>

      <li className="flex-wrap">
        <span className="tb-nm">
          <b>{copy.smsTitle}</b>
          <small>{factors?.phone ? factors.phone.phone : copy.smsHint}</small>
        </span>
        {factors?.phone ? (
          <span className="flex items-center gap-2">
            <StatusChip tone="ok">{copy.on}</StatusChip>
            <button type="button" className="st-btn-sm focus-ring" onClick={() => setRemoving("phone")}>{copy.turnOff}</button>
          </span>
        ) : !askPhone ? (
          <button type="button" className="st-btn-sm focus-ring" disabled={!factors} onClick={() => setAskPhone(true)}>{copy.addPhone}</button>
        ) : null}
        {askPhone && !pending ? (
          <form onSubmit={startPhone} className="flex w-full flex-wrap gap-2 pt-2">
            <label htmlFor="st-phone" className="sr-only">{copy.phone}</label>
            <span className="field-input min-w-0 flex-1">
              <input id="st-phone" type="tel" inputMode="tel" autoComplete="tel" value={phoneInput} placeholder="+381 64 123 4567" onChange={(e) => setPhoneInput(e.target.value)} />
            </span>
            <PrimaryButton type="submit" size="sm" loading={busy}>{copy.sendCode}</PrimaryButton>
            <PrimaryButton type="button" size="sm" variant="ghost" onClick={() => setAskPhone(false)}>{copy.cancel}</PrimaryButton>
          </form>
        ) : null}
        {pending?.kind === "phone" ? codeForm : null}
      </li>

      {error ? <li><p role="alert" className="text-sm text-danger">{error}</p></li> : null}

      <ConfirmSheet
        open={removing !== null}
        onClose={() => setRemoving(null)}
        onConfirm={() => { void remove(); }}
        title={copy.turnOffTitle}
        description={copy.turnOffBody}
        confirmLabel={copy.turnOff}
        loading={busy}
        danger
      />
    </>
  );
}
