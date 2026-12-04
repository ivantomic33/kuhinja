"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AuthError } from "@/components/auth/AuthError";
import { OtpCodeInput } from "@/components/auth/OtpCodeInput";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { signOutAction } from "@/lib/auth/actions";
import { safeRedirectPath } from "@/lib/auth/safe-redirect";
import { sr } from "@/lib/i18n/sr";
import { createClient } from "@/lib/supabase/client";

const t = sr.auth.mfa;

type Factor = { id: string; kind: "totp" } | { id: string; kind: "phone"; phone: string; challengeId?: string };

/**
 * Second sign-in step: TOTP app code, or an SMS code for a verified phone
 * factor. A successful verify upgrades the session to aal2; middleware and
 * RLS (mfa_satisfied) keep everything else closed until then.
 */
export function MfaChallengeForm({ next }: { next?: string }) {
  const router = useRouter();
  const nextPath = safeRedirectPath(next);
  const [totpId, setTotpId] = useState<string | null>(null);
  const [phone, setPhone] = useState<{ id: string; phone: string } | null>(null);
  const [active, setActive] = useState<Factor | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const sendSms = useCallback(async (factor: { id: string; phone: string }) => {
    setBusy(true);
    setError(undefined);
    const { data, error: challengeError } = await createClient().auth.mfa.challenge({ factorId: factor.id });
    setBusy(false);
    if (challengeError || !data) {
      setError(t.smsError);
      return;
    }
    setActive({ id: factor.id, kind: "phone", phone: factor.phone, challengeId: data.id });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data } = await createClient().auth.mfa.listFactors();
      if (cancelled) return;
      const totp = data?.totp?.find((f) => f.status === "verified");
      const sms = data?.phone?.find((f) => f.status === "verified");
      setTotpId(totp?.id ?? null);
      setPhone(sms ? { id: sms.id, phone: sms.friendly_name ?? "" } : null);
      if (totp) setActive({ id: totp.id, kind: "totp" });
      else if (sms) void sendSms({ id: sms.id, phone: sms.friendly_name ?? "" });
    })();
    return () => {
      cancelled = true;
    };
  }, [sendSms]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!active || busy || code.length !== 6) return;
    setBusy(true);
    setError(undefined);
    const auth = createClient().auth.mfa;
    const { error: verifyError } = active.kind === "totp"
      ? await auth.challengeAndVerify({ factorId: active.id, code })
      : active.challengeId
        ? await auth.verify({ factorId: active.id, challengeId: active.challengeId, code })
        : { error: new Error("no challenge") };
    if (verifyError) {
      setError(t.error);
      setCode("");
      setBusy(false);
      return;
    }
    router.replace(nextPath);
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={onSubmit} className="flex flex-col items-center gap-4" noValidate>
        <p className="text-center text-sm text-text-2">
          {active?.kind === "phone" ? t.leadPhone(active.phone) : t.leadTotp}
        </p>
        <label htmlFor="mfa-code" className="sr-only">{t.code}</label>
        <OtpCodeInput id="mfa-code" value={code} onChange={setCode} invalid={Boolean(error)} />
        <AuthError message={error} />
        <PrimaryButton type="submit" size="lg" fullWidth loading={busy} disabled={!active || code.length !== 6}>
          {t.verify}
        </PrimaryButton>
      </form>

      {phone && active?.kind === "totp" ? (
        <PrimaryButton type="button" variant="ghost" fullWidth onClick={() => void sendSms(phone)}>
          {t.usePhone}
        </PrimaryButton>
      ) : null}
      {phone && active?.kind === "phone" ? (
        <PrimaryButton type="button" variant="ghost" fullWidth disabled={busy} onClick={() => void sendSms(phone)}>
          {t.resend}
        </PrimaryButton>
      ) : null}
      {totpId && active?.kind === "phone" ? (
        <PrimaryButton type="button" variant="ghost" fullWidth onClick={() => { setActive({ id: totpId, kind: "totp" }); setError(undefined); }}>
          {t.useTotp}
        </PrimaryButton>
      ) : null}

      <form action={signOutAction}>
        <PrimaryButton type="submit" variant="outline" fullWidth>{t.signOut}</PrimaryButton>
      </form>
    </div>
  );
}
