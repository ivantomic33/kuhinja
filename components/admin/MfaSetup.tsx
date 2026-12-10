"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AdminLogo } from "@/components/admin/AdminIcon";
import { createClient } from "@/lib/supabase/client";
import { srAdmin } from "@/lib/i18n/sr-admin";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "@/components/ui/InputOTP";

const t = srAdmin.mfa;

type Mode = { kind: "loading" } | { kind: "verify"; factorId: string } | { kind: "enroll"; factorId: string; qr: string; secret: string } | { kind: "start" };

/**
 * TOTP enrollment / verification for /admin (Supabase MFA, aal2). After a
 * successful verify the session cookie carries aal2 and the server lets the
 * admin in; nothing here grants access by itself.
 */
export function MfaSetup() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>({ kind: "loading" });
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supabase = createClient();
      const { data } = await supabase.auth.mfa.listFactors();
      if (cancelled) return;
      const verified = data?.totp?.find((f) => f.status === "verified");
      setMode(verified ? { kind: "verify", factorId: verified.id } : { kind: "start" });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function startEnroll() {
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      // Remove half-finished enrollments so enroll() doesn't fail on a duplicate name.
      const { data: list } = await supabase.auth.mfa.listFactors();
      for (const factor of list?.all ?? []) {
        if (factor.factor_type === "totp" && factor.status !== "verified") await supabase.auth.mfa.unenroll({ factorId: factor.id });
      }
      const { data, error: enrollError } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "Foodrino admin" });
      if (enrollError || !data) {
        setError(t.error);
        return;
      }
      setMode({ kind: "enroll", factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    } finally {
      setBusy(false);
    }
  }

  async function verify(factorId: string) {
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: code.trim() });
      if (verifyError) {
        setError(t.error);
        return;
      }
      router.replace("/admin");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="card mfa-card" id="main">
      <span className="logo">
        <AdminLogo />
      </span>
      <h1 style={{ fontSize: "var(--fs-xl)", fontWeight: 600 }}>{t.title}</h1>
      {mode.kind === "loading" ? <p className="dim sm">…</p> : null}
      {mode.kind === "start" ? (
        <>
          <p className="sm muted">{t.enrollLead}</p>
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void startEnroll()}>
            {t.start}
          </button>
        </>
      ) : null}
      {mode.kind === "enroll" || mode.kind === "verify" ? (
        <form
          style={{ display: "flex", flexDirection: "column", gap: 14 }}
          onSubmit={(e) => {
            e.preventDefault();
            void verify(mode.factorId);
          }}
        >
          {mode.kind === "enroll" ? (
            <>
              <p className="sm muted">{t.enrollLead}</p>
              <div className="qr">
                {/* eslint-disable-next-line @next/next/no-img-element -- data: URL from Supabase, CSP img-src allows data: */}
                <img src={mode.qr} alt="QR kod za aplikaciju za autentifikaciju" />
              </div>
              <p className="xs dim">{t.secret}</p>
              <div className="mono-box">{mode.secret}</div>
            </>
          ) : (
            <p className="sm muted">{t.verifyLead}</p>
          )}
          <div className="fld">
            <label htmlFor="mfa-code">{t.code}</label>
            <InputOTP
              id="mfa-code"
              maxLength={6}
              value={code}
              onChange={setCode}
              aria-invalid={error ? true : undefined}
              autoFocus
            >
              <InputOTPGroup>
                <InputOTPSlot index={0} />
                <InputOTPSlot index={1} />
                <InputOTPSlot index={2} />
              </InputOTPGroup>
              <InputOTPSeparator />
              <InputOTPGroup>
                <InputOTPSlot index={3} />
                <InputOTPSlot index={4} />
                <InputOTPSlot index={5} />
              </InputOTPGroup>
            </InputOTP>
          </div>
          {error ? (
            <p className="form-error" role="alert">
              {error}
            </p>
          ) : null}
          <button type="submit" className="btn btn-primary" disabled={busy || code.length !== 6}>
            {mode.kind === "enroll" ? t.enrollBtn : t.verifyBtn}
          </button>
        </form>
      ) : null}
      <p className="xs dim">{t.recovery}</p>
    </main>
  );
}
