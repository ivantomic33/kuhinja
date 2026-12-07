"use client";

import { AnimatePresence, motion, useAnimate, type Variants } from "framer-motion";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { AuthError } from "@/components/auth/AuthError";
import { OtpCodeInput } from "@/components/auth/OtpCodeInput";
import { motionEase } from "@/components/ui/MotionPrimitives";
import { PrimaryButton } from "@/components/ui/PrimaryButton";
import { usePrefersReducedMotion } from "@/lib/hooks/usePrefersReducedMotion";
import { signOutAction } from "@/lib/auth/actions";
import { safeRedirectPath } from "@/lib/auth/safe-redirect";
import * as sr from "@/lib/i18n/sr";
import { createClient } from "@/lib/supabase/client";

const t = sr.auth.mfa;

const list: Variants = { show: { transition: { staggerChildren: 0.07 } } };
const item: Variants = {
  hidden: { opacity: 0, y: 12, filter: "blur(4px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.4, ease: motionEase } },
};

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
  const reduced = usePrefersReducedMotion();
  const [otpScope, animate] = useAnimate<HTMLDivElement>();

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

  async function verify(value: string) {
    if (!active || busy || value.length !== 6) return;
    setBusy(true);
    setError(undefined);
    const auth = createClient().auth.mfa;
    const { error: verifyError } = active.kind === "totp"
      ? await auth.challengeAndVerify({ factorId: active.id, code: value })
      : active.challengeId
        ? await auth.verify({ factorId: active.id, challengeId: active.challengeId, code: value })
        : { error: new Error("no challenge") };
    if (verifyError) {
      setError(t.error);
      setCode("");
      setBusy(false);
      if (!reduced && otpScope.current) void animate(otpScope.current, { x: [0, -10, 10, -7, 7, -3, 0] }, { duration: 0.45 });
      return;
    }
    router.replace(nextPath);
    router.refresh();
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void verify(code);
  }

  const enter = reduced ? false : "hidden";

  return (
    <motion.div className="flex flex-col gap-4" variants={list} initial={enter} animate="show">
      <form onSubmit={onSubmit} className="flex flex-col items-center gap-4" noValidate>
        <motion.div variants={item} className="min-h-10 w-full">
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={active?.kind ?? "totp"}
              className="text-center text-sm text-text-2"
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: motionEase }}
            >
              {active?.kind === "phone" ? t.leadPhone(active.phone) : t.leadTotp}
            </motion.p>
          </AnimatePresence>
        </motion.div>
        <label htmlFor="mfa-code" className="sr-only">{t.code}</label>
        <motion.div variants={item}>
          <div ref={otpScope}>
            <OtpCodeInput
              id="mfa-code"
              value={code}
              onChange={(value) => { setCode(value); if (error) setError(undefined); }}
              onComplete={(value) => void verify(value)}
              invalid={Boolean(error)}
            />
          </div>
        </motion.div>
        <AuthError message={error} />
        <motion.div variants={item} className="w-full">
          <PrimaryButton type="submit" size="lg" fullWidth loading={busy} disabled={!active || code.length !== 6}>
            {t.verify}
          </PrimaryButton>
        </motion.div>
      </form>

      {phone && active?.kind === "totp" ? (
        <motion.div variants={item}>
          <PrimaryButton type="button" variant="ghost" fullWidth onClick={() => void sendSms(phone)}>
            {t.usePhone}
          </PrimaryButton>
        </motion.div>
      ) : null}
      {phone && active?.kind === "phone" ? (
        <motion.div variants={item}>
          <PrimaryButton type="button" variant="ghost" fullWidth disabled={busy} onClick={() => void sendSms(phone)}>
            {t.resend}
          </PrimaryButton>
        </motion.div>
      ) : null}
      {totpId && active?.kind === "phone" ? (
        <motion.div variants={item}>
          <PrimaryButton type="button" variant="ghost" fullWidth onClick={() => { setActive({ id: totpId, kind: "totp" }); setError(undefined); }}>
            {t.useTotp}
          </PrimaryButton>
        </motion.div>
      ) : null}

      <motion.form variants={item} action={signOutAction}>
        <PrimaryButton type="submit" variant="outline" fullWidth>{t.signOut}</PrimaryButton>
      </motion.form>
    </motion.div>
  );
}
