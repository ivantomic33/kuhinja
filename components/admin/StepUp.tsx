"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createClient } from "@/lib/supabase/client";
import { srAdmin } from "@/lib/i18n/sr-admin";
import type { ActionResult } from "@/lib/server/action";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "@/components/ui/InputOTP";

type Runner = <T>(action: () => Promise<ActionResult<T>>) => Promise<ActionResult<T>>;

const StepUpContext = createContext<Runner | null>(null);

/**
 * Step-up for dangerous admin actions. The server decides (STEP_UP_REQUIRED);
 * this only collects a fresh TOTP code, verifies it with Supabase MFA (which
 * refreshes the session cookie with a new amr timestamp) and retries once.
 */
export function StepUpProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const resolver = useRef<((ok: boolean) => void) | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  const ask = useCallback(() => {
    returnFocus.current = document.activeElement as HTMLElement | null;
    setCode("");
    setError(null);
    setOpen(true);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  function close(ok: boolean) {
    setOpen(false);
    resolver.current?.(ok);
    resolver.current = null;
    returnFocus.current?.focus?.();
  }

  async function verify() {
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data: factors } = await supabase.auth.mfa.listFactors();
      const factor = factors?.totp?.find((f) => f.status === "verified");
      if (!factor) {
        setError(srAdmin.mfa.error);
        return;
      }
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: code.trim() });
      if (verifyError) {
        setError(srAdmin.stepUp.wrong);
        return;
      }
      close(true);
    } finally {
      setBusy(false);
    }
  }

  const run: Runner = useCallback(
    async (action) => {
      const first = await action();
      if (!("error" in first) || first.error?.code !== "STEP_UP_REQUIRED") return first;
      const ok = await ask();
      if (!ok) return first;
      return action();
    },
    [ask],
  );

  return (
    <StepUpContext.Provider value={run}>
      {children}
      {open ? (
        <div className="mwrap" onKeyDown={(e) => { if (e.key === "Escape") close(false); }}>
          <div className="modal" role="alertdialog" aria-modal="true" aria-labelledby="stepup-title" style={{ borderColor: "var(--adm-line)" }}>
            <div className="mh">
              <h2 id="stepup-title">{srAdmin.stepUp.title}</h2>
            </div>
            <form
              className="mb"
              onSubmit={(e) => {
                e.preventDefault();
                void verify();
              }}
            >
              <p className="sm muted">{srAdmin.stepUp.body}</p>
              <div className="fld">
                <label htmlFor="stepup-code">{srAdmin.stepUp.code}</label>
                <InputOTP
                  id="stepup-code"
                  ref={inputRef}
                  maxLength={6}
                  value={code}
                  onChange={setCode}
                  aria-invalid={error ? true : undefined}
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
              {error ? <p className="form-error" role="alert">{error}</p> : null}
              <div className="mf" style={{ padding: 0, border: 0 }}>
                <button type="button" className="btn btn-o" onClick={() => close(false)}>
                  {srAdmin.modal.cancel}
                </button>
                <button type="submit" className="btn btn-primary" disabled={busy || code.length !== 6}>
                  {srAdmin.stepUp.confirm}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </StepUpContext.Provider>
  );
}

export function useStepUp(): Runner {
  const run = useContext(StepUpContext);
  return run ?? ((action) => action());
}
